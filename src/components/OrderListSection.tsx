import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Edit3,
  RotateCcw,
  Search,
  AlertTriangle,
} from 'lucide-react';
import {
  CookieOrder,
  DashboardFilters,
  FLAVOR_META,
  FlavorKey,
  PickupStatusFilter,
} from '../types/order';
import {
  buildCopySummaryText,
  buildFilteredCsv,
  triggerFileDownload,
} from '../utils/exportHelpers';
import { calculateCookiePrice, formatCurrencyTwd } from '../utils/pricing';

interface OrderListSectionProps {
  allOrders: CookieOrder[];
  filteredOrders: CookieOrder[];
  filters: DashboardFilters;
  onChangeFilters: (next: DashboardFilters) => void;
  onTogglePickup: (orderId: string) => void;
  onUpdateQuantities: (
    orderId: string,
    qty: { chocolate: number; cranberry: number; mixed: number }
  ) => void;
}

export const OrderListSection: React.FC<OrderListSectionProps> = ({
  allOrders,
  filteredOrders,
  filters,
  onChangeFilters,
  onTogglePickup,
  onUpdateQuantities,
}) => {
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    chocolate: number;
    cranberry: number;
    mixed: number;
  }>({ chocolate: 0, cranberry: 0, mixed: 0 });

  const availableDates = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of allOrders) {
      if (!map.has(o.dateKey)) map.set(o.dateKey, o.dateSortValue);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[1] - b[1])
      .map(([d]) => d);
  }, [allOrders]);

  const availableLocations = useMemo(() => {
    return Array.from(new Set(allOrders.map((o) => o.location)));
  }, [allOrders]);

  const subtotal = useMemo(() => {
    return filteredOrders.reduce(
      (acc, o) => {
        const price = calculateCookiePrice(o.totalPacks);
        acc.chocolate += o.chocolate;
        acc.cranberry += o.cranberry;
        acc.mixed += o.mixed;
        acc.totalPacks += o.totalPacks;
        acc.totalAmount += price;
        if (o.isPickedUp) {
          acc.pickedUpCount += 1;
          acc.collectedAmount += price;
        }
        return acc;
      },
      {
        chocolate: 0,
        cranberry: 0,
        mixed: 0,
        totalPacks: 0,
        pickedUpCount: 0,
        totalAmount: 0,
        collectedAmount: 0,
      }
    );
  }, [filteredOrders]);

  const hasActiveFilter =
    filters.date !== 'all' ||
    filters.location !== 'all' ||
    filters.flavor !== 'all' ||
    filters.status !== 'all' ||
    filters.search.trim() !== '';

  const handleResetFilters = () => {
    onChangeFilters({
      date: 'all',
      location: 'all',
      flavor: 'all',
      status: 'all',
      search: '',
    });
  };

  const handleCopy = async () => {
    const text = buildCopySummaryText(filteredOrders, filters);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedNotice(true);
      setTimeout(() => setCopiedNotice(false), 1800);
    } catch {
      // Fallback copy via textarea if clipboard permission restricted
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedNotice(true);
      setTimeout(() => setCopiedNotice(false), 1800);
    }
  };

  const handleExportCsv = () => {
    const csv = buildFilteredCsv(filteredOrders);
    const suffix = filters.date !== 'all' ? `_${filters.date}` : '';
    triggerFileDownload(`餅乾訂單明細${suffix}.csv`, csv, 'text/csv;charset=utf-8;');
  };

  const startEdit = (order: CookieOrder) => {
    setEditingOrderId(order.id);
    setEditDraft({
      chocolate: order.chocolate,
      cranberry: order.cranberry,
      mixed: order.mixed,
    });
  };

  const commitEdit = (orderId: string) => {
    onUpdateQuantities(orderId, {
      chocolate: Math.max(0, Number(editDraft.chocolate) || 0),
      cranberry: Math.max(0, Number(editDraft.cranberry) || 0),
      mixed: Math.max(0, Number(editDraft.mixed) || 0),
    });
    setEditingOrderId(null);
  };

  const chocPieces = subtotal.chocolate * 8 + subtotal.mixed * 4;
  const cranPieces = subtotal.cranberry * 8 + subtotal.mixed * 4;

  return (
    <section className="bg-white border border-neutral-200 rounded-xl p-5">
      {/* Header & Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div>
          <h2 className="text-base font-semibold text-neutral-900">訂單明細與篩選名單</h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            名單、即時小計、一鍵複製與匯出 CSV 皆隨上方與下方篩選條件同步變動
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            disabled={filteredOrders.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-neutral-200 bg-white text-neutral-800 hover:bg-neutral-50 disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            {copiedNotice ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span>已複製 {filteredOrders.length} 筆</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-neutral-500" />
                <span>複製名單</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredOrders.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-neutral-900 text-white hover:bg-neutral-800 disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>匯出篩選 CSV</span>
          </button>
        </div>
      </div>

      {/* Filter Controls Bar */}
      <div className="flex flex-wrap items-center gap-2.5 pb-4 border-b border-neutral-200">
        {/* Date Select */}
        <label className="sr-only" htmlFor="filter-date">
          篩選日期
        </label>
        <select
          id="filter-date"
          value={filters.date}
          onChange={(e) => onChangeFilters({ ...filters, date: e.target.value })}
          className="h-9 px-3 text-xs font-medium bg-white border border-neutral-200 rounded-lg text-neutral-800 focus:outline-none focus:border-neutral-900 cursor-pointer"
        >
          <option value="all">全部日期</option>
          {availableDates.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>

        {/* Location Select */}
        <label className="sr-only" htmlFor="filter-location">
          篩選地點
        </label>
        <select
          id="filter-location"
          value={filters.location}
          onChange={(e) => onChangeFilters({ ...filters, location: e.target.value })}
          className="h-9 px-3 text-xs font-medium bg-white border border-neutral-200 rounded-lg text-neutral-800 focus:outline-none focus:border-neutral-900 cursor-pointer"
        >
          <option value="all">全部地點</option>
          {availableLocations.map((loc) => (
            <option key={loc} value={loc}>
              {loc}
            </option>
          ))}
        </select>

        {/* Flavor Select */}
        <label className="sr-only" htmlFor="filter-flavor">
          篩選口味
        </label>
        <select
          id="filter-flavor"
          value={filters.flavor}
          onChange={(e) =>
            onChangeFilters({
              ...filters,
              flavor: e.target.value as 'all' | FlavorKey,
            })
          }
          className="h-9 px-3 text-xs font-medium bg-white border border-neutral-200 rounded-lg text-neutral-800 focus:outline-none focus:border-neutral-900 cursor-pointer"
        >
          <option value="all">全部口味</option>
          <option value="chocolate">{FLAVOR_META.chocolate.label}</option>
          <option value="cranberry">{FLAVOR_META.cranberry.label}</option>
          <option value="mixed">{FLAVOR_META.mixed.label}</option>
        </select>

        {/* Pickup Status Segmented Control */}
        <div
          className="inline-flex items-center p-1 bg-neutral-100 rounded-lg"
          role="group"
          aria-label="面交狀態篩選"
        >
          {(
            [
              { value: 'all', label: '全部狀態' },
              { value: 'pending', label: '未面交' },
              { value: 'completed', label: '已面交' },
            ] as Array<{ value: PickupStatusFilter; label: string }>
          ).map((opt) => {
            const active = filters.status === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeFilters({ ...filters, status: opt.value })}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-neutral-900 shadow-xs'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Search */}
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => onChangeFilters({ ...filters, search: e.target.value })}
            placeholder="搜尋姓名、聯絡方式或備註..."
            className="w-full h-9 pl-8 pr-3 text-xs bg-white border border-neutral-200 rounded-lg text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900"
          />
        </div>

        {hasActiveFilter && (
          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center gap-1 h-9 px-3 text-xs font-medium text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>重設篩選</span>
          </button>
        )}
      </div>

      {/* Live Subtotal Strip */}
      <div className="my-4 px-4 py-3 bg-neutral-50 border border-neutral-200/80 rounded-lg flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
        <div className="flex flex-wrap items-center gap-2 text-neutral-800">
          <span className="font-semibold">篩選小計</span>
          <span aria-hidden="true" className="text-neutral-300">·</span>
          <span>
            共 <strong className="font-mono">{filteredOrders.length}</strong> 筆訂單
          </span>
          <span aria-hidden="true" className="text-neutral-300">·</span>
          <span>
            已面交 <strong className="font-mono text-emerald-700">{subtotal.pickedUpCount}</strong> /{' '}
            未面交 <strong className="font-mono">{filteredOrders.length - subtotal.pickedUpCount}</strong>
          </span>
          <span aria-hidden="true" className="text-neutral-300">·</span>
          <span>
            合計 <strong className="font-mono text-neutral-950">{subtotal.totalPacks}</strong> 包
          </span>
          <span aria-hidden="true" className="text-neutral-300">·</span>
          <span>
            應收 <strong className="font-mono text-neutral-950">{formatCurrencyTwd(subtotal.totalAmount)}</strong>
            <span className="text-neutral-500 ml-1">
              （已收 {formatCurrencyTwd(subtotal.collectedAmount)}）
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono text-neutral-700">
          <span>巧克力 {subtotal.chocolate} 包</span>
          <span aria-hidden="true" className="text-neutral-300">/</span>
          <span>蔓越莓 {subtotal.cranberry} 包</span>
          <span aria-hidden="true" className="text-neutral-300">/</span>
          <span>混合 {subtotal.mixed} 包</span>
          <span aria-hidden="true" className="text-neutral-300">｜</span>
          <span className="text-neutral-500">
            烘烤參考：巧 {chocPieces} 片・蔓 {cranPieces} 片
          </span>
        </div>
      </div>

      {/* Orders Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-neutral-200 text-xs font-semibold text-neutral-500">
              <th className="py-2.5 px-3 text-left whitespace-nowrap">面交狀態</th>
              <th className="py-2.5 px-3 text-left whitespace-nowrap">面交日期</th>
              <th className="py-2.5 px-3 text-left whitespace-nowrap">時段與地點</th>
              <th className="py-2.5 px-3 text-left whitespace-nowrap">姓名／聯絡</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">巧克力</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">蔓越莓</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">混合</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">合計</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">金額</th>
              <th className="py-2.5 px-3 text-left min-w-[200px]">備註與調整</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 tabular-nums">
            {filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-12 text-center text-sm text-neutral-500">
                  沒有符合目前篩選條件的訂單
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="ml-2 text-neutral-900 underline font-medium cursor-pointer"
                    >
                      顯示全部訂單
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              filteredOrders.map((order) => {
                const isEditing = editingOrderId === order.id;

                return (
                  <tr
                    key={order.id}
                    className={`transition-colors ${
                      order.isPickedUp ? 'bg-neutral-50/70 text-neutral-500' : 'hover:bg-neutral-50/80'
                    }`}
                  >
                    {/* Pickup status button */}
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onTogglePickup(order.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                          order.isPickedUp
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-400'
                        }`}
                      >
                        {order.isPickedUp && <Check className="w-3 h-3" />}
                        <span>{order.isPickedUp ? '已面交' : '未面交'}</span>
                      </button>
                    </td>

                    {/* Date */}
                    <td className="py-2.5 px-3 whitespace-nowrap text-xs font-mono text-neutral-800">
                      {order.dateKey}
                    </td>

                    {/* Slot & Location */}
                    <td className="py-2.5 px-3 whitespace-nowrap text-xs text-neutral-700">
                      <span className="font-medium text-neutral-900">{order.location}</span>
                      <span className="mx-1.5 text-neutral-300">·</span>
                      <span className="text-neutral-500">{order.timePeriod}</span>
                    </td>

                    {/* Name & Contact */}
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-medium text-neutral-900">{order.name}</div>
                      {order.contact && (
                        <div className="text-xs text-neutral-500 truncate max-w-[180px]" title={order.contact}>
                          {order.contact}
                        </div>
                      )}
                    </td>

                    {/* Flavor Counts (or inline editors) */}
                    {isEditing ? (
                      <>
                        <td className="py-2 px-2 text-right">
                          <input
                            type="number"
                            min={0}
                            value={editDraft.chocolate}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, chocolate: Number(e.target.value) })
                            }
                            className="w-14 px-1.5 py-1 text-right text-xs font-mono border border-neutral-300 rounded"
                          />
                        </td>
                        <td className="py-2 px-2 text-right">
                          <input
                            type="number"
                            min={0}
                            value={editDraft.cranberry}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, cranberry: Number(e.target.value) })
                            }
                            className="w-14 px-1.5 py-1 text-right text-xs font-mono border border-neutral-300 rounded"
                          />
                        </td>
                        <td className="py-2 px-2 text-right">
                          <input
                            type="number"
                            min={0}
                            value={editDraft.mixed}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, mixed: Number(e.target.value) })
                            }
                            className="w-14 px-1.5 py-1 text-right text-xs font-mono border border-neutral-300 rounded"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-neutral-900">
                          {editDraft.chocolate + editDraft.cranberry + editDraft.mixed}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-xs font-semibold text-neutral-900">
                          {formatCurrencyTwd(
                            calculateCookiePrice(
                              editDraft.chocolate + editDraft.cranberry + editDraft.mixed
                            )
                          )}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="py-2.5 px-3 text-right font-mono text-xs">
                          {order.chocolate > 0 ? (
                            <span className="font-semibold text-[#5C3A21]">{order.chocolate}</span>
                          ) : (
                            <span className="text-neutral-300">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-xs">
                          {order.cranberry > 0 ? (
                            <span className="font-semibold text-[#9F1239]">{order.cranberry}</span>
                          ) : (
                            <span className="text-neutral-300">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-xs">
                          {order.mixed > 0 ? (
                            <span className="font-semibold text-[#B45309]">
                              {order.mixed}
                              {order.needsConfirmation ? '+' : ''}
                            </span>
                          ) : (
                            <span className="text-neutral-300">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-sm font-semibold text-neutral-900">
                          {order.totalPacks}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-xs font-semibold text-neutral-900 whitespace-nowrap">
                          {formatCurrencyTwd(calculateCookiePrice(order.totalPacks))}
                          {order.needsConfirmation ? '+' : ''}
                        </td>
                      </>
                    )}

                    {/* Note & Edit trigger */}
                    <td className="py-2.5 px-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          {order.needsConfirmation ? (
                            <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>{order.note}</span>
                            </span>
                          ) : order.note ? (
                            <span className="text-neutral-700">{order.note}</span>
                          ) : (
                            <span className="text-neutral-300">—</span>
                          )}
                        </div>

                        {isEditing ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => commitEdit(order.id)}
                              className="px-2 py-1 text-[11px] font-semibold bg-neutral-900 text-white rounded cursor-pointer"
                            >
                              儲存
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingOrderId(null)}
                              className="px-2 py-1 text-[11px] text-neutral-600 hover:text-neutral-900 cursor-pointer"
                            >
                              取消
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startEdit(order)}
                            title="修改包數"
                            className="p-1 text-neutral-400 hover:text-neutral-800 rounded transition-colors shrink-0 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
