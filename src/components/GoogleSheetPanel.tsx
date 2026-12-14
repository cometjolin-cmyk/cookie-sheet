import React, { useEffect, useState } from 'react';
import {
  ClipboardList,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  Loader2,
  LogOut,
  Pencil,
  RefreshCw,
  Unlink,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { SheetConnectionInfo } from '../types/order';
import { GoogleSignInButton } from './GoogleSignInButton';

interface GoogleSheetPanelProps {
  user: User | null;
  hasToken: boolean;
  isLoggingIn: boolean;
  connection: SheetConnectionInfo | null;
  isSyncing: boolean;
  autoRefreshEnabled: boolean;
  syncError: string | null;
  savedSheetInput: string;
  savedFormUrl: string;
  onGoogleLogin: () => void;
  onLogout: () => void;
  onConnectSheet: (urlOrId: string) => void;
  onSwitchOrderTab: (tabTitle: string) => void;
  onSwitchCodeTab: (tabTitle: string | null) => void;
  onToggleAutoRefresh: () => void;
  onRefreshFromSheet: () => void;
  onDisconnectSheet: () => void;
  onSaveFormUrl: (url: string) => void;
}

function getSafeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export const GoogleSheetPanel: React.FC<GoogleSheetPanelProps> = ({
  user,
  hasToken,
  isLoggingIn,
  connection,
  isSyncing,
  autoRefreshEnabled,
  syncError,
  savedSheetInput,
  savedFormUrl,
  onGoogleLogin,
  onLogout,
  onConnectSheet,
  onSwitchOrderTab,
  onSwitchCodeTab,
  onToggleAutoRefresh,
  onRefreshFromSheet,
  onDisconnectSheet,
  onSaveFormUrl,
}) => {
  const [sheetInput, setSheetInput] = useState(savedSheetInput);
  const [formInput, setFormInput] = useState(savedFormUrl);
  const [isEditingFormUrl, setIsEditingFormUrl] = useState(!savedFormUrl);
  const [formUrlError, setFormUrlError] = useState<string | null>(null);

  useEffect(() => {
    setFormInput(savedFormUrl);
    if (savedFormUrl) setIsEditingFormUrl(false);
  }, [savedFormUrl]);

  const safeFormUrl = getSafeExternalUrl(savedFormUrl);

  const activeOrderTabMeta = connection?.availableTabs.find(
    (t) => t.title === connection.sheetTitle
  );
  const sheetDirectUrl = connection
    ? `https://docs.google.com/spreadsheets/d/${encodeURIComponent(
        connection.spreadsheetId
      )}/edit${activeOrderTabMeta ? `#gid=${activeOrderTabMeta.sheetId}` : ''}`
    : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sheetInput.trim()) return;
    onConnectSheet(sheetInput.trim());
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = formInput.trim();
    if (!trimmed) {
      setFormUrlError(null);
      onSaveFormUrl('');
      setIsEditingFormUrl(true);
      return;
    }
    const valid = getSafeExternalUrl(trimmed);
    if (!valid) {
      setFormUrlError('請輸入以 https:// 或 http:// 開頭的完整表單網址');
      return;
    }
    setFormUrlError(null);
    onSaveFormUrl(valid);
    setIsEditingFormUrl(false);
  };

  return (
    <section
      id="sheet-sync"
      className="bg-white border border-neutral-200 rounded-xl p-4 sm:px-5 sm:py-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        {/* Left: Status & Title */}
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
              connection && hasToken
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-neutral-50 border-neutral-200 text-neutral-600'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-neutral-900">
              <span>Google Sheets 雙向同步</span>
              <span aria-hidden="true" className="text-neutral-300">·</span>
              {connection && hasToken ? (
                <span className="text-xs font-medium text-emerald-700">
                  已連線：{connection.spreadsheetTitle}（每 30 秒自動更新）
                </span>
              ) : hasToken ? (
                <span className="text-xs font-medium text-neutral-600">
                  已登入 Google，請於右側貼入試算表網址即可開啟自動更新
                </span>
              ) : savedSheetInput ? (
                <span className="text-xs font-medium text-amber-700">
                  已記住試算表連結，登入 Google 帳號後立即恢復每 30 秒自動更新
                </span>
              ) : (
                <span className="text-xs font-normal text-neutral-500">
                  目前為離線資料（連線 Google 試算表後即可每 30 秒自動抓取新表單回覆）
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 mt-0.5">
              {user && <span>{user.email}</span>}
              {connection && (
                <>
                  {user && <span aria-hidden="true">·</span>}
                  <span>訂單分頁：{connection.sheetTitle}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    代碼分頁：{connection.codeTabTitle || '未指定（本機）'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    上次更新 {connection.lastSyncedAt}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right: Auth or Sheet Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!hasToken ? (
            <GoogleSignInButton
              onClick={onGoogleLogin}
              disabled={isLoggingIn}
              label={isLoggingIn ? '登入中...' : '使用 Google 帳號登入'}
            />
          ) : (
            <>
              {connection ? (
                <>
                  {connection.availableTabs.length > 1 && (
                    <>
                      <select
                        aria-label="選擇訂單工作表分頁"
                        title="訂單工作表分頁"
                        value={connection.sheetTitle}
                        onChange={(e) => onSwitchOrderTab(e.target.value)}
                        disabled={isSyncing}
                        className="h-9 px-2.5 text-xs font-medium bg-white border border-neutral-200 rounded-lg text-neutral-800 cursor-pointer"
                      >
                        {connection.availableTabs.map((tab) => (
                          <option key={`ord_${tab.sheetId}`} value={tab.title}>
                            訂單：{tab.title}
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label="選擇專屬代碼庫分頁"
                        title="專屬代碼庫分頁"
                        value={connection.codeTabTitle || ''}
                        onChange={(e) =>
                          onSwitchCodeTab(e.target.value ? e.target.value : null)
                        }
                        disabled={isSyncing}
                        className="h-9 px-2.5 text-xs font-medium bg-white border border-neutral-200 rounded-lg text-neutral-800 cursor-pointer"
                      >
                        <option value="">代碼庫：本機預設</option>
                        {connection.availableTabs.map((tab) => (
                          <option key={`code_${tab.sheetId}`} value={tab.title}>
                            代碼庫：{tab.title}
                          </option>
                        ))}
                      </select>
                    </>
                  )}

                  {sheetDirectUrl && (
                    <a
                      href={sheetDirectUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-neutral-800 bg-white border border-neutral-200 rounded-lg hover:bg-neutral-50 whitespace-nowrap shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-neutral-500" />
                      <span>開啟試算表</span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={onToggleAutoRefresh}
                    className={`h-9 px-3 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      autoRefreshEnabled
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-white border-neutral-200 text-neutral-600 hover:bg-neutral-50'
                    }`}
                  >
                    {autoRefreshEnabled ? '自動更新：開（30秒）' : '自動更新：關'}
                  </button>

                  <button
                    type="button"
                    onClick={onRefreshFromSheet}
                    disabled={isSyncing}
                    className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-neutral-800 bg-white border border-neutral-200 rounded-lg hover:bg-neutral-50 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {isSyncing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5 text-neutral-500" />
                    )}
                    <span>立即更新</span>
                  </button>

                  <button
                    type="button"
                    onClick={onDisconnectSheet}
                    disabled={isSyncing}
                    className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Unlink className="w-3.5 h-3.5" />
                    <span>中斷</span>
                  </button>
                </>
              ) : (
                <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={sheetInput}
                    onChange={(e) => setSheetInput(e.target.value)}
                    placeholder="貼上 Google 試算表網址或 ID..."
                    className="h-9 w-64 sm:w-80 px-3 text-xs bg-white border border-neutral-200 rounded-lg text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900"
                  />
                  <button
                    type="submit"
                    disabled={isSyncing || !sheetInput.trim()}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-white bg-neutral-900 rounded-lg hover:bg-neutral-800 disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {isSyncing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Link2 className="w-3.5 h-3.5" />
                    )}
                    <span>連線試算表</span>
                  </button>
                </form>
              )}

              <button
                type="button"
                onClick={onLogout}
                title="登出 Google 帳號"
                className="inline-flex items-center gap-1 h-9 px-2.5 text-xs font-medium text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>登出</span>
              </button>
            </>
          )}
        </div>
      </div>

      {!connection && (
        <div className="px-3.5 py-2.5 rounded-lg bg-neutral-50 border border-neutral-200/80 text-xs text-neutral-600 flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span className="font-semibold text-neutral-800">開啟自動更新 3 步驟：</span>
          <span>1. Google 表單「回覆」→ 點「連結至試算表」並複製試算表網址</span>
          <span>2. 點右上角登入 Google（勾選試算表存取權限）</span>
          <span>3. 貼上試算表網址連線，之後每 30 秒自動抓取新回覆並雙向寫回</span>
        </div>
      )}

      {/* Quick Form Confirmation Link Bar */}
      <div className="pt-3 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-600">
          <ClipboardList className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
          <span className="font-medium text-neutral-800">Google 表單確認捷徑</span>
          <span className="text-neutral-400">·</span>
          <a
            href="https://docs.google.com/forms/u/0/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-neutral-700 hover:text-neutral-900 underline underline-offset-2"
          >
            <span>前往 Google 表單總覽</span>
            <ExternalLink className="w-3 h-3" />
          </a>
          <span className="text-neutral-400">·</span>
          <a
            href="https://docs.google.com/spreadsheets/u/0/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-neutral-700 hover:text-neutral-900 underline underline-offset-2"
          >
            <span>前往 Google 試算表總覽</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        {safeFormUrl && !isEditingFormUrl ? (
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={safeFormUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-neutral-900 rounded-lg hover:bg-neutral-800 whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>開啟 Google 表單確認</span>
            </a>
            <button
              type="button"
              onClick={() => {
                setFormInput(savedFormUrl);
                setIsEditingFormUrl(true);
              }}
              className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Pencil className="w-3 h-3" />
              <span>修改連結</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleSaveForm} className="flex flex-wrap items-center gap-2">
            <input
              type="url"
              value={formInput}
              onChange={(e) => {
                setFormInput(e.target.value);
                if (formUrlError) setFormUrlError(null);
              }}
              placeholder="貼上此表單網址固定於此 (https://docs.google.com/forms/...)"
              className="h-8 w-64 sm:w-80 px-2.5 text-xs bg-white border border-neutral-200 rounded-lg text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900"
            />
            <button
              type="submit"
              className="h-8 px-3 text-xs font-medium text-neutral-800 bg-neutral-100 hover:bg-neutral-200 rounded-lg cursor-pointer whitespace-nowrap"
            >
              儲存捷徑
            </button>
            {safeFormUrl && (
              <button
                type="button"
                onClick={() => {
                  setFormInput(savedFormUrl);
                  setFormUrlError(null);
                  setIsEditingFormUrl(false);
                }}
                className="h-8 px-2 text-xs text-neutral-500 hover:text-neutral-800 cursor-pointer"
              >
                取消
              </button>
            )}
          </form>
        )}
      </div>

      {formUrlError && (
        <div className="text-xs text-rose-700">{formUrlError}</div>
      )}

      {syncError && (
        <div className="px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex flex-wrap items-center justify-between gap-3">
          <span>{syncError}</span>
          <button
            type="button"
            onClick={onGoogleLogin}
            disabled={isLoggingIn}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-md cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {isLoggingIn ? '授權中...' : '重新授權試算表權限'}
          </button>
        </div>
      )}
    </section>
  );
};
