import { CookieOrder, DashboardFilters, FLAVOR_META } from '../types/order';
import { calculateCookiePrice } from './pricing';

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildFilteredCsv(orders: CookieOrder[]): string {
  const headers = [
    '面交狀態',
    '面交日期',
    '面交時段',
    '面交地點',
    '姓名／暱稱',
    '聯絡方式',
    '濃郁巧克力（包）',
    '紅酒蔓越莓（包）',
    '綜合混合（包）',
    '總包數',
    '應收金額（元）',
    '備註／待確認',
    '填單時間',
  ];

  const lines = [headers.map(escapeCsvCell).join(',')];

  for (const o of orders) {
    lines.push(
      [
        o.isPickedUp ? '已面交' : '未面交',
        o.dateKey,
        o.timePeriod,
        o.location,
        o.name,
        o.contact,
        o.chocolate,
        o.cranberry,
        o.mixed,
        o.totalPacks,
        calculateCookiePrice(o.totalPacks),
        o.note,
        o.timestamp,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  // Add subtotal summary row
  const totals = orders.reduce(
    (acc, o) => {
      acc.chocolate += o.chocolate;
      acc.cranberry += o.cranberry;
      acc.mixed += o.mixed;
      acc.total += o.totalPacks;
      acc.amount += calculateCookiePrice(o.totalPacks);
      return acc;
    },
    { chocolate: 0, cranberry: 0, mixed: 0, total: 0, amount: 0 }
  );

  lines.push(
    [
      '小計',
      `共 ${orders.length} 筆`,
      '',
      '',
      '',
      '',
      totals.chocolate,
      totals.cranberry,
      totals.mixed,
      totals.total,
      totals.amount,
      `巧克力 ${totals.chocolate * 8 + totals.mixed * 4} 片 / 蔓越莓 ${totals.cranberry * 8 + totals.mixed * 4} 片`,
      '',
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return '\uFEFF' + lines.join('\r\n');
}

export function buildCopySummaryText(orders: CookieOrder[], filters: DashboardFilters): string {
  const totals = orders.reduce(
    (acc, o) => {
      acc.chocolate += o.chocolate;
      acc.cranberry += o.cranberry;
      acc.mixed += o.mixed;
      acc.total += o.totalPacks;
      acc.amount += calculateCookiePrice(o.totalPacks);
      if (o.isPickedUp) acc.pickedUp += 1;
      return acc;
    },
    { chocolate: 0, cranberry: 0, mixed: 0, total: 0, amount: 0, pickedUp: 0 }
  );

  const filterParts: string[] = [];
  if (filters.date !== 'all') filterParts.push(`日期:${filters.date}`);
  if (filters.location !== 'all') filterParts.push(`地點:${filters.location}`);
  if (filters.flavor !== 'all') filterParts.push(`口味:${FLAVOR_META[filters.flavor].label}`);
  if (filters.status !== 'all') filterParts.push(`狀態:${filters.status === 'completed' ? '已面交' : '未面交'}`);
  if (filters.search.trim()) filterParts.push(`關鍵字:${filters.search.trim()}`);

  const headerLine =
    filterParts.length > 0
      ? `【餅乾面交名單｜${filterParts.join(' / ')}】`
      : '【餅乾面交名單｜全部訂單】';

  const summaryLine = `共 ${orders.length} 筆（已面交 ${totals.pickedUp}）｜總計 ${totals.total} 包・應收 $${totals.amount}（巧克力 ${totals.chocolate}、蔓越莓 ${totals.cranberry}、混合 ${totals.mixed}）`;

  const rowLines = orders.map((o, idx) => {
    const items: string[] = [];
    if (o.chocolate > 0) items.push(`巧${o.chocolate}`);
    if (o.cranberry > 0) items.push(`蔓${o.cranberry}`);
    if (o.mixed > 0) items.push(`混${o.mixed}${o.needsConfirmation ? '(6+待確認)' : ''}`);
    const statusMark = o.isPickedUp ? '[已面交]' : '[未面交]';
    const price = calculateCookiePrice(o.totalPacks);
    const notePart = o.note ? `｜備註：${o.note}` : '';
    return `${idx + 1}. ${statusMark} ${o.name}｜${o.dateKey} ${o.location}｜${items.join(' + ')}（共${o.totalPacks}包・$${price}）${notePart}`;
  });

  return [headerLine, summaryLine, '---', ...rowLines].join('\n');
}

export function triggerFileDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Generates a self-contained single-file HTML dashboard ("餅乾訂單儀表板.html")
 * embedding the current dataset and pickup states so it works completely offline.
 */
export function buildStandaloneHtml(orders: CookieOrder[], rawCsv: string): string {
  const embeddedData = JSON.stringify({ orders, rawCsv }).replace(/<\//g, '<\\/');

  return `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>餅乾訂單儀表板</title>
<style>
  :root {
    --bg: #F8F9FA;
    --surface: #FFFFFF;
    --border: #E5E7EB;
    --text: #111827;
    --muted: #6B7280;
    --choc: #5C3A21;
    --cran: #9F1239;
    --mix: #D97706;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: var(--bg);
    color: var(--text);
    font-family: -apple-system, BlinkMacSystemFont, "Noto Sans TC", "Segoe UI", sans-serif;
    line-height: 1.5;
  }
  .wrap { max-width: 1280px; margin: 0 auto; padding: 24px 20px 56px; }
  header {
    display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px;
    padding-bottom: 16px; border-bottom: 1px solid var(--border); margin-bottom: 20px;
  }
  h1 { font-size: 22px; margin: 0; font-weight: 700; }
  .sub { font-size: 13px; color: var(--muted); margin-top: 2px; }
  .btn {
    border: 1px solid var(--border); background: var(--surface); color: var(--text);
    padding: 8px 14px; border-radius: 8px; font-size: 13px; font-weight: 600; cursor: pointer;
  }
  .btn:hover { background: #F3F4F6; }
  .btn-primary { background: #111827; color: #fff; border-color: #111827; }
  .btn-primary:hover { background: #1F2937; }
  .grid-kpi { display: grid; grid-template-columns: 1fr 1fr 1.65fr; gap: 12px; margin-bottom: 20px; }
  @media (max-width: 900px) { .grid-kpi { grid-template-columns: 1fr; } }
  .card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 16px 18px; }
  .kpi-label { font-size: 12px; color: var(--muted); font-weight: 500; }
  .kpi-val { font-size: 26px; font-weight: 700; font-variant-numeric: tabular-nums; margin-top: 4px; }
  .kpi-sub { font-size: 12px; color: var(--muted); margin-top: 4px; font-variant-numeric: tabular-nums; }
  .inv-row { margin-top: 8px; }
  .inv-top { display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 4px; font-variant-numeric: tabular-nums; }
  .inv-track { height: 10px; background: #F3F4F6; border-radius: 999px; overflow: hidden; border: 1px solid #E5E7EB; }
  .inv-fill { height: 100%; border-radius: 999px; }
  .charts-top { display: grid; grid-template-columns: 1.45fr 1fr; gap: 16px; margin-bottom: 16px; }
  @media (max-width: 900px) { .charts-top { grid-template-columns: 1fr; } }
  .card-title { font-size: 15px; font-weight: 700; margin: 0 0 4px; }
  .card-desc { font-size: 12px; color: var(--muted); margin: 0 0 14px; }
  .legend { display: flex; flex-wrap: wrap; gap: 14px; font-size: 12px; margin-bottom: 10px; }
  .legend-item { display: inline-flex; align-items: center; gap: 6px; }
  .swatch { width: 10px; height: 10px; border-radius: 2px; display: inline-block; }
  .heatmap-table { width: 100%; border-collapse: collapse; font-size: 13px; }
  .heatmap-table th, .heatmap-table td { border: 1px solid var(--border); padding: 10px 8px; text-align: center; }
  .heatmap-table th { background: #F9FAFB; font-weight: 600; font-size: 12px; }
  .heatmap-cell { cursor: pointer; transition: opacity 0.15s; font-variant-numeric: tabular-nums; }
  .heatmap-cell:hover { outline: 2px solid #111827; outline-offset: -2px; }
  .filters { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 14px; }
  select, input[type="text"] {
    border: 1px solid var(--border); border-radius: 8px; padding: 7px 10px; font-size: 13px; background: #fff;
  }
  .seg { display: inline-flex; background: #F3F4F6; padding: 3px; border-radius: 8px; gap: 2px; }
  .seg button {
    border: none; background: transparent; padding: 5px 10px; border-radius: 6px; font-size: 12px; cursor: pointer; font-weight: 500;
  }
  .seg button.active { background: #fff; color: #111827; box-shadow: 0 1px 2px rgba(0,0,0,0.08); }
  .subtotal-bar {
    display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px;
    background: #F9FAFB; border: 1px solid var(--border); border-radius: 10px; padding: 12px 14px; margin-bottom: 12px; font-size: 13px;
  }
  table.orders { width: 100%; border-collapse: collapse; font-size: 13px; }
  table.orders th {
    text-align: left; padding: 10px 10px; border-bottom: 1px solid var(--border); color: var(--muted); font-weight: 600; font-size: 12px;
  }
  table.orders td { padding: 10px 10px; border-bottom: 1px solid var(--border); vertical-align: middle; font-variant-numeric: tabular-nums; }
  table.orders tr:hover { background: #F9FAFB; }
  .num { text-align: right; font-family: ui-monospace, monospace; }
  .status-btn {
    border: 1px solid var(--border); border-radius: 6px; padding: 4px 10px; font-size: 12px; font-weight: 600; cursor: pointer; background: #fff;
  }
  .status-btn.done { background: #ECFDF5; color: #065F46; border-color: #A7F3D0; }
  .warn { color: #B45309; font-size: 12px; font-weight: 600; }
  .modal-bg {
    position: fixed; inset: 0; background: rgba(17,24,39,0.45); display: none; align-items: center; justify-content: center; padding: 16px;
  }
  .modal-bg.open { display: flex; }
  .modal { background: #fff; border-radius: 12px; max-width: 640px; width: 100%; padding: 20px; border: 1px solid var(--border); }
  textarea { width: 100%; height: 180px; border: 1px solid var(--border); border-radius: 8px; padding: 10px; font-size: 12px; font-family: monospace; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <h1>餅乾訂單儀表板</h1>
      <div class="sub">自動化備料圖表、時段熱力圖與面交篩選系統（可離線單檔運作）</div>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <button class="btn" onclick="openImport()">匯入新 CSV</button>
      <button class="btn" onclick="copyFiltered()">複製篩選名單</button>
      <button class="btn btn-primary" onclick="exportCsv()">匯出篩選 CSV</button>
    </div>
  </header>

  <div class="grid-kpi" id="kpiGrid"></div>

  <div class="charts-top">
    <div class="card">
      <h2 class="card-title">每天要出幾包</h2>
      <p class="card-desc">依面交日堆疊三種口味包數，點擊長條可直接篩選該日</p>
      <div class="legend">
        <span class="legend-item"><span class="swatch" style="background:var(--choc)"></span>濃郁巧克力</span>
        <span class="legend-item"><span class="swatch" style="background:var(--cran)"></span>紅酒蔓越莓</span>
        <span class="legend-item"><span class="swatch" style="background:var(--mix)"></span>綜合混合</span>
      </div>
      <div id="dailyBarChart"></div>
    </div>
    <div class="card">
      <h2 class="card-title">口味比例</h2>
      <p class="card-desc">三種口味總包數與百分比，點擊色塊或圖例可篩選口味</p>
      <div id="flavorDonutChart"></div>
    </div>
  </div>

  <div class="card" style="margin-bottom:16px;">
    <h2 class="card-title">時段熱力圖</h2>
    <p class="card-desc">橫軸為面交日期、縱軸為時段與地點，顏色越深人數越多；點格子直接切到該日</p>
    <div style="overflow-x:auto;" id="heatmapContainer"></div>
  </div>

  <div class="card">
    <h2 class="card-title">面交名單與多維度篩選</h2>
    <p class="card-desc">篩選條件會即時連動下方名單、小計、複製與匯出 CSV</p>
    <div class="filters">
      <select id="filterDate" onchange="state.date=this.value;render();"></select>
      <select id="filterLoc" onchange="state.location=this.value;render();"></select>
      <select id="filterFlavor" onchange="state.flavor=this.value;render();">
        <option value="all">全部口味</option>
        <option value="chocolate">濃郁巧克力</option>
        <option value="cranberry">紅酒蔓越莓</option>
        <option value="mixed">綜合混合</option>
      </select>
      <div class="seg" id="statusSeg">
        <button data-v="all" onclick="state.status='all';render();">全部</button>
        <button data-v="pending" onclick="state.status='pending';render();">未面交</button>
        <button data-v="completed" onclick="state.status='completed';render();">已面交</button>
      </div>
      <input type="text" id="filterSearch" placeholder="搜尋姓名、聯絡或備註..." oninput="state.search=this.value;render();" />
      <button class="btn" onclick="resetFilters()">重設篩選</button>
    </div>

    <div class="subtotal-bar" id="subtotalBar"></div>
    <div style="overflow-x:auto;">
      <table class="orders">
        <thead>
          <tr>
            <th>面交狀態</th>
            <th>面交日期</th>
            <th>時段與地點</th>
            <th>姓名／暱稱</th>
            <th class="num">巧克力</th>
            <th class="num">蔓越莓</th>
            <th class="num">混合</th>
            <th class="num">合計</th>
            <th class="num">金額</th>
            <th>備註</th>
          </tr>
        </thead>
        <tbody id="ordersBody"></tbody>
      </table>
    </div>
  </div>
</div>

<div class="modal-bg" id="importModal">
  <div class="modal">
    <h3 style="margin:0 0 8px;">貼上或上傳 Google 表單 CSV</h3>
    <p style="font-size:12px;color:#6B7280;margin:0 0 10px;">支援含換行表頭之標準 Google 表單匯出 CSV</p>
    <input type="file" accept=".csv" onchange="readFile(event)" style="margin-bottom:10px;" />
    <textarea id="csvInput" placeholder="在此貼上 CSV 內容..."></textarea>
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
      <button class="btn" onclick="closeImport()">取消</button>
      <button class="btn btn-primary" onclick="applyCsv()">套用資料</button>
    </div>
  </div>
</div>

<script>
const BOOTSTRAP = ${embeddedData};
const STORAGE_KEY = 'cookie_dashboard_standalone_v1';
const calcPrice = p => Math.floor((p||0)/2)*105 + ((p||0)%2)*70;
let orders = BOOTSTRAP.orders;
let state = { date: 'all', location: 'all', flavor: 'all', status: 'all', search: '' };

try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  if (saved.orders) orders = saved.orders;
  if (saved.pickedUp) {
    orders = orders.map(o => ({ ...o, isPickedUp: !!saved.pickedUp[o.id] }));
  }
} catch {}

function saveLocal() {
  const pickedUp = {};
  orders.forEach(o => { if (o.isPickedUp) pickedUp[o.id] = true; });
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ orders, pickedUp }));
}

function getFiltered() {
  return orders.filter(o => {
    if (state.date !== 'all' && o.dateKey !== state.date) return false;
    if (state.location !== 'all' && o.location !== state.location) return false;
    if (state.flavor !== 'all' && o[state.flavor] <= 0) return false;
    if (state.status === 'completed' && !o.isPickedUp) return false;
    if (state.status === 'pending' && o.isPickedUp) return false;
    if (state.search.trim()) {
      const q = state.search.trim().toLowerCase();
      const hay = (o.name + ' ' + o.contact + ' ' + o.note + ' ' + o.location).toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function togglePickup(id) {
  orders = orders.map(o => o.id === id ? { ...o, isPickedUp: !o.isPickedUp } : o);
  saveLocal();
  render();
}

function resetFilters() {
  state = { date: 'all', location: 'all', flavor: 'all', status: 'all', search: '' };
  document.getElementById('filterSearch').value = '';
  render();
}

function render() {
  const filtered = getFiltered();
  const dates = Array.from(new Set(orders.map(o => o.dateKey))).sort((a,b) => {
    const oa = orders.find(x => x.dateKey === a);
    const ob = orders.find(x => x.dateKey === b);
    return (oa?.dateSortValue||9999) - (ob?.dateSortValue||9999);
  });
  const locs = Array.from(new Set(orders.map(o => o.location)));

  const dateSel = document.getElementById('filterDate');
  dateSel.innerHTML = '<option value="all">全部日期</option>' + dates.map(d => '<option value="'+d+'">'+d+'</option>').join('');
  dateSel.value = state.date;

  const locSel = document.getElementById('filterLoc');
  locSel.innerHTML = '<option value="all">全部地點</option>' + locs.map(l => '<option value="'+l+'">'+l+'</option>').join('');
  locSel.value = state.location;

  document.getElementById('filterFlavor').value = state.flavor;
  document.querySelectorAll('#statusSeg button').forEach(b => {
    b.classList.toggle('active', b.dataset.v === state.status);
  });

  const allStats = orders.reduce((a, o) => {
    const amt = calcPrice(o.totalPacks);
    a.packs += o.totalPacks; a.choc += o.chocolate; a.cran += o.cranberry; a.mix += o.mixed; a.amount += amt;
    if (o.isPickedUp) { a.done++; a.collected += amt; }
    return a;
  }, { packs: 0, choc: 0, cran: 0, mix: 0, done: 0, amount: 0, collected: 0 });

  const invLimit = 20;
  const invRows = [
    ['濃郁巧克力', allStats.choc, '#5C3A21'],
    ['紅酒蔓越莓', allStats.cran, '#9F1239'],
    ['混合（各4片）', allStats.mix, '#D97706'],
  ].map(([label, ordered, color]) => {
    const rem = invLimit - ordered;
    const pct = Math.min(100, Math.max(0, (ordered / invLimit) * 100));
    const remHtml = rem > 0
      ? '<span style="color:#047857;font-weight:600;">剩 ' + rem + ' 包</span>'
      : rem === 0
      ? '<span style="color:#B45309;font-weight:600;">剩 0 包（已滿）</span>'
      : '<span style="color:#DC2626;font-weight:600;">超額 ' + Math.abs(rem) + ' 包</span>';
    return '<div class="inv-row">' +
      '<div class="inv-top"><span style="font-weight:600;">' + label + '</span><span style="font-family:monospace;">已訂 ' + ordered + ' 包 ／ ' + remHtml + '</span></div>' +
      '<div class="inv-track"><div class="inv-fill" style="width:' + pct + '%;background:' + (rem < 0 ? '#DC2626' : color) + '"></div></div>' +
    '</div>';
  }).join('');

  document.getElementById('kpiGrid').innerHTML =
    '<div class="card"><div class="kpi-label">有效訂單總數</div><div class="kpi-val">' + orders.length + ' 筆</div><div class="kpi-sub">已面交 ' + allStats.done + ' 筆 / 未面交 ' + (orders.length - allStats.done) + ' 筆</div></div>' +
    '<div class="card"><div class="kpi-label">總預購包數與應收</div><div class="kpi-val">' + allStats.packs + ' 包 · $' + allStats.amount + '</div><div class="kpi-sub">已收 $' + allStats.collected + ' / 待收 $' + (allStats.amount - allStats.collected) + '</div></div>' +
    '<div class="card"><div class="kpi-label">各口味剩餘包數（每種限量 20 包）</div>' + invRows + '</div>';

  // Bar Chart
  const byDate = dates.map(d => {
    const list = orders.filter(o => o.dateKey === d);
    return {
      date: d,
      choc: list.reduce((s,x)=>s+x.chocolate,0),
      cran: list.reduce((s,x)=>s+x.cranberry,0),
      mix: list.reduce((s,x)=>s+x.mixed,0),
      total: list.reduce((s,x)=>s+x.totalPacks,0),
    };
  });
  const maxTotal = Math.max(1, ...byDate.map(d => d.total));
  const barW = 48, gap = 28, h = 160, padT = 24, padB = 34;
  const svgW = Math.max(320, byDate.length * (barW + gap) + 30);
  const barsSvg = byDate.map((d, i) => {
    const x = 20 + i * (barW + gap);
    const scale = h / maxTotal;
    const hC = d.choc * scale, hR = d.cran * scale, hM = d.mix * scale;
    const yM = padT + h - hM;
    const yR = yM - hR;
    const yC = yR - hC;
    const active = state.date === d.date;
    return '<g style="cursor:pointer" onclick="state.date=(state.date===\\''+d.date+'\\'?\\'all\\':\\''+d.date+'\\');render();">' +
      (active ? '<rect x="'+(x-5)+'" y="8" width="'+(barW+10)+'" height="'+(h+padT+10)+'" rx="6" fill="#F3F4F6" stroke="#111827" stroke-width="1"/>' : '') +
      '<rect x="'+x+'" y="'+yC+'" width="'+barW+'" height="'+hC+'" fill="#5C3A21"/>' +
      '<rect x="'+x+'" y="'+yR+'" width="'+barW+'" height="'+hR+'" fill="#9F1239"/>' +
      '<rect x="'+x+'" y="'+yM+'" width="'+barW+'" height="'+hM+'" fill="#D97706"/>' +
      '<text x="'+(x+barW/2)+'" y="'+(yC-6)+'" text-anchor="middle" font-size="12" font-weight="700" fill="#111827">'+d.total+' 包</text>' +
      '<text x="'+(x+barW/2)+'" y="'+(padT+h+20)+'" text-anchor="middle" font-size="11" fill="#4B5563">'+d.date+'</text>' +
    '</g>';
  }).join('');
  document.getElementById('dailyBarChart').innerHTML = '<svg width="100%" viewBox="0 0 '+svgW+' '+(padT+h+padB)+'">'+barsSvg+'</svg>';

  // Donut Chart
  const totalFlavors = Math.max(1, allStats.choc + allStats.cran + allStats.mix);
  const slices = [
    { k:'chocolate', label:'濃郁巧克力', val: allStats.choc, color:'#5C3A21' },
    { k:'cranberry', label:'紅酒蔓越莓', val: allStats.cran, color:'#9F1239' },
    { k:'mixed', label:'綜合混合', val: allStats.mix, color:'#D97706' },
  ];
  let accPct = 0;
  const r = 54, circ = 2 * Math.PI * r;
  const circles = slices.map(s => {
    const pct = s.val / totalFlavors;
    const dash = pct * circ;
    const offset = -accPct * circ;
    accPct += pct;
    return '<circle r="'+r+'" cx="75" cy="75" fill="transparent" stroke="'+s.color+'" stroke-width="24" stroke-dasharray="'+dash+' '+(circ-dash)+'" stroke-dashoffset="'+offset+'" style="cursor:pointer" onclick="state.flavor=(state.flavor===\\''+s.k+'\\'?\\'all\\':\\''+s.k+'\\');render();"/>';
  }).join('');
  const legendHtml = slices.map(s => {
    const pct = Math.round((s.val / totalFlavors) * 100);
    return '<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;cursor:pointer;border-bottom:1px solid #F3F4F6;" onclick="state.flavor=(state.flavor===\\''+s.k+'\\'?\\'all\\':\\''+s.k+'\\');render();">' +
      '<span style="display:flex;align-items:center;gap:8px;font-size:13px;"><span class="swatch" style="background:'+s.color+'"></span>'+s.label+'</span>' +
      '<span style="font-family:monospace;font-size:13px;font-weight:600;">'+s.val+' 包 ('+pct+'%)</span></div>';
  }).join('');
  document.getElementById('flavorDonutChart').innerHTML =
    '<div style="display:flex;align-items:center;gap:20px;flex-wrap:wrap;">' +
      '<svg width="150" height="150" viewBox="0 0 150 150" style="transform:rotate(-90deg)">'+circles+'<text x="75" y="75" transform="rotate(90 75 75)" text-anchor="middle" dominant-baseline="middle" font-size="16" font-weight="700" fill="#111827">'+allStats.packs+' 包</text></svg>' +
      '<div style="flex:1;min-width:160px;">'+legendHtml+'</div>' +
    '</div>';

  // Heatmap
  const slots = Array.from(new Set(orders.map(o => o.slotLabel)));
  let maxPeople = 1;
  slots.forEach(sl => dates.forEach(dt => {
    const c = orders.filter(o => o.slotLabel === sl && o.dateKey === dt).length;
    if (c > maxPeople) maxPeople = c;
  }));
  const hmRows = slots.map(sl => {
    const tds = dates.map(dt => {
      const cellOrders = orders.filter(o => o.slotLabel === sl && o.dateKey === dt);
      const cnt = cellOrders.length;
      const pks = cellOrders.reduce((s,x)=>s+x.totalPacks,0);
      const ratio = cnt / maxPeople;
      const bg = cnt === 0 ? '#FFFFFF' : 'rgba(159, 18, 57, '+(0.12 + ratio * 0.78).toFixed(2)+')';
      const fg = ratio > 0.55 && cnt > 0 ? '#FFFFFF' : '#111827';
      return '<td class="heatmap-cell" style="background:'+bg+';color:'+fg+'" onclick="state.date=\\''+dt+'\\';render();">'+(cnt>0 ? '<strong>'+cnt+' 人</strong><div style="font-size:11px;opacity:0.85">'+pks+' 包</div>' : '<span style="color:#D1D5DB">—</span>')+'</td>';
    }).join('');
    return '<tr><th style="text-align:left;white-space:nowrap;">'+sl+'</th>'+tds+'</tr>';
  }).join('');
  document.getElementById('heatmapContainer').innerHTML =
    '<table class="heatmap-table"><thead><tr><th style="text-align:left;">時段與地點</th>'+dates.map(d=>'<th>'+d+'</th>').join('')+'</tr></thead><tbody>'+hmRows+'</tbody></table>';

  // Subtotal & Table
  const fStats = filtered.reduce((a,o)=>{
    const amt = calcPrice(o.totalPacks);
    a.choc+=o.chocolate; a.cran+=o.cranberry; a.mix+=o.mixed; a.packs+=o.totalPacks; a.amount+=amt;
    if (o.isPickedUp) { a.done++; a.collected+=amt; }
    return a;
  }, {choc:0,cran:0,mix:0,packs:0,done:0,amount:0,collected:0});
  document.getElementById('subtotalBar').innerHTML =
    '<div><strong>篩選小計：</strong>'+filtered.length+' 筆訂單（已面交 '+fStats.done+' 筆）｜共 <strong>'+fStats.packs+'</strong> 包 · 應收 <strong>$'+fStats.amount+'</strong>（已收 $'+fStats.collected+'）</div>' +
    '<div style="font-family:monospace;font-size:12px;">巧克力 '+fStats.choc+' 包 · 蔓越莓 '+fStats.cran+' 包 · 混合 '+fStats.mix+' 包</div>';

  document.getElementById('ordersBody').innerHTML = filtered.length === 0
    ? '<tr><td colspan="10" style="text-align:center;padding:28px;color:#6B7280;">沒有符合目前篩選條件的訂單</td></tr>'
    : filtered.map(o => '<tr>' +
      '<td><button class="status-btn '+(o.isPickedUp?'done':'')+'" onclick="togglePickup(\\''+o.id.replace(/'/g,"\\\\'")+'\\')">'+(o.isPickedUp?'已面交':'未面交')+'</button></td>' +
      '<td style="white-space:nowrap;">'+o.dateKey+'</td>' +
      '<td style="white-space:nowrap;">'+o.slotLabel+'</td>' +
      '<td><strong>'+o.name+'</strong><div style="font-size:11px;color:#6B7280;">'+(o.contact||'')+'</div></td>' +
      '<td class="num">'+(o.chocolate||'—')+'</td>' +
      '<td class="num">'+(o.cranberry||'—')+'</td>' +
      '<td class="num">'+(o.mixed||'—')+'</td>' +
      '<td class="num"><strong>'+o.totalPacks+'</strong></td>' +
      '<td class="num"><strong>$'+calcPrice(o.totalPacks)+'</strong></td>' +
      '<td>'+(o.needsConfirmation?'<span class="warn">'+o.note+'</span>':(o.note||'<span style="color:#D1D5DB">—</span>'))+'</td>' +
    '</tr>').join('');
}

function copyFiltered() {
  const f = getFiltered();
  const text = f.map((o,i) => (i+1)+'. ['+(o.isPickedUp?'已面交':'未面交')+'] '+o.name+' | '+o.dateKey+' '+o.location+' | 巧'+o.chocolate+' 蔓'+o.cranberry+' 混'+o.mixed+' (共'+o.totalPacks+'包・$'+calcPrice(o.totalPacks)+')'+(o.note?' | '+o.note:'')).join('\\n');
  navigator.clipboard.writeText(text).then(() => {
    const btn = document.querySelector('button[onclick="copyFiltered()"]');
    if (btn) { const orig = btn.textContent; btn.textContent = '已複製 ' + f.length + ' 筆'; setTimeout(() => { btn.textContent = orig; }, 1800); }
  });
}

function exportCsv() {
  const f = getFiltered();
  const rows = [['面交狀態','面交日期','時段地點','姓名','聯絡方式','巧克力','蔓越莓','混合','總包數','應收金額','備註']];
  f.forEach(o => rows.push([o.isPickedUp?'已面交':'未面交',o.dateKey,o.slotLabel,o.name,o.contact,o.chocolate,o.cranberry,o.mixed,o.totalPacks,calcPrice(o.totalPacks),o.note]));
  const csv = '\\uFEFF' + rows.map(r => r.map(c => '"'+String(c).replace(/"/g,'""')+'"').join(',')).join('\\r\\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], {type:'text/csv;charset=utf-8;'}));
  a.download = '餅乾訂單_篩選匯出.csv';
  a.click();
}

function openImport() { document.getElementById('importModal').classList.add('open'); }
function closeImport() { document.getElementById('importModal').classList.remove('open'); }
function readFile(e) {
  const file = e.target.files[0]; if (!file) return;
  const r = new FileReader(); r.onload = () => { document.getElementById('csvInput').value = r.result; };
  r.readAsText(file, 'utf-8');
}
function applyCsv() {
  const raw = document.getElementById('csvInput').value;
  if (!raw.trim()) return;
  // Simple RFC 4180 parser
  const rows = []; let row = [], field = '', q = false;
  for (let i=0;i<raw.length;i++){
    const c=raw[i], n=raw[i+1];
    if(q){ if(c==='"'&&n==='"'){field+='"';i++;} else if(c==='"'){q=false;} else field+=c; }
    else { if(c==='"')q=true; else if(c===','){row.push(field);field='';} else if(c==='\\r'&&n==='\\n'){row.push(field);rows.push(row);row=[];field='';i++;} else if(c==='\\n'||c==='\\r'){row.push(field);rows.push(row);row=[];field='';} else field+=c; }
  }
  if(field||row.length){row.push(field);rows.push(row);}
  const clean = rows.filter(r=>r.some(c=>c.trim()!==''));
  if(clean.length<2) return;
  const parsed = [];
  for(let i=1;i<clean.length;i++){
    const c = clean[i];
    if(!c[1] && !c[0]) continue;
    const pNum = s => /6\\s*包以上/.test(s||'') ? 6 : (parseInt((s||'').match(/\\d+/)?.[0]||'0',10)||0);
    const choc = pNum(c[3]), cran = pNum(c[4]), mix = pNum(c[11]);
    let loc = '其他地點', tp = '未指定時段', ds = '';
    if(c[5]){loc='女宿門口';tp='中午 12:10–13:00';ds=c[5];}
    else if(c[7]){loc='女宿二樓冰箱';tp='晚上 20:00–20:30';ds=c[7];}
    else if(c[8]){loc='林美寮交誼廳';tp='晚上 20:00–20:30';ds=c[8];}
    const dm = ds.match(/(\\d{1,2}\\/\\d{1,2}(?:[（(][一二三四五六日][）)])?)/);
    const dateKey = dm ? dm[1].replace('(','（').replace(')','）') : '未指定日期';
    const dsm = ds.match(/(\\d{1,2})\\/(\\d{1,2})/);
    const dateSortValue = dsm ? parseInt(dsm[1])*100+parseInt(dsm[2]) : 9999;
    parsed.push({
      id: (c[0]||i)+'_'+(c[1]||''),
      name: c[1]||'未具名', contact: c[2]||'',
      chocolate: choc, cranberry: cran, mixed: mix, totalPacks: choc+cran+mix,
      dateKey, dateSortValue, location: loc, timePeriod: tp, slotLabel: tp+' · '+loc,
      note: /6\\s*包以上/.test(c[11]||'') ? '選填「6 包以上」，暫計 6 包' : '',
      needsConfirmation: /6\\s*包以上/.test(c[11]||''),
      isPickedUp: false
    });
  }
  orders = parsed; saveLocal(); resetFilters(); closeImport();
}

render();
</script>
</body>
</html>`;
}
