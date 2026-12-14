import React, { useMemo, useState } from 'react';
import { CookieOrder, FLAVOR_META } from '../types/order';

interface DailyPrepBarChartProps {
  orders: CookieOrder[];
  selectedDate: string;
  onSelectDate: (dateKey: string) => void;
}

interface DaySummary {
  dateKey: string;
  dateShort: string;
  dateSortValue: number;
  chocolate: number;
  cranberry: number;
  mixed: number;
  totalPacks: number;
  orderCount: number;
  chocPieces: number;
  cranPieces: number;
}

export const DailyPrepBarChart: React.FC<DailyPrepBarChartProps> = ({
  orders,
  selectedDate,
  onSelectDate,
}) => {
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);

  const dailyData = useMemo<DaySummary[]>(() => {
    const map = new Map<string, DaySummary>();
    for (const o of orders) {
      const existing = map.get(o.dateKey) ?? {
        dateKey: o.dateKey,
        dateShort: o.dateShort,
        dateSortValue: o.dateSortValue,
        chocolate: 0,
        cranberry: 0,
        mixed: 0,
        totalPacks: 0,
        orderCount: 0,
        chocPieces: 0,
        cranPieces: 0,
      };
      existing.chocolate += o.chocolate;
      existing.cranberry += o.cranberry;
      existing.mixed += o.mixed;
      existing.totalPacks += o.totalPacks;
      existing.orderCount += 1;
      existing.chocPieces += o.chocolate * 8 + o.mixed * 4;
      existing.cranPieces += o.cranberry * 8 + o.mixed * 4;
      map.set(o.dateKey, existing);
    }
    return Array.from(map.values()).sort((a, b) => a.dateSortValue - b.dateSortValue);
  }, [orders]);

  const maxPacks = useMemo(
    () => Math.max(1, ...dailyData.map((d) => d.totalPacks)),
    [dailyData]
  );

  // Clean Y-axis ticks
  const yMax = Math.max(4, Math.ceil(maxPacks / 2) * 2);
  const yTicks = [0, Math.round(yMax / 2), yMax];

  const hoveredDay = dailyData.find((d) => d.dateKey === hoveredDate) || null;

  return (
    <section className="bg-white border border-neutral-200 rounded-xl p-5 flex flex-col justify-between h-full">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
          <div>
            <h2 className="text-base font-semibold text-neutral-900">每天要出幾包</h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              依面交日堆疊三種口味包數，點擊長條可直接篩選該日備料
            </p>
          </div>
          <div className="flex items-center gap-3.5 text-xs text-neutral-600 shrink-0">
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: FLAVOR_META.chocolate.color }} />
              {FLAVOR_META.chocolate.shortLabel}
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: FLAVOR_META.cranberry.color }} />
              {FLAVOR_META.cranberry.shortLabel}
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: FLAVOR_META.mixed.color }} />
              {FLAVOR_META.mixed.shortLabel}
            </span>
          </div>
        </div>

        {dailyData.length === 0 ? (
          <div className="h-52 flex items-center justify-center text-sm text-neutral-400">
            尚無面交日期資料
          </div>
        ) : (
          <div className="relative pt-2">
            {/* Hover / Focus Detail Strip */}
            <div className="min-h-[28px] mb-2 flex items-center justify-between text-xs px-2.5 py-1.5 bg-neutral-50 border border-neutral-200/80 rounded-lg tabular-nums">
              {hoveredDay ? (
                <>
                  <span className="font-semibold text-neutral-900">
                    {hoveredDay.dateKey} · {hoveredDay.orderCount} 筆訂單 · 共 {hoveredDay.totalPacks} 包
                  </span>
                  <span className="text-neutral-600 font-mono">
                    巧 {hoveredDay.chocolate} / 蔓 {hoveredDay.cranberry} / 混 {hoveredDay.mixed}（需烤巧 {hoveredDay.chocPieces} 片・蔓 {hoveredDay.cranPieces} 片）
                  </span>
                </>
              ) : (
                <>
                  <span className="text-neutral-500">將滑鼠移至長條查看當日需烘烤片數</span>
                  <span className="text-neutral-500 font-mono">
                    {selectedDate === 'all' ? '顯示全部面交日' : `已篩選：${selectedDate}`}
                  </span>
                </>
              )}
            </div>

            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${Math.max(420, dailyData.length * 96 + 64)} 225`}
                className="w-full h-[220px] select-none"
                role="img"
                aria-label="每日面交餅乾包數堆疊長條圖"
              >
                {/* Horizontal gridlines */}
                {yTicks.map((tick) => {
                  const chartHeight = 148;
                  const topPad = 26;
                  const y = topPad + chartHeight - (tick / yMax) * chartHeight;
                  return (
                    <g key={tick}>
                      <line
                        x1={38}
                        x2={Math.max(400, dailyData.length * 96 + 44)}
                        y1={y}
                        y2={y}
                        stroke="#E5E7EB"
                        strokeDasharray={tick === 0 ? undefined : '3 3'}
                        strokeWidth={1}
                      />
                      <text
                        x={30}
                        y={y + 4}
                        textAnchor="end"
                        className="fill-neutral-400 text-[11px] font-mono"
                      >
                        {tick}
                      </text>
                    </g>
                  );
                })}

                {/* Bars */}
                {dailyData.map((d, index) => {
                  const chartHeight = 148;
                  const topPad = 26;
                  const barWidth = 44;
                  const slotWidth = Math.max(88, Math.floor((Math.max(420, dailyData.length * 96 + 64) - 64) / dailyData.length));
                  const x = 48 + index * slotWidth + (slotWidth - barWidth) / 2;

                  const hMixed = (d.mixed / yMax) * chartHeight;
                  const hCran = (d.cranberry / yMax) * chartHeight;
                  const hChoc = (d.chocolate / yMax) * chartHeight;

                  const baseBottom = topPad + chartHeight;
                  const yMixed = baseBottom - hMixed;
                  const yCran = yMixed - hCran;
                  const yChoc = yCran - hChoc;

                  const isSelected = selectedDate === d.dateKey;
                  const isDimmed = selectedDate !== 'all' && !isSelected;

                  return (
                    <g
                      key={d.dateKey}
                      onClick={() => onSelectDate(isSelected ? 'all' : d.dateKey)}
                      onMouseEnter={() => setHoveredDate(d.dateKey)}
                      onMouseLeave={() => setHoveredDate(null)}
                      className="cursor-pointer transition-opacity duration-150"
                      style={{ opacity: isDimmed ? 0.42 : 1 }}
                    >
                      {/* Active date highlight backdrop */}
                      {isSelected && (
                        <rect
                          x={x - 8}
                          y={8}
                          width={barWidth + 16}
                          height={chartHeight + 48}
                          rx={8}
                          fill="#F3F4F6"
                          stroke="#111827"
                          strokeWidth={1}
                        />
                      )}

                      {/* Invisible hit target for easy clicking */}
                      <rect
                        x={x - 10}
                        y={8}
                        width={barWidth + 20}
                        height={chartHeight + 52}
                        fill="transparent"
                      />

                      {/* Stacked bars: Chocolate (top), Cranberry (middle), Mixed (bottom) */}
                      {d.mixed > 0 && (
                        <rect
                          x={x}
                          y={yMixed}
                          width={barWidth}
                          height={hMixed}
                          fill={FLAVOR_META.mixed.color}
                          rx={d.cranberry === 0 && d.chocolate === 0 ? 4 : 0}
                        />
                      )}
                      {d.cranberry > 0 && (
                        <rect
                          x={x}
                          y={yCran}
                          width={barWidth}
                          height={hCran}
                          fill={FLAVOR_META.cranberry.color}
                          rx={d.chocolate === 0 ? 4 : 0}
                        />
                      )}
                      {d.chocolate > 0 && (
                        <rect
                          x={x}
                          y={yChoc}
                          width={barWidth}
                          height={hChoc}
                          fill={FLAVOR_META.chocolate.color}
                          rx={4}
                        />
                      )}

                      {/* Total packs label on top */}
                      <text
                        x={x + barWidth / 2}
                        y={Math.min(yChoc, yCran, yMixed) - 7}
                        textAnchor="middle"
                        className="fill-neutral-900 text-[12px] font-semibold font-mono"
                      >
                        {d.totalPacks}包
                      </text>

                      {/* Date label */}
                      <text
                        x={x + barWidth / 2}
                        y={baseBottom + 18}
                        textAnchor="middle"
                        className={`text-[11px] ${
                          isSelected ? 'fill-neutral-900 font-semibold' : 'fill-neutral-600'
                        }`}
                      >
                        {d.dateKey}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
