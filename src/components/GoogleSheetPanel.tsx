import React, { useState } from 'react';
import {
  FileSpreadsheet,
  RefreshCw,
  LogOut,
  Link2,
  Unlink,
  Loader2,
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
  onGoogleLogin: () => void;
  onLogout: () => void;
  onConnectSheet: (urlOrId: string) => void;
  onSwitchOrderTab: (tabTitle: string) => void;
  onSwitchCodeTab: (tabTitle: string | null) => void;
  onToggleAutoRefresh: () => void;
  onRefreshFromSheet: () => void;
  onDisconnectSheet: () => void;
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
  onGoogleLogin,
  onLogout,
  onConnectSheet,
  onSwitchOrderTab,
  onSwitchCodeTab,
  onToggleAutoRefresh,
  onRefreshFromSheet,
  onDisconnectSheet,
}) => {
  const [sheetInput, setSheetInput] = useState(savedSheetInput);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sheetInput.trim()) return;
    onConnectSheet(sheetInput.trim());
  };

  return (
    <section
      id="sheet-sync"
      className="bg-white border border-neutral-200 rounded-xl p-4 sm:px-5 sm:py-4"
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
                  已連線：{connection.spreadsheetTitle}
                </span>
              ) : hasToken ? (
                <span className="text-xs font-medium text-neutral-600">
                  已登入 Google，請貼入試算表網址連線
                </span>
              ) : (
                <span className="text-xs font-normal text-neutral-500">
                  目前使用本機資料（登入即可同步實際 Google 試算表）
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

      {syncError && (
        <div className="mt-3 px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex flex-wrap items-center justify-between gap-3">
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
