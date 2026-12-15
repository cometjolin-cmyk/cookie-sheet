import { CookieOrder, LocationKey, SheetColumnMap } from '../types/order';

function detectDelimiter(cleanedText: string): ',' | '\t' {
  let inQuotes = false;
  let commaCount = 0;
  let tabCount = 0;
  for (let i = 0; i < cleanedText.length; i++) {
    const ch = cleanedText[i];
    const next = cleanedText[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        commaCount++;
      } else if (ch === '\t') {
        tabCount++;
      } else if (ch === '\n' || ch === '\r') {
        break;
      }
    }
  }
  return tabCount > commaCount ? '\t' : ',';
}

/**
 * Parses RFC 4180 CSV or tab-separated (TSV from Google Sheets copy-paste) text
 * supporting multi-line quoted headers/cells and escaped quotes.
 * Preserves row positions (including blank rows) so row indices match spreadsheet row numbers.
 */
export function parseRawCsvRows(csvText: string): string[][] {
  const cleaned = csvText.replace(/^\uFEFF/, '');
  const delimiter = detectDelimiter(cleaned);
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        currentRow.push(currentField);
        currentField = '';
      } else if (ch === '\r' && next === '\n') {
        currentRow.push(currentField);
        rows.push(currentRow);
        currentRow = [];
        currentField = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        currentRow.push(currentField);
        rows.push(currentRow);
        currentRow = [];
        currentField = '';
      } else {
        currentField += ch;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  return rows;
}

function isBoilerplateText(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (/^我已確認本產品含有蛋/.test(trimmed)) return true;
  if (/^(0|無|ok|OK|Ok|沒有|沒|none|NA|N\/A|-+)$/i.test(trimmed)) return true;
  return false;
}

function parsePackCount(raw: string): { count: number; isBulkMarker: boolean } {
  const value = (raw || '').trim();
  if (!value) return { count: 0, isBulkMarker: false };
  if (/6\s*包以上/.test(value)) {
    return { count: 6, isBulkMarker: true };
  }
  const match = value.match(/\d+/);
  return { count: match ? parseInt(match[0], 10) : 0, isBulkMarker: false };
}

function tryExtractBulkFromText(
  text: string
): Partial<{ chocolate: number; cranberry: number; mixed: number }> {
  const result: Partial<{ chocolate: number; cranberry: number; mixed: number }> = {};
  if (!text || isBoilerplateText(text)) return result;

  const allMatch = text.match(/(?:3種口味|三種口味|全部)?各\s*(\d+)\s*包?/);
  if (allMatch) {
    const n = parseInt(allMatch[1], 10);
    return { chocolate: n, cranberry: n, mixed: n };
  }

  const chocMatch = text.match(/(?:濃郁)?巧克力[^\d]*?[+＋]?\s*(\d+)\s*包?/);
  if (chocMatch) result.chocolate = parseInt(chocMatch[1], 10);

  const cranMatch = text.match(/(?:紅酒)?蔓越莓[^\d]*?[+＋]?\s*(\d+)\s*包?/);
  if (cranMatch) result.cranberry = parseInt(cranMatch[1], 10);

  const mixMatch = text.match(/(?:綜合|混合)[^\d]*?[+＋]?\s*(\d+)\s*包?/);
  if (mixMatch) result.mixed = parseInt(mixMatch[1], 10);

  return result;
}

function extractDateInfo(rawDateCell: string): {
  dateKey: string;
  dateShort: string;
  dateSortValue: number;
} {
  const text = (rawDateCell || '').trim();
  const match = text.match(/(\d{1,2})\/(\d{1,2})(?:\s*[（(]([一二三四五六日])[）)])?/);
  if (!match) {
    return { dateKey: '未指定日期', dateShort: '未指定', dateSortValue: 9999 };
  }
  const month = parseInt(match[1], 10);
  const day = parseInt(match[2], 10);
  const weekday = match[3] ? `（${match[3]}）` : '';
  return {
    dateKey: `${month}/${day}${weekday}`,
    dateShort: `${month}/${day}`,
    dateSortValue: month * 100 + day,
  };
}

function findColumnIndex(
  headers: string[],
  predicates: ((h: string) => boolean)[],
  fallback: number
): number {
  for (const predicate of predicates) {
    const idx = headers.findIndex((h) => predicate(h));
    if (idx !== -1) return idx;
  }
  return fallback;
}

export function detectColumnMap(headers: string[]): SheetColumnMap {
  const normalized = headers.map((h) => (h || '').trim());

  return {
    idxTimestamp: findColumnIndex(normalized, [(h) => h.includes('時間戳記')], 0),
    idxName: findColumnIndex(normalized, [(h) => h.includes('姓名') || h.includes('暱稱')], 1),
    idxContact: findColumnIndex(normalized, [(h) => h.includes('聯絡方式') || h.includes('電子郵件')], 2),
    idxChoc: findColumnIndex(
      normalized,
      [(h) => h.includes('濃郁巧克力') && !h.includes('混合')],
      3
    ),
    idxCran: findColumnIndex(
      normalized,
      [(h) => h.includes('紅酒蔓越莓') && !h.includes('混合')],
      4
    ),
    idxNoonGate: findColumnIndex(
      normalized,
      [(h) => h.includes('女宿門口') && h.includes('面交時段')],
      5
    ),
    idxBulkNote: findColumnIndex(
      normalized,
      [(h) => h.includes('6包以上') || h.includes('具體數量')],
      6
    ),
    idxEveningFridge: findColumnIndex(
      normalized,
      [(h) => h.includes('女宿二樓冰箱') && h.includes('面交時段')],
      7
    ),
    idxEveningLinmei: findColumnIndex(
      normalized,
      [(h) => h.includes('林美寮交誼廳') && h.includes('面交時段')],
      8
    ),
    idxGeneralSlot: findColumnIndex(
      normalized,
      [(h) => h.includes('方便的交易地點') || h.includes('地點和時段')],
      9
    ),
    idxMixed: findColumnIndex(
      normalized,
      [(h) => h.includes('混合') && h.includes('購買包數')],
      11
    ),
    idxRemark: findColumnIndex(
      normalized,
      [(h) => h.includes('過敏原') || h.includes('備註')],
      12
    ),
    idxStatus: findColumnIndex(
      normalized,
      [(h) => h === '面交狀態' || h.includes('面交狀態') || h === '出貨狀態' || h === '狀態'],
      -1
    ),
    headerCount: normalized.length,
  };
}

export function parseCookieOrdersRows(rows: string[][]): {
  orders: CookieOrder[];
  columnMap: SheetColumnMap;
} {
  // Trim trailing completely empty rows but keep internal row numbers aligned with sheet rows
  if (rows.length < 2) {
    return {
      orders: [],
      columnMap: detectColumnMap(rows[0] || []),
    };
  }

  const columnMap = detectColumnMap(rows[0]);
  const orders: CookieOrder[] = [];

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.every((cell) => !cell || cell.trim() === '')) continue;

    const name = (row[columnMap.idxName] || '').trim();
    const timestamp = (row[columnMap.idxTimestamp] || '').trim();
    if (!name && !timestamp) continue;

    const chocParsed = parsePackCount(row[columnMap.idxChoc] || '');
    const cranParsed = parsePackCount(row[columnMap.idxCran] || '');
    const mixedParsed = parsePackCount(row[columnMap.idxMixed] || '');

    let chocolate = chocParsed.count;
    let cranberry = cranParsed.count;
    let mixed = mixedParsed.count;

    const rawBulkNote = (row[columnMap.idxBulkNote] || '').trim();
    const rawRemark = (row[columnMap.idxRemark] || '').trim();

    const cleanBulkNote = isBoilerplateText(rawBulkNote) ? '' : rawBulkNote;
    const cleanRemark = isBoilerplateText(rawRemark) ? '' : rawRemark;

    const hasBulkMarker =
      chocParsed.isBulkMarker || cranParsed.isBulkMarker || mixedParsed.isBulkMarker;
    let needsConfirmation = false;

    if (hasBulkMarker) {
      const extracted = tryExtractBulkFromText(`${cleanBulkNote} ${cleanRemark}`);
      let resolvedAny = false;
      if (chocParsed.isBulkMarker && extracted.chocolate !== undefined) {
        chocolate = extracted.chocolate;
        resolvedAny = true;
      }
      if (cranParsed.isBulkMarker && extracted.cranberry !== undefined) {
        cranberry = extracted.cranberry;
        resolvedAny = true;
      }
      if (mixedParsed.isBulkMarker && extracted.mixed !== undefined) {
        mixed = extracted.mixed;
        resolvedAny = true;
      }
      if (!resolvedAny) {
        needsConfirmation = true;
      }
    }

    const noonGateCell = (row[columnMap.idxNoonGate] || '').trim();
    const eveningFridgeCell = (row[columnMap.idxEveningFridge] || '').trim();
    const eveningLinmeiCell = (row[columnMap.idxEveningLinmei] || '').trim();
    const generalSlotCell = (row[columnMap.idxGeneralSlot] || '').trim();

    let location: LocationKey = '其他地點';
    let timePeriod = '未指定時段';
    let rawDateSource = '';

    if (noonGateCell) {
      location = '女宿門口';
      timePeriod = '中午 12:10–13:00';
      rawDateSource = noonGateCell;
    } else if (eveningFridgeCell) {
      location = '女宿二樓冰箱';
      timePeriod = '晚上 20:00–20:30';
      rawDateSource = eveningFridgeCell;
    } else if (eveningLinmeiCell) {
      location = '林美寮交誼廳';
      timePeriod = '晚上 20:00–20:30';
      rawDateSource = eveningLinmeiCell;
    } else {
      if (generalSlotCell.includes('女宿門口')) {
        location = '女宿門口';
        timePeriod = '中午 12:10–13:00';
      } else if (generalSlotCell.includes('女宿二樓冰箱')) {
        location = '女宿二樓冰箱';
        timePeriod = '晚上 20:00–20:30';
      } else if (generalSlotCell.includes('林美寮交誼廳')) {
        location = '林美寮交誼廳';
        timePeriod = '晚上 20:00–20:30';
      }
    }

    const { dateKey, dateShort, dateSortValue } = extractDateInfo(rawDateSource);
    const slotLabel = `${timePeriod} · ${location}`;

    const noteParts = [cleanBulkNote, cleanRemark].filter(Boolean);
    const uniqueNoteParts = Array.from(new Set(noteParts));
    if (needsConfirmation) {
      uniqueNoteParts.unshift('選填「6 包以上」，待確認具體數量（暫計 6 包）');
    }

    const rawStatus =
      columnMap.idxStatus >= 0 ? (row[columnMap.idxStatus] || '').trim() : '';
    const isPickedUp = /^(已面交|已完成|完成|TRUE|true|1|✓|✔)$/i.test(rawStatus);

    const totalPacks = chocolate + cranberry + mixed;
    const sheetRowNumber = r + 1; // 1-indexed row in spreadsheet
    const stableId = `${timestamp || sheetRowNumber}_${name || 'order'}`;

    orders.push({
      id: stableId,
      rowNumber: sheetRowNumber,
      timestamp,
      name: name || `未具名訂單 #${sheetRowNumber}`,
      contact: (row[columnMap.idxContact] || '').trim(),
      chocolate,
      cranberry,
      mixed,
      totalPacks,
      dateKey,
      dateShort,
      dateSortValue,
      timePeriod,
      location,
      slotLabel,
      note: uniqueNoteParts.join('；'),
      needsConfirmation,
      isPickedUp,
    });
  }

  return { orders, columnMap };
}

export function parseCookieOrdersCsv(csvText: string): CookieOrder[] {
  const rows = parseRawCsvRows(csvText);
  return parseCookieOrdersRows(rows).orders;
}
