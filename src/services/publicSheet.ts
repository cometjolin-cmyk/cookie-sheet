export interface PublicSheetFetchResult {
  csvText: string;
  spreadsheetUrl: string;
  spreadsheetId: string | null;
}

function buildDirectGoogleSheetCsvTarget(rawInput: string): {
  csvUrl: string;
  spreadsheetUrl: string;
  spreadsheetId: string | null;
} {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    throw new Error('請貼上 Google 試算表網址');
  }

  if (/^[a-zA-Z0-9-_]{15,120}$/.test(trimmed)) {
    return {
      csvUrl: `https://docs.google.com/spreadsheets/d/${trimmed}/export?format=csv`,
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${trimmed}/edit`,
      spreadsheetId: trimmed,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('網址格式不正確，請貼上完整的 https://docs.google.com/spreadsheets/... 連結');
  }

  if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'docs.google.com') {
    throw new Error('僅支援 https://docs.google.com/spreadsheets/... 的試算表網址');
  }

  if (parsed.pathname.includes('/forms/')) {
    throw new Error(
      '你貼的是 Google「表單」網址；抓取訂單請貼上對應的 Google「試算表」網址（在表單「回覆」分頁點右上角綠色試算表圖示就能開啟並複製）。'
    );
  }

  let gid: string | null = null;
  const queryGid = parsed.searchParams.get('gid');
  if (queryGid && /^\d+$/.test(queryGid)) {
    gid = queryGid;
  } else if (parsed.hash) {
    const hashMatch = parsed.hash.match(/gid=(\d+)/);
    if (hashMatch) gid = hashMatch[1];
  }

  const pubMatch = parsed.pathname.match(
    /^\/spreadsheets\/(?:u\/\d+\/)?d\/e\/(2PACX-[a-zA-Z0-9-_]+)(?:\/|$)/
  );
  if (pubMatch) {
    const pubId = pubMatch[1];
    return {
      csvUrl: `https://docs.google.com/spreadsheets/d/e/${pubId}/pub?output=csv${gid ? `&gid=${gid}` : ''}`,
      spreadsheetUrl: parsed.toString(),
      spreadsheetId: null,
    };
  }

  const sheetMatch = parsed.pathname.match(
    /^\/spreadsheets\/(?:u\/\d+\/)?d\/([a-zA-Z0-9-_]{15,120})(?:\/|$)/
  );
  if (sheetMatch) {
    const spreadsheetId = sheetMatch[1];
    return {
      csvUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=csv${gid ? `&gid=${gid}` : ''}`,
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit${gid ? `#gid=${gid}` : ''}`,
      spreadsheetId,
    };
  }

  throw new Error('找不到試算表 ID，請確認網址來自 Google 試算表（spreadsheets/d/...）');
}

async function fetchDirectlyFromBrowser(url: string): Promise<PublicSheetFetchResult> {
  const target = buildDirectGoogleSheetCsvTarget(url);
  let res: Response;
  try {
    res = await fetch(target.csvUrl, { method: 'GET' });
  } catch {
    throw new Error(
      '無法從瀏覽器直接讀取這份試算表（可能尚未設為公開檢視）。請到 Google 試算表右上角「共用」將一般存取權設為「知道連結的任何人 → 檢視者」後再試。'
    );
  }

  if (!res.ok) {
    throw new Error(
      `無法讀取此試算表（HTTP ${res.status}），請確認試算表共用權限已設為「知道連結的任何人 → 檢視者」。`
    );
  }

  const text = await res.text();
  const trimmedStart = text.trimStart().slice(0, 200).toLowerCase();
  if (trimmedStart.startsWith('<!doctype html') || trimmedStart.startsWith('<html')) {
    throw new Error(
      '這份試算表尚未開放檢視權限（傳回了登入頁面）。請到試算表右上角「共用」設為「知道連結的任何人 → 檢視者」後再按更新。'
    );
  }

  if (!text.trim()) {
    throw new Error('讀取到的試算表內容是空的');
  }

  return {
    csvText: text,
    spreadsheetUrl: target.spreadsheetUrl,
    spreadsheetId: target.spreadsheetId,
  };
}

export async function fetchPublicSheetCsv(url: string): Promise<PublicSheetFetchResult> {
  try {
    const res = await fetch('/api/fetch-sheet-csv', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('application/json')) {
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || `讀取試算表失敗（${res.status}）`);
      }
      if (data && typeof data.csvText === 'string') {
        return data as PublicSheetFetchResult;
      }
    }

    // If deployed on static hosting where /api/* returns 404/405/HTML fallback,
    // fall back to direct browser CORS fetch against Google Sheets export endpoint.
    if (res.status === 404 || res.status === 405 || contentType.includes('text/html')) {
      return await fetchDirectlyFromBrowser(url);
    }

    throw new Error(`讀取試算表失敗（${res.status}）`);
  } catch (err) {
    if (err instanceof TypeError) {
      return await fetchDirectlyFromBrowser(url);
    }
    throw err;
  }
}
