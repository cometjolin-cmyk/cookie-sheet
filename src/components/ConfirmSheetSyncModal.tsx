import React from 'react';
import { FileSpreadsheet, X, Loader2 } from 'lucide-react';
import { SheetCellChange, SheetConnectionInfo } from '../types/order';

interface ConfirmSheetSyncModalProps {
  isOpen: boolean;
  connection: SheetConnectionInfo | null;
  targetSheetTitle?: string;
  changes: SheetCellChange[];
  isSubmitting: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConfirmSheetSyncModal: React.FC<ConfirmSheetSyncModalProps> = ({
  isOpen,
  connection,
  targetSheetTitle,
  changes,
  isSubmitting,
  error,
  onCancel,
  onConfirm,
}) => {
  if (!isOpen || !connection) return null;

  const needsNewStatusCol =
    changes.some((c) => c.ensureStatusHeader) && connection.columnMap.idxStatus < 0;
  const displayTab = targetSheetTitle || connection.sheetTitle;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-sync-title"
    >
      <div className="bg-white border border-neutral-200 rounded-xl w-full max-w-lg p-6 shadow-lg">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            </div>
            <div>
              <h2 id="confirm-sync-title" className="text-base font-semibold text-neutral-900">
                確認同步更新 Google 試算表
              </h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                {connection.spreadsheetTitle} · {displayTab}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            aria-label="關閉視窗"
            className="p-1.5 text-neutral-400 hover:text-neutral-700 rounded-lg cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="text-xs text-neutral-700 mb-3">
          即將把以下 <strong className="font-mono">{changes.length}</strong> 筆更動寫入實際的 Google 試算表：
        </div>

        <div className="max-h-56 overflow-y-auto border border-neutral-200 rounded-lg divide-y divide-neutral-100 bg-neutral-50/60">
          {needsNewStatusCol && (
            <div className="px-3.5 py-2.5 text-xs text-neutral-700 bg-amber-50/70">
              偵測到試算表尚未建立「面交狀態」欄位，將自動於標題列新增「面交狀態」欄。
            </div>
          )}
          {changes.map((c, idx) => (
            <div
              key={`${c.rowNumber}_${idx}`}
              className="px-3.5 py-2.5 text-xs flex items-start justify-between gap-3 tabular-nums"
            >
              <div>
                <span className="font-mono text-neutral-500 mr-2">第 {c.rowNumber} 列</span>
                <span className="font-semibold text-neutral-900">{c.orderName}</span>
              </div>
              <div className="text-neutral-700 text-right">{c.summary}</div>
            </div>
          ))}
        </div>

        {error && (
          <div className="mt-3 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 mt-5 pt-4 border-t border-neutral-100">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="px-4 py-2 text-xs font-medium text-neutral-700 border border-neutral-200 rounded-lg hover:bg-neutral-50 cursor-pointer disabled:opacity-40"
          >
            取消
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-neutral-900 rounded-lg hover:bg-neutral-800 cursor-pointer disabled:opacity-50"
          >
            {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{isSubmitting ? '寫入中...' : '確認寫入 Google Sheet'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
