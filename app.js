import { analyze, DAY, day, localUpdate, money, pct } from "./data.js";
import { createChart } from "./chart.js";

const get = (id) => document.getElementById(id);
const draw = createChart(get("chart"), get("tooltip"), get("chart-announcement"), changeChartWindow);
const state = {
  analysis: null, quote: null, quoteStale: true, historyStale: false,
  range: "four", chartWindow: null, log: true, showAverage: true, filter: "all", selected: null,
};
const number = new Intl.NumberFormat("ca-ES");
const storagePrefix = `observatori-bitcoin:${new URL("./", location.href).pathname}:`;

function fromStorage(key) {
  try {
    return JSON.parse(localStorage.getItem(storagePrefix + key));
  } catch {
    return null;
  }
}

function toStorage(key, value) {
  try {
    localStorage.setItem(storagePrefix + key, JSON.stringify(value));
  } catch {
    // The app can still use the bundled history if storage is unavailable.
  }
}

function renderMetrics() {
  const { analysis, quote } = state;
  const last = analysis?.points.at(-1);
  const old = state.quoteStale || !navigator.onLine || Date.now() - Date.parse(quote?.checkedAt) > 180000;
  const usableQuote = quote && (!last || Date.parse(quote.checkedAt) > last.time + DAY);
  const price = usableQuote ? quote.price : last?.price;
  get("price").textContent = price ? money(price) : "—";
  get("quote-status").classList.toggle("online", !!usableQuote && !old);
  if (usableQuote) {
    const status = old ? (navigator.onLine ? "Cotització desada" : "Sense connexió · cotització desada") : "Coinbase · consulta";
    get("quote-status").textContent = `${status} ${localUpdate(quote.checkedAt)}`;
  } else {
    get("quote-status").textContent = last ? `Últim tancament · ${day(last.time)} (UTC)` : "Preu no disponible";
  }
  get("change").hidden = !usableQuote;
  if (usableQuote) {
    get("change").textContent = `${pct(quote.change, true)} · 24 h`;
    get("change").classList.toggle("negative", quote.change < 0);
  }
  get("average").textContent = last?.average ? money(last.average) : "—";
  get("distance").textContent = last?.average && price ? `${pct(price / last.average - 1, true)} respecte a la mitjana` : "Distància del preu";
  const high = analysis?.high;
  get("drawdown").textContent = high && price ? pct(Math.min(0, price / high.price - 1)) : "—";
  get("ath").textContent = high ? `${money(high.price)} · ${day(high.time)}` : "Màxim en tancament diari";
}

function defaultChartWindow(points) {
  const { range, selected } = state;
  const end = points.at(-1).time;
  let start = points[0].time;
  let cutoff = end;
  if (selected?.kind === "crash") {
    start = selected.peak.time - 45 * DAY;
    cutoff = selected.bottom.time + 60 * DAY;
  } else if (selected) {
    start = selected.date - 120 * DAY;
    cutoff = selected.date + 120 * DAY;
  } else if (range !== "all") {
    const boundary = new Date(end);
    if (range === "month") {
      const currentDay = boundary.getUTCDate();
      boundary.setUTCDate(1);
      boundary.setUTCMonth(boundary.getUTCMonth() - 1);
      const lastDay = new Date(Date.UTC(boundary.getUTCFullYear(), boundary.getUTCMonth() + 1, 0)).getUTCDate();
      boundary.setUTCDate(Math.min(currentDay, lastDay));
    } else {
      boundary.setUTCFullYear(boundary.getUTCFullYear() - (range === "four" ? 4 : 1));
    }
    start = boundary.getTime();
  }
  return [Math.max(points[0].time, start), Math.min(end, cutoff)];
}

function changeChartWindow({ factor = 1, anchor = .5, destination = anchor }) {
  const points = state.analysis?.points;
  if (!points?.length) return;
  const first = points[0].time;
  const last = points.at(-1).time;
  const [start, end] = state.chartWindow ?? defaultChartWindow(points);
  const oldSpan = end - start;
  const total = last - first;
  const span = Math.min(total, Math.max(Math.min(total, 6 * DAY), oldSpan * factor));
  const next = Math.max(first, Math.min(last - span, start + oldSpan * anchor - span * destination));
  if (next === start && span === oldSpan) return;
  state.chartWindow = [next, next + span];
  renderChart();
}

function renderChart() {
  const { analysis, range, selected, log, showAverage, chartWindow } = state;
  if (!analysis?.points.length) return;
  const { points, events } = analysis;
  const end = points.at(-1).time;
  const [start, cutoff] = chartWindow ?? defaultChartWindow(points);
  const visible = points.filter(({ time }) => time >= start && time <= cutoff);
  draw({
    points: visible, window: [start, cutoff],
    events: selected ? [selected] : events.filter((event) => event.kind === "halving"),
    log, showAverage, selected,
  });
  const windowLabel = get("chart-window");
  windowLabel.hidden = !chartWindow;
  windowLabel.textContent = chartWindow && visible.length
    ? `Vista · del ${day(visible[0].time)} al ${day(visible.at(-1).time)}`
    : "";
  get("zoom-in").disabled = cutoff - start <= 6 * DAY;
  get("zoom-out").disabled = start <= points[0].time && cutoff >= end;
  get("zoom-reset").disabled = !chartWindow;
  get("chart-message").hidden = true;
  get("selected-event").hidden = !selected;
  get("selected-event").textContent = selected ? `Període · ${selected.title}` : "";
  const historyNote = state.historyStale ? " · dades desades" : "";
  get("history-status").textContent = `Tancaments diaris · fins al ${day(end)} (UTC)${historyNote}`;
  for (const button of get("ranges").querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(!selected && !chartWindow && button.dataset.range === range));
  }
}

function make(tag, className, content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== undefined) element.textContent = content;
  return element;
}

function renderEvents(focusId = null) {
  const events = state.analysis?.events ?? [];
  const visible = events.filter((event) => state.filter === "all" || event.kind === state.filter);
  let focusButton;
  const items = visible.map((event) => {
    const crash = event.kind === "crash";
    const selected = state.selected?.id === event.id;
    const li = make("li");
    const button = make("button", "event");
    button.type = "button";
    button.setAttribute("aria-pressed", String(selected));
    const icon = make("span", `event-icon ${event.kind}`, crash ? "↓" : "½");
    icon.setAttribute("aria-hidden", "true");
    const label = make("span");
    const title = make("strong", null, event.title);
    const date = make("time", null, day(event.date));
    date.dateTime = new Date(event.date).toISOString().slice(0, 10);
    label.append(title, date);
    button.append(icon, label, make("span", `event-value ${event.kind}`, crash ? pct(event.change) : `${event.to} BTC`));
    button.addEventListener("click", () => {
      state.selected = selected ? null : event;
      state.chartWindow = null;
      renderChart();
      renderEvents(event.id);
    });
    if (event.id === focusId) focusButton = button;
    li.append(button);

    if (selected) {
      const detail = make("div", "event-detail");
      if (crash) {
        detail.append(
          make("p", null, `Màxim de ${money(event.peak.price)} el ${day(event.peak.time)}.`),
          make("p", null, `Mínim de ${money(event.bottom.price)} el ${day(event.bottom.time)}.`),
          make("p", null, event.recovery
            ? `Màxim recuperat el ${day(event.recovery.time)}.`
            : "Màxim pendent de recuperar a la sèrie disponible."),
        );
      } else {
        const link = make("a", null, `Bloc ${number.format(event.block)}`);
        link.href = `https://mempool.space/block/${event.block}`;
        link.target = "_blank";
        link.rel = "noopener";
        detail.append(make("p", null, `Recompensa de ${event.from} a ${event.to} BTC per bloc.`), link);
      }
      li.append(detail);
    }
    return li;
  });
  const list = get("events");
  const scroll = list.scrollTop;
  list.replaceChildren(...items);
  list.scrollTop = scroll;
  focusButton?.focus({ preventScroll: true });
}

function setHistory(rows) {
  const selectedId = state.selected?.id;
  state.analysis = analyze(rows);
  state.selected = state.analysis.events.find((event) => event.id === selectedId) ?? null;
  renderChart();
  renderMetrics();
  renderEvents();
}

async function request(path) {
  const response = await fetch(path, { signal: AbortSignal.timeout(14000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function remoteHistory() {
  const snapshot = await request("./history.json");
  const cached = fromStorage("history");
  const base = cached?.at(-1)?.[0] > snapshot.at(-1)[0] ? cached : snapshot;
  const start = new Date(Date.parse(base.at(-1)[0]) - 2 * DAY).toISOString().slice(0, 10);
  const query = new URLSearchParams({
    assets: "btc", metrics: "PriceUSD", frequency: "1d", start_time: start, page_size: "10000",
  });
  const result = await request(`https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?${query}`);
  const today = new Date().toISOString().slice(0, 10);
  const merged = new Map(base);
  for (const row of result.data) {
    const date = row.time.slice(0, 10);
    const price = Number(row.PriceUSD);
    if (date < today && price > 0 && Number.isFinite(price)) merged.set(date, price);
  }
  return { data: Array.from(merged).sort(([a], [b]) => a.localeCompare(b)), stale: false };
}

async function remoteQuote() {
  const { last, open } = await request("https://api.exchange.coinbase.com/products/BTC-USD/stats");
  const price = Number(last);
  const opening = Number(open);
  if (!Number.isFinite(price) || !Number.isFinite(opening) || price <= 0 || opening <= 0) {
    throw new Error("Missing quote");
  }
  return { data: { price, change: price / opening - 1, checkedAt: new Date().toISOString() }, stale: false };
}

async function refreshHistory() {
  try {
    const latest = await remoteHistory();
    if (!latest.data?.length) throw new Error("Missing history");
    state.historyStale = latest.stale;
    const saved = fromStorage("history");
    const rows = saved?.at(-1)?.[0] > latest.data.at(-1)[0] ? saved : latest.data;
    toStorage("history", rows);
    setHistory(rows);
  } catch {
    state.historyStale = true;
    if (state.analysis) renderChart();
    else {
      const saved = fromStorage("history");
      try {
        setHistory(saved?.length ? saved : await request("./history.json"));
      } catch {
        get("chart-message").textContent = "Històric temporalment no disponible";
      }
    }
  }
}

async function refreshQuote() {
  try {
    const latest = await remoteQuote();
    if (!latest.data) throw new Error("Missing quote");
    state.quoteStale = latest.stale;
    if (!state.quote || Date.parse(latest.data.checkedAt) >= Date.parse(state.quote.checkedAt)) {
      state.quote = latest.data;
      toStorage("quote", latest.data);
    }
  } catch {
    state.quoteStale = true;
  }
  renderMetrics();
}

get("ranges").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-range]");
  if (!button) return;
  state.range = button.dataset.range;
  state.selected = null;
  state.chartWindow = null;
  state.log = state.range === "four" || state.range === "all";
  get("scale").setAttribute("aria-pressed", String(state.log));
  renderChart();
  renderEvents();
});

get("event-filters").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-filter]");
  if (!button) return;
  state.filter = button.dataset.filter;
  if (state.selected && state.filter !== "all" && state.selected.kind !== state.filter) {
    state.selected = null;
    state.chartWindow = null;
  }
  for (const control of get("event-filters").querySelectorAll("button")) {
    control.setAttribute("aria-pressed", String(control === button));
  }
  renderChart();
  renderEvents();
});

get("zoom-in").addEventListener("click", () => changeChartWindow({ factor: .7 }));
get("zoom-out").addEventListener("click", () => changeChartWindow({ factor: 1 / .7 }));
get("zoom-reset").addEventListener("click", () => {
  state.chartWindow = null;
  renderChart();
  get("chart").focus({ preventScroll: true });
});

const chartPanel = get("chart-panel");
const chartDialog = get("chart-dialog");
const expandChart = get("chart-expand");
const dashboard = chartPanel.parentElement;
const nextPanel = chartPanel.nextElementSibling;
function updateExpandButton(expanded) {
  const label = expanded ? "Redueix el gràfic" : "Amplia el gràfic";
  expandChart.setAttribute("aria-expanded", String(expanded));
  expandChart.setAttribute("aria-label", label);
  expandChart.title = label;
  expandChart.textContent = expanded ? "Redueix" : "Amplia";
}

expandChart.addEventListener("click", () => {
  if (chartDialog.open) {
    chartDialog.close();
    return;
  }
  chartDialog.append(chartPanel);
  chartDialog.showModal();
  updateExpandButton(true);
  expandChart.focus();
});

chartDialog.addEventListener("close", () => {
  dashboard.insertBefore(chartPanel, nextPanel);
  updateExpandButton(false);
  expandChart.focus({ preventScroll: true });
});

get("scale").addEventListener("click", () => {
  state.log = !state.log;
  get("scale").setAttribute("aria-pressed", String(state.log));
  renderChart();
});

get("average-toggle").addEventListener("click", () => {
  state.showAverage = !state.showAverage;
  get("average-toggle").setAttribute("aria-pressed", String(state.showAverage));
  renderChart();
});

let installation;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installation = event;
});
window.addEventListener("appinstalled", () => { get("install").hidden = true; });
get("install").hidden = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
get("install").addEventListener("click", async () => {
  if (!installation) {
    get("install-help").showModal();
    return;
  }
  await installation.prompt();
  installation = null;
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(console.warn);
}

state.quote = fromStorage("quote");
const savedHistory = fromStorage("history");
if (savedHistory?.length) {
  state.historyStale = true;
  setHistory(savedHistory);
}
refreshHistory();
refreshQuote();
setInterval(refreshQuote, 60_000);
setInterval(refreshHistory, 30 * 60_000);
window.addEventListener("online", () => { refreshHistory(); refreshQuote(); });
window.addEventListener("offline", () => {
  state.historyStale = true;
  state.quoteStale = true;
  renderChart();
  renderMetrics();
});
