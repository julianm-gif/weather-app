// ui/tempCurve.js — hand-built inline SVG temperature line + area fill (no charting
// library, per CLAUDE.md §5). Returns an SVG string sized to the hourly track so its
// x-positions line up with the hour columns. A Catmull-Rom→bezier pass smooths it.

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

// temps: number[]; colW: column width px; height: band height px.
export function tempCurveSVG(temps, { colW, height, pad = 9 }) {
  const n = temps.length;
  if (n === 0) return "";
  const width = n * colW;
  const min = Math.min(...temps);
  const max = Math.max(...temps);
  const span = max - min || 1;
  const x = (i) => i * colW + colW / 2;
  const y = (t) => pad + (1 - (t - min) / span) * (height - 2 * pad);
  const pts = temps.map((t, i) => [x(i), y(t)]);

  const line = smoothPath(pts);
  const area = `${line} L ${x(n - 1).toFixed(1)} ${height} L ${x(0).toFixed(1)} ${height} Z`;
  const dots = pts.map(([px, py]) => `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="2.2"/>`).join("");

  return `<svg class="curve" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <defs><linearGradient id="curveFill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="currentColor" stop-opacity="0.30"/>
      <stop offset="1" stop-color="currentColor" stop-opacity="0"/>
    </linearGradient></defs>
    <path class="curve-area" d="${area}" fill="url(#curveFill)"/>
    <path class="curve-line" d="${line}" fill="none"/>
    <g class="curve-dots">${dots}</g>
  </svg>`;
}
