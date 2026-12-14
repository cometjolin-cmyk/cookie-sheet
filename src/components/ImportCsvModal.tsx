import React, { useState } from 'react';
import { Upload, X, RotateCcw } from 'lucide-react';
import { parseCookieOrdersCsv } from '../utils/csvParser';

interface ImportCsvModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportCsv: (csvText: string) => void;
  onResetDefault: () => void;
}

export const ImportCsvModal: React.FC<ImportCsvModalProps> = ({
  isOpen,
  onClose,
  onImportCsv,
  onResetDefault,
}) => {
  const [csvText, setCsvText] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result || ''));
      setError(null);
    };
    reader.readAsText(file, 'utf-8');
  };

  const previewCount = csvText.trim() ? parseCookieOrdersCsv(csvText).length : 0;

  const handleApply = () => {
    if (!csvText.trim()) {
      setError('請先選擇 CSV 檔案或貼上試算表內容');
      return;
    }
    const parsed = parseCookieOrdersCsv(csvText);
    if (parsed.length === 0) {
      setError('無法解析到有效訂單列，請確認是否為 Google 表單匯出的 CSV 格式');
      return;
    }
    onImportCsv(csvText);
    setCsvText('');
    setError(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="bg-white border border-neutral-200 rounded-xl w-full max-w-xl p-6 shadow-lg">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h2 id="import-modal-title" className="text-base font-semibold text-neutral-900">
              匯入 Google 表單 CSV
            </h2>
            <p className="text-xs text-neutral-500 mt-1">
              支援含換行表頭、空白列與「6 包以上」文字備註的 Google 試算表匯出檔
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉視窗"
            className="p-1.5 text-neutral-400 hover:text-neutral-700 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <label className="flex items-center justify-center gap-2 w-full py-4 px-4 mb-3 border border-dashed border-neutral-300 rounded-lg bg-neutral-50 hover:bg-neutral-100 cursor-pointer text-xs font-medium text-neutral-700 transition-colors">
          <Upload className="w-4 h-4 text-neutral-500" />
          <span>選擇本機 .csv 檔案</span>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>

        <textarea
          value={csvText}
          onChange={(e) => {
            setCsvText(e.target.value);
            setError(null);
          }}
          rows={8}
          placeholder="或直接在此貼上從 Google 試算表下載的 CSV 內容..."
          className="w-full p-3 text-xs font-mono bg-white border border-neutral-200 rounded-lg text-neutral-800 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900"
        />

        <div className="mt-2 min-h-[20px] flex items-center justify-between text-xs">
          {error ? (
            <span className="text-rose-600 font-medium">{error}</span>
          ) : csvText.trim() ? (
            <span className="text-neutral-600 font-mono">
              偵測到 {previewCount} 筆有效訂單
            </span>
          ) : (
            <span className="text-neutral-400">資料只會儲存在您的瀏覽器本機中</span>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 mt-5 pt-4 border-t border-neutral-100">
          <button
            type="button"
            onClick={() => {
              onResetDefault();
              onClose();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-neutral-600 hover:text-neutral-900 rounded-lg hover:bg-neutral-100 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>恢復預設真實試算表</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-neutral-700 border border-neutral-200 rounded-lg hover:bg-neutral-50 cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="px-4 py-2 text-xs font-semibold text-white bg-neutral-900 rounded-lg hover:bg-neutral-800 cursor-pointer"
            >
              套用並更新圖表
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
