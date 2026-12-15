import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CheckCircle2,
  FileCode2,
  Kanban,
  KeyRound,
  LayoutGrid,
  Upload,
} from 'lucide-react';
import { DEFAULT_COOKIE_CSV } from './data/defaultCsv';
import { DEFAULT_CODE_LIBRARY_TSV } from './data/defaultCodes';
import { PromoCodeEntry } from './types/codeLibrary';
import {
  CookieOrder,
  DashboardFilters,
  OrderOverrides,
  PendingSheetSync,
  SheetConnectionInfo,
} from './types/order';
import { parseCookieOrdersCsv } from './utils/csvParser';
import { parseCodeLibraryTsv } from './utils/codeParser';
import { buildStandaloneHtml, triggerFileDownload } from './utils/exportHelpers';
import { calculateCookiePrice, formatCurrencyTwd } from './utils/pricing';
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  InsufficientScopeError,
  logout,
} from './lib/googleAuth';
import {
  applySheetCellChanges,
  extractSpreadsheetId,
  fetchSheetWorkspaceData,
  fetchSpreadsheetMetadata,
} from './services/googleSheets';
import { fetchPublicSheetCsv } from './services/publicSheet';
import { DailyPrepBarChart } from './components/DailyPrepBarChart';
import { FlavorDonutChart } from './components/FlavorDonutChart';
import { FlavorInventoryBarChart } from './components/FlavorInventoryBarChart';
import { SlotHeatmap } from './components/SlotHeatmap';
import { OrderListSection } from './components/OrderListSection';
import { ImportCsvModal } from './components/ImportCsvModal';
import {
  GoogleSheetPanel,
  PublicSheetConnectionInfo,
} from './components/GoogleSheetPanel';
import { WorkspaceBoard } from './components/WorkspaceBoard';
import { CodeLibraryBoard } from './components/CodeLibraryBoard';
import { ConfirmSheetSyncModal } from './components/ConfirmSheetSyncModal';

const STORAGE_CSV_KEY = 'cookie_dashboard_custom_csv_v2';
const STORAGE_OVERRIDES_KEY = 'cookie_dashboard_overrides_v2';
const STORAGE_CODES_KEY = 'cookie_dashboard_codes_v1';
const STORAGE_SHEET_PREFS_KEY = 'cookie_dashboard_sheet_prefs_v2';
const STORAGE_FORM_URL_KEY = 'cookie_dashboard_form_url_v1';
const STORAGE_PUBLIC_SHEET_KEY = 'cookie_dashboard_public_sheet_v1';

type ActiveView = 'overview' | 'workspace' | 'codes';

function loadInitialCsv(): string {
  try {
    return localStorage.getItem(STORAGE_CSV_KEY) || DEFAULT_COOKIE_CSV;
  } catch {
    return DEFAULT_COOKIE_CSV;
  }
}

function loadInitialOverrides(): OrderOverrides {
  try {
    const raw = localStorage.getItem(STORAGE_OVERRIDES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        pickedUpIds: parsed.pickedUpIds || {},
        customQuantities: parsed.customQuantities || {},
        customNotes: parsed.customNotes || {},
      };
    }
  } catch {
    // ignore
  }
  return { pickedUpIds: {}, customQuantities: {}, customNotes: {} };
}

function loadInitialCodes(): PromoCodeEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_CODES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return parseCodeLibraryTsv(DEFAULT_CODE_LIBRARY_TSV);
}

function loadSavedSheetPrefs(): {
  sheetInput: string;
  orderTab?: string;
  codeTab?: string | null;
} {
  try {
    const raw = localStorage.getItem(STORAGE_SHEET_PREFS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return { sheetInput: '' };
}

function loadSavedFormUrl(): string {
  try {
    return localStorage.getItem(STORAGE_FORM_URL_KEY) || '';
  } catch {
    return '';
  }
}

function loadSavedPublicSheetInfo(): PublicSheetConnectionInfo | null {
  try {
    const raw = localStorage.getItem(STORAGE_PUBLIC_SHEET_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.url === 'string' && parsed.url.trim()) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('overview');
  const [rawCsv, setRawCsv] = useState<string>(loadInitialCsv);
  const [overrides, setOverrides] = useState<OrderOverrides>(loadInitialOverrides);
  const [localCodes, setLocalCodes] = useState<PromoCodeEntry[]>(loadInitialCodes);
  const [isImportOpen, setIsImportOpen] = useState(false);

  // Google Auth & Sheets state
  const [user, setUser] = useState<User | null>(null);
  const [hasToken, setHasToken] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [savedPrefs, setSavedPrefs] = useState(loadSavedSheetPrefs);
  const [savedFormUrl, setSavedFormUrl] = useState(loadSavedFormUrl);
  const [sheetConnection, setSheetConnection] = useState<SheetConnectionInfo | null>(null);
  const [sheetOrders, setSheetOrders] = useState<CookieOrder[] | null>(null);
  const [sheetCodes, setSheetCodes] = useState<PromoCodeEntry[] | null>(null);
  const [isSyncingSheet, setIsSyncingSheet] = useState(false);
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState(true);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [publicSheetInfo, setPublicSheetInfo] = useState<PublicSheetConnectionInfo | null>(
    loadSavedPublicSheetInfo
  );
  const [isFetchingPublicSheet, setIsFetchingPublicSheet] = useState(false);
  const [publicSheetError, setPublicSheetError] = useState<string | null>(null);
  const [syncToast, setSyncToast] = useState<string | null>(null);

  // Pending write-back confirmation state (MANDATORY before mutating Google Sheet)
  const [pendingSync, setPendingSync] = useState<PendingSheetSync | null>(null);
  const [isWritingSheet, setIsWritingSheet] = useState(false);
  const [writeError, setWriteError] = useState<string | null>(null);

  const [filters, setFilters] = useState<DashboardFilters>({
    date: 'all',
    location: 'all',
    flavor: 'all',
    status: 'all',
    search: '',
  });

  useEffect(() => {
    const unsub = initAuth(
      (authedUser) => {
        setUser(authedUser);
        setHasToken(true);
      },
      (maybeUser) => {
        setUser(maybeUser);
        setHasToken(false);
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_OVERRIDES_KEY, JSON.stringify(overrides));
    } catch {
      // ignore
    }
  }, [overrides]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CODES_KEY, JSON.stringify(localCodes));
    } catch {
      // ignore
    }
  }, [localCodes]);

  const handleSaveFormUrl = useCallback((url: string) => {
    setSavedFormUrl(url);
    try {
      if (url) {
        localStorage.setItem(STORAGE_FORM_URL_KEY, url);
      } else {
        localStorage.removeItem(STORAGE_FORM_URL_KEY);
      }
    } catch {
      // ignore
    }
  }, []);

  const showToast = useCallback((msg: string) => {
    setSyncToast(msg);
    setTimeout(() => {
      setSyncToast((current) => (current === msg ? null : current));
    }, 3200);
  }, []);

  const connectAndLoadSheet = useCallback(
    async (
      urlOrId: string,
      options?: {
        preferredOrderTab?: string;
        preferredCodeTab?: string | null;
        tokenOverride?: string;
        silent?: boolean;
      }
    ) => {
      const token = options?.tokenOverride || getAccessToken();
      if (!token) {
        setHasToken(false);
        if (!options?.silent) {
          setSheetError('Google 授權工作階段已過期，請重新登入 Google 帳號。');
        }
        return;
      }

      const spreadsheetId = extractSpreadsheetId(urlOrId);
      if (!spreadsheetId) {
        setSheetError('試算表網址或 ID 格式不正確，請貼上完整的 Google 試算表連結。');
        return;
      }

      setIsSyncingSheet(true);
      if (!options?.silent) setSheetError(null);

      try {
        const meta = await fetchSpreadsheetMetadata(spreadsheetId, token);
        if (meta.tabs.length === 0) {
          throw new Error('找不到任何工作表分頁');
        }

        const autoOrderTab =
          meta.tabs.find((t) => !t.title.includes('代碼'))?.title || meta.tabs[0].title;
        const orderTab =
          (options?.preferredOrderTab &&
            meta.tabs.find((t) => t.title === options.preferredOrderTab)?.title) ||
          autoOrderTab;

        let codeTab: string | null = null;
        if (options?.preferredCodeTab !== undefined) {
          codeTab =
            options.preferredCodeTab &&
            meta.tabs.some((t) => t.title === options.preferredCodeTab)
              ? options.preferredCodeTab
              : null;
        } else {
          codeTab = meta.tabs.find((t) => t.title.includes('代碼'))?.title || null;
        }

        const loaded = await fetchSheetWorkspaceData(
          spreadsheetId,
          meta.spreadsheetTitle,
          orderTab,
          codeTab,
          meta.tabs,
          token
        );

        setSheetConnection(loaded.connection);
        setSheetOrders(loaded.orders);
        setSheetCodes(loaded.codes);

        const nextPrefs = { sheetInput: urlOrId, orderTab, codeTab };
        setSavedPrefs(nextPrefs);
        localStorage.setItem(STORAGE_SHEET_PREFS_KEY, JSON.stringify(nextPrefs));

        if (!options?.silent) {
          const codeMsg = loaded.codes ? `、代碼庫 ${loaded.codes.length} 組` : '';
          showToast(
            `已從「${meta.spreadsheetTitle}」載入 ${loaded.orders.length} 筆訂單${codeMsg}`
          );
        }
      } catch (err) {
        if (err instanceof InsufficientScopeError) {
          clearAccessToken();
          setHasToken(false);
        }
        setSheetError(err instanceof Error ? err.message : '連線 Google 試算表失敗');
      } finally {
        setIsSyncingSheet(false);
      }
    },
    [showToast]
  );

  // Automatic polling (every 30s) + window focus refresh when Google Sheet is connected
  useEffect(() => {
    if (!sheetConnection || !hasToken || !autoRefreshEnabled) return;

    const runSilentSync = () => {
      if (pendingSync || isWritingSheet || isSyncingSheet) return;
      connectAndLoadSheet(sheetConnection.spreadsheetId, {
        preferredOrderTab: sheetConnection.sheetTitle,
        preferredCodeTab: sheetConnection.codeTabTitle,
        silent: true,
      });
    };

    const timer = window.setInterval(runSilentSync, 30000);
    const onFocus = () => runSilentSync();
    window.addEventListener('focus', onFocus);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [
    sheetConnection,
    hasToken,
    autoRefreshEnabled,
    pendingSync,
    isWritingSheet,
    isSyncingSheet,
    connectAndLoadSheet,
  ]);

  const handleFetchPublicSheet = useCallback(
    async (url: string, options?: { silent?: boolean }) => {
      const trimmed = url.trim();
      if (!trimmed) return;

      setIsFetchingPublicSheet(true);
      if (!options?.silent) setPublicSheetError(null);

      try {
        const res = await fetchPublicSheetCsv(trimmed);
        const parsed = parseCookieOrdersCsv(res.csvText);
        if (parsed.length === 0) {
          throw new Error(
            '已讀取試算表內容，但找不到有效訂單列，請確認該分頁為「表單回應」且第一列包含欄位標題。'
          );
        }

        const nowLabel = new Date().toLocaleTimeString('zh-TW', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        const nextInfo: PublicSheetConnectionInfo = {
          url: trimmed,
          spreadsheetUrl: res.spreadsheetUrl,
          lastSyncedAt: nowLabel,
        };

        setRawCsv(res.csvText);
        try {
          localStorage.setItem(STORAGE_CSV_KEY, res.csvText);
          localStorage.setItem(STORAGE_PUBLIC_SHEET_KEY, JSON.stringify(nextInfo));
        } catch {
          // ignore
        }
        setPublicSheetInfo(nextInfo);
        setPublicSheetError(null);

        if (!options?.silent) {
          showToast(`已從試算表連結更新 ${parsed.length} 筆訂單`);
        }
      } catch (err) {
        if (!options?.silent) {
          setPublicSheetError(
            err instanceof Error ? err.message : '抓取試算表連結失敗'
          );
        }
      } finally {
        setIsFetchingPublicSheet(false);
      }
    },
    [showToast]
  );

  const handleClearPublicSheet = useCallback(() => {
    setPublicSheetInfo(null);
    setPublicSheetError(null);
    try {
      localStorage.removeItem(STORAGE_PUBLIC_SHEET_KEY);
    } catch {
      // ignore
    }
  }, []);

  // Optional 30s auto-refresh + window focus refresh when public sheet link is bound
  useEffect(() => {
    if (sheetConnection || !publicSheetInfo?.url || !autoRefreshEnabled) return;

    const runSilentFetch = () => {
      if (isFetchingPublicSheet) return;
      handleFetchPublicSheet(publicSheetInfo.url, { silent: true });
    };

    const timer = window.setInterval(runSilentFetch, 30000);
    const onFocus = () => runSilentFetch();
    window.addEventListener('focus', onFocus);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [
    sheetConnection,
    publicSheetInfo?.url,
    autoRefreshEnabled,
    isFetchingPublicSheet,
    handleFetchPublicSheet,
  ]);

  const handleGoogleLogin = async () => {
    setIsLoggingIn(true);
    setSheetError(null);
    try {
      const res = await googleSignIn();
      if (res) {
        setUser(res.user);
        setHasToken(true);
        if (savedPrefs.sheetInput) {
          await connectAndLoadSheet(savedPrefs.sheetInput, {
            preferredOrderTab: savedPrefs.orderTab,
            preferredCodeTab: savedPrefs.codeTab,
            tokenOverride: res.accessToken,
          });
        }
      }
    } catch (err) {
      if (err instanceof InsufficientScopeError) {
        clearAccessToken();
        setHasToken(false);
      }
      setSheetError(err instanceof Error ? err.message : 'Google 登入失敗');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setUser(null);
    setHasToken(false);
    setSheetConnection(null);
    setSheetOrders(null);
    setSheetCodes(null);
    setSheetError(null);
  };

  const handleSwitchOrderTab = async (tabTitle: string) => {
    if (!sheetConnection) return;
    await connectAndLoadSheet(sheetConnection.spreadsheetId, {
      preferredOrderTab: tabTitle,
      preferredCodeTab: sheetConnection.codeTabTitle,
    });
  };

  const handleSwitchCodeTab = async (tabTitle: string | null) => {
    if (!sheetConnection) return;
    await connectAndLoadSheet(sheetConnection.spreadsheetId, {
      preferredOrderTab: sheetConnection.sheetTitle,
      preferredCodeTab: tabTitle,
    });
  };

  const handleRefreshFromSheet = async () => {
    if (!sheetConnection) return;
    await connectAndLoadSheet(sheetConnection.spreadsheetId, {
      preferredOrderTab: sheetConnection.sheetTitle,
      preferredCodeTab: sheetConnection.codeTabTitle,
    });
  };

  const handleDisconnectSheet = () => {
    setSheetConnection(null);
    setSheetOrders(null);
    setSheetCodes(null);
    setSheetError(null);
    localStorage.removeItem(STORAGE_SHEET_PREFS_KEY);
    setSavedPrefs({ sheetInput: '' });
  };

  // Active orders dataset
  const localOrders = useMemo<CookieOrder[]>(() => {
    const parsed = parseCookieOrdersCsv(rawCsv);
    return parsed.map((o) => {
      const custom = overrides.customQuantities[o.id];
      const chocolate = custom ? custom.chocolate : o.chocolate;
      const cranberry = custom ? custom.cranberry : o.cranberry;
      const mixed = custom ? custom.mixed : o.mixed;
      const totalPacks = chocolate + cranberry + mixed;
      const customNote = overrides.customNotes[o.id];

      return {
        ...o,
        chocolate,
        cranberry,
        mixed,
        totalPacks,
        needsConfirmation: custom ? false : o.needsConfirmation,
        note:
          customNote !== undefined
            ? customNote
            : custom && o.needsConfirmation
            ? '已手動確認數量'
            : o.note,
        isPickedUp: overrides.pickedUpIds[o.id] ?? o.isPickedUp,
      };
    });
  }, [rawCsv, overrides]);

  const orders = sheetConnection && sheetOrders ? sheetOrders : localOrders;
  const activeCodes =
    sheetConnection && sheetConnection.codeTabTitle && sheetCodes ? sheetCodes : localCodes;

  const buyerSuggestions = useMemo(
    () => Array.from(new Set(orders.map((o) => o.name).filter(Boolean))),
    [orders]
  );

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (filters.date !== 'all' && o.dateKey !== filters.date) return false;
      if (filters.location !== 'all' && o.location !== filters.location) return false;
      if (filters.flavor !== 'all' && o[filters.flavor] <= 0) return false;
      if (filters.status === 'completed' && !o.isPickedUp) return false;
      if (filters.status === 'pending' && o.isPickedUp) return false;
      if (filters.search.trim()) {
        const q = filters.search.trim().toLowerCase();
        const hay = `${o.name} ${o.contact} ${o.note} ${o.location} ${o.dateKey}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, filters]);

  const globalSummary = useMemo(() => {
    return orders.reduce(
      (acc, o) => {
        const price = calculateCookiePrice(o.totalPacks);
        acc.totalOrders += 1;
        if (o.isPickedUp) {
          acc.pickedUp += 1;
          acc.collectedAmount += price;
        }
        acc.chocolate += o.chocolate;
        acc.cranberry += o.cranberry;
        acc.mixed += o.mixed;
        acc.totalPacks += o.totalPacks;
        acc.totalAmount += price;
        if (o.needsConfirmation) acc.unconfirmedCount += 1;
        return acc;
      },
      {
        totalOrders: 0,
        pickedUp: 0,
        chocolate: 0,
        cranberry: 0,
        mixed: 0,
        totalPacks: 0,
        totalAmount: 0,
        collectedAmount: 0,
        unconfirmedCount: 0,
      }
    );
  }, [orders]);

  // Order mutation handlers
  const handleTogglePickupByOrder = (order: CookieOrder) => {
    const nextState = !order.isPickedUp;
    if (sheetConnection) {
      setWriteError(null);
      setPendingSync({
        targetType: 'orders',
        targetSheetTitle: sheetConnection.sheetTitle,
        changes: [
          {
            rowNumber: order.rowNumber,
            orderName: order.name,
            summary: `面交狀態 → ${nextState ? '已面交' : '未面交'}`,
            ensureStatusHeader: true,
            updates: [
              {
                colIndex: sheetConnection.columnMap.idxStatus,
                value: nextState ? '已面交' : '未面交',
              },
            ],
          },
        ],
      });
      return;
    }

    setOverrides((prev) => ({
      ...prev,
      pickedUpIds: {
        ...prev.pickedUpIds,
        [order.id]: nextState,
      },
    }));
  };

  const handleTogglePickupById = (orderId: string) => {
    const target = orders.find((o) => o.id === orderId);
    if (target) handleTogglePickupByOrder(target);
  };

  const handleBatchCompleteOrders = (targetOrders: CookieOrder[]) => {
    if (targetOrders.length === 0) return;

    if (sheetConnection) {
      setWriteError(null);
      setPendingSync({
        targetType: 'orders',
        targetSheetTitle: sheetConnection.sheetTitle,
        changes: targetOrders.map((o) => ({
          rowNumber: o.rowNumber,
          orderName: o.name,
          summary: '面交狀態 → 已面交',
          ensureStatusHeader: true,
          updates: [
            {
              colIndex: sheetConnection.columnMap.idxStatus,
              value: '已面交',
            },
          ],
        })),
      });
      return;
    }

    setOverrides((prev) => {
      const nextPicked = { ...prev.pickedUpIds };
      for (const o of targetOrders) nextPicked[o.id] = true;
      return { ...prev, pickedUpIds: nextPicked };
    });
  };

  const handleUpdateOrderDetails = (
    order: CookieOrder,
    updates: { chocolate: number; cranberry: number; mixed: number; note: string }
  ) => {
    if (sheetConnection) {
      setWriteError(null);
      const colMap = sheetConnection.columnMap;
      const cellUpdates: Array<{ colIndex: number; value: string }> = [
        { colIndex: colMap.idxChoc, value: `${updates.chocolate} 包` },
        { colIndex: colMap.idxCran, value: `${updates.cranberry} 包` },
        { colIndex: colMap.idxMixed, value: `${updates.mixed} 包` },
      ];
      if (colMap.idxRemark >= 0) {
        cellUpdates.push({ colIndex: colMap.idxRemark, value: updates.note });
      }
      setPendingSync({
        targetType: 'orders',
        targetSheetTitle: sheetConnection.sheetTitle,
        changes: [
          {
            rowNumber: order.rowNumber,
            orderName: order.name,
            summary: `巧 ${updates.chocolate} / 蔓 ${updates.cranberry} / 混 ${updates.mixed} 包${
              updates.note ? ` · 備註：${updates.note}` : ''
            }`,
            updates: cellUpdates,
          },
        ],
      });
      return;
    }

    setOverrides((prev) => ({
      ...prev,
      customQuantities: {
        ...prev.customQuantities,
        [order.id]: {
          chocolate: updates.chocolate,
          cranberry: updates.cranberry,
          mixed: updates.mixed,
        },
      },
      customNotes: {
        ...prev.customNotes,
        [order.id]: updates.note,
      },
    }));
  };

  const handleUpdateQuantitiesById = (
    orderId: string,
    qty: { chocolate: number; cranberry: number; mixed: number }
  ) => {
    const target = orders.find((o) => o.id === orderId);
    if (!target) return;
    handleUpdateOrderDetails(target, {
      ...qty,
      note: target.needsConfirmation ? '已確認數量' : target.note,
    });
  };

  // Code Library mutation handler
  const handleUpdateCodeRow = (
    entry: PromoCodeEntry,
    next: { status: string; recipient: string; issuedDate: string; note: string }
  ) => {
    if (sheetConnection && sheetConnection.codeTabTitle && sheetConnection.codeColumnMap) {
      setWriteError(null);
      const cmap = sheetConnection.codeColumnMap;
      setPendingSync({
        targetType: 'codes',
        targetSheetTitle: sheetConnection.codeTabTitle,
        changes: [
          {
            rowNumber: entry.rowNumber,
            orderName: `#${entry.number} ${entry.code}`,
            summary: `${next.status}${next.recipient ? ` · 領取人：${next.recipient}` : ''}${
              next.issuedDate ? ` (${next.issuedDate})` : ''
            }`,
            updates: [
              { colIndex: cmap.idxStatus, value: next.status },
              { colIndex: cmap.idxRecipient, value: next.recipient },
              { colIndex: cmap.idxIssuedDate, value: next.issuedDate },
              { colIndex: cmap.idxNote, value: next.note },
            ],
          },
        ],
      });
      return;
    }

    setLocalCodes((prev) =>
      prev.map((item) =>
        item.id === entry.id
          ? {
              ...item,
              status: next.status,
              recipient: next.recipient,
              issuedDate: next.issuedDate,
              note: next.note,
            }
          : item
      )
    );
    showToast(`已更新代碼 ${entry.code}（${next.status}）`);
  };

  const handleConfirmSheetSync = async () => {
    if (!sheetConnection || !pendingSync) return;
    const token = getAccessToken();
    if (!token) {
      setHasToken(false);
      setWriteError('Google 登入存取權杖已過期，請重新登入後再試。');
      return;
    }

    setIsWritingSheet(true);
    setWriteError(null);
    try {
      const { updatedOrderColumnMap } = await applySheetCellChanges(
        sheetConnection.spreadsheetId,
        pendingSync.targetSheetTitle,
        sheetConnection.columnMap,
        pendingSync.changes,
        token
      );
      const refreshed = await fetchSheetWorkspaceData(
        sheetConnection.spreadsheetId,
        sheetConnection.spreadsheetTitle,
        sheetConnection.sheetTitle,
        sheetConnection.codeTabTitle,
        sheetConnection.availableTabs,
        token
      );
      setSheetConnection({
        ...refreshed.connection,
        columnMap: updatedOrderColumnMap,
      });
      setSheetOrders(refreshed.orders);
      setSheetCodes(refreshed.codes);
      const count = pendingSync.changes.length;
      const tabName = pendingSync.targetSheetTitle;
      setPendingSync(null);
      showToast(`已成功同步更新 ${count} 筆變更至「${tabName}」`);
    } catch (err) {
      if (err instanceof InsufficientScopeError) {
        clearAccessToken();
        setHasToken(false);
      }
      setWriteError(err instanceof Error ? err.message : '寫入試算表失敗');
    } finally {
      setIsWritingSheet(false);
    }
  };

  const handleImportCsv = (csvText: string) => {
    setSheetConnection(null);
    setSheetOrders(null);
    setSheetCodes(null);
    setRawCsv(csvText);
    try {
      localStorage.setItem(STORAGE_CSV_KEY, csvText);
    } catch {
      // ignore
    }
    const count = parseCookieOrdersCsv(csvText).length;
    showToast(`已手動更新 ${count} 筆訂單資料`);
    setFilters({
      date: 'all',
      location: 'all',
      flavor: 'all',
      status: 'all',
      search: '',
    });
  };

  const handleResetDefault = () => {
    setSheetConnection(null);
    setSheetOrders(null);
    setSheetCodes(null);
    setRawCsv(DEFAULT_COOKIE_CSV);
    try {
      localStorage.removeItem(STORAGE_CSV_KEY);
    } catch {
      // ignore
    }
    setOverrides({ pickedUpIds: {}, customQuantities: {}, customNotes: {} });
    setFilters({
      date: 'all',
      location: 'all',
      flavor: 'all',
      status: 'all',
      search: '',
    });
  };

  const handleDownloadStandaloneHtml = () => {
    const html = buildStandaloneHtml(orders, rawCsv);
    triggerFileDownload('餅乾訂單儀表板.html', html, 'text/html;charset=utf-8;');
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-neutral-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="bg-white border-b border-neutral-200 sticky top-0 z-30">
        <div className="max-w-[1320px] mx-auto px-5 h-16 flex items-center justify-between gap-8">
          <a
            href="#overview"
            onClick={() => setActiveView('overview')}
            className="text-lg font-bold tracking-tight text-neutral-900 whitespace-nowrap shrink-0"
          >
            餅乾訂單儀表板
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-neutral-600">
            <button
              type="button"
              onClick={() => setActiveView('overview')}
              className={`hover:text-neutral-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'overview' ? 'text-neutral-900 underline underline-offset-8' : ''
              }`}
            >
              圖表總覽
            </button>
            <button
              type="button"
              onClick={() => setActiveView('workspace')}
              className={`hover:text-neutral-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'workspace' ? 'text-neutral-900 underline underline-offset-8' : ''
              }`}
            >
              工作版
            </button>
            <button
              type="button"
              onClick={() => setActiveView('codes')}
              className={`hover:text-neutral-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'codes' ? 'text-neutral-900 underline underline-offset-8' : ''
              }`}
            >
              專屬代碼庫
            </button>
            <a
              href="#sheet-sync"
              className="hover:text-neutral-900 transition-colors whitespace-nowrap shrink-0"
            >
              試算表連線
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setIsImportOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-neutral-900 rounded-lg hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>手動更新資料</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1320px] mx-auto px-5 py-6 space-y-6">
        {/* Sync confirmation toast */}
        {syncToast && (
          <div
            role="status"
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{syncToast}</span>
          </div>
        )}

        {/* Google Sheets Two-Way Sync Panel */}
        <GoogleSheetPanel
          user={user}
          hasToken={hasToken}
          isLoggingIn={isLoggingIn}
          connection={sheetConnection}
          isSyncing={isSyncingSheet}
          autoRefreshEnabled={autoRefreshEnabled}
          syncError={sheetError}
          savedSheetInput={savedPrefs.sheetInput}
          savedFormUrl={savedFormUrl}
          publicSheetInfo={publicSheetInfo}
          isFetchingPublicSheet={isFetchingPublicSheet}
          publicSheetError={publicSheetError}
          onGoogleLogin={handleGoogleLogin}
          onLogout={handleLogout}
          onConnectSheet={(url) => connectAndLoadSheet(url)}
          onSwitchOrderTab={handleSwitchOrderTab}
          onSwitchCodeTab={handleSwitchCodeTab}
          onToggleAutoRefresh={() => setAutoRefreshEnabled((v) => !v)}
          onRefreshFromSheet={handleRefreshFromSheet}
          onDisconnectSheet={handleDisconnectSheet}
          onSaveFormUrl={handleSaveFormUrl}
          onOpenManualImport={() => setIsImportOpen(true)}
          onFetchPublicSheet={(url) => handleFetchPublicSheet(url)}
          onClearPublicSheet={handleClearPublicSheet}
        />

        {/* Workspace Context Header & View Switcher */}
        <section id="overview" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-neutral-900 text-balance">
                聖誕公益手作餅乾備料與面交總覽
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 mt-1">
                <span>
                  {sheetConnection
                    ? `資料來源：${sheetConnection.spreadsheetTitle}（${sheetConnection.sheetTitle}）`
                    : publicSheetInfo
                    ? `資料來源：已綁定 Google 試算表連結（${publicSheetInfo.lastSyncedAt} 更新）`
                    : '資料來源：本機真實試算表'}
                </span>
                {globalSummary.unconfirmedCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-700 font-medium">
                      有 {globalSummary.unconfirmedCount} 筆「6 包以上」待確認具體數量
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {/* View Mode Switcher */}
              <div className="inline-flex items-center p-1 bg-neutral-200/70 rounded-lg">
                <button
                  type="button"
                  onClick={() => setActiveView('overview')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    activeView === 'overview'
                      ? 'bg-white text-neutral-900 shadow-2xs'
                      : 'text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>圖表與明細</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('workspace')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    activeView === 'workspace'
                      ? 'bg-white text-neutral-900 shadow-2xs'
                      : 'text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  <Kanban className="w-3.5 h-3.5" />
                  <span>工作版</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('codes')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    activeView === 'codes'
                      ? 'bg-white text-neutral-900 shadow-2xs'
                      : 'text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>專屬代碼庫</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleDownloadStandaloneHtml}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-neutral-700 bg-white border border-neutral-200 rounded-lg hover:bg-neutral-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileCode2 className="w-3.5 h-3.5 text-neutral-500" />
                <span>下載單檔 HTML</span>
              </button>
            </div>
          </div>

          {activeView !== 'codes' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch tabular-nums">
              <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-white border border-neutral-200 rounded-xl p-4 sm:p-5 flex flex-col justify-between">
                  <div>
                    <div className="text-xs font-medium text-neutral-500">有效訂單總數</div>
                    <div className="text-3xl font-bold text-neutral-900 font-mono mt-2">
                      {globalSummary.totalOrders} 筆
                    </div>
                  </div>
                  <div className="text-xs text-neutral-500 mt-3 pt-3 border-t border-neutral-100">
                    已面交 {globalSummary.pickedUp} 筆 · 未面交{' '}
                    {globalSummary.totalOrders - globalSummary.pickedUp} 筆
                  </div>
                </div>

                <div className="bg-white border border-neutral-200 rounded-xl p-4 sm:p-5 flex flex-col justify-between">
                  <div>
                    <div className="text-xs font-medium text-neutral-500">總預購包數與應收</div>
                    <div className="text-3xl font-bold text-neutral-900 font-mono mt-2">
                      {globalSummary.totalPacks} 包
                    </div>
                    <div className="text-sm font-semibold text-neutral-800 font-mono mt-1">
                      應收 {formatCurrencyTwd(globalSummary.totalAmount)}
                    </div>
                  </div>
                  <div className="text-xs text-neutral-500 mt-3 pt-3 border-t border-neutral-100">
                    已收 {formatCurrencyTwd(globalSummary.collectedAmount)} · 剩{' '}
                    {Math.max(0, 60 - globalSummary.totalPacks)} 包可訂
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7">
                <FlavorInventoryBarChart
                  orders={orders}
                  selectedFlavor={filters.flavor}
                  onSelectFlavor={(flavor) => setFilters((prev) => ({ ...prev, flavor }))}
                  limitPerFlavor={20}
                />
              </div>
            </div>
          )}
        </section>

        {activeView === 'codes' ? (
          <CodeLibraryBoard
            codes={activeCodes}
            buyerSuggestions={buyerSuggestions}
            isCodeSheetConnected={Boolean(sheetConnection?.codeTabTitle)}
            codeTabTitle={sheetConnection?.codeTabTitle || null}
            onUpdateCodeRow={handleUpdateCodeRow}
          />
        ) : activeView === 'workspace' ? (
          <WorkspaceBoard
            allOrders={orders}
            filteredOrders={filteredOrders}
            filters={filters}
            isSheetConnected={Boolean(sheetConnection)}
            onChangeFilters={setFilters}
            onTogglePickup={handleTogglePickupByOrder}
            onBatchCompleteOrders={handleBatchCompleteOrders}
            onUpdateOrderDetails={handleUpdateOrderDetails}
          />
        ) : (
          <>
            {/* Charts Row: Daily Stacked Bar + Flavor Donut */}
            <section
              id="prep-charts"
              className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch"
            >
              <div className="lg:col-span-7">
                <DailyPrepBarChart
                  orders={orders}
                  selectedDate={filters.date}
                  onSelectDate={(dateKey) => setFilters((prev) => ({ ...prev, date: dateKey }))}
                />
              </div>
              <div className="lg:col-span-5">
                <FlavorDonutChart
                  orders={orders}
                  selectedFlavor={filters.flavor}
                  onSelectFlavor={(flavor) => setFilters((prev) => ({ ...prev, flavor }))}
                />
              </div>
            </section>

            {/* Heatmap */}
            <section id="heatmap">
              <SlotHeatmap
                orders={orders}
                selectedDate={filters.date}
                onSelectDate={(dateKey) => setFilters((prev) => ({ ...prev, date: dateKey }))}
              />
            </section>

            {/* Filterable Order List & Subtotals */}
            <section id="orders">
              <OrderListSection
                allOrders={orders}
                filteredOrders={filteredOrders}
                filters={filters}
                onChangeFilters={setFilters}
                onTogglePickup={handleTogglePickupById}
                onUpdateQuantities={handleUpdateQuantitiesById}
              />
            </section>
          </>
        )}
      </main>

      <ImportCsvModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onImportCsv={handleImportCsv}
        onResetDefault={handleResetDefault}
      />

      <ConfirmSheetSyncModal
        isOpen={Boolean(pendingSync && pendingSync.changes.length > 0)}
        connection={sheetConnection}
        targetSheetTitle={pendingSync?.targetSheetTitle}
        changes={pendingSync?.changes || []}
        isSubmitting={isWritingSheet}
        error={writeError}
        onCancel={() => {
          setPendingSync(null);
          setWriteError(null);
        }}
        onConfirm={handleConfirmSheetSync}
      />
    </div>
  );
}
