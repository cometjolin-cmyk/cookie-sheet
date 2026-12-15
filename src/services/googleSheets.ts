import { InsufficientScopeError } from '../lib/googleAuth';
import { CodeColumnMap, PromoCodeEntry } from '../types/codeLibrary';
import {
  CookieOrder,
  SheetCellChange,
  SheetColumnMap,
  SheetConnectionInfo,
} from '../types/order';
import { parseCodeLibraryRows } from '../utils/codeParser';
import { parseCookieOrdersRows } from '../utils/csvParser';

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/spreadsheets\/(?:u\/\d+\/)?d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch) return urlMatch[1];
  if (/^[a-zA-Z0-9-_]{15,}$/.test(trimmed)) return trimmed;
  return null;
}

export function columnIndexToA1(index: number): string {
  let n = index + 1;
  let col = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    col = String.fromCharCode(65 + rem) + col;
    n = Math.floor((n - 1) / 26);
  }
  return col;
}

function escapeSheetName(sheetTitle: string): string {
  return `'${sheetTitle.replace(/'/g, "''")}'`;
}

function throwSheetsApiError(body: unknown, status: number, fallback: string): never {
  const errObj = (
    body as {
      error?: {
        message?: string;
        status?: string;
        details?: Array<{ reason?: string }>;
      };
    }
  )?.error;
  const rawMessage = errObj?.message || '';
  const hasInsufficientScope =
    /insufficient authentication scopes/i.test(rawMessage) ||
    errObj?.details?.some((d) => d.reason === 'ACCESS_TOKEN_SCOPE_INSUFFICIENT');

  if (hasInsufficientScope) {
    throw new InsufficientScopeError();
  }

  if (status === 401) {
    throw new Error('Google 登入工作階段已過期，請重新登入後再試。');
  }

  throw new Error(rawMessage || `${fallback} (${status})`);
}

export async function fetchSpreadsheetMetadata(
  spreadsheetId: string,
  accessToken: string
): Promise<{
  spreadsheetTitle: string;
  tabs: Array<{ sheetId: number; title: string }>;
}> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}?fields=properties.title,sheets.properties(sheetId,title)`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throwSheetsApiError(body, res.status, '讀取試算表資訊失敗');
  }

  const data = await res.json();
  const tabs = (data.sheets || []).map(
    (s: { properties: { sheetId: number; title: string } }) => ({
      sheetId: s.properties.sheetId,
      title: s.properties.title,
    })
  );

  return {
    spreadsheetTitle: data.properties?.title || '未命名試算表',
    tabs,
  };
}

async function fetchTabRawValues(
  spreadsheetId: string,
  sheetTitle: string,
  accessToken: string
): Promise<string[][]> {
  const range = encodeURIComponent(escapeSheetName(sheetTitle));
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${range}?majorDimension=ROWS`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throwSheetsApiError(body, res.status, `讀取工作表「${sheetTitle}」失敗`);
  }

  const data = await res.json();
  return data.values || [];
}

export async function fetchSheetWorkspaceData(
  spreadsheetId: string,
  spreadsheetTitle: string,
  orderTabTitle: string,
  codeTabTitle: string | null,
  availableTabs: Array<{ sheetId: number; title: string }>,
  accessToken: string
): Promise<{
  orders: CookieOrder[];
  codes: PromoCodeEntry[] | null;
  connection: SheetConnectionInfo;
}> {
  const orderRows = await fetchTabRawValues(spreadsheetId, orderTabTitle, accessToken);
  const { orders, columnMap } = parseCookieOrdersRows(orderRows);

  let codes: PromoCodeEntry[] | null = null;
  let codeColumnMap: CodeColumnMap | null = null;

  if (codeTabTitle) {
    const codeRows = await fetchTabRawValues(spreadsheetId, codeTabTitle, accessToken);
    const parsedCodes = parseCodeLibraryRows(codeRows);
    codes = parsedCodes.codes;
    codeColumnMap = parsedCodes.columnMap;
  }

  return {
    orders,
    codes,
    connection: {
      spreadsheetId,
      spreadsheetTitle,
      sheetTitle: orderTabTitle,
      codeTabTitle,
      availableTabs,
      columnMap,
      codeColumnMap,
      lastSyncedAt: new Date().toLocaleTimeString('zh-TW', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    },
  };
}

export async function applySheetCellChanges(
  spreadsheetId: string,
  targetSheetTitle: string,
  existingOrderColumnMap: SheetColumnMap,
  changes: SheetCellChange[],
  accessToken: string
): Promise<{ updatedOrderColumnMap: SheetColumnMap }> {
  let statusColIndex = existingOrderColumnMap.idxStatus;
  const valueRanges: Array<{ range: string; values: string[][] }> = [];
  const escapedTab = escapeSheetName(targetSheetTitle);

  const needsStatusHeader = changes.some((c) => c.ensureStatusHeader) && statusColIndex < 0;
  if (needsStatusHeader) {
    statusColIndex = Math.max(existingOrderColumnMap.headerCount, 13);
    const colLetter = columnIndexToA1(statusColIndex);
    valueRanges.push({
      range: `${escapedTab}!${colLetter}1`,
      values: [['面交狀態']],
    });
  }

  for (const change of changes) {
    for (const u of change.updates) {
      const targetCol = u.colIndex === -1 ? statusColIndex : u.colIndex;
      if (targetCol < 0) continue;
      const colLetter = columnIndexToA1(targetCol);
      valueRanges.push({
        range: `${escapedTab}!${colLetter}${change.rowNumber}`,
        values: [[u.value]],
      });
    }
  }

  if (valueRanges.length === 0) {
    return { updatedOrderColumnMap: existingOrderColumnMap };
  }

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values:batchUpdate`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      valueInputOption: 'USER_ENTERED',
      data: valueRanges,
    }),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throwSheetsApiError(body, res.status, '寫回 Google 試算表失敗');
  }

  return {
    updatedOrderColumnMap: {
      ...existingOrderColumnMap,
      idxStatus: statusColIndex,
      headerCount: Math.max(existingOrderColumnMap.headerCount, statusColIndex + 1),
    },
  };
}
