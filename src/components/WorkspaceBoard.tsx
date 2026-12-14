import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCheck,
  Edit3,
  RotateCcw,
  Search,
} from 'lucide-react';
import {
  CookieOrder,
  DashboardFilters,
  FLAVOR_META,
  FlavorKey,
} from '../types/order';
import { calculateCookiePrice, formatCurrencyTwd } from '../utils/pricing';

interface WorkspaceBoardProps {
  allOrders: CookieOrder[];
  filteredOrders: CookieOrder[];
  filters: DashboardFilters;
  isSheetConnected: boolean;
  onChangeFilters: (next: DashboardFilters) => void;
  onTogglePickup: (order: CookieOrder) => void;
  onBatchCompleteOrders: (orders: CookieOrder[]) => void;
  onUpdateOrderDetails: (
    order: CookieOrder,
    updates: {
      chocolate: number;
      cranberry: number;
      mixed: number;
      note: string;
    }
  ) => void;
}

type BoardLayoutMode = 'kanban' | 'slots';

export const WorkspaceBoard: React.FC<WorkspaceBoardProps> = ({
  allOrders,
  filteredOrders,
  filters,
  isSheetConnected,
  onChangeFilters,
  onTogglePickup,
  onBatchCompleteOrders,
  onUpdateOrderDetails,
}) => {
  const [boardMode, setBoardMode] = useState<BoardLayoutMode>('kanban');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<{
    chocolate: number;
    cranberry: number;
    mixed: number;
    note: string;
  }>({ chocolate: 0, cranberry: 0, mixed: 0, note: '' });

  const availableDates = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of allOrders) {
      if (!map.has(o.dateKey)) map.set(o.dateKey, o.dateSortValue);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[1] - b[1])
      .map(([d]) => d);
  }, [allOrders]);

  const availableLocations = useMemo(
    () => Array.from(new Set(allOrders.map((o) => o.location))),
    [allOrders]
  );

  // Kanban lanes
  const lanes = useMemo(() => {
    const sorted = [...filteredOrders].sort((a, b) => a.dateSortValue - b.dateSortValue);
    return {
      needsConfirm: sorted.filter((o) => o.needsConfirmation && !o.isPickedUp),
      pending: sorted.filter((o) => !o.needsConfirmation && !o.isPickedUp),
      completed: sorted.filter((o) => o.isPickedUp),
    };
  }, [filteredOrders]);

  // Slot groups for Slot mode
  const slotGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        dateKey: string;
        dateSortValue: number;
        slotLabel: string;
        orders: CookieOrder[];
        totalPacks: number;
        chocolate: number;
        cranberry: number;
        mixed: number;
        pendingOrders: CookieOrder[];
      }
    >();

    for (const o of filteredOrders) {
      const key = `${o.dateKey}__${o.slotLabel}`;
      const existing = map.get(key) ?? {
        key,
        dateKey: o.dateKey,
        dateSortValue: o.dateSortValue,
        slotLabel: o.slotLabel,
        orders: [],
        totalPacks: 0,
        chocolate: 0,
        cranberry: 0,
        mixed: 0,
        pendingOrders: [],
      };
      existing.orders.push(o);
      existing.totalPacks += o.totalPacks;
      existing.chocolate += o.chocolate;
      existing.cranberry += o.cranberry;
      existing.mixed += o.mixed;
      if (!o.isPickedUp) existing.pendingOrders.push(o);
      map.set(key, existing);
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.dateSortValue !== b.dateSortValue) return a.dateSortValue - b.dateSortValue;
      return a.slotLabel.localeCompare(b.slotLabel, 'zh-Hant');
    });
  }, [filteredOrders]);

  const startEdit = (order: CookieOrder) => {
    setEditingId(order.id);
    setDraft({
      chocolate: order.chocolate,
      cranberry: order.cranberry,
      mixed: order.mixed,
      note: order.needsConfirmation ? '' : order.note,
    });
  };

  const commitEdit = (order: CookieOrder) => {
    onUpdateOrderDetails(order, {
      chocolate: Math.max(0, Number(draft.chocolate) || 0),
      cranberry: Math.max(0, Number(draft.cranberry) || 0),
      mixed: Math.max(0, Number(draft.mixed) || 0),
      note: draft.note.trim(),
    });
    setEditingId(null);
  };

  const hasActiveFilter =
    filters.date !== 'all' ||
    filters.location !== 'all' ||
    filters.flavor !== 'all' ||
    filters.search.trim() !== '';

  const renderOrderCard = (order: CookieOrder) => {
    const isEditing = editingId === order.id;

    return (
      <div
        key={order.id}
        className={`py-3.5 px-3.5 bg-white border rounded-lg transition-colors ${
          order.needsConfirmation
            ? 'border-amber-300'
            : order.isPickedUp
            ? 'border-neutral-200 bg-neutral-50/70'
            : 'border-neutral-200'
        }`}
      >
        {/* Top line: Name + Date/Location metadata */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm text-neutral-900 truncate">
                {order.name}
              </span>
              <span className="text-xs font-mono text-neutral-500 shrink-0">
                #{order.rowNumber}
              </span>
            </div>
            <div className="text-xs text-neutral-500 mt-0.5 tabular-nums">
              <span>{order.dateKey}</span>
              <span aria-hidden="true" className="mx-1.5 text-neutral-300">·</span>
              <span>{order.location}</span>
            </div>
          </div>

          <div className="text-right shrink-0 font-mono tabular-nums">
            <div className="text-sm font-bold text-neutral-900">
              {order.totalPacks} 包
            </div>
            <div className="text-xs font-semibold text-[#9F1239]">
              {formatCurrencyTwd(calculateCookiePrice(order.totalPacks))}
              {order.needsConfirmation ? '+' : ''}
            </div>
          </div>
        </div>

        {/* Quantities / Edit Form */}
        {isEditing ? (
          <div className="mt-3 pt-3 border-t border-neutral-100 space-y-2.5">
            <div className="grid grid-cols-3 gap-2 text-xs">
              <label className="block">
                <span className="text-neutral-500 block mb-1">巧克力</span>
                <input
                  type="number"
                  min={0}
                  value={draft.chocolate}
                  onChange={(e) =>
                    setDraft({ ...draft, chocolate: Number(e.target.value) })
                  }
                  className="w-full h-8 px-2 font-mono text-xs border border-neutral-300 rounded-md"
                />
              </label>
              <label className="block">
                <span className="text-neutral-500 block mb-1">蔓越莓</span>
                <input
                  type="number"
                  min={0}
                  value={draft.cranberry}
                  onChange={(e) =>
                    setDraft({ ...draft, cranberry: Number(e.target.value) })
                  }
                  className="w-full h-8 px-2 font-mono text-xs border border-neutral-300 rounded-md"
                />
              </label>
              <label className="block">
                <span className="text-neutral-500 block mb-1">混合</span>
                <input
                  type="number"
                  min={0}
                  value={draft.mixed}
                  onChange={(e) =>
                    setDraft({ ...draft, mixed: Number(e.target.value) })
                  }
                  className="w-full h-8 px-2 font-mono text-xs border border-neutral-300 rounded-md"
                />
              </label>
            </div>
            <label className="block text-xs">
              <span className="text-neutral-500 block mb-1">備註</span>
              <input
                type="text"
                value={draft.note}
                onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                placeholder="輸入補充數量或備註..."
                className="w-full h-8 px-2.5 text-xs border border-neutral-300 rounded-md"
              />
            </label>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="px-2.5 py-1.5 text-xs text-neutral-600 hover:text-neutral-900 cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => commitEdit(order)}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-neutral-900 rounded-md hover:bg-neutral-800 cursor-pointer"
              >
                {isSheetConnected ? '儲存並寫入 Sheet' : '儲存變更'}
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Flavor Breakdown Line */}
            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-neutral-700">
              {order.chocolate > 0 && (
                <span className="text-[#5C3A21] font-medium">
                  巧克力 {order.chocolate}
                </span>
              )}
              {order.cranberry > 0 && (
                <span className="text-[#9F1239] font-medium">
                  蔓越莓 {order.cranberry}
                </span>
              )}
              {order.mixed > 0 && (
                <span className="text-[#B45309] font-medium">
                  混合 {order.mixed}
                  {order.needsConfirmation ? '+' : ''}
                </span>
              )}
              {order.contact && (
                <>
                  <span aria-hidden="true" className="text-neutral-300">·</span>
                  <span className="font-sans text-neutral-500 truncate max-w-[160px]">
                    {order.contact}
                  </span>
                </>
              )}
            </div>

            {order.note && (
              <div
                className={`mt-2 text-xs flex items-start gap-1.5 ${
                  order.needsConfirmation ? 'text-amber-700 font-medium' : 'text-neutral-600'
                }`}
              >
                {order.needsConfirmation && (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                )}
                <span>{order.note}</span>
              </div>
            )}

            {/* Action Row */}
            <div className="mt-3 pt-2.5 border-t border-neutral-100 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => startEdit(order)}
                className="inline-flex items-center gap-1 text-xs font-medium text-neutral-500 hover:text-neutral-900 cursor-pointer"
              >
                <Edit3 className="w-3 h-3" />
                <span>編輯包數／備註</span>
              </button>

              <button
                type="button"
                onClick={() => onTogglePickup(order)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                  order.isPickedUp
                    ? 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-100'
                    : 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                }`}
              >
                <Check className="w-3 h-3" />
                <span>{order.isPickedUp ? '退回待面交' : '標記已面交'}</span>
              </button>
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Workspace Board Header & Filter Controls */}
      <section className="bg-white border border-neutral-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-base font-semibold text-neutral-900">
              面交與備料工作版
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              {isSheetConnected
                ? '已連線 Google 試算表：在工作版調整面交狀態、包數或備註後，確認即可直接寫回試算表'
                : '於工作版調整面交狀態與包數；登入並連線 Google 試算表即可雙向同步寫回'}
            </p>
          </div>

          {/* Board Layout Mode Switch */}
          <div className="inline-flex items-center p-1 bg-neutral-100 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setBoardMode('kanban')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                boardMode === 'kanban'
                  ? 'bg-white text-neutral-900 shadow-2xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              進度看板（待確認／待面交／已完成）
            </button>
            <button
              type="button"
              onClick={() => setBoardMode('slots')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                boardMode === 'slots'
                  ? 'bg-white text-neutral-900 shadow-2xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              面交場次分組
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="工作版日期篩選"
            value={filters.date}
            onChange={(e) => onChangeFilters({ ...filters, date: e.target.value })}
            className="h-9 px-3 text-xs font-medium bg-white border border-neutral-200 rounded-lg text-neutral-800 cursor-pointer"
          >
            <option value="all">全部日期</option>
            {availableDates.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            aria-label="工作版地點篩選"
            value={filters.location}
            onChange={(e) => onChangeFilters({ ...filters, location: e.target.value })}
            className="h-9 px-3 text-xs font-medium bg-white border border-neutral-200 rounded-lg text-neutral-800 cursor-pointer"
          >
            <option value="all">全部地點</option>
            {availableLocations.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>

          <select
            aria-label="工作版口味篩選"
            value={filters.flavor}
            onChange={(e) =>
              onChangeFilters({ ...filters, flavor: e.target.value as 'all' | FlavorKey })
            }
            className="h-9 px-3 text-xs font-medium bg-white border border-neutral-200 rounded-lg text-neutral-800 cursor-pointer"
          >
            <option value="all">全部口味</option>
            <option value="chocolate">{FLAVOR_META.chocolate.label}</option>
            <option value="cranberry">{FLAVOR_META.cranberry.label}</option>
            <option value="mixed">{FLAVOR_META.mixed.label}</option>
          </select>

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
              onClick={() =>
                onChangeFilters({
                  ...filters,
                  date: 'all',
                  location: 'all',
                  flavor: 'all',
                  search: '',
                })
              }
              className="inline-flex items-center gap-1 h-9 px-3 text-xs font-medium text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>重設篩選</span>
            </button>
          )}
        </div>
      </section>

      {/* Board Content */}
      {boardMode === 'kanban' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          {/* Lane 1: Needs Confirmation */}
          <div className="bg-neutral-100/70 border border-neutral-200 rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-sm font-semibold text-neutral-900">
                待確認數量
              </h3>
              <span className="text-xs font-mono tabular-nums text-neutral-600">
                {lanes.needsConfirm.length} 筆 ·{' '}
                {lanes.needsConfirm.reduce((s, o) => s + o.totalPacks, 0)} 包
              </span>
            </div>
            <div className="space-y-2.5">
              {lanes.needsConfirm.length === 0 ? (
                <div className="py-8 text-center text-xs text-neutral-400 bg-white/60 border border-dashed border-neutral-200 rounded-lg">
                  目前沒有待確認數量的訂單
                </div>
              ) : (
                lanes.needsConfirm.map(renderOrderCard)
              )}
            </div>
          </div>

          {/* Lane 2: Pending Handoff */}
          <div className="bg-neutral-100/70 border border-neutral-200 rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-sm font-semibold text-neutral-900">
                待面交出餐
              </h3>
              <span className="text-xs font-mono tabular-nums text-neutral-600">
                {lanes.pending.length} 筆 ·{' '}
                {lanes.pending.reduce((s, o) => s + o.totalPacks, 0)} 包
              </span>
            </div>
            <div className="space-y-2.5">
              {lanes.pending.length === 0 ? (
                <div className="py-8 text-center text-xs text-neutral-400 bg-white/60 border border-dashed border-neutral-200 rounded-lg">
                  沒有待面交的訂單
                </div>
              ) : (
                lanes.pending.map(renderOrderCard)
              )}
            </div>
          </div>

          {/* Lane 3: Completed */}
          <div className="bg-neutral-100/70 border border-neutral-200 rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-sm font-semibold text-neutral-900">
                已面交完成
              </h3>
              <span className="text-xs font-mono tabular-nums text-emerald-700 font-medium">
                {lanes.completed.length} 筆 ·{' '}
                {lanes.completed.reduce((s, o) => s + o.totalPacks, 0)} 包
              </span>
            </div>
            <div className="space-y-2.5">
              {lanes.completed.length === 0 ? (
                <div className="py-8 text-center text-xs text-neutral-400 bg-white/60 border border-dashed border-neutral-200 rounded-lg">
                  尚未標記任何已面交訂單
                </div>
              ) : (
                lanes.completed.map(renderOrderCard)
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {slotGroups.length === 0 ? (
            <div className="bg-white border border-neutral-200 rounded-xl py-12 text-center text-sm text-neutral-500">
              沒有符合目前篩選條件的面交場次
            </div>
          ) : (
            slotGroups.map((group) => {
              const chocPieces = group.chocolate * 8 + group.mixed * 4;
              const cranPieces = group.cranberry * 8 + group.mixed * 4;
              const groupAmount = group.orders.reduce(
                (sum, o) => sum + calculateCookiePrice(o.totalPacks),
                0
              );

              return (
                <section
                  key={group.key}
                  className="bg-white border border-neutral-200 rounded-xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-neutral-100">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-neutral-900">
                        <span>{group.dateKey}</span>
                        <span aria-hidden="true" className="text-neutral-300">·</span>
                        <span>{group.slotLabel}</span>
                      </div>
                      <div className="text-xs text-neutral-500 font-mono tabular-nums mt-0.5">
                        {group.orders.length} 筆訂單 · 共 {group.totalPacks} 包 · 應收 {formatCurrencyTwd(groupAmount)}（巧 {group.chocolate} / 蔓 {group.cranberry} / 混 {group.mixed} ｜ 烘烤 巧 {chocPieces} 片・蔓 {cranPieces} 片）
                      </div>
                    </div>

                    {group.pendingOrders.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onBatchCompleteOrders(group.pendingOrders)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>本場次 {group.pendingOrders.length} 筆標記已面交</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {group.orders.map(renderOrderCard)}
                  </div>
                </section>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
