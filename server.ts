import express from 'express';
import type { Request, Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_CSV_BYTES = 2 * 1024 * 1024; // 2 MB limit
const ALLOWED_REDIRECT_HOSTS = ['docs.google.com'];

function isAllowedRedirectHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (ALLOWED_REDIRECT_HOSTS.includes(lower)) return true;
  return lower.endsWith('.googleusercontent.com');
}

function buildSafeGoogleSheetCsvUrl(rawInput: string): {
  csvUrl: string;
  fallbackCsvUrl: string | null;
  spreadsheetUrl: string;
  spreadsheetId: string | null;
} | { error: string } {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    return { error: '請貼上 Google 試算表網址' };
  }

  // Handle raw spreadsheet ID pasted directly
  if (/^[a-zA-Z0-9-_]{15,120}$/.test(trimmed)) {
    return {
      csvUrl: `https://docs.google.com/spreadsheets/d/${trimmed}/export?format=csv`,
      fallbackCsvUrl: `https://docs.google.com/spreadsheets/d/${trimmed}/gviz/tq?tqx=out:csv`,
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${trimmed}/edit`,
      spreadsheetId: trimmed,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { error: '網址格式不正確，請貼上完整的 https://docs.google.com/spreadsheets/... 連結' };
  }

  if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'docs.google.com') {
    return { error: '基於安全限制，僅支援 https://docs.google.com/spreadsheets/... 的試算表網址' };
  }

  if (parsed.pathname.includes('/forms/')) {
    return {
      error:
        '你貼的是 Google「表單」網址；抓取訂單請貼上對應的 Google「試算表」網址（在表單「回覆」分頁點右上角綠色試算表圖示就能開啟並複製）。',
    };
  }

  // Extract optional gid from query (?gid=123) or hash (#gid=123)
  let gid: string | null = null;
  const queryGid = parsed.searchParams.get('gid');
  if (queryGid && /^\d+$/.test(queryGid)) {
    gid = queryGid;
  } else if (parsed.hash) {
    const hashMatch = parsed.hash.match(/gid=(\d+)/);
    if (hashMatch) gid = hashMatch[1];
  }

  // Published-to-web URL: /spreadsheets/(u/0/)?d/e/2PACX-.../pub...
  const pubMatch = parsed.pathname.match(
    /^\/spreadsheets\/(?:u\/\d+\/)?d\/e\/(2PACX-[a-zA-Z0-9-_]+)(?:\/|$)/
  );
  if (pubMatch) {
    const pubId = pubMatch[1];
    return {
      csvUrl: `https://docs.google.com/spreadsheets/d/e/${pubId}/pub?output=csv${gid ? `&gid=${gid}` : ''}`,
      fallbackCsvUrl: null,
      spreadsheetUrl: parsed.toString(),
      spreadsheetId: null,
    };
  }

  // Standard Google Sheets URL: /spreadsheets/(u/0/)?d/{id}/...
  const sheetMatch = parsed.pathname.match(
    /^\/spreadsheets\/(?:u\/\d+\/)?d\/([a-zA-Z0-9-_]{15,120})(?:\/|$)/
  );
  if (sheetMatch) {
    const spreadsheetId = sheetMatch[1];
    return {
      csvUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=csv${gid ? `&gid=${gid}` : ''}`,
      fallbackCsvUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv${gid ? `&gid=${gid}` : ''}`,
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit${gid ? `#gid=${gid}` : ''}`,
      spreadsheetId,
    };
  }

  return { error: '找不到試算表 ID，請確認網址來自 Google 試算表（spreadsheets/d/...）' };
}

async function fetchAllowlistedCsv(initialUrl: string): Promise<{ csvText: string }> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop < 4; hop++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    let res: globalThis.Response;
    try {
      res = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Accept: 'text/csv,text/plain;q=0.9,*/*;q=0.8',
          'User-Agent': 'CookieOrderDashboard/1.0',
        },
      });
    } finally {
      clearTimeout(timeout);
    }

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        throw new Error('試算表重新導向失敗');
      }
      const nextUrl = new URL(location, currentUrl);
      if (nextUrl.hostname.toLowerCase() === 'accounts.google.com') {
        throw new Error(
          '這份試算表目前為私密權限。請在 Google 試算表右上角「共用」→ 將一般存取權改為「知道連結的任何人（檢視者）」，或使用「檔案 → 共用 → 發佈到網路（CSV）」。'
        );
      }
      if (nextUrl.protocol !== 'https:' || !isAllowedRedirectHost(nextUrl.hostname)) {
        throw new Error('試算表導向網域不符安全規範，已中止抓取');
      }
      currentUrl = nextUrl.toString();
      continue;
    }

    if (res.status === 401 || res.status === 403) {
      throw new Error(
        '沒有權限讀取此試算表。請在 Google 試算表右上角「共用」→ 改為「知道連結的任何人（檢視者）」。'
      );
    }

    if (!res.ok) {
      throw new Error(`讀取試算表失敗（HTTP ${res.status}），請確認試算表網址是否正確`);
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const text = await res.text();
    if (text.length > MAX_CSV_BYTES) {
      throw new Error('試算表內容超過 2 MB 上限');
    }

    const trimmedStart = text.trimStart().slice(0, 200).toLowerCase();
    if (
      contentType.includes('text/html') ||
      trimmedStart.startsWith('<!doctype html') ||
      trimmedStart.startsWith('<html')
    ) {
      throw new Error(
        '試算表尚未開放檢視權限（傳回了登入頁面）。請到試算表右上角「共用」將一般存取權設為「知道連結的任何人 → 檢視者」後再試。'
      );
    }

    if (!text.trim()) {
      throw new Error('讀取到的試算表內容是空的');
    }

    return { csvText: text };
  }

  throw new Error('試算表重新導向次數過多');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.post('/api/fetch-sheet-csv', async (req: Request, res: Response) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const built = buildSafeGoogleSheetCsvUrl(rawUrl);

    if ('error' in built) {
      res.status(400).json({ error: built.error });
      return;
    }

    try {
      const { csvText } = await fetchAllowlistedCsv(built.csvUrl);
      res.json({
        csvText,
        spreadsheetUrl: built.spreadsheetUrl,
        spreadsheetId: built.spreadsheetId,
      });
    } catch (primaryErr) {
      if (built.fallbackCsvUrl) {
        try {
          const { csvText } = await fetchAllowlistedCsv(built.fallbackCsvUrl);
          res.json({
            csvText,
            spreadsheetUrl: built.spreadsheetUrl,
            spreadsheetId: built.spreadsheetId,
          });
          return;
        } catch {
          // fall through to primary error
        }
      }
      const message =
        primaryErr instanceof Error
          ? primaryErr.message
          : '抓取試算表失敗，請確認連結與共用權限';
      res.status(422).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
