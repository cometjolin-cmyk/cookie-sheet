import React, { useMemo } from 'react';
import { CookieOrder, FLAVOR_META, FlavorKey } from '../types/order';

interface FlavorDonutChartProps {
  orders: CookieOrder[];
  selectedFlavor: 'all' | FlavorKey;
  onSelectFlavor: (flavor: 'all' | FlavorKey) => void;
}

export const FlavorDonutChart: React.FC<FlavorDonutChartProps> = ({
  orders,
  selectedFlavor,
  onSelectFlavor,
}) => {
  const stats = useMemo(() => {
    const chocolate = orders.reduce((sum, o) => sum + o.chocolate, 0);
    const cranberry = orders.reduce((sum, o) => sum + o.cranberry, 0);
    const mixed = orders.reduce((sum, o) => sum + o.mixed, 0);
    const total = chocolate + cranberry + mixed;

    const items: Array<{
      key: FlavorKey;
      label: string;
      count: number;
      pct: number;
      color: string;
      piecesDesc: string;
    }> = [
      {
        key: 'chocolate',
        label: FLAVOR_META.chocolate.label,
        count: chocolate,
        pct: total > 0 ? (chocolate / total) * 100 : 0,
        color: FLAVOR_META.chocolate.color,
        piecesDesc: `${chocolate * 8} 片`,
      },
      {
        key: 'cranberry',
        label: FLAVOR_META.cranberry.label,
        count: cranberry,
        pct: total > 0 ? (cranberry / total) * 100 : 0,
        color: FLAVOR_META.cranberry.color,
        piecesDesc: `${cranberry * 8} 片`,
      },
      {
        key: 'mixed',
        label: FLAVOR_META.mixed.label,
        count: mixed,
        pct: total > 0 ? (mixed / total) * 100 : 0,
        color: FLAVOR_META.mixed.color,
        piecesDesc: `巧 ${mixed * 4} + 蔓 ${mixed * 4} 片`,
      },
    ];

    return { total, items };
  }, [orders]);

  const radius = 58;
  const circumference = 2 * Math.PI * radius;

  // Precompute arc offsets
  const arcs = useMemo(() => {
    let accumulated = 0;
    return stats.items.map((item) => {
      const ratio = stats.total > 0 ? item.count / stats.total : 0;
      const dashLength = ratio * circumference;
      const offset = -accumulated * circumference;
      accumulated += ratio;
      return {
        ...item,
        dashLength,
        offset,
      };
    });
  }, [stats, circumference]);

  return (
    <section className="bg-white border border-neutral-200 rounded-xl p-5 flex flex-col justify-between h-full">
      <div>
        <div className="mb-4">
          <h2 className="text-base font-semibold text-neutral-900">口味比例</h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            全部訂單之三種口味佔比，點擊圓環或列表可篩選該口味
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-6">
          {/* Donut SVG */}
          <div className="relative w-[164px] h-[164px] shrink-0">
            <svg viewBox="0 0 164 164" className="w-full h-full -rotate-90" role="img" aria-label="餅乾口味比例圓環圖">
              <circle
                cx="82"
                cy="82"
                r={radius}
                fill="transparent"
                stroke="#F3F4F6"
                strokeWidth="24"
              />
              {stats.total > 0 &&
                arcs.map((arc) => {
                  if (arc.count === 0) return null;
                  const isSelected = selectedFlavor === arc.key;
                  const isDimmed = selectedFlavor !== 'all' && !isSelected;
                  return (
                    <circle
                      key={arc.key}
                      cx="82"
                      cy="82"
                      r={radius}
                      fill="transparent"
                      stroke={arc.color}
                      strokeWidth={isSelected ? 28 : 24}
                      strokeDasharray={`${arc.dashLength} ${circumference - arc.dashLength}`}
                      strokeDashoffset={arc.offset}
                      onClick={() => onSelectFlavor(isSelected ? 'all' : arc.key)}
                      className="cursor-pointer transition-opacity duration-150"
                      style={{ opacity: isDimmed ? 0.35 : 1 }}
                    />
                  );
                })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-xs text-neutral-500">總包數</span>
              <span className="text-2xl font-bold text-neutral-900 font-mono tabular-nums">
                {stats.total}
              </span>
            </div>
          </div>

          {/* Breakdown Rows */}
          <div className="flex-1 w-full divide-y divide-neutral-100">
            {stats.items.map((item) => {
              const isSelected = selectedFlavor === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onSelectFlavor(isSelected ? 'all' : item.key)}
                  className={`w-full flex items-center justify-between py-2.5 px-2.5 rounded-lg text-left transition-colors ${
                    isSelected
                      ? 'bg-neutral-100'
                      : 'hover:bg-neutral-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-3 h-3 rounded-xs shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-neutral-900 truncate">
                        {item.label}
                      </div>
                      <div className="text-xs text-neutral-500 font-mono tabular-nums">
                        {item.piecesDesc}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0 pl-3 font-mono tabular-nums">
                    <div className="text-sm font-semibold text-neutral-900">
                      {item.pct.toFixed(1)}%
                    </div>
                    <div className="text-xs text-neutral-500">{item.count} 包</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
