import { CodeColumnMap, PromoCodeEntry } from '../types/codeLibrary';

function findCol(headers: string[], keywords: string[], fallback: number): number {
  const idx = headers.findIndex((h) => keywords.some((kw) => h.includes(kw)));
  return idx !== -1 ? idx : fallback;
}

export function detectCodeColumnMap(headers: string[]): CodeColumnMap {
  const norm = headers.map((h) => (h || '').trim());
  return {
    idxNumber: findCol(norm, ['編號'], 0),
    idxCode: findCol(norm, ['代碼'], 1),
    idxStatus: findCol(norm, ['狀態'], 2),
    idxRecipient: findCol(norm, ['領取人', '領取者', '買家'], 3),
    idxIssuedDate: findCol(norm, ['發放日期', '日期'], 4),
    idxNote: findCol(norm, ['備註'], 5),
  };
}

export function parseCodeLibraryRows(rows: string[][]): {
  codes: PromoCodeEntry[];
  columnMap: CodeColumnMap;
} {
  if (rows.length < 2) {
    return {
      codes: [],
      columnMap: detectCodeColumnMap(rows[0] || []),
    };
  }

  const columnMap = detectCodeColumnMap(rows[0]);
  const codes: PromoCodeEntry[] = [];

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.every((c) => !c || c.trim() === '')) continue;

    const code = (row[columnMap.idxCode] || '').trim();
    const number = (row[columnMap.idxNumber] || '').trim();
    if (!code && !number) continue;

    const status = (row[columnMap.idxStatus] || '').trim() || '未發放';
    const recipient = (row[columnMap.idxRecipient] || '').trim();
    const issuedDate = (row[columnMap.idxIssuedDate] || '').trim();
    const note = (row[columnMap.idxNote] || '').trim();

    codes.push({
      id: `${number || r}_${code}`,
      rowNumber: r + 1,
      number: number || String(r),
      code,
      status,
      recipient,
      issuedDate,
      note,
    });
  }

  return { codes, columnMap };
}

export function parseCodeLibraryTsv(tsvText: string): PromoCodeEntry[] {
  const rows = tsvText
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
    .map((line) => line.split('\t'));
  return parseCodeLibraryRows(rows).codes;
}
