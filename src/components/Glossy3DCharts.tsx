import React, { useMemo, useState } from 'react';

export interface Glossy3DPieDatum {
  name: string;
  value: number;
  pct: number;
}

interface CandyColorSpec {
  id: string;
  topLight: string;
  topMid: string;
  topDark: string;
  sideLight: string;
  sideDark: string;
  rim: string;
  dot: string;
}

// Juicy 3D candy/glossy palette inspired directly by the 3D glossy pie chart reference
export const GLOSSY_3D_PALETTE: CandyColorSpec[] = [
  {
    id: 'red',
    topLight: '#ff6b5b',
    topMid: '#ef2b1d',
    topDark: '#b91c1c',
    sideLight: '#dc2626',
    sideDark: '#7f1d1d',
    rim: '#fecaca',
    dot: '#ef2b1d',
  },
  {
    id: 'sky',
    topLight: '#7dd3fc',
    topMid: '#249fe8',
    topDark: '#0277bd',
    sideLight: '#0284c7',
    sideDark: '#0c4a6e',
    rim: '#e0f2fe',
    dot: '#249fe8',
  },
  {
    id: 'violet',
    topLight: '#c084fc',
    topMid: '#8b46e5',
    topDark: '#6d28d9',
    sideLight: '#7c3aed',
    sideDark: '#4c1d95',
    rim: '#ede9fe',
    dot: '#8b46e5',
  },
  {
    id: 'gold',
    topLight: '#fde047',
    topMid: '#f5b70a',
    topDark: '#d97706',
    sideLight: '#eab308',
    sideDark: '#92400e',
    rim: '#fef9c3',
    dot: '#f5b70a',
  },
  {
    id: 'lime',
    topLight: '#86efac',
    topMid: '#37c92a',
    topDark: '#15803d',
    sideLight: '#22c55e',
    sideDark: '#14532d',
    rim: '#dcfce7',
    dot: '#37c92a',
  },
  {
    id: 'amber',
    topLight: '#fdba74',
    topMid: '#f97316',
    topDark: '#c2410c',
    sideLight: '#ea580c',
    sideDark: '#7c2d12',
    rim: '#ffedd5',
    dot: '#f97316',
  },
  {
    id: 'slate',
    topLight: '#94a3b8',
    topMid: '#5b6770',
    topDark: '#334155',
    sideLight: '#475569',
    sideDark: '#1e293b',
    rim: '#e2e8f0',
    dot: '#5b6770',
  },
];

/* -------------------------------------------------------------------------- */
/* 1. TRUE 3D EXTRUDED GLOSSY PIE CHART (Zero-Jitter SVG, Painter's Order)    */
/* -------------------------------------------------------------------------- */

interface SubSegment {
  sliceIndex: number;
  startAngle: number;
  endAngle: number;
  inFront: boolean;
  midSin: number;
  lift: number;
  ox: number;
  oy: number;
  drawStartWall: boolean;
  drawEndWall: boolean;
  color: CandyColorSpec;
}

function splitIntervalByHalf(start: number, end: number): Array<{ a0: number; a1: number; inFront: boolean }> {
  // Normalize angles into [0, 4*PI) monotonically where start < end
  const boundaries = [0, Math.PI, Math.PI * 2, Math.PI * 3, Math.PI * 4];
  const pts = [start];
  for (const b of boundaries) {
    if (b > start + 1e-6 && b < end - 1e-6) {
      pts.push(b);
    }
  }
  pts.push(end);

  const out: Array<{ a0: number; a1: number; inFront: boolean }> = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a0 = pts[i];
    const a1 = pts[i + 1];
    const mid = (a0 + a1) / 2;
    const inFront = Math.sin(mid) >= 0;
    out.push({ a0, a1, inFront });
  }
  return out;
}

export const Glossy3DPieChart = React.memo<{
  data: Glossy3DPieDatum[];
  totalErrors: number;
}>(({ data, totalErrors }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const chartModel = useMemo(() => {
    const sum = data.reduce((acc, d) => acc + d.value, 0);
    if (sum <= 0 || data.length === 0) return null;

    // Identify top 2 slices so they step up in 3D height like the reference image
    const ranked = data
      .map((d, idx) => ({ idx, val: d.value }))
      .sort((a, b) => b.val - a.val);
    const top1Idx = ranked[0]?.idx ?? -1;
    const top2Idx = ranked.length > 2 ? ranked[1]?.idx ?? -1 : -1;

    // Start at -65 deg so the largest stepped slice faces nicely toward top-right / front-right
    let cursor = -Math.PI * 0.38;

    const slices = data.map((d, idx) => {
      const span = (d.value / sum) * Math.PI * 2;
      const startAngle = cursor;
      const endAngle = cursor + span;
      cursor = endAngle;

      const baseLift = idx === top1Idx ? 15 : idx === top2Idx ? 7 : 0;
      const isHovered = hoveredIdx === idx;
      const lift = baseLift + (isHovered ? 9 : 0);
      const explode = (idx === top1Idx && data.length > 1 ? 6 : 2.5) + (isHovered ? 6 : 0);
      const midAngle = (startAngle + endAngle) / 2;

      return {
        idx,
        datum: d,
        startAngle,
        endAngle,
        midAngle,
        lift,
        explode,
        color: GLOSSY_3D_PALETTE[idx % GLOSSY_3D_PALETTE.length],
      };
    });

    const cx = 185;
    const cy = 132;
    const rx = 128;
    const ry = 74;
    const baseDepth = 30;

    const subSegments: SubSegment[] = [];

    slices.forEach((sl) => {
      const ox = cx + Math.cos(sl.midAngle) * sl.explode;
      const oy = cy + Math.sin(sl.midAngle) * sl.explode * 0.62 - sl.lift;
      const parts = splitIntervalByHalf(sl.startAngle, sl.endAngle);
      parts.forEach((p, pIdx) => {
        const mid = (p.a0 + p.a1) / 2;
        subSegments.push({
          sliceIndex: sl.idx,
          startAngle: p.a0,
          endAngle: p.a1,
          inFront: p.inFront,
          midSin: Math.sin(mid),
          lift: sl.lift,
          ox,
          oy,
          drawStartWall: pIdx === 0 && slices.length > 1,
          drawEndWall: pIdx === parts.length - 1 && slices.length > 1,
          color: sl.color,
        });
      });
    });

    // Painter's algorithm: back half before front half, smaller sin before larger sin, lower lift before higher lift
    subSegments.sort((a, b) => {
      if (a.inFront !== b.inFront) return a.inFront ? 1 : -1;
      if (Math.abs(a.midSin - b.midSin) > 0.08) return a.midSin - b.midSin;
      return a.lift - b.lift;
    });

    return { slices, subSegments, cx, cy, rx, ry, baseDepth };
  }, [data, hoveredIdx]);

  if (!chartModel) return null;

  const { slices, subSegments, cx, cy, rx, ry, baseDepth } = chartModel;

  const pt = (ox: number, oy: number, a: number) => ({
    x: ox + rx * Math.cos(a),
    y: oy + ry * Math.sin(a),
  });

  const hoveredSlice = hoveredIdx !== null ? slices[hoveredIdx] : null;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-4 min-h-[260px]">
      {/* Left: True 3D Glossy Isometric Pie SVG */}
      <div className="sm:col-span-6 h-[250px] w-full min-w-0 relative flex items-center justify-center">
        <svg
          viewBox="0 0 370 262"
          className="w-full h-full max-w-[350px] overflow-visible select-none"
          role="img"
          aria-label="Biểu đồ 3D tỷ trọng lỗi theo nhóm"
        >
          <defs>
            <radialGradient id="pie3d-floor-shadow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(15, 23, 42, 0.24)" />
              <stop offset="68%" stopColor="rgba(15, 23, 42, 0.10)" />
              <stop offset="100%" stopColor="rgba(15, 23, 42, 0)" />
            </radialGradient>

            <linearGradient id="pie3d-gloss-sheen" x1="0%" y1="0%" x2="85%" y2="100%">
              <stop offset="0%" stopColor="rgba(255,255,255,0.60)" />
              <stop offset="32%" stopColor="rgba(255,255,255,0.16)" />
              <stop offset="70%" stopColor="rgba(255,255,255,0)" />
              <stop offset="100%" stopColor="rgba(0,0,0,0.08)" />
            </linearGradient>

            {GLOSSY_3D_PALETTE.map((c) => (
              <React.Fragment key={c.id}>
                <linearGradient id={`pie3d-top-${c.id}`} x1="12%" y1="0%" x2="88%" y2="100%">
                  <stop offset="0%" stopColor={c.topLight} />
                  <stop offset="52%" stopColor={c.topMid} />
                  <stop offset="100%" stopColor={c.topDark} />
                </linearGradient>
                <linearGradient id={`pie3d-side-${c.id}`} x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor={c.sideLight} />
                  <stop offset="100%" stopColor={c.sideDark} />
                </linearGradient>
              </React.Fragment>
            ))}
          </defs>

          {/* Soft 3D Ground Shadow */}
          <ellipse
            cx={cx}
            cy={cy + baseDepth + 14}
            rx={rx + 18}
            ry={ry + 12}
            fill="url(#pie3d-floor-shadow)"
          />

          {/* Painter's Order 3D Slices */}
          {subSegments.map((seg, sIdx) => {
            const p0 = pt(seg.ox, seg.oy, seg.startAngle);
            const p1 = pt(seg.ox, seg.oy, seg.endAngle);
            const depth = baseDepth + seg.lift * 0.85;
            const b0 = { x: p0.x, y: p0.y + depth };
            const b1 = { x: p1.x, y: p1.y + depth };
            const largeArc = seg.endAngle - seg.startAngle > Math.PI ? 1 : 0;

            const topPath = `M ${seg.ox} ${seg.oy} L ${p0.x} ${p0.y} A ${rx} ${ry} 0 ${largeArc} 1 ${p1.x} ${p1.y} Z`;
            const outerSkirtPath = `M ${p0.x} ${p0.y} A ${rx} ${ry} 0 ${largeArc} 1 ${p1.x} ${p1.y} L ${b1.x} ${b1.y} A ${rx} ${ry} 0 ${largeArc} 0 ${b0.x} ${b0.y} Z`;
            const startWallPath = `M ${seg.ox} ${seg.oy} L ${p0.x} ${p0.y} L ${b0.x} ${b0.y} L ${seg.ox} ${seg.oy + depth} Z`;
            const endWallPath = `M ${seg.ox} ${seg.oy} L ${p1.x} ${p1.y} L ${b1.x} ${b1.y} L ${seg.ox} ${seg.oy + depth} Z`;

            // Order the 2 cut walls back-to-front by sin(angle)
            const startSin = Math.sin(seg.startAngle);
            const endSin = Math.sin(seg.endAngle);
            const walls = [
              seg.drawStartWall ? { key: 's', path: startWallPath, sin: startSin } : null,
              seg.drawEndWall ? { key: 'e', path: endWallPath, sin: endSin } : null,
            ]
              .filter((w): w is { key: string; path: string; sin: number } => w !== null)
              .sort((w1, w2) => w1.sin - w2.sin);

            const isHovered = hoveredIdx === seg.sliceIndex;
            const dimmed = hoveredIdx !== null && !isHovered;

            return (
              <g
                key={`${seg.sliceIndex}-${sIdx}`}
                onMouseEnter={() => setHoveredIdx(seg.sliceIndex)}
                onMouseLeave={() => setHoveredIdx(null)}
                style={{
                  cursor: 'pointer',
                  opacity: dimmed ? 0.55 : 1,
                  transition: 'opacity 160ms ease',
                }}
              >
                {/* Cut side walls */}
                {walls.map((w) => (
                  <path
                    key={w.key}
                    d={w.path}
                    fill={`url(#pie3d-side-${seg.color.id})`}
                    stroke={seg.color.sideDark}
                    strokeWidth={0.6}
                    strokeLinejoin="round"
                  />
                ))}

                {/* Outer 3D cylindrical skirt */}
                <path
                  d={outerSkirtPath}
                  fill={`url(#pie3d-side-${seg.color.id})`}
                  stroke={seg.color.sideDark}
                  strokeWidth={0.6}
                  strokeLinejoin="round"
                />

                {/* Top glossy wedge face */}
                <path
                  d={topPath}
                  fill={`url(#pie3d-top-${seg.color.id})`}
                  stroke={seg.color.rim}
                  strokeWidth={1.3}
                  strokeLinejoin="round"
                />

                {/* Juicy diagonal specular gloss overlay */}
                <path d={topPath} fill="url(#pie3d-gloss-sheen)" pointerEvents="none" />

                {/* Bright top-edge specular highlight rim on front arc */}
                {seg.inFront && (
                  <path
                    d={`M ${p0.x} ${p0.y} A ${rx} ${ry} 0 ${largeArc} 1 ${p1.x} ${p1.y}`}
                    fill="none"
                    stroke="rgba(255,255,255,0.72)"
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    pointerEvents="none"
                  />
                )}
              </g>
            );
          })}

          {/* Crisp Percentage Labels on Top Faces */}
          {slices.map((sl) => {
            if (sl.datum.pct < 7) return null;
            const ox = cx + Math.cos(sl.midAngle) * sl.explode;
            const oy = cy + Math.sin(sl.midAngle) * sl.explode * 0.62 - sl.lift;
            const lx = ox + Math.cos(sl.midAngle) * (rx * 0.58);
            const ly = oy + Math.sin(sl.midAngle) * (ry * 0.58);

            return (
              <text
                key={`lbl-${sl.idx}`}
                x={lx}
                y={ly}
                textAnchor="middle"
                dominantBaseline="central"
                fill="#ffffff"
                fontSize="12"
                fontWeight="800"
                fontFamily="JetBrains Mono, monospace"
                pointerEvents="none"
                style={{
                  textShadow: '0 1px 3px rgba(15, 23, 42, 0.65)',
                }}
              >
                {sl.datum.pct}%
              </text>
            );
          })}
        </svg>

        {/* Top-left Total Errors 3D Glass Pill */}
        <div className="pointer-events-none absolute top-1 left-1 px-2.5 py-1 rounded-xl glass-tool text-[11px] font-bold flex items-center gap-1.5">
          <span className="text-slate-500 uppercase tracking-wider">Tổng lỗi</span>
          <span className="font-mono text-sm font-extrabold text-slate-900">{totalErrors}</span>
        </div>

        {/* Floating Tooltip when hovering a 3D slice */}
        {hoveredSlice && (
          <div className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 z-20 px-3 py-1.5 rounded-xl bg-slate-900/95 text-white text-xs font-semibold shadow-xl border border-sky-400/40 whitespace-nowrap flex items-center gap-2">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: hoveredSlice.color.dot }}
            />
            <span className="max-w-[160px] truncate">{hoveredSlice.datum.name}</span>
            <span className="font-mono text-sky-300 font-bold">
              {hoveredSlice.datum.value} lỗi ({hoveredSlice.datum.pct}%)
            </span>
          </div>
        )}
      </div>

      {/* Right: 3D Glossy Side-by-Side Legend */}
      <div className="sm:col-span-6 space-y-2 max-h-[245px] overflow-y-auto pr-1">
        {slices.map((sl) => {
          const isHovered = hoveredIdx === sl.idx;
          return (
            <div
              key={sl.datum.name}
              onMouseEnter={() => setHoveredIdx(sl.idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className={`flex items-center justify-between gap-2 text-xs py-2 px-3 rounded-xl cursor-pointer transition-all ${
                isHovered
                  ? 'glass-3d-sky -translate-y-0.5'
                  : 'glass-tool'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/80"
                  style={{
                    background: `radial-gradient(circle at 30% 30%, ${sl.color.topLight}, ${sl.color.topMid} 65%, ${sl.color.topDark})`,
                    boxShadow: `0 3px 6px -1px ${sl.color.topDark}66, inset 0 1px 1px rgba(255,255,255,0.8)`,
                  }}
                />
                <span className="font-semibold text-slate-800 leading-snug break-words">
                  {sl.datum.name}
                </span>
              </div>
              <div className="font-mono tabular-nums shrink-0 text-right">
                <span className="font-bold text-slate-900">{sl.datum.value}</span>
                <span className="text-slate-500 ml-1">({sl.datum.pct}%)</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});
Glossy3DPieChart.displayName = 'Glossy3DPieChart';

/* -------------------------------------------------------------------------- */
/* 2. RECHARTS 3D GLOSSY BAR GRADIENT DEFS & CUSTOM 3D BEVELED SHAPES         */
/* -------------------------------------------------------------------------- */

export const Glossy3DChartDefs: React.FC = () => (
  <defs>
    {/* Vertical & Horizontal 3D Candy Gradients */}
    <linearGradient id="g3d-emerald-v" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stopColor="#6ee7b7" />
      <stop offset="45%" stopColor="#10b981" />
      <stop offset="100%" stopColor="#047857" />
    </linearGradient>
    <linearGradient id="g3d-amber-v" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stopColor="#fde047" />
      <stop offset="45%" stopColor="#f59e0b" />
      <stop offset="100%" stopColor="#b45309" />
    </linearGradient>
    <linearGradient id="g3d-rose-v" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stopColor="#fda4af" />
      <stop offset="45%" stopColor="#f43f5e" />
      <stop offset="100%" stopColor="#be123c" />
    </linearGradient>
    <linearGradient id="g3d-sky-v" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stopColor="#7dd3fc" />
      <stop offset="45%" stopColor="#0ea5e9" />
      <stop offset="100%" stopColor="#0369a1" />
    </linearGradient>

    <linearGradient id="g3d-emerald-h" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#6ee7b7" />
      <stop offset="48%" stopColor="#10b981" />
      <stop offset="100%" stopColor="#047857" />
    </linearGradient>
    <linearGradient id="g3d-amber-h" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#fde047" />
      <stop offset="48%" stopColor="#f59e0b" />
      <stop offset="100%" stopColor="#b45309" />
    </linearGradient>
    <linearGradient id="g3d-rose-h" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#fda4af" />
      <stop offset="48%" stopColor="#f43f5e" />
      <stop offset="100%" stopColor="#be123c" />
    </linearGradient>
    <linearGradient id="g3d-sky-h" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#7dd3fc" />
      <stop offset="48%" stopColor="#0ea5e9" />
      <stop offset="100%" stopColor="#0369a1" />
    </linearGradient>

    <filter id="g3d-shadow" x="-15%" y="-15%" width="135%" height="135%">
      <feDropShadow dx="0" dy="4" stdDeviation="3" floodColor="#0f172a" floodOpacity="0.18" />
    </filter>
  </defs>
);

function mapColorTo3DTheme(fill?: string): {
  gradV: string;
  gradH: string;
  topCap: string;
  sideShade: string;
} {
  const f = (fill || '').toLowerCase();
  if (f.includes('10b981') || f.includes('22c55e') || f.includes('emerald')) {
    return {
      gradV: 'url(#g3d-emerald-v)',
      gradH: 'url(#g3d-emerald-h)',
      topCap: '#a7f3d0',
      sideShade: '#065f46',
    };
  }
  if (f.includes('f59e0b') || f.includes('eab308') || f.includes('amber')) {
    return {
      gradV: 'url(#g3d-amber-v)',
      gradH: 'url(#g3d-amber-h)',
      topCap: '#fef08a',
      sideShade: '#92400e',
    };
  }
  if (f.includes('f43f5e') || f.includes('ef4444') || f.includes('rose')) {
    return {
      gradV: 'url(#g3d-rose-v)',
      gradH: 'url(#g3d-rose-h)',
      topCap: '#fecdd3',
      sideShade: '#9f1239',
    };
  }
  return {
    gradV: 'url(#g3d-sky-v)',
    gradH: 'url(#g3d-sky-h)',
    topCap: '#bae6fd',
    sideShade: '#075985',
  };
}

interface RechartsBarShapeProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  fill?: string;
  fillOpacity?: number;
}

/** Vertical 3D Glossy Beveled Column Bar */
export const Glossy3DBarShape: React.FC<RechartsBarShapeProps> = ({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  fill,
  fillOpacity = 1,
}) => {
  if (width <= 0 || height <= 0) return null;
  const theme = mapColorTo3DTheme(fill);
  const w = Math.max(8, width);
  const depthX = Math.min(6, w * 0.22);
  const depthY = Math.min(5, Math.max(2, height * 0.14));
  const bodyW = Math.max(4, w - depthX);

  return (
    <g opacity={fillOpacity} filter="url(#g3d-shadow)">
      {/* 3D Top Bevel Cap */}
      <polygon
        points={`${x},${y} ${x + depthX},${y - depthY} ${x + bodyW + depthX},${y - depthY} ${x + bodyW},${y}`}
        fill={theme.topCap}
      />
      {/* 3D Right Shaded Side Wall */}
      <polygon
        points={`${x + bodyW},${y} ${x + bodyW + depthX},${y - depthY} ${x + bodyW + depthX},${y + height - depthY} ${x + bodyW},${y + height}`}
        fill={theme.sideShade}
        opacity={0.88}
      />
      {/* Main Glossy Front Column */}
      <rect
        x={x}
        y={y}
        width={bodyW}
        height={height}
        rx={3}
        fill={theme.gradV}
      />
      {/* Juicy Left Specular Highlight Streak */}
      {bodyW >= 10 && height >= 8 && (
        <rect
          x={x + 2}
          y={y + 2}
          width={Math.max(2, bodyW * 0.22)}
          height={Math.max(2, height - 4)}
          rx={1.5}
          fill="rgba(255, 255, 255, 0.44)"
        />
      )}
    </g>
  );
};

/** Horizontal 3D Glossy Capsule Bar */
export const Glossy3DHorizontalBarShape: React.FC<RechartsBarShapeProps> = ({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  fill,
  fillOpacity = 1,
}) => {
  if (width <= 0 || height <= 0) return null;
  const theme = mapColorTo3DTheme(fill);
  const h = Math.max(10, height);
  const r = Math.min(8, h / 2);

  return (
    <g opacity={fillOpacity} filter="url(#g3d-shadow)">
      {/* Main Glossy Horizontal Tube */}
      <rect
        x={x}
        y={y}
        width={width}
        height={h}
        rx={r}
        fill={theme.gradH}
        stroke="rgba(255,255,255,0.65)"
        strokeWidth={1}
      />
      {/* Top Juicy Specular Gloss Stripe */}
      {width > 8 && (
        <rect
          x={x + 3}
          y={y + 2}
          width={Math.max(2, width - 6)}
          height={Math.max(2, h * 0.34)}
          rx={r * 0.6}
          fill="rgba(255, 255, 255, 0.45)"
        />
      )}
      {/* Right 3D End Cap Highlight */}
      {width > 12 && (
        <circle
          cx={x + width - h / 2}
          cy={y + h / 2}
          r={Math.max(2, h * 0.28)}
          fill={theme.topCap}
          opacity={0.7}
        />
      )}
    </g>
  );
};
