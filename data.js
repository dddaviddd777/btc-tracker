export const DAY = 86_400_000;

export const halvings = [
  { date: "2012-11-28", block: 210000, from: "50", to: "25" },
  { date: "2016-07-09", block: 420000, from: "25", to: "12,5" },
  { date: "2020-05-11", block: 630000, from: "12,5", to: "6,25" },
  { date: "2024-04-20", block: 840000, from: "6,25", to: "3,125" },
].map(({ date, ...data }) => ({
  ...data, id: date, date: Date.parse(date), kind: "halving", title: `Halving de ${date.slice(0, 4)}`,
}));

const crashWindows = [
  ["Caiguda de 2013–2015", "2013-10-01", "2015-12-31"],
  ["Caiguda de 2017–2018", "2017-10-01", "2018-12-31"],
  ["Caiguda de 2021–2022", "2021-10-01", "2022-12-31"],
];

export function analyze(rows) {
  const weekly = [];
  let previousSunday;
  let total = 0;
  let high = { price: 0 };
  const points = rows.map(([date, price]) => {
    const time = Date.parse(date);
    if (new Date(time).getUTCDay() === 0) {
      if (previousSunday !== undefined && time - previousSunday !== 7 * DAY) {
        weekly.length = 0;
        total = 0;
      }
      previousSunday = time;
      weekly.push(price);
      total += price;
      if (weekly.length > 200) total -= weekly.shift();
    }
    const point = { time, price, average: weekly.length === 200 ? total / 200 : null };
    if (price > high.price) high = point;
    return point;
  });

  const crashes = crashWindows.flatMap(([title, first, last]) => {
    const start = Date.parse(first);
    const end = Date.parse(last);
    let peak = points[0];
    let worst = null;
    for (const point of points) {
      if (point.time > end) break;
      if (point.price >= peak.price) peak = point;
      if (peak.time < start || point.time === peak.time) continue;
      const change = point.price / peak.price - 1;
      if (!worst || change < worst.change) worst = { peak, bottom: point, change };
    }
    if (!worst) return [];
    const { bottom, peak: top, change } = worst;
    const recovery = points.find((point) => point.time > bottom.time && point.price >= top.price);
    return [{ id: first, kind: "crash", title, date: bottom.time, peak: top, bottom, change, recovery }];
  });
  return { points, high, events: [...halvings, ...crashes].sort((a, b) => b.date - a.date) };
}

const fullMoney = new Intl.NumberFormat("ca-ES", {
  style: "currency", currency: "USD", currencyDisplay: "narrowSymbol",
  maximumFractionDigits: 2, minimumFractionDigits: 2,
});
const percent = new Intl.NumberFormat("ca-ES", {
  style: "percent", maximumFractionDigits: 2, minimumFractionDigits: 2,
});
const signedPercent = new Intl.NumberFormat("ca-ES", {
  style: "percent", maximumFractionDigits: 2, minimumFractionDigits: 2, signDisplay: "exceptZero",
});
const fullDate = new Intl.DateTimeFormat("ca-ES", { dateStyle: "medium", timeZone: "UTC" });
const updateDate = new Intl.DateTimeFormat("ca-ES", { dateStyle: "short", timeStyle: "short" });

export const money = (value) => fullMoney.format(value);
export const pct = (value, signed = false) => (signed ? signedPercent : percent).format(value);
export const day = (value) => fullDate.format(value);
export const localUpdate = (value) => updateDate.format(Date.parse(value));
