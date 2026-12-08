import { DAY, day, money } from "./data.js";

const orange = "#ffa64d";
const blue = "#88aaff";
const axis = "#a0a5b0";
const grid = "#2b2e35";
const month = new Intl.DateTimeFormat("ca-ES", { month: "short", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("ca-ES", { day: "numeric", month: "short", timeZone: "UTC" });
const axisNumber = new Intl.NumberFormat("ca-ES", { maximumFractionDigits: 2, notation: "compact" });

function tickValues(low, high, log) {
  if (log) {
    const multiples = high / low > 240 ? [1] : [1, 2, 3, 5];
    const first = Math.floor(Math.log10(low));
    const last = Math.ceil(Math.log10(high));
    const powers = Array.from({ length: last - first + 1 }, (_, index) => 10 ** (first + index));
    const ticks = powers.flatMap((power) => multiples.map((multiple) => multiple * power))
      .filter((tick) => tick >= low && tick <= high);
    if (ticks.length >= 2) return ticks;
  }
  const span = (high - low) / 5;
  const magnitude = 10 ** Math.floor(Math.log10(span));
  const step = [1, 2, 2.5, 5, 10].find((candidate) => candidate * magnitude >= span) * magnitude;
  const first = Math.ceil(low / step);
  const last = Math.floor(high / step);
  return Array.from({ length: last - first + 1 }, (_, index) => step * (first + index));
}

export function createChart(canvas, tooltip, announcement) {
  const ctx = canvas.getContext("2d");
  let view = null;
  let active = null;
  let coordinates = null;

  function draw() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (!view?.points.length) return;

    const { points, log, showAverage, events, selected } = view;
    const left = 5, top = 14, right = width - 58, bottom = height - 31;
    const start = points[0].time;
    const end = points.at(-1).time;
    const values = points.flatMap(({ price, average }) => showAverage && average ? [price, average] : [price]);
    const convert = log ? Math.log : (value) => value;
    const unconvert = log ? Math.exp : (value) => value;
    const min = convert(Math.min(...values));
    const max = convert(Math.max(...values));
    const pad = (max - min || Math.abs(max) * .1 || 1) * .09;
    const low = log ? min - pad : Math.max(0, min - pad);
    const high = max + pad;
    const x = (time) => left + (time - start) / Math.max(end - start, DAY) * (right - left);
    const y = (price) => bottom - (convert(price) - low) / (high - low) * (bottom - top);
    coordinates = { x, y, left, top, right, bottom };
    ctx.font = "11px system-ui, sans-serif";
    ctx.textBaseline = "middle";

    for (const tick of tickValues(unconvert(low), unconvert(high), log)) {
      const row = y(tick);
      ctx.strokeStyle = grid;
      ctx.beginPath();
      ctx.moveTo(left, row);
      ctx.lineTo(right, row);
      ctx.stroke();
      ctx.fillStyle = axis;
      ctx.fillText(axisNumber.format(tick), right + 9, row);
    }

    const count = width < 410 ? 4 : width < 650 ? 5 : 7;
    const years = (end - start) / DAY / 365.25;
    for (let i = 0; i < count; i++) {
      const dayIndex = Math.round((points.length - 1) * i / (count - 1));
      const date = points[dayIndex].time;
      const label = years > 5 ? new Date(date).getUTCFullYear()
        : years > 1.1 ? `${month.format(date).replace(/\.$/, "")} ’${new Date(date).getUTCFullYear().toString().slice(-2)}`
        : shortDate.format(date);
      ctx.fillStyle = axis;
      ctx.textAlign = i === 0 ? "left" : i === count - 1 ? "right" : "center";
      ctx.fillText(label, x(date), bottom + 16);
    }
    ctx.textAlign = "left";

    function trace(field) {
      ctx.beginPath();
      let started = false;
      for (const point of points) {
        if (point[field] === null) {
          started = false;
          continue;
        }
        const px = x(point.time), py = y(point[field]);
        if (started) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
        started = true;
      }
    }

    const fill = ctx.createLinearGradient(0, top, 0, bottom);
    fill.addColorStop(0, "#ff9d473a");
    fill.addColorStop(1, "#ff9d4705");
    trace("price");
    ctx.lineTo(right, bottom);
    ctx.lineTo(left, bottom);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();

    for (const event of events) {
      if (event.date < start || event.date > end) continue;
      const markerX = x(event.date);
      ctx.strokeStyle = event.kind === "halving" ? "#8f6039" : "#b66267";
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      ctx.moveTo(markerX, top + 16);
      ctx.lineTo(markerX, bottom);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = event.kind === "halving" ? orange : "#fb9090";
      ctx.textAlign = "center";
      ctx.fillText(event.kind === "halving" ? "H" : "↓", markerX, top + 5);
      ctx.textAlign = "left";
    }

    trace("price");
    ctx.strokeStyle = orange;
    ctx.lineWidth = 1.65;
    ctx.lineJoin = "round";
    ctx.stroke();
    if (showAverage) {
      trace("average");
      ctx.strokeStyle = blue;
      ctx.lineWidth = 1.7;
      ctx.stroke();
    }

    const latest = points.at(-1);
    ctx.fillStyle = orange;
    ctx.beginPath();
    ctx.arc(x(latest.time), y(latest.price), 3.25, 0, Math.PI * 2);
    ctx.fill();

    if (selected?.kind === "crash") {
      for (const point of [selected.peak, selected.bottom]) {
        ctx.fillStyle = "#fb9090";
        ctx.beginPath();
        ctx.arc(x(point.time), y(point.price), 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (active !== null) {
      const point = points[active];
      const px = x(point.time);
      const py = y(point.price);
      ctx.lineWidth = 1;
      ctx.strokeStyle = "#969aa7";
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(px, top);
      ctx.lineTo(px, bottom);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(px, py, 4, 0, Math.PI * 2);
      ctx.fill();
      tooltip.hidden = false;
      const date = document.createElement("b");
      const price = document.createElement("span");
      date.textContent = day(point.time);
      price.textContent = `BTC ${money(point.price)}`;
      tooltip.replaceChildren(date, price);
      if (showAverage && point.average !== null) {
        const average = document.createElement("span");
        average.className = "average-tip";
        average.textContent = `MM 200 ${money(point.average)}`;
        tooltip.append(average);
      }
      const tipLeft = px + 13 + tooltip.offsetWidth <= width ? px + 13 : px - tooltip.offsetWidth - 11;
      tooltip.style.left = `${Math.max(0, tipLeft)}px`;
      tooltip.style.top = `${Math.max(0, Math.min(height - tooltip.offsetHeight, py - 22))}px`;
    } else {
      tooltip.hidden = true;
    }
  }

  function pointer(event) {
    if (!coordinates || !view?.points.length) return;
    const { left, right } = coordinates;
    const target = Math.max(0, Math.min(1, (event.offsetX - left) / (right - left)));
    const next = Math.round(target * (view.points.length - 1));
    if (next === active) return;
    active = next;
    draw();
  }

  canvas.addEventListener("pointermove", pointer);
  canvas.addEventListener("pointerdown", pointer);
  canvas.addEventListener("pointerleave", () => { active = null; draw(); });
  canvas.addEventListener("blur", () => { active = null; draw(); });
  canvas.addEventListener("keydown", (event) => {
    if (!view?.points.length) return;
    if (event.key === "Escape") {
      active = null;
      draw();
      return;
    }
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const last = view.points.length - 1;
    if (event.key === "Home") active = 0;
    else if (event.key === "End") active = last;
    else active = Math.max(0, Math.min(last, (active ?? last) + (event.key === "ArrowRight" ? 1 : -1)));
    draw();
    const point = view.points[active];
    announcement.textContent = `${day(point.time)}. Preu ${money(point.price)}.` +
      (view.showAverage && point.average !== null ? ` Mitjana ${money(point.average)}.` : "");
  });
  new ResizeObserver(draw).observe(canvas);

  return (next) => {
    active = null;
    view = next;
    draw();
  };
}
