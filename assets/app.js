/* NSE Stock Predictor: static single-page site. Data comes from data/latest.json, data/track.json, data/stocks/<SYM>.json */
"use strict";
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const cssv = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const fmtP = (x, d = 1) => x == null || !isFinite(x) ? "–" : (x * 100).toFixed(d) + "%";
const fmtS = (x, d = 1) => x == null || !isFinite(x) ? "–" : (x > 0 ? "+" : "") + (x * 100).toFixed(d) + "%";
const cls = x => x == null ? "muted" : x > 0 ? "pos" : x < 0 ? "neg" : "";
const fmtN = (x, d = 0) => x == null || !isFinite(x) ? "–" : Number(x).toLocaleString("en-IN", { maximumFractionDigits: d, minimumFractionDigits: d });
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch (e) { return d } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) { } } };

let D = null, BY = {}, charts = [];
const MODELS = [
  { k: "best21", label: "Best 21-day", days: 21, mix: true },
  { k: "best10", label: "Best 10-day", days: 10, mix: true },
  { k: "2", label: "2 days", days: 2 }, { k: "3", label: "3 days", days: 3 }, { k: "5", label: "5 days", days: 5 },
  { k: "7", label: "7 days", days: 7 }, { k: "10", label: "10 days", days: 10 }, { k: "21", label: "21 days", days: 21 }];
const MBY = Object.fromEntries(MODELS.map(m => [m.k, m]));
const sc = (s, k) => (MBY[k].mix ? s[k] : s.h[k]);                 // {score,pct,rank}
const hz = (s, k) => s.h[String(MBY[k].days)];                     // expected move, range, chance
function reliability(k) {
  const t = D.test, key = MBY[k].mix ? k : k, dsr = t.deflated_sharpe[MBY[k].mix ? String(MBY[k].days) : k];
  if (MBY[k].days <= 3) return { cls: "weak", txt: "Costs eat the edge", tip: "Good ranking, but trading this often lost to holding all stocks equally after costs in the 2022-26 test." };
  if (dsr >= .5) return { cls: "good", txt: "Held up in testing", tip: "Beat an equal-weight portfolio after costs and passed the deflated Sharpe check in 2022-26." };
  return { cls: "weak", txt: "Unproven", tip: "Ranks stocks well, but the after-cost profit could still be luck once all tried strategies are counted." };
}

/* ---------- charts ---------- */
function ec(el) { const c = echarts.init(el, null, { renderer: "svg" }); charts.push(c); return c; }
function baseOpt() {
  const t = cssv("--text-2"), g = cssv("--border");
  return {
    textStyle: { color: t, fontFamily: "system-ui, sans-serif" }, animationDuration: 300,
    grid: { left: 48, right: 16, top: 28, bottom: 32, containLabel: true },
    tooltip: { trigger: "axis", backgroundColor: cssv("--surface"), borderColor: g, textStyle: { color: cssv("--text") }, confine: true },
    xAxis: { axisLine: { lineStyle: { color: g } }, axisTick: { show: false }, axisLabel: { color: t }, splitLine: { show: false } },
    yAxis: { axisLine: { show: false }, axisLabel: { color: t }, splitLine: { lineStyle: { color: g, type: "dashed" } } },
    legend: { textStyle: { color: t }, top: 0, icon: "roundRect", itemWidth: 12, itemHeight: 8 }
  };
}
const merge = (a, b) => { for (const k in b) a[k] = (b[k] && typeof b[k] === "object" && !Array.isArray(b[k]) && a[k] && typeof a[k] === "object") ? merge({ ...a[k] }, b[k]) : b[k]; return a; };
const SER = () => [cssv("--s1"), cssv("--s2"), cssv("--s3"), cssv("--s4")];
window.addEventListener("resize", () => charts.forEach(c => c.resize()));

/* ---------- shared bits ---------- */
function starBtn(sym) { const on = store.get("wl", []).includes(sym); return `<button class="star ${on ? "on" : ""}" data-star="${esc(sym)}" title="${on ? "Remove from" : "Add to"} watchlist" aria-label="Watchlist ${esc(sym)}">${on ? "★" : "☆"}</button>`; }
document.addEventListener("click", e => {
  const b = e.target.closest("[data-star]"); if (!b) return; e.preventDefault(); e.stopPropagation();
  const s = b.dataset.star, wl = store.get("wl", []), i = wl.indexOf(s); i >= 0 ? wl.splice(i, 1) : wl.push(s); store.set("wl", wl);
  b.classList.toggle("on", i < 0); b.textContent = i < 0 ? "★" : "☆";
});
function pctBar(p) { return `<span class="bar"><i style="width:${Math.max(2, p)}%"></i></span>${p.toFixed(0)}`; }
function filterBar(st, onChange, extra = "") {
  const sectors = [...new Set(D.stocks.map(s => s.sector))].sort();
  const html = `<div class="filters">
    <label>Sector <select data-f="sector"><option value="">All</option>${sectors.map(x => `<option ${st.sector === x ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>
    <label title="Median daily traded value over 60 days">Min traded ₹ crore/day <input type="number" min="0" step="5" data-f="liq" value="${st.liq}"></label>
    <label title="Expected yearly volatility">Max volatility % <input type="number" min="0" step="5" data-f="vol" value="${st.vol}"></label>
    <label><input type="checkbox" data-f="nofall" ${st.nofall ? "checked" : ""}> Hide stocks in a deep fall</label>${extra}</div>`;
  const wrap = document.createElement("div"); wrap.innerHTML = html;
  wrap.querySelectorAll("[data-f]").forEach(el => el.addEventListener("input", () => {
    const f = el.dataset.f; st[f] = el.type === "checkbox" ? el.checked : el.type === "number" ? Number(el.value || 0) : el.value; store.set("filters", st); onChange();
  }));
  return wrap.firstElementChild;
}
const passes = (s, st) => (!st.sector || s.sector === st.sector) && (s.turnover_cr ?? 0) >= (st.liq || 0) && (!st.vol || (s.vol ?? 0) * 100 <= st.vol) && (!st.nofall || !s.fall);
function modelChips(cur, onPick) {
  const el = document.createElement("div"); el.className = "chips";
  el.innerHTML = MODELS.map(m => `<button class="chip ${m.k === cur ? "on" : ""}" data-m="${m.k}">${m.label}</button>`).join("");
  el.addEventListener("click", e => { const b = e.target.closest("[data-m]"); if (!b) return; el.querySelectorAll(".chip").forEach(c => c.classList.toggle("on", c === b)); onPick(b.dataset.m); });
  return el;
}

/* ---------- pages ---------- */
const R = {};
R.home = () => {
  const st = store.get("filters", { sector: "", liq: 5, vol: 0, nofall: false }); let mk = store.get("model", "best21"), topN = 25;
  const m = D.market, n5 = m.nifty500, r1 = n5.length > 21 ? n5[n5.length - 1] / n5[n5.length - 22] - 1 : null;
  app.innerHTML = `
  <div class="hero"><h1 style="font-size:22px">Today's top picks</h1><span class="asof">Prices up to ${esc(D.as_of)} · ${D.n} NSE stocks · updated ${esc(D.generated.replace("T", " ").replace("+00:00", ""))} UTC</span></div>
  <div class="banner">Rankings say which stocks the models expect to beat the Nifty 500 over the chosen horizon, relative to each other. They are research output, not advice. In the 2022-26 test, 10- and 21-day picks held up after costs; 2-3-day picks did not.</div>
  <div class="grid g4" style="margin-bottom:14px">
    <div class="card tile"><div class="lab">Nifty 500, last month</div><div class="val ${cls(r1)}">${fmtS(r1)}</div><div class="note">index level, not total return</div></div>
    <div class="card tile"><div class="lab">Stocks up on the day</div><div class="val">${fmtP(m.advancers, 0)}</div><div class="note">of ${D.n} eligible stocks</div></div>
    <div class="card tile"><div class="lab">Test rank IC, 21-day mix</div><div class="val">${D.test.rank_ic.best21.toFixed(3)}</div><div class="note">2022-26; 0 = no skill</div></div>
    <div class="card tile"><div class="lab">Test return, 21-day mix</div><div class="val">${fmtP(D.test.portfolio_net.best21)}/yr</div><div class="note">30 stocks after costs; Nifty 500 ${fmtP(D.test.nifty500)}</div></div>
  </div>
  <div class="card" id="pick"><h2>Ranked stocks</h2><p class="sub">Pick a horizon. "Best 10/21-day" combine three models and were the strongest in testing; the day options come from the multi-horizon model.</p><div id="chips"></div><div id="flt"></div><div id="rel"></div><div class="tw"><table class="t" id="tb"></table></div>
    <div style="margin-top:8px;display:flex;gap:8px;align-items:center"><span class="small">Show</span><select id="topn"><option>25</option><option>50</option><option>100</option><option value="9999">all</option></select></div></div>
  <div class="grid g2" style="margin-top:14px">
    <div class="card"><h2>Expected move against risk</h2><p class="sub">Top 50 of the chosen ranking: expected return above the Nifty 500 over the horizon (y) against expected yearly volatility (x). Hover a dot for the stock.</p><div class="chart tall" id="ch-rr"></div></div>
    <div class="card"><h2>Which sectors the model likes</h2><p class="sub">Average ranking percentile of each sector's stocks; 50 = neutral.</p><div class="chart tall" id="ch-sec"></div></div>
  </div>
  <div class="card" style="margin-top:14px"><h2>Nifty 500 over the past year</h2><p class="sub">Rebased to 100 one year ago.</p><div class="chart short" id="ch-mkt"></div></div>`;
  $("#chips").append(modelChips(mk, k => { mk = k; store.set("model", k); draw(); }));
  $("#flt").append(filterBar(st, () => draw()));
  $("#topn").addEventListener("change", e => { topN = Number(e.target.value); draw(); });
  const rr = ec($("#ch-rr")), secc = ec($("#ch-sec")), mc = ec($("#ch-mkt"));
  mc.setOption(merge(baseOpt(), { legend: { show: false }, grid: { top: 12 }, xAxis: { type: "category", data: m.dates, axisLabel: { formatter: v => v.slice(0, 7) } }, yAxis: { type: "value", scale: true }, series: [{ type: "line", data: n5, showSymbol: false, lineStyle: { width: 2, color: cssv("--s1") }, areaStyle: { opacity: .08, color: cssv("--s1") }, name: "Nifty 500" }] }));
  function draw() {
    const rel = reliability(mk); $("#rel").innerHTML = `<p class="small"><span class="badge ${rel.cls}" title="${esc(rel.tip)}">${rel.txt}</span> ${esc(rel.tip)}</p>`;
    const rows = D.stocks.filter(s => passes(s, st)).sort((a, b) => sc(b, mk).score - sc(a, mk).score);
    const show = rows.slice(0, topN);
    $("#tb").innerHTML = `<thead><tr><th></th><th>#</th><th>Stock</th><th class="num">Percentile</th><th class="num">Expected vs Nifty</th><th class="num">80% range</th><th class="num" title="Model's chance of beating the Nifty 500; it ran about 8 points too high in testing">Chance to beat</th><th class="num">Volatility</th><th class="num">1 month</th><th class="num">₹ cr/day</th></tr></thead><tbody>` +
      show.map((s, i) => { const p = sc(s, mk), h = hz(s, mk); return `<tr><td>${starBtn(s.sym)}</td><td class="muted">${i + 1}</td><td><a class="sym" href="#/stock/${encodeURIComponent(s.sym)}">${esc(s.sym)}</a> <span class="sec">${esc(s.sector)}</span>${s.fall ? ' <span class="badge" title="At least 15% below its 1-year high">deep fall</span>' : ""}</td><td class="num">${pctBar(p.pct)}</td><td class="num ${cls(h.exp)}">${fmtS(h.exp)}</td><td class="num muted">${fmtS(h.lo, 0)} to ${fmtS(h.hi, 0)}</td><td class="num">${fmtP(h.pbeat, 0)}</td><td class="num">${fmtP(s.vol, 0)}</td><td class="num ${cls(s.ret.m1)}">${fmtS(s.ret.m1)}</td><td class="num">${fmtN(s.turnover_cr)}</td></tr>`; }).join("") +
      (show.length ? "" : `<tr><td colspan="10" class="muted">No stocks match these filters.</td></tr>`) + "</tbody>";
    const top = rows.slice(0, 50);
    rr.setOption(merge(baseOpt(), { tooltip: { trigger: "item", formatter: p => `<b>${esc(p.data[2])}</b><br>Expected vs Nifty: ${fmtS(p.data[1] / 100)}<br>Volatility: ${p.data[0].toFixed(0)}%` },
      xAxis: { type: "value", name: "Yearly volatility %", nameLocation: "middle", nameGap: 26, scale: true }, yAxis: { type: "value", name: "Expected vs Nifty %", scale: true },
      series: [{ type: "scatter", symbolSize: 10, itemStyle: { color: cssv("--s1"), borderColor: cssv("--surface"), borderWidth: 2 }, data: top.map(s => [(s.vol ?? 0) * 100, (hz(s, mk).exp ?? 0) * 100, s.sym]) }] }), true);
    rr.off("click"); rr.on("click", p => location.hash = "#/stock/" + encodeURIComponent(p.data[2]));
    const sec = Object.entries(D.stocks.reduce((a, s) => { (a[s.sector] ??= []).push(sc(s, mk).pct); return a; }, {})).map(([k, v]) => [k, v.reduce((x, y) => x + y, 0) / v.length, v.length]).sort((a, b) => a[1] - b[1]);
    secc.setOption(merge(baseOpt(), { grid: { left: 8 }, tooltip: { trigger: "item", formatter: p => `<b>${esc(p.name)}</b><br>Average percentile ${p.value.toFixed(1)}<br>${sec[p.dataIndex][2]} stocks` },
      xAxis: { type: "value", min: 0, max: 100 }, yAxis: { type: "category", data: sec.map(x => x[0]), splitLine: { show: false }, axisTick: { show: false } },
      series: [{ type: "bar", barWidth: "60%", data: sec.map(x => ({ value: x[1], itemStyle: { color: x[1] >= 50 ? cssv("--div-pos") : cssv("--div-neg"), borderRadius: [0, 4, 4, 0] } })), markLine: { silent: true, symbol: "none", lineStyle: { color: cssv("--text-3"), type: "dashed" }, data: [{ xAxis: 50 }], label: { show: false } } }] }), true);
  }
  draw();
};

R.screener = () => {
  const st = store.get("filters", { sector: "", liq: 5, vol: 0, nofall: false });
  app.innerHTML = `<div class="hero"><h1 style="font-size:22px">Screener</h1><span class="asof">All ${D.n} stocks · percentile per horizon (100 = top)</span></div>
  <div class="card"><div id="flt"></div><div class="tw"><table class="t" id="tb"></table></div><p class="legend-note">Click a column to sort. <a href="#" id="csv">Download the filtered list as CSV</a>.</p></div>`;
  const cols = { sym: { v: s => s.sym, asc: true, t: "Stock" }, sector: { v: s => s.sector, asc: true, t: "Sector" }, close: { v: s => s.close, t: "Close ₹" }, m1: { v: s => s.ret.m1, t: "1 month" }, y1: { v: s => s.ret.y1, t: "1 year" }, vol: { v: s => s.vol, t: "Volatility" }, liq: { v: s => s.turnover_cr, t: "₹ cr/day" },
    best21: { v: s => s.best21.pct, t: "Best 21d" }, best10: { v: s => s.best10.pct, t: "Best 10d" }, ...Object.fromEntries(D.horizons.map(h => ["h" + h, { v: s => s.h[h].pct, t: h + "d" }])) };
  let rows = [];
  const table = $("#tb");
  table.innerHTML = `<thead><tr><th></th>${Object.entries(cols).map(([k, c]) => `<th data-k="${k}" class="${["sym", "sector"].includes(k) ? "" : "num"}">${c.t}</th>`).join("")}</tr></thead><tbody></tbody>`;
  const render = () => {
    table.tBodies[0].innerHTML = rows.map(s => `<tr><td>${starBtn(s.sym)}</td><td><a class="sym" href="#/stock/${encodeURIComponent(s.sym)}">${esc(s.sym)}</a></td><td class="sec">${esc(s.sector)}</td><td class="num">${fmtN(s.close, 1)}</td><td class="num ${cls(s.ret.m1)}">${fmtS(s.ret.m1)}</td><td class="num ${cls(s.ret.y1)}">${fmtS(s.ret.y1, 0)}</td><td class="num">${fmtP(s.vol, 0)}</td><td class="num">${fmtN(s.turnover_cr)}</td><td class="num">${s.best21.pct.toFixed(0)}</td><td class="num">${s.best10.pct.toFixed(0)}</td>${D.horizons.map(h => `<td class="num">${s.h[h].pct.toFixed(0)}</td>`).join("")}</tr>`).join("");
  };
  const refresh = () => { rows = D.stocks.filter(s => passes(s, st)).sort((a, b) => b.best21.pct - a.best21.pct); render(); };
  $("#flt").append(filterBar(st, refresh));
  table.querySelectorAll("th[data-k]").forEach(th => { const k = th.dataset.k; th.onclick = () => { const d = th.dataset.dir = th.dataset.dir === "-1" ? "1" : "-1"; rows.sort((a, b) => { const x = cols[k].v(a), y = cols[k].v(b); if (x == null) return 1; if (y == null) return -1; return (x > y ? 1 : x < y ? -1 : 0) * Number(d) * (cols[k].asc ? -1 : 1); }); table.querySelectorAll("th").forEach(h => h.textContent = h.textContent.replace(/ [▲▼]$/, "")); th.textContent += d === "1" ? " ▲" : " ▼"; render(); }; });
  refresh();
  $("#csv").addEventListener("click", e => {
    e.preventDefault(); const head = ["symbol", "sector", "close", "ret_1m", "ret_1y", "volatility", "turnover_cr", "best21_pct", "best10_pct", ...D.horizons.map(h => `h${h}_pct`), ...D.horizons.map(h => `h${h}_expected`)];
    const lines = [head.join(",")].concat(rows.map(s => [s.sym, `"${s.sector}"`, s.close, s.ret.m1, s.ret.y1, s.vol, s.turnover_cr, s.best21.pct, s.best10.pct, ...D.horizons.map(h => s.h[h].pct), ...D.horizons.map(h => s.h[h].exp)].join(",")));
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" })); a.download = `nse_predictions_${D.as_of}.csv`; a.click();
  });
};

R.sectors = () => {
  const secs = [...new Set(D.stocks.map(s => s.sector))].sort();
  const grid = secs.map(sec => { const ss = D.stocks.filter(s => s.sector === sec); return MODELS.map(m => ss.reduce((a, s) => a + sc(s, m.k).pct, 0) / ss.length); });
  app.innerHTML = `<div class="hero"><h1 style="font-size:22px">Sectors</h1><span class="asof">Average ranking percentile of each sector's stocks, by horizon (50 = neutral)</span></div>
  <div class="card"><div class="chart" id="hm" style="height:${Math.max(320, secs.length * 30 + 90)}px"></div>
  <details class="tbl"><summary>Show as a table</summary><div class="tw"><table class="t"><thead><tr><th>Sector</th><th class="num">Stocks</th>${MODELS.map(m => `<th class="num">${m.label}</th>`).join("")}</tr></thead><tbody>${secs.map((s, i) => `<tr><td>${esc(s)}</td><td class="num">${D.stocks.filter(x => x.sector === s).length}</td>${grid[i].map(v => `<td class="num">${v.toFixed(1)}</td>`).join("")}</tr>`).join("")}</tbody></table></div></details></div>`;
  const c = ec($("#hm")), data = [];
  secs.forEach((s, i) => grid[i].forEach((v, j) => data.push([j, i, +v.toFixed(1)])));
  c.setOption(merge(baseOpt(), { tooltip: { trigger: "item", formatter: p => `<b>${esc(secs[p.data[1]])}</b>, ${MODELS[p.data[0]].label}<br>Average percentile ${p.data[2]}` }, grid: { left: 8, right: 70, top: 10, bottom: 40 },
    xAxis: { type: "category", data: MODELS.map(m => m.label), axisLabel: { interval: 0, rotate: 30 } }, yAxis: { type: "category", data: secs, splitLine: { show: false } },
    visualMap: { min: 30, max: 70, orient: "vertical", right: 0, top: "middle", calculable: false, itemHeight: 140, textStyle: { color: cssv("--text-2") }, inRange: { color: [cssv("--div-neg"), cssv("--div-mid"), cssv("--div-pos")] }, text: ["liked", "disliked"] },
    series: [{ type: "heatmap", data, label: { show: true, color: cssv("--text"), fontSize: 11 }, itemStyle: { borderColor: cssv("--surface"), borderWidth: 2 } }] }));
};

async function stockData(sym) { const r = await fetch(`data/stocks/${encodeURIComponent(sym)}.json`); if (!r.ok) throw new Error("no data"); return r.json(); }
function fanSeries(list) {           // list of stocks -> echarts series for expected move with 80% band
  const xs = [0, ...D.horizons]; const out = []; const col = SER();
  list.forEach((s, i) => {
    const lo = [0, ...D.horizons.map(h => s.h[h].lo * 100)], hi = [0, ...D.horizons.map(h => s.h[h].hi * 100)], ex = [0, ...D.horizons.map(h => s.h[h].exp * 100)];
    if (list.length === 1) {
      const poly = [...xs.map((x, j) => [x, hi[j]]), ...xs.map((x, j) => [x, lo[j]]).reverse()];
      out.push({ name: "80% range", type: "custom", data: [0], z: 1, silent: true, itemStyle: { color: col[i], opacity: .35 }, encode: { x: [], y: [] },
        renderItem: (params, api) => ({ type: "polygon", shape: { points: poly.map(p => api.coord(p)) }, style: { fill: col[i], opacity: .15 } }) });
      out.push({ name: "range", type: "line", data: xs.map((x, j) => [x, lo[j]]), lineStyle: { opacity: 0 }, symbol: "none", tooltip: { show: false }, legendHoverLink: false });
      out.push({ name: "range", type: "line", data: xs.map((x, j) => [x, hi[j]]), lineStyle: { opacity: 0 }, symbol: "none", tooltip: { show: false }, legendHoverLink: false });
    }
    out.push({ name: list.length === 1 ? "expected" : s.sym, type: "line", data: xs.map((x, j) => [x, ex[j]]), lineStyle: { width: 2, color: col[i] }, itemStyle: { color: col[i] }, symbolSize: 8 });
  });
  return out;
}
const radarOpt = list => merge(baseOpt(), { xAxis: { show: false }, yAxis: { show: false }, tooltip: { trigger: "item" }, legend: { show: list.length > 1 }, radar: { indicator: ["price", "value", "growth", "results", "ownership", "balance sheet"].map(n => ({ name: n, max: 100 })), radius: "55%", center: ["50%", "55%"], axisName: { color: cssv("--text-2") }, splitLine: { lineStyle: { color: cssv("--border") } }, splitArea: { show: false }, axisLine: { lineStyle: { color: cssv("--border") } } },
  series: [{ type: "radar", data: list.map((s, i) => ({ name: s.sym, value: ["price", "value", "growth", "results", "ownership", "balance sheet"].map(k => s.profile[k] == null ? 0 : Math.round(s.profile[k] * 100)), lineStyle: { color: SER()[i], width: 2 }, itemStyle: { color: SER()[i] }, areaStyle: { opacity: list.length === 1 ? .15 : 0 } })) }] });

R.stock = async sym => {
  const s = BY[sym]; if (!s) { app.innerHTML = `<div class="card">No prediction for <b>${esc(sym)}</b> today. It may not be eligible (too little trading or history).</div>`; return; }
  app.innerHTML = `<div class="hero"><h1>${esc(s.sym)}</h1>${starBtn(s.sym)}<span class="sec">${esc(s.sector)}</span><span class="px">₹${fmtN(s.close, 2)}</span><span class="${cls(s.ret.d1)}">${fmtS(s.ret.d1, 2)} today</span><a class="btn" href="#/compare?s=${encodeURIComponent(s.sym)}">Compare</a></div>
  ${s.fall ? `<div class="banner">${esc(s.sym)} is in a deep fall (${fmtS(s.off_high, 0)} from its 1-year high). The recovery chart below shows how likely a 10% rebound is.</div>` : ""}
  <div class="grid g4" style="margin-bottom:14px">
    <div class="card tile"><div class="lab">Best 21-day rank</div><div class="val">#${s.best21.rank} <span class="small">of ${D.n}</span></div><div class="note">percentile ${s.best21.pct.toFixed(0)}</div></div>
    <div class="card tile"><div class="lab">Best 10-day rank</div><div class="val">#${s.best10.rank} <span class="small">of ${D.n}</span></div><div class="note">percentile ${s.best10.pct.toFixed(0)}</div></div>
    <div class="card tile"><div class="lab">Expected yearly volatility</div><div class="val">${fmtP(s.vol, 0)}</div><div class="note">beta to market ${s.beta == null ? "–" : s.beta.toFixed(2)}</div></div>
    <div class="card tile"><div class="lab">From 1-year high</div><div class="val ${cls(s.off_high)}">${fmtS(s.off_high, 0)}</div><div class="note">1 year ${fmtS(s.ret.y1, 0)} · 1 month ${fmtS(s.ret.m1)}</div></div></div>
  <div class="grid g-main"><div class="card"><h2>Price, past year</h2><p class="sub">Adjusted for splits and dividends.</p><div class="chart" id="c-px"><div class="loading">Loading…</div></div></div>
    <div class="card"><h2>Rank on every horizon</h2><p class="sub">Percentile among all stocks today (100 = top, 50 = middle).</p><div class="chart" id="c-hz"></div></div></div>
  <div class="grid g2" style="margin-top:14px"><div class="card"><h2>Expected move against the Nifty 500</h2><p class="sub">Line: expected excess return after each number of trading days. Band: the 80% range (calibrated to hold 80% of the time in testing).</p><div class="chart" id="c-fan"></div></div>
    <div class="card"><h2>How the ranking has moved</h2><p class="sub">Percentile over the last ${"~60"} trading days.</p><div class="chart" id="c-tr"></div></div></div>
  <div class="grid g2" style="margin-top:14px"><div class="card"><h2>Company profile</h2><p class="sub">Where the company stands among all stocks on each group of fundamentals (100 = best in market, 0 when unknown).</p><div class="chart" id="c-rad"></div></div>
    <div class="card"><h2>${s.fall ? "Chance of a 10% rebound" : "Details by horizon"}</h2>${s.fall ? `<p class="sub">From the first-passage model: probability the price closes 10% higher within each window.</p><div class="chart short" id="c-rec"></div>` : ""}
      <div class="tw"><table class="t"><thead><tr><th>Horizon</th><th class="num">Rank</th><th class="num">Expected</th><th class="num">80% range</th><th class="num">Chance to beat</th></tr></thead><tbody>${D.horizons.map(h => `<tr><td>${h} days</td><td class="num">#${s.h[h].rank}</td><td class="num ${cls(s.h[h].exp)}">${fmtS(s.h[h].exp)}</td><td class="num muted">${fmtS(s.h[h].lo)} to ${fmtS(s.h[h].hi)}</td><td class="num">${fmtP(s.h[h].pbeat, 0)}</td></tr>`).join("")}</tbody></table></div></div></div>`;
  const hzc = ec($("#c-hz")), labs = MODELS.map(m => m.label), vals = MODELS.map(m => sc(s, m.k).pct);
  hzc.setOption(merge(baseOpt(), { grid: { left: 8 }, tooltip: { trigger: "item", formatter: p => `${p.name}: percentile ${p.value}` }, xAxis: { type: "value", min: 0, max: 100 }, yAxis: { type: "category", data: labs.slice().reverse(), splitLine: { show: false }, axisTick: { show: false } },
    series: [{ type: "bar", barWidth: "55%", data: vals.slice().reverse().map(v => ({ value: v, itemStyle: { color: v >= 50 ? cssv("--div-pos") : cssv("--div-neg"), borderRadius: [0, 4, 4, 0] } })), markLine: { silent: true, symbol: "none", lineStyle: { color: cssv("--text-3"), type: "dashed" }, data: [{ xAxis: 50 }], label: { show: false } } }] }));
  const fan = ec($("#c-fan"));
  fan.setOption(merge(baseOpt(), { legend: { data: ["expected", "80% range"], top: "auto", bottom: 0 }, grid: { bottom: 44 }, tooltip: { valueFormatter: v => v == null ? "" : v.toFixed(1) + "%" }, xAxis: { type: "value", name: "trading days ahead", nameLocation: "middle", nameGap: 26, min: 0, max: 21 }, yAxis: { type: "value", name: "% vs Nifty 500" }, series: fanSeries([s]) }));
  const rad = ec($("#c-rad")); rad.setOption(radarOpt([s]));
  if (s.fall) { const rc = ec($("#c-rec")); rc.setOption(merge(baseOpt(), { grid: { top: 12 }, tooltip: { valueFormatter: v => v + "%" }, xAxis: { type: "category", data: ["5 days", "10 days", "21 days", "42 days", "60 days"] }, yAxis: { type: "value", max: 100, axisLabel: { formatter: "{value}%" } }, series: [{ type: "bar", barWidth: "50%", data: s.recovery.map(p => Math.round(p * 100)), itemStyle: { color: cssv("--s3"), borderRadius: [4, 4, 0, 0] }, label: { show: true, position: "top", formatter: "{c}%", color: cssv("--text-2") } }] })); }
  try {
    const d = await stockData(sym); $("#c-px").innerHTML = "";
    const pc = ec($("#c-px")); pc.setOption(merge(baseOpt(), { legend: { show: false }, grid: { top: 12 }, tooltip: { valueFormatter: v => "₹" + fmtN(v, 2) }, xAxis: { type: "category", data: d.dates, axisLabel: { formatter: v => v.slice(0, 7) } }, yAxis: { type: "value", scale: true }, series: [{ name: s.sym, type: "line", data: d.close, showSymbol: false, lineStyle: { width: 2, color: cssv("--s1") }, areaStyle: { opacity: .08, color: cssv("--s1") } }] }));
    const tc = ec($("#c-tr")), names = { best21: "Best 21-day", best10: "Best 10-day", h5: "5 days" };
    tc.setOption(merge(baseOpt(), { tooltip: { valueFormatter: v => v == null ? "–" : v.toFixed(0) }, xAxis: { type: "category", data: d.trend_dates, axisLabel: { formatter: v => v.slice(5) } }, yAxis: { type: "value", min: 0, max: 100 },
      series: Object.keys(names).map((k, i) => ({ name: names[k], type: "line", data: d.trend[k], showSymbol: false, connectNulls: false, lineStyle: { width: 2, color: SER()[i] }, itemStyle: { color: SER()[i] } })) }));
  } catch (e) { $("#c-px").innerHTML = `<p class="muted">Price history not available.</p>`; }
};

R.compare = () => {
  const q = new URLSearchParams(location.hash.split("?")[1] || ""); let list = (q.get("s") || store.get("wl", []).slice(0, 3).join(",")).split(",").filter(x => BY[x]).slice(0, 4);
  const go = l => location.hash = "#/compare?s=" + l.map(encodeURIComponent).join(",");
  app.innerHTML = `<div class="hero"><h1 style="font-size:22px">Compare stocks</h1><span class="asof">Up to 4 at a time</span></div>
  <div class="card"><div class="filters"><input id="addq" list="symlist" placeholder="Add a stock…" style="padding:6px 9px;border:1px solid var(--border);border-radius:7px;background:var(--surface);color:var(--text)"><datalist id="symlist">${D.stocks.map(s => `<option value="${esc(s.sym)}">`).join("")}</datalist><button id="add">Add</button>
  ${list.map(s => `<span class="badge">${esc(s)} <a href="#" data-rm="${esc(s)}">×</a></span>`).join(" ")}</div>
  ${list.length ? "" : `<p class="muted">Add stocks above, or star stocks to fill this from your watchlist.</p>`}</div>
  ${list.length ? `<div class="grid g2" style="margin-top:14px"><div class="card"><h2>Expected move against the Nifty 500</h2><p class="sub">Expected excess return after each number of trading days.</p><div class="chart" id="c1"></div></div>
  <div class="card"><h2>Rank on every horizon</h2><p class="sub">Percentile among all stocks (100 = top).</p><div class="chart" id="c2"></div></div>
  <div class="card"><h2>Company profile</h2><p class="sub">Percentile on each group of fundamentals.</p><div class="chart" id="c3"></div></div>
  <div class="card"><h2>Side by side</h2><div class="tw"><table class="t"><thead><tr><th></th>${list.map(s => `<th class="num"><a href="#/stock/${encodeURIComponent(s)}">${esc(s)}</a></th>`).join("")}</tr></thead><tbody>
  ${[["Sector", s => esc(s.sector)], ["Close ₹", s => fmtN(s.close, 1)], ["Best 21-day rank", s => "#" + s.best21.rank], ["Best 10-day rank", s => "#" + s.best10.rank], ...D.horizons.map(h => [`Expected, ${h} days`, s => fmtS(s.h[h].exp)]), ["Volatility", s => fmtP(s.vol, 0)], ["1 month", s => fmtS(s.ret.m1)], ["1 year", s => fmtS(s.ret.y1, 0)], ["₹ cr/day", s => fmtN(s.turnover_cr)]].map(([l, f]) => `<tr><td>${l}</td>${list.map(s => `<td class="num">${f(BY[s])}</td>`).join("")}</tr>`).join("")}</tbody></table></div></div></div>` : ""}`;
  const add = () => { const v = $("#addq").value.trim().toUpperCase(); if (BY[v] && !list.includes(v) && list.length < 4) go([...list, v]); };
  $("#add").onclick = add; $("#addq").addEventListener("keydown", e => e.key === "Enter" && add());
  app.querySelectorAll("[data-rm]").forEach(a => a.onclick = e => { e.preventDefault(); go(list.filter(x => x !== a.dataset.rm)); });
  if (!list.length) return; const ss = list.map(x => BY[x]);
  ec($("#c1")).setOption(merge(baseOpt(), { tooltip: { valueFormatter: v => v == null ? "" : v.toFixed(1) + "%" }, legend: { top: "auto", bottom: 0 }, grid: { bottom: 44 }, xAxis: { type: "value", name: "trading days ahead", nameLocation: "middle", nameGap: 26, min: 0, max: 21 }, yAxis: { type: "value", name: "% vs Nifty 500" }, series: fanSeries(ss) }));
  ec($("#c2")).setOption(merge(baseOpt(), { xAxis: { type: "category", data: MODELS.map(m => m.label), axisLabel: { interval: 0, rotate: 30 } }, yAxis: { type: "value", min: 0, max: 100 }, series: ss.map((s, i) => ({ name: s.sym, type: "bar", data: MODELS.map(m => sc(s, m.k).pct), itemStyle: { color: SER()[i], borderRadius: [4, 4, 0, 0] } })) }));
  ec($("#c3")).setOption(radarOpt(ss));
};

R.watchlist = () => {
  const wl = store.get("wl", []).filter(x => BY[x]);
  app.innerHTML = `<div class="hero"><h1 style="font-size:22px">Watchlist</h1><span class="asof">Saved in this browser only</span></div>
  <div class="card">${wl.length ? `<div class="tw"><table class="t"><thead><tr><th></th><th>Stock</th><th class="num">Close ₹</th><th class="num">Today</th><th class="num">Best 21d</th><th class="num">Best 10d</th>${D.horizons.map(h => `<th class="num">${h}d</th>`).join("")}<th class="num">Volatility</th></tr></thead><tbody>
  ${wl.map(x => BY[x]).map(s => `<tr><td>${starBtn(s.sym)}</td><td><a class="sym" href="#/stock/${encodeURIComponent(s.sym)}">${esc(s.sym)}</a> <span class="sec">${esc(s.sector)}</span></td><td class="num">${fmtN(s.close, 1)}</td><td class="num ${cls(s.ret.d1)}">${fmtS(s.ret.d1)}</td><td class="num">#${s.best21.rank}</td><td class="num">#${s.best10.rank}</td>${D.horizons.map(h => `<td class="num">#${s.h[h].rank}</td>`).join("")}<td class="num">${fmtP(s.vol, 0)}</td></tr>`).join("")}</tbody></table></div>
  <p class="legend-note"><a href="#/compare?s=${wl.slice(0, 4).map(encodeURIComponent).join(",")}">Compare the first four</a></p>` : `<p class="muted">Tap ☆ next to any stock to keep it here.</p>`}</div>`;
};

R.track = async () => {
  let T = null; try { T = await (await fetch("data/track.json", { cache: "no-store" })).json(); } catch (e) { }
  const t = D.test, keyL = { c10: "Best 10-day", c21: "Best 21-day", ...Object.fromEntries(D.horizons.map(h => ["h" + h, h + " days"])) };
  app.innerHTML = `<div class="hero"><h1 style="font-size:22px">Track record</h1></div>
  <div class="card"><h2>Live record since launch</h2><p class="sub">Every day's predictions are stored with a SHA-256 fingerprint before the outcome is known, then scored once their horizon has passed. This is the honest test.</p>
  ${T ? `<div class="grid g3" style="margin:8px 0 12px"><div class="tile"><div class="lab">Days recorded</div><div class="val">${T.entries}</div><div class="note">since ${esc(T.first)}</div></div><div class="tile"><div class="lab">Predictions scored</div><div class="val">${T.rows.length}</div><div class="note">horizon has passed</div></div><div class="tile"><div class="lab">Files changed after the fact</div><div class="val">${T.tampered.length ? T.tampered.length : "none"}</div><div class="note">fingerprint check</div></div></div>
  ${T.summary.length ? `<div class="tw"><table class="t"><thead><tr><th>Model</th><th class="num">Scored days</th><th class="num">Rank IC</th><th class="num" title="Confidence sequence: stays valid however often you look">95% range</th><th class="num">Top 30 minus all</th><th>Status</th></tr></thead><tbody>${T.summary.map(r => `<tr><td>${keyL[r.model] || r.model}</td><td class="num">${r.n}</td><td class="num ${cls(r.ic)}">${r.ic.toFixed(3)}</td><td class="num muted">${r.lo == null ? "need 5+ days" : r.lo.toFixed(3) + " to " + r.hi.toFixed(3)}</td><td class="num ${cls(r.top30)}">${fmtS(r.top30, 2)}</td><td>${r.alarm ? '<span class="badge weak">below zero: stop</span>' : r.n < 20 ? '<span class="badge">too early</span>' : '<span class="badge good">on track</span>'}</td></tr>`).join("")}</tbody></table></div><div class="chart" id="c-ic" style="margin-top:10px"></div>` : `<p class="muted">No prediction has reached its horizon yet. The first 2-day results appear about three trading days after launch, the 21-day ones after about a month.</p>`}` : `<p class="muted">Track record file not found yet.</p>`}</div>
  <div class="card" style="margin-top:14px"><h2>Backtest, 2022-2026</h2><p class="sub">${esc(t.note)}. Models were trained only on earlier data for each test year. These years were looked at during development, so treat them as evidence, not proof.</p>
  <div class="tw"><table class="t"><thead><tr><th>Horizon</th><th class="num">Rank IC</th><th class="num">30-stock return/yr</th><th class="num" title="Chance the profit is skill rather than luck after counting 72 tried portfolios">Deflated Sharpe</th><th>Verdict</th></tr></thead><tbody>
  ${["best21", "2", "3", "5", "7", "10", "21"].map(k => { const m = MBY[k], d = t.deflated_sharpe[m.mix ? "21" : k], rel = reliability(k); return `<tr><td>${m.mix ? "Best 21-day mix" : m.label + " (multi-horizon)"}</td><td class="num">${t.rank_ic[k].toFixed(3)}</td><td class="num">${fmtP(t.portfolio_net[k])}</td><td class="num">${m.mix ? "–" : d.toFixed(2)}</td><td><span class="badge ${rel.cls}">${rel.txt}</span></td></tr>`; }).join("")}
  </tbody></table></div><p class="legend-note">Benchmarks over the same years: all stocks equally weighted ${fmtP(t.equal_weight)}/yr before costs, Nifty 500 ${fmtP(t.nifty500)}/yr. The 80% ranges held ${fmtP(t.range_coverage, 0)} of the time.</p></div>`;
  if (T && T.summary.length) {
    const keys = [...new Set(T.rows.map(r => r.model))].filter(k => ["c21", "c10", "h5", "h2"].includes(k)), dates = [...new Set(T.rows.map(r => r.date))].sort();
    ec($("#c-ic")).setOption(merge(baseOpt(), { tooltip: { valueFormatter: v => v == null ? "–" : v.toFixed(3) }, xAxis: { type: "category", data: dates }, yAxis: { type: "value", name: "rank IC" },
      series: keys.map((k, i) => ({ name: keyL[k], type: "line", showSymbol: dates.length < 30, data: dates.map(d => (T.rows.find(r => r.model === k && r.date === d) || {}).ic ?? null), lineStyle: { width: 2, color: SER()[i] }, itemStyle: { color: SER()[i] } })) }));
  }
};

R.about = () => {
  app.innerHTML = `<div class="card prose"><h1 style="font-size:22px;margin-top:0">How it works</h1>
  <p>Every weekday evening, after NSE closes, prices for about 1,450 NSE stocks are downloaded from Yahoo Finance. The models then score every stock that trades enough (currently ${D.n}) on how likely it is to beat the Nifty 500 over the next 2, 3, 5, 7, 10 and 21 trading days.</p>
  <h2>What the numbers mean</h2><ul>
  <li><b>Rank and percentile</b>: where the stock stands against all others today. Percentile 90 means it ranks above 90% of stocks. This is the most reliable output.</li>
  <li><b>Expected vs Nifty</b>: the model's expected return above or below the Nifty 500 over the horizon. These are small numbers; the ranking matters more than the level.</li>
  <li><b>80% range</b>: the band the excess return should fall in 4 times out of 5. It is re-calibrated online so it held 80% of the time in testing.</li>
  <li><b>Chance to beat</b>: the model's probability of beating the index over the horizon, worked out from the calibrated 80% range so the two agree. Treat it as a guide, not a promise.</li>
  <li><b>Volatility</b>: expected yearly ups and downs, from a range-based HAR formula corrected by trees.</li>
  <li><b>Chance of a 10% rebound</b>: for stocks well below their high, a first-passage formula estimates the chance of a 10% bounce within 5 to 60 days.</li></ul>
  <h2>The models</h2><p><b>Best 10/21-day</b> is an equal mix of three models: a multi-scale neural network (price patterns at day, week and month scale, company fundamentals, corporate events and market state, with attention across stocks), an earlier transformer network, and LightGBM trees. The <b>day horizons</b> come from a multi-horizon network that starts from mean-reversion and volatility formulas and learns corrections for each horizon. Models are retrained periodically; daily runs only score new data.</p>
  <h2>How well it worked</h2><p>On 2022-2026, which the models never trained on, the 21-day mix ranked stocks with a rank IC of ${D.test.rank_ic.best21.toFixed(3)} and a 30-stock portfolio earned ${fmtP(D.test.portfolio_net.best21)} a year after costs, against ${fmtP(D.test.nifty500)} for the Nifty 500. At 2-3 days the ranking is just as good, but trading that often cost more than it earned. See <a href="#/track">Track record</a> for details and the live results since launch.</p>
  <h2>Limits</h2><ul><li>It is a statistical tool trained on the past; markets change and it will be wrong often.</li><li>Prices are end-of-day, so predictions are for the next trading days, not intraday.</li><li>Taxes, very large orders and stocks that hit price bands are not fully modelled.</li><li>Not investment advice. Paper-trade it before risking money, and consult a SEBI-registered adviser.</li></ul></div>`;
};

/* ---------- search ---------- */
function setupSearch() {
  const q = $("#q"), sug = $("#sug"); let hl = -1, items = [];
  const show = () => { const v = q.value.trim().toUpperCase(); if (!v) { sug.style.display = "none"; return; }
    items = D.stocks.filter(s => s.sym.includes(v)).sort((a, b) => (a.sym.startsWith(v) ? 0 : 1) - (b.sym.startsWith(v) ? 0 : 1) || a.best21.rank - b.best21.rank).slice(0, 8); hl = -1;
    sug.innerHTML = items.map((s, i) => `<a href="#/stock/${encodeURIComponent(s.sym)}" data-i="${i}"><span class="sym">${esc(s.sym)}</span><span class="sec">#${s.best21.rank} · ${esc(s.sector)}</span></a>`).join("") || `<a class="muted">No match</a>`; sug.style.display = "block"; };
  q.addEventListener("input", show); q.addEventListener("focus", show);
  q.addEventListener("keydown", e => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { hl = Math.max(0, Math.min(items.length - 1, hl + (e.key === "ArrowDown" ? 1 : -1))); sug.querySelectorAll("a").forEach((a, i) => a.classList.toggle("hl", i === hl)); e.preventDefault(); }
    if (e.key === "Enter" && items.length) { location.hash = "#/stock/" + encodeURIComponent(items[Math.max(0, hl)].sym); q.value = ""; sug.style.display = "none"; } });
  document.addEventListener("click", e => { if (!e.target.closest(".search")) sug.style.display = "none"; });
  sug.addEventListener("click", () => { q.value = ""; sug.style.display = "none"; });
}

/* ---------- router ---------- */

/* ---------- easy view: which stock, and for how long ---------- */
const EASY_H = [
  { d: 2, rank: "2", tag: "Not reliable", cls: "weak", say: "In testing (2022-26) the 2-day forecasts picked winners slightly more often than chance, but buying and selling every 2 days cost more in fees and price slippage than it earned. Not worth trading on." },
  { d: 3, rank: "3", tag: "Not reliable", cls: "weak", say: "Same as 2 days: right a bit more often than chance, but fees and slippage ate the gain in testing. Not worth trading on." },
  { d: 5, rank: "5", tag: "Unproven", cls: "weak", say: "In testing, 5-day picks made money after costs, but not convincingly enough to rule out luck." },
  { d: 7, rank: "7", tag: "Unproven", cls: "weak", say: "In testing, 7-day picks made money after costs, but not convincingly enough to rule out luck." },
  { d: 10, rank: "best10", tag: "Most reliable", cls: "good", say: "One of the two holding periods that held up in testing: the top 10-day picks beat the market after costs in 2022-26." },
  { d: 21, rank: "best21", tag: "Most reliable", cls: "good", say: "The strongest holding period in testing: the top 30 picks, held about a month, returned about 20% a year after costs in 2022-26, against about 10% for the Nifty 500." }];
const riskOf = v => v == null ? ["–", ""] : v < .25 ? ["Low", "pos"] : v < .40 ? ["Medium", ""] : ["High", "neg"];
const niceEnd = (x, dir) => { const st = 5 * 10 ** (Math.floor(Math.log10(x)) - 1); return (dir < 0 ? Math.floor(x / st) : Math.ceil(x / st)) * st; };
const rs = x => "₹" + fmtN(x, x < 100 ? 2 : x < 1000 ? 1 : 0);
R.easy = () => {
  let hd = store.get("easyH", 21), pick = null;
  const opt = () => EASY_H.find(e => e.d === hd);
  const top = () => D.stocks.filter(s => (s.turnover_cr ?? 0) >= 5 && s.h[hd]).sort((a, b) => sc(a, opt().rank).rank - sc(b, opt().rank).rank).slice(0, 10);
  app.innerHTML = `
  <div class="hero"><h1 style="font-size:22px">Which stock, and for how long?</h1><span class="asof">Based on closing prices of ${esc(D.as_of)} · ${D.n} NSE stocks checked</span></div>
  <div class="card" style="margin-bottom:14px"><h2>How to read this page</h2>
    <ol class="steps">
      <li><b>Choose how many trading days you would hold</b> a stock. The label says how well that holding period worked when the model was tested on 2022-26 data it had never seen.</li>
      <li><b>See the 10 stocks the model likes most</b> for that period, with today's price, the price it expects, and the range the price stayed inside 8 times out of 10 in testing.</li>
      <li><b>Click a stock</b> to see its expected price after 2, 3, 5, 7, 10 and 21 days, so you can compare a short hold with a long one.</li></ol>
    <p class="sub" style="margin:8px 0 0">The model predicts how a stock will do <b>compared with the whole market</b>. The prices here assume the market (Nifty 500) stays flat: if the whole market falls 5%, expect these prices to be about 5% lower too. These are research forecasts, not advice; try them on paper first.</p></div>
  <div class="card" style="margin-bottom:14px"><h2>1. How long would you hold?</h2>
    <div class="chips" id="eh"></div><p id="esay" class="sub" style="margin:0"></p></div>
  <div class="card" style="margin-bottom:14px"><h2 id="etitle"></h2><p class="sub">Only stocks that trade at least ₹5 crore a day, so you can buy and sell easily. Click a row for its full forecast.</p>
    <div class="tw"><table class="t" id="etb"></table></div></div>
  <div class="card" id="edet"></div>`;
  const drawChips = () => { $("#eh").innerHTML = EASY_H.map(e => `<button class="chip ${e.d === hd ? "on" : ""}" data-d="${e.d}">${e.d} days <span class="badge ${e.cls}" style="margin-left:4px">${e.tag}</span></button>`).join(""); $("#esay").textContent = opt().say; };
  const drawTable = () => {
    const L = top(); if (!pick || !L.find(s => s.sym === pick)) pick = L[0] && L[0].sym;
    $("#etitle").textContent = `2. The model's top 10 for a ${hd}-day hold`;
    $("#etb").innerHTML = `<thead><tr><th class="hide-sm">#</th><th>Stock</th><th class="num">Today</th><th class="num">Expected in ${hd} days</th><th class="num hide-sm">8 times out of 10 between</th><th class="num">Chance to beat the market</th><th class="hide-sm">Risk</th></tr></thead><tbody>` +
      L.map((s, i) => { const h = s.h[hd], [rk, rc] = riskOf(s.vol); return `<tr data-s="${esc(s.sym)}" style="cursor:pointer${s.sym === pick ? ";background:var(--surface-2)" : ""}"><td class="muted hide-sm">${i + 1}</td><td><b>${esc(s.sym)}</b> <span class="sec hide-sm">${esc(s.sector)}</span></td><td class="num">${rs(s.close)}</td><td class="num"><b>${rs(s.close * (1 + h.exp))}</b> <span class="${cls(h.exp)}">(${fmtS(h.exp)})</span></td><td class="num muted hide-sm">${rs(s.close * (1 + h.lo))} – ${rs(s.close * (1 + h.hi))}</td><td class="num">${fmtP(h.pbeat, 0)}</td><td class="${rc} hide-sm">${rk}</td></tr>`; }).join("") + "</tbody>";
    drawDetail();
  };
  const drawDetail = () => {
    const s = BY[pick]; if (!s) { $("#edet").innerHTML = ""; return; }
    charts.forEach(c => c.dispose()); charts = [];
    const H = D.horizons, best = H.filter(d => d >= 10 && s.h[d]).sort((a, b) => s.h[b].exp / Math.sqrt(b) - s.h[a].exp / Math.sqrt(a))[0];
    $("#edet").innerHTML = `<h2>3. ${esc(s.sym)}: expected price over the next 21 trading days</h2>
      <p class="sub">Today ${rs(s.close)}. Line: the price the model expects (if the market stays flat). Shaded band: where the price stayed 8 times out of 10 in testing. <a href="#/stock/${encodeURIComponent(s.sym)}">More details on ${esc(s.sym)}</a></p>
      <div class="chart" id="ec" style="height:300px;margin-bottom:12px"></div>
      <div class="tw"><table class="t"><thead><tr><th>Hold for</th><th class="num">Expected price</th><th class="num">8 times out of 10 between</th><th class="num hide-sm">Chance to beat the market</th><th class="hide-sm">Tested</th></tr></thead><tbody>${H.map(d => { const h = s.h[d], e = EASY_H.find(x => x.d === d); return `<tr><td>${d} days</td><td class="num"><b>${rs(s.close * (1 + h.exp))}</b> <span class="${cls(h.exp)}">(${fmtS(h.exp)})</span></td><td class="num muted">${rs(s.close * (1 + h.lo))} – ${rs(s.close * (1 + h.hi))}</td><td class="num hide-sm">${fmtP(h.pbeat, 0)}</td><td class="hide-sm"><span class="badge ${e.cls}">${e.tag}</span></td></tr>`; }).join("")}</tbody></table>
      <p class="sub" style="margin-top:10px">Longer holds have wider ranges because more can happen. For short holds, remember that fees and slippage (roughly 0.3-0.5% per round trip) eat a big part of a 1-2% expected gain.</p></div>`;
    const xs = [0, ...H], c = s.close, ex = [c, ...H.map(d => c * (1 + s.h[d].exp))], lo = [c, ...H.map(d => c * (1 + s.h[d].lo))], hi = [c, ...H.map(d => c * (1 + s.h[d].hi))], col = cssv("--s1");
    const poly = [...xs.map((x, j) => [x, hi[j]]), ...xs.map((x, j) => [x, lo[j]]).reverse()];
    ec($("#ec")).setOption(merge(baseOpt(), { legend: { data: ["expected price", "8 in 10 range"], top: "auto", bottom: 0 }, grid: { bottom: 44, left: 64 },
      tooltip: { trigger: "axis", formatter: ps => { const j = ps[0].dataIndex; return `<b>After ${xs[j]} days</b><br>Expected ${rs(ex[j])}<br>Range ${rs(lo[j])} – ${rs(hi[j])}`; } },
      xAxis: { type: "value", name: "trading days from today", nameLocation: "middle", nameGap: 26, min: 0, max: 21 }, yAxis: { type: "value", min: niceEnd(Math.min(...lo) * .98, -1), max: niceEnd(Math.max(...hi) * 1.02, 1), axisLabel: { formatter: v => "₹" + fmtN(v) } },
      series: [{ name: "8 in 10 range", type: "custom", data: [0], z: 1, silent: true, itemStyle: { color: col, opacity: .35 }, encode: { x: [], y: [] }, renderItem: (p, api) => ({ type: "polygon", shape: { points: poly.map(q => api.coord(q)) }, style: { fill: col, opacity: .15 } }) },
        { name: "lo", type: "line", data: xs.map((x, j) => [x, lo[j]]), lineStyle: { opacity: 0 }, symbol: "none", tooltip: { show: false } },
        { name: "hi", type: "line", data: xs.map((x, j) => [x, hi[j]]), lineStyle: { opacity: 0 }, symbol: "none", tooltip: { show: false } },
        { name: "expected price", type: "line", data: xs.map((x, j) => [x, ex[j]]), lineStyle: { width: 2, color: col }, itemStyle: { color: col }, symbolSize: 8, markLine: { silent: true, symbol: "none", lineStyle: { color: cssv("--text-3"), type: "dashed" }, label: { formatter: "today " + rs(c), position: "insideStartTop", color: cssv("--text-2") }, data: [{ yAxis: c }] } }] }));
  };
  $("#eh").addEventListener("click", e => { const b = e.target.closest("[data-d]"); if (!b) return; hd = +b.dataset.d; store.set("easyH", hd); drawChips(); drawTable(); });
  $("#etb").addEventListener("click", e => { const r = e.target.closest("tr[data-s]"); if (!r) return; pick = r.dataset.s; drawTable(); $("#edet").scrollIntoView({ behavior: "smooth", block: "start" }); });
  drawChips(); drawTable();
};

const app = $("#app");
function route() {
  charts.forEach(c => c.dispose()); charts = [];
  const h = location.hash.replace(/^#\/?/, ""), [path] = h.split("?"), parts = path.split("/");
  const name = parts[0] || "easy";
  document.querySelectorAll("nav.main a").forEach(a => a.classList.toggle("on", a.dataset.r === (name === "stock" ? "" : name)));
  window.scrollTo(0, 0);
  (R[name] || R.easy)(decodeURIComponent(parts[1] || ""));
}
$("#theme").addEventListener("click", () => { const d = document.documentElement, n = d.dataset.theme === "dark" ? "light" : "dark"; d.dataset.theme = n; try { localStorage.setItem("theme", n) } catch (e) { } route(); });
function Phi(x) { const t = 1 / (1 + .2316419 * Math.abs(x)), y = .3989423 * Math.exp(-x * x / 2) * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - y : y; }
function calibrate(d) {   // chance to beat the market, made consistent with the calibrated 80% range
  d.stocks.forEach(s => Object.values(s.h).forEach(h => { if (h.lo == null || h.hi == null) return; const a = Math.log1p(h.lo), b = Math.log1p(h.hi), sd = (b - a) / (2 * 1.2816); if (sd > 0) h.pbeat = Phi((a + b) / 2 / sd); }));
}
fetch("data/latest.json", { cache: "no-store" }).then(r => r.json()).then(d => { calibrate(d); D = d; BY = Object.fromEntries(d.stocks.map(s => [s.sym, s])); setupSearch(); window.addEventListener("hashchange", route); route(); })
  .catch(e => { app.innerHTML = `<div class="card">Could not load today's predictions (${esc(e.message)}). The daily update may still be running.</div>`; });
