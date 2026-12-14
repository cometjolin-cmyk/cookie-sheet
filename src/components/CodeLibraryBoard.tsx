import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Edit3,
  Lock,
  RotateCcw,
  Search,
  Send,
  Sparkles,
} from 'lucide-react';
import { PromoCodeEntry } from '../types/codeLibrary';
import { triggerFileDownload } from '../utils/exportHelpers';

interface CodeLibraryBoardProps {
  codes: PromoCodeEntry[];
  buyerSuggestions: string[];
  isCodeSheetConnected: boolean;
  codeTabTitle: string | null;
  onUpdateCodeRow: (
    entry: PromoCodeEntry,
    next: {
      status: string;
      recipient: string;
      issuedDate: string;
      note: string;
    }
  ) => void;
}

type CodeFilterStatus = 'all' | 'available' | 'issued' | 'test';

function getTodayFormatted(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}/${m}/${day}`;
}

export const CodeLibraryBoard: React.FC<CodeLibraryBoardProps> = ({
  codes,
  buyerSuggestions,
  isCodeSheetConnected,
  codeTabTitle,
  onUpdateCodeRow,
}) => {
  const [statusFilter, setStatusFilter] = useState<CodeFilterStatus>('all');
  const [search, setSearch] = useState('');
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);

  // Quick-issue bar state
  const [quickRecipient, setQuickRecipient] = useState('');
  const [quickDate, setQuickDate] = useState(getTodayFormatted);
  const [quickNote, setQuickNote] = useState('');

  // Inline row editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<{
    status: string;
    recipient: string;
    issuedDate: string;
    note: string;
  }>({ status: '未發放', recipient: '', issuedDate: '', note: '' });

  const stats = useMemo(() => {
    let available = 0;
    let issued = 0;
    let test = 0;
    for (const c of codes) {
      if (c.status.includes('測試')) test += 1;
      else if (c.status === '已發放') issued += 1;
      else available += 1;
    }
    return { total: codes.length, available, issued, test };
  }, [codes]);

  const nextAvailableCode = useMemo(
    () => codes.find((c) => c.status === '未發放') || null,
    [codes]
  );

  const filteredCodes = useMemo(() => {
    return codes.filter((c) => {
      if (statusFilter === 'available' && c.status !== '未發放') return false;
      if (statusFilter === 'issued' && c.status !== '已發放') return false;
      if (statusFilter === 'test' && !c.status.includes('測試')) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${c.number} ${c.code} ${c.status} ${c.recipient} ${c.issuedDate} ${c.note}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [codes, statusFilter, search]);

  const copyCode = async (entry: PromoCodeEntry) => {
    try {
      await navigator.clipboard.writeText(entry.code);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = entry.code;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedCodeId(entry.id);
    setTimeout(() => {
      setCopiedCodeId((cur) => (cur === entry.id ? null : cur));
    }, 1600);
  };

  const handleQuickIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nextAvailableCode || !quickRecipient.trim()) return;
    await copyCode(nextAvailableCode);
    onUpdateCodeRow(nextAvailableCode, {
      status: '已發放',
      recipient: quickRecipient.trim(),
      issuedDate: quickDate.trim() || getTodayFormatted(),
      note: quickNote.trim(),
    });
    setQuickRecipient('');
    setQuickNote('');
  };

  const startRowAction = (entry: PromoCodeEntry, presetIssue = false) => {
    setEditingId(entry.id);
    setDraft({
      status: presetIssue ? '已發放' : entry.status,
      recipient: entry.recipient,
      issuedDate: entry.issuedDate || (presetIssue ? getTodayFormatted() : ''),
      note: entry.note,
    });
  };

  const commitRowEdit = (entry: PromoCodeEntry) => {
    onUpdateCodeRow(entry, {
      status: draft.status,
      recipient: draft.recipient.trim(),
      issuedDate: draft.issuedDate.trim(),
      note: draft.note.trim(),
    });
    setEditingId(null);
  };

  const handleRevoke = (entry: PromoCodeEntry) => {
    onUpdateCodeRow(entry, {
      status: '未發放',
      recipient: '',
      issuedDate: '',
      note: entry.note,
    });
  };

  const handleExportCsv = () => {
    const header = ['編號', '代碼', '狀態', '領取人', '發放日期', '備註'];
    const lines = [
      header.join(','),
      ...filteredCodes.map((c) =>
        [c.number, c.code, c.status, c.recipient, c.issuedDate, c.note]
          .map((v) => `"${String(v || '').replace(/"/g, '""')}"`)
          .join(',')
      ),
    ];
    triggerFileDownload(
      '專屬代碼庫_發放紀錄.csv',
      '\uFEFF' + lines.join('\r\n'),
      'text/csv;charset=utf-8;'
    );
  };

  return (
    <div className="space-y-4">
      <datalist id="cookie-buyers-list">
        {buyerSuggestions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <div className="text-xs font-medium text-neutral-500">代碼庫總數</div>
          <div className="text-2xl font-bold text-neutral-900 font-mono mt-1.5">
            {stats.total} 組
          </div>
          <div className="text-xs text-neutral-500 mt-1">
            {isCodeSheetConnected && codeTabTitle
              ? `已連線分頁：${codeTabTitle}`
              : '目前使用本機專屬代碼清單'}
          </div>
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <div className="text-xs font-medium text-neutral-500">尚未發放</div>
          <div className="text-2xl font-bold text-emerald-700 font-mono mt-1.5">
            {stats.available} 組
          </div>
          <div className="text-xs text-neutral-500 mt-1">
            {nextAvailableCode ? `下一組：#${nextAvailableCode.number} ${nextAvailableCode.code}` : '已全數發放完畢'}
          </div>
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <div className="text-xs font-medium text-neutral-500">已發放數量</div>
          <div className="text-2xl font-bold text-neutral-900 font-mono mt-1.5">
            {stats.issued} 組
          </div>
          <div className="text-xs text-neutral-500 mt-1">
            已登記領取人 {codes.filter((c) => c.status === '已發放' && c.recipient).length} 筆
          </div>
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <div className="text-xs font-medium text-neutral-500">測試保留（勿發放）</div>
          <div className="text-2xl font-bold text-amber-700 font-mono mt-1.5">
            {stats.test} 組
          </div>
          <div className="text-xs text-neutral-500 mt-1">
            自動排除於快速發放順序外
          </div>
        </div>
      </div>

      {/* Quick Issue Bar */}
      <section className="bg-white border border-neutral-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="text-base font-semibold text-neutral-900 inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#9F1239]" />
              <span>快速發放下一組未用代碼</span>
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              自動取用最前面尚未發放的代碼，填寫領取人後一鍵複製代碼並登記發放
              {isCodeSheetConnected ? '（確認後同步寫回 Google 試算表）' : ''}
            </p>
          </div>

          {nextAvailableCode && (
            <div className="font-mono text-sm font-bold text-neutral-900 bg-neutral-100 px-3 py-1.5 rounded-lg border border-neutral-200 tabular-nums">
              #{nextAvailableCode.number} · {nextAvailableCode.code}
            </div>
          )}
        </div>

        {nextAvailableCode ? (
          <form onSubmit={handleQuickIssue} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-4">
                <input
                  type="text"
                  list="cookie-buyers-list"
                  value={quickRecipient}
                  onChange={(e) => setQuickRecipient(e.target.value)}
                  placeholder="輸入或選擇領取人姓名..."
                  required
                  className="w-full h-9 px-3 text-xs bg-white border border-neutral-200 rounded-lg text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900"
                />
              </div>
              <div className="sm:col-span-3">
                <input
                  type="text"
                  value={quickDate}
                  onChange={(e) => setQuickDate(e.target.value)}
                  placeholder="發放日期（例 2026/12/14）"
                  className="w-full h-9 px-3 text-xs font-mono bg-white border border-neutral-200 rounded-lg text-neutral-900 focus:outline-none focus:border-neutral-900"
                />
              </div>
              <div className="sm:col-span-3">
                <input
                  type="text"
                  value={quickNote}
                  onChange={(e) => setQuickNote(e.target.value)}
                  placeholder="備註（選填）"
                  className="w-full h-9 px-3 text-xs bg-white border border-neutral-200 rounded-lg text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={!quickRecipient.trim()}
                  className="w-full h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-neutral-900 rounded-lg hover:bg-neutral-800 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>發放並複製</span>
                </button>
              </div>
            </div>

            {buyerSuggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-neutral-500 mr-1">快速帶入買家：</span>
                {buyerSuggestions.slice(0, 10).map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setQuickRecipient(name)}
                    className={`px-2.5 py-1 rounded-md border text-xs transition-colors cursor-pointer ${
                      quickRecipient === name
                        ? 'bg-neutral-900 text-white border-neutral-900'
                        : 'bg-neutral-50 text-neutral-700 border-neutral-200 hover:bg-neutral-100'
                    }`}
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}
          </form>
        ) : (
          <div className="text-xs text-neutral-500 py-2">
            目前所有代碼皆已發放或標記為測試保留。
          </div>
        )}
      </section>

      {/* Code Table Section */}
      <section className="bg-white border border-neutral-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-neutral-200">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center p-1 bg-neutral-100 rounded-lg">
              {(
                [
                  { k: 'all', label: `全部 (${stats.total})` },
                  { k: 'available', label: `未發放 (${stats.available})` },
                  { k: 'issued', label: `已發放 (${stats.issued})` },
                  { k: 'test', label: `測試用 (${stats.test})` },
                ] as Array<{ k: CodeFilterStatus; label: string }>
              ).map((tab) => (
                <button
                  key={tab.k}
                  type="button"
                  onClick={() => setStatusFilter(tab.k)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    statusFilter === tab.k
                      ? 'bg-white text-neutral-900 shadow-2xs'
                      : 'text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative min-w-[210px]">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜尋編號、代碼、領取人..."
                className="w-full h-9 pl-8 pr-3 text-xs bg-white border border-neutral-200 rounded-lg text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900"
              />
            </div>

            {(statusFilter !== 'all' || search.trim() !== '') && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all');
                  setSearch('');
                }}
                className="inline-flex items-center gap-1 h-9 px-2.5 text-xs text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>重設</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-neutral-200 bg-white text-neutral-800 hover:bg-neutral-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-neutral-500" />
            <span>匯出代碼清單 CSV</span>
          </button>
        </div>

        <div className="overflow-x-auto mt-3">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-neutral-200 text-xs font-semibold text-neutral-500">
                <th className="py-2.5 px-3 text-left whitespace-nowrap">編號</th>
                <th className="py-2.5 px-3 text-left whitespace-nowrap">專屬代碼</th>
                <th className="py-2.5 px-3 text-left whitespace-nowrap">狀態</th>
                <th className="py-2.5 px-3 text-left whitespace-nowrap">領取人</th>
                <th className="py-2.5 px-3 text-left whitespace-nowrap">發放日期</th>
                <th className="py-2.5 px-3 text-left min-w-[160px]">備註</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 tabular-nums">
              {filteredCodes.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-neutral-500">
                    沒有符合條件的代碼紀錄
                  </td>
                </tr>
              ) : (
                filteredCodes.map((entry) => {
                  const isEditing = editingId === entry.id;
                  const isTest = entry.status.includes('測試');
                  const isIssued = entry.status === '已發放';
                  const isCopied = copiedCodeId === entry.id;

                  return (
                    <tr
                      key={entry.id}
                      className={
                        isTest
                          ? 'bg-amber-50/40'
                          : isIssued
                          ? 'bg-neutral-50/60'
                          : 'hover:bg-neutral-50/80'
                      }
                    >
                      <td className="py-2.5 px-3 font-mono text-xs text-neutral-500 whitespace-nowrap">
                        #{entry.number}
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <span className="font-mono text-sm font-semibold text-neutral-900">
                            {entry.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyCode(entry)}
                            title="複製代碼"
                            className="p-1 text-neutral-400 hover:text-neutral-900 rounded cursor-pointer"
                          >
                            {isCopied ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>

                      {isEditing ? (
                        <>
                          <td className="py-2 px-3 whitespace-nowrap">
                            <select
                              value={draft.status}
                              onChange={(e) => setDraft({ ...draft, status: e.target.value })}
                              className="h-8 px-2 text-xs border border-neutral-300 rounded bg-white"
                            >
                              <option value="未發放">未發放</option>
                              <option value="已發放">已發放</option>
                              <option value="測試用（勿發放）">測試用（勿發放）</option>
                            </select>
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              list="cookie-buyers-list"
                              value={draft.recipient}
                              onChange={(e) => setDraft({ ...draft, recipient: e.target.value })}
                              placeholder="領取人姓名"
                              className="h-8 w-36 px-2 text-xs border border-neutral-300 rounded bg-white"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={draft.issuedDate}
                              onChange={(e) => setDraft({ ...draft, issuedDate: e.target.value })}
                              placeholder="YYYY/MM/DD"
                              className="h-8 w-28 px-2 text-xs font-mono border border-neutral-300 rounded bg-white"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={draft.note}
                              onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                              placeholder="備註"
                              className="h-8 w-full min-w-[140px] px-2 text-xs border border-neutral-300 rounded bg-white"
                            />
                          </td>
                          <td className="py-2 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => commitRowEdit(entry)}
                                className="px-2.5 py-1 text-xs font-semibold bg-neutral-900 text-white rounded cursor-pointer"
                              >
                                儲存
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="px-2 py-1 text-xs text-neutral-600 hover:text-neutral-900 cursor-pointer"
                              >
                                取消
                              </button>
                            </div>
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="py-2.5 px-3 whitespace-nowrap text-xs">
                            {isTest ? (
                              <span className="inline-flex items-center gap-1 text-amber-800 font-semibold">
                                <Lock className="w-3 h-3" />
                                <span>{entry.status}</span>
                              </span>
                            ) : isIssued ? (
                              <span className="font-semibold text-neutral-900">已發放</span>
                            ) : (
                              <span className="text-emerald-700 font-medium">未發放</span>
                            )}
                          </td>

                          <td className="py-2.5 px-3 text-xs text-neutral-900 font-medium whitespace-nowrap">
                            {entry.recipient || <span className="text-neutral-300">—</span>}
                          </td>

                          <td className="py-2.5 px-3 text-xs font-mono text-neutral-600 whitespace-nowrap">
                            {entry.issuedDate || <span className="text-neutral-300">—</span>}
                          </td>

                          <td className="py-2.5 px-3 text-xs text-neutral-600">
                            {entry.note || <span className="text-neutral-300">—</span>}
                          </td>

                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              {!isTest && !isIssued && (
                                <button
                                  type="button"
                                  onClick={() => startRowAction(entry, true)}
                                  className="px-2.5 py-1 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded-md cursor-pointer"
                                >
                                  發放
                                </button>
                              )}
                              {isIssued && (
                                <button
                                  type="button"
                                  onClick={() => handleRevoke(entry)}
                                  className="px-2.5 py-1 text-xs font-medium text-neutral-600 border border-neutral-200 hover:bg-neutral-100 rounded-md cursor-pointer"
                                >
                                  收回
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => startRowAction(entry, false)}
                                title="編輯紀錄"
                                className="p-1 text-neutral-400 hover:text-neutral-900 rounded cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
