export interface PublicSheetFetchResult {
  csvText: string;
  spreadsheetUrl: string;
  spreadsheetId: string | null;
}

export async function fetchPublicSheetCsv(url: string): Promise<PublicSheetFetchResult> {
  const res = await fetch('/api/fetch-sheet-csv', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `讀取試算表失敗（${res.status}）`);
  }
  return data as PublicSheetFetchResult;
}
