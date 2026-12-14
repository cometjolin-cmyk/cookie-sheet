import React, { useMemo } from 'react';
import { CookieOrder, SLOT_ORDER } from '../types/order';

interface SlotHeatmapProps {
  orders: CookieOrder[];
  selectedDate: string;
  onSelectDate: (dateKey: string) => void;
}

interface HeatmapCellData {
  peopleCount: number;
  packCount: number;
  names: string[];
}

export const SlotHeatmap: React.FC<SlotHeatmapProps> = ({
  orders,
  selectedDate,
  onSelectDate,
}) => {
  const { dates, slots, matrix, maxPeople } = useMemo(() => {
    // Chronologically sorted unique dates
    const dateMap = new Map<string, number>();
    for (const o of orders) {
      if (!dateMap.has(o.dateKey)) {
        dateMap.set(o.dateKey, o.dateSortValue);
      }
    }
    const sortedDates = Array.from(dateMap.entries())
      .sort((a, b) => a[1] - b[1])
      .map(([d]) => d);

    // Slots ordered consistently
    const slotSet = new Set<string>(orders.map((o) => o.slotLabel));
    const orderedSlots = [
      ...SLOT_ORDER.filter((s) => slotSet.has(s)),
      ...Array.from(slotSet).filter((s) => !SLOT_ORDER.includes(s)),
    ];

    const cellMap = new Map<string, HeatmapCellData>();
    let peak = 1;

    for (const o of orders) {
      const key = `${o.slotLabel}__${o.dateKey}`;
      const existing = cellMap.get(key) ?? { peopleCount: 0, packCount: 0, names: [] };
      existing.peopleCount += 1;
      existing.packCount += o.totalPacks;
      existing.names.push(o.name);
      cellMap.set(key, existing);
      if (existing.peopleCount > peak) peak = existing.peopleCount;
    }

    return {
      dates: sortedDates,
      slots: orderedSlots,
      matrix: cellMap,
      maxPeople: peak,
    };
  }, [orders]);

  return (
    <section className="bg-white border border-neutral-200 rounded-xl p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="text-base font-semibold text-neutral-900">時段熱力圖</h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            橫軸為面交日期，縱軸為時段與地點，顏色越深人數越多；點擊任意格子可直接切換至該日名單
          </p>
        </div>

        {/* Heat Scale Legend */}
        <div className="flex items-center gap-2 text-xs text-neutral-500 shrink-0">
          <span>人少</span>
          <div className="flex items-center gap-1" aria-hidden="true">
            <span className="w-4 h-4 rounded-xs border border-neutral-200 bg-white" />
            <span className="w-4 h-4 rounded-xs bg-[#9F1239]/18" />
            <span className="w-4 h-4 rounded-xs bg-[#9F1239]/42" />
            <span className="w-4 h-4 rounded-xs bg-[#9F1239]/68" />
            <span className="w-4 h-4 rounded-xs bg-[#9F1239]" />
          </div>
          <span>人多</span>
        </div>
      </div>

      {dates.length === 0 || slots.length === 0 ? (
        <div className="py-10 text-center text-sm text-neutral-400">
          尚無時段分佈資料
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <th className="text-left py-2.5 px-3 text-xs font-semibold text-neutral-600 bg-neutral-50 border border-neutral-200 whitespace-nowrap">
                  時段與地點
                </th>
                {dates.map((dateKey) => {
                  const isActive = selectedDate === dateKey;
                  return (
                    <th
                      key={dateKey}
                      className={`py-2.5 px-3 text-center text-xs font-semibold border border-neutral-200 whitespace-nowrap transition-colors ${
                        isActive
                          ? 'bg-neutral-900 text-white'
                          : 'bg-neutral-50 text-neutral-700'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectDate(isActive ? 'all' : dateKey)}
                        className="w-full cursor-pointer whitespace-nowrap"
                      >
                        {dateKey}
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {slots.map((slotLabel) => (
                <tr key={slotLabel}>
                  <th className="text-left py-3 px-3 text-xs font-medium text-neutral-800 bg-neutral-50/50 border border-neutral-200 whitespace-nowrap">
                    {slotLabel}
                  </th>
                  {dates.map((dateKey) => {
                    const cell = matrix.get(`${slotLabel}__${dateKey}`);
                    const people = cell?.peopleCount ?? 0;
                    const packs = cell?.packCount ?? 0;
                    const ratio = people / maxPeople;
                    const isDateActive = selectedDate === dateKey;

                    // Smooth intensity using mulled wine crimson (#9F1239)
                    const bgStyle =
                      people === 0
                        ? '#FFFFFF'
                        : `rgba(159, 18, 57, ${(0.14 + ratio * 0.78).toFixed(2)})`;
                    const isDarkText = people === 0 || ratio <= 0.52;

                    return (
                      <td
                        key={`${slotLabel}__${dateKey}`}
                        className={`p-0 border border-neutral-200 ${
                          isDateActive ? 'ring-1 ring-inset ring-neutral-900/40' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectDate(dateKey)}
                          title={
                            people > 0
                              ? `${dateKey} · ${slotLabel}：${cell?.names.join('、')}（點擊切至該日）`
                              : `${dateKey} · ${slotLabel}：目前無人預約（點擊切至該日）`
                          }
                          style={{ backgroundColor: bgStyle }}
                          className={`w-full min-h-[56px] px-3 py-2 flex flex-col items-center justify-center transition-transform duration-150 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-neutral-900 cursor-pointer ${
                            isDarkText ? 'text-neutral-900' : 'text-white'
                          }`}
                        >
                          {people > 0 ? (
                            <>
                              <span className="text-sm font-semibold font-mono tabular-nums leading-tight">
                                {people} 人
                              </span>
                              <span
                                className={`text-[11px] font-mono tabular-nums mt-0.5 ${
                                  isDarkText ? 'text-neutral-600' : 'text-white/85'
                                }`}
                              >
                                {packs} 包
                              </span>
                            </>
                          ) : (
                            <span className="text-xs text-neutral-300 font-mono">—</span>
                          )}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
