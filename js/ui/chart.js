// ui/chart.js — generic hand-built SVG charts for the detail sheets: a smooth line
// (area fill + dots) and simple bars. Width is fixed (values.length × colW) so a chart
// lines up with its column track. No charting library (CLAUDE.md §5).

let uidSeq = 0;

function smoothPath(pts) {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0][0]} ${pts[0][1]}`;
  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

export function lineChartSVG(values, { colW, height, pad = 16, color = "#ffd27a" }) {
  const n = values.length;
  if (n === 0) return "";
  const width = n * colW;
  const nums = values.map((v) => (v == null ? 0 : v));
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const span = max - min || 1;
  const x = (i) => i * colW + colW / 2;
  const y = (v) => pad + (1 - (v - min) / span) * (height - 2 * pad);
  const pts = nums.map((v, i) => [x(i), y(v)]);
  const line = smoothPath(pts);
  const area = `${line} L ${x(n - 1).toFixed(1)} ${height} L ${x(0).toFixed(1)} ${height} Z`;
  const dots = pts.map(([px, py]) => `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="2"/>`).join("");
  const id = `cf${uidSeq++}`;
  return `<svg class="chart chart-line" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="color:${color}">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="currentColor" stop-opacity="0.28"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/>
    </linearGradient></defs>
    <path d="${area}" fill="url(#${id})"/>
    <path class="chart-line-path" d="${line}" fill="none"/>
    <g class="chart-dots">${dots}</g>
  </svg>`;
}

export function barChartSVG(values, { colW, height, pad = 4, color = "#3a8dff", max }) {
  const n = values.length;
  if (n === 0) return "";
  const width = n * colW;
  const peak = max ?? Math.max(1, ...values.map((v) => v ?? 0));
  const bars = values
    .map((v, i) => {
      const val = v ?? 0;
      const h = val > 0 ? Math.max(2, (val / peak) * (height - pad)) : 0;
      const bw = colW * 0.5;
      const bx = i * colW + (colW - bw) / 2;
      const by = height - h;
      return `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="2"/>`;
    })
    .join("");
  return `<svg class="chart chart-bars" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="color:${color}">
    <g fill="currentColor">${bars}</g></svg>`;
}
