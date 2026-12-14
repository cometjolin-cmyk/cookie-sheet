import React, { useMemo } from 'react';
import { CookieOrder, FLAVOR_META, FlavorKey } from '../types/order';

interface FlavorInventoryBarChartProps {
  orders: CookieOrder[];
  selectedFlavor: 'all' | FlavorKey;
  onSelectFlavor: (flavor: 'all' | FlavorKey) => void;
  limitPerFlavor?: number;
}

export const FlavorInventoryBarChart: React.FC<FlavorInventoryBarChartProps> = ({
  orders,
  selectedFlavor,
  onSelectFlavor,
  limitPerFlavor = 20,
}) => {
  const rows = useMemo(() => {
    const choc = orders.reduce((s, o) => s + o.chocolate, 0);
    const cran = orders.reduce((s, o) => s + o.cranberry, 0);
    const mix = orders.reduce((s, o) => s + o.mixed, 0);

    return [
      {
        key: 'chocolate' as FlavorKey,
        label: '濃郁巧克力',
        ordered: choc,
        color: FLAVOR_META.chocolate.color,
      },
      {
        key: 'cranberry' as FlavorKey,
        label: '紅酒蔓越莓',
        ordered: cran,
        color: FLAVOR_META.cranberry.color,
      },
      {
        key: 'mixed' as FlavorKey,
        label: '混合（各4片）',
        ordered: mix,
        color: FLAVOR_META.mixed.color,
      },
    ];
  }, [orders]);

  const totalOrdered = rows.reduce((s, r) => s + r.ordered, 0);
  const totalLimit = limitPerFlavor * rows.length;
  const totalRemaining = totalLimit - totalOrdered;

  return (
    <section className="bg-white border border-neutral-200 rounded-xl p-4 sm:p-5 h-full flex flex-col justify-between">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3.5">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">
            各口味剩餘包數（每種限量 {limitPerFlavor} 包）
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            點擊任一口味橫條可快速篩選下方訂單
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-neutral-600">
          總計已訂 <strong className="text-neutral-900">{totalOrdered}</strong> 包 ／{' '}
          {totalRemaining >= 0 ? (
            <span>
              剩 <strong className="text-emerald-700">{totalRemaining}</strong> 包
            </span>
          ) : (
            <span className="text-rose-600 font-semibold">
              超出 {Math.abs(totalRemaining)} 包
            </span>
          )}
        </div>
      </div>

      <div className="space-y-3">
        {rows.map((row) => {
          const remaining = limitPerFlavor - row.ordered;
          const pct = Math.min(100, Math.max(0, (row.ordered / limitPerFlavor) * 100));
          const isSelected = selectedFlavor === row.key;
          const isDimmed = selectedFlavor !== 'all' && !isSelected;

          return (
            <button
              key={row.key}
              type="button"
              onClick={() => onSelectFlavor(isSelected ? 'all' : row.key)}
              className={`w-full text-left rounded-lg px-2.5 py-1.5 transition-colors cursor-pointer ${
                isSelected ? 'bg-neutral-100' : 'hover:bg-neutral-50'
              }`}
              style={{ opacity: isDimmed ? 0.48 : 1 }}
            >
              <div className="flex items-center justify-between gap-3 text-xs mb-1.5 tabular-nums">
                <span className="font-medium text-neutral-900 inline-flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: row.color }}
                  />
                  <span>{row.label}</span>
                </span>

                <span className="font-mono">
                  <span className="text-neutral-700">
                    已訂 <strong className="text-neutral-900">{row.ordered}</strong> 包
                  </span>
                  <span aria-hidden="true" className="mx-1.5 text-neutral-300">
                    ／
                  </span>
                  {remaining > 0 ? (
                    <span className="text-emerald-700 font-semibold">
                      剩 {remaining} 包
                    </span>
                  ) : remaining === 0 ? (
                    <span className="text-amber-700 font-semibold">剩 0 包（已滿）</span>
                  ) : (
                    <span className="text-rose-600 font-semibold">
                      超額 {Math.abs(remaining)} 包
                    </span>
                  )}
                </span>
              </div>

              <div className="relative h-3 w-full bg-neutral-100 rounded-full overflow-hidden border border-neutral-200/70">
                <div
                  className="h-full rounded-full transition-all duration-200"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: remaining < 0 ? '#DC2626' : row.color,
                  }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
