import React, { useRef, useState } from 'react';
import { ClipboardPaste, RotateCcw, Upload, X } from 'lucide-react';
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
  const textareaRef = useRef<HTMLTextAreaElement>(null);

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

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setError('剪貼簿目前沒有文字，請先在試算表按 Ctrl+A 全選並 Ctrl+C 複製');
        return;
      }
      setCsvText(text);
      setError(null);
    } catch {
      textareaRef.current?.focus();
      setError('瀏覽器未允許自動讀取剪貼簿，請直接在下方框內按 Ctrl+V（或 Cmd+V）貼上');
    }
  };

  const previewCount = csvText.trim() ? parseCookieOrdersCsv(csvText).length : 0;

  const handleApply = () => {
    if (!csvText.trim()) {
      setError('請先選擇 CSV 檔案或貼上試算表內容');
      return;
    }
    const parsed = parseCookieOrdersCsv(csvText);
    if (parsed.length === 0) {
      setError('無法解析到有效訂單列，請確認第一列有包含表單欄位標題');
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
              手動更新訂單資料（匯入 CSV 或貼上試算表）
            </h2>
            <p className="text-xs text-neutral-500 mt-1">
              可上傳 .csv 檔，或直接在 Google 試算表全選複製（Ctrl+A → Ctrl+C）後貼上；系統會保留你已勾選的「已面交」狀態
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-3">
          <button
            type="button"
            onClick={handlePasteFromClipboard}
            className="flex items-center justify-center gap-2 py-3.5 px-4 border border-neutral-300 rounded-lg bg-white hover:bg-neutral-50 cursor-pointer text-xs font-semibold text-neutral-800 transition-colors"
          >
            <ClipboardPaste className="w-4 h-4 text-neutral-600" />
            <span>一鍵貼上剛複製的試算表</span>
          </button>

          <label className="flex items-center justify-center gap-2 py-3.5 px-4 border border-dashed border-neutral-300 rounded-lg bg-neutral-50 hover:bg-neutral-100 cursor-pointer text-xs font-medium text-neutral-700 transition-colors">
            <Upload className="w-4 h-4 text-neutral-500" />
            <span>選擇本機 .csv 檔案</span>
            <input
              type="file"
              accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>
        </div>

        <textarea
          ref={textareaRef}
          value={csvText}
          onChange={(e) => {
            setCsvText(e.target.value);
            setError(null);
          }}
          rows={8}
          placeholder="或直接點這裡按 Ctrl+V / Cmd+V 貼上 Google 試算表全部內容或 CSV 文字..."
          className="w-full p-3 text-xs font-mono bg-white border border-neutral-200 rounded-lg text-neutral-800 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900"
        />

        <div className="mt-2 min-h-[20px] flex items-center justify-between text-xs">
          {error ? (
            <span className="text-rose-600 font-medium">{error}</span>
          ) : csvText.trim() ? (
            <span className="text-emerald-700 font-mono font-medium">
              已偵測到 {previewCount} 筆有效訂單，按右下角「套用並更新圖表」即可完成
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
            <span>恢復預設資料</span>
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
