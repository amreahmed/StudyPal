import { BaseBoxShapeUtil, HTMLContainer, RecordProps, T, TLBaseShape } from 'tldraw';
import type { GraphCurve, GraphMarker } from '@/types/agent';
import { ACCENT_MAP } from './palette';

export type FunctionGraphShape = TLBaseShape<
  'function-graph',
  {
    w: number;
    h: number;
    title: string;
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
    xLabel: string;
    yLabel: string;
    curvesJson: string;
    markersJson: string;
    color: string;
  }
>;

export class FunctionGraphShapeUtil extends BaseBoxShapeUtil<FunctionGraphShape> {
  static override type = 'function-graph' as const;

  static override props: RecordProps<FunctionGraphShape> = {
    w: T.number,
    h: T.number,
    title: T.string,
    xMin: T.number,
    xMax: T.number,
    yMin: T.number,
    yMax: T.number,
    xLabel: T.string,
    yLabel: T.string,
    curvesJson: T.string,
    markersJson: T.string,
    color: T.string,
  };

  override getDefaultProps(): FunctionGraphShape['props'] {
    return {
      w: 480,
      h: 350,
      title: 'Function Graph',
      xMin: -6,
      xMax: 6,
      yMin: -6,
      yMax: 6,
      xLabel: 'x',
      yLabel: 'y',
      curvesJson: '[]',
      markersJson: '[]',
      color: 'indigo',
    };
  }

  override component(shape: FunctionGraphShape) {
    const { w, h, title, xMin, xMax, yMin, yMax, xLabel, yLabel, color } = shape.props;
    const accent = ACCENT_MAP[color] ?? ACCENT_MAP.indigo;

    let curves: GraphCurve[] = [];
    let markers: GraphMarker[] = [];
    try {
      curves = JSON.parse(shape.props.curvesJson || '[]');
    } catch {
      curves = [];
    }
    try {
      markers = JSON.parse(shape.props.markersJson || '[]');
    } catch {
      markers = [];
    }

    const headerH = 44;
    const svgW = Math.max(200, w - 20);
    const svgH = Math.max(160, h - headerH - 14);
    const pad = { top: 14, right: 20, bottom: 28, left: 36 };
    const plotW = svgW - pad.left - pad.right;
    const plotH = svgH - pad.top - pad.bottom;

    const sx = (x: number) => pad.left + ((x - xMin) / (xMax - xMin)) * plotW;
    const sy = (y: number) => pad.top + ((yMax - y) / (yMax - yMin)) * plotH;

    const xTicks = computeTicks(xMin, xMax, 6);
    const yTicks = computeTicks(yMin, yMax, 6);

    const zeroX = xMin <= 0 && xMax >= 0 ? sx(0) : null;
    const zeroY = yMin <= 0 && yMax >= 0 ? sy(0) : null;

    return (
      <HTMLContainer id={shape.id} style={{ width: w, height: h, pointerEvents: 'all' }}>
        <div
          className="concept-animate-enter w-full h-full rounded-[16px] flex flex-col overflow-hidden select-none backdrop-blur-xl"
          style={{
            background: 'var(--card-bg)',
            border: `1.5px solid ${accent.border}`,
            boxShadow: 'var(--card-shadow)',
          }}
        >
          {/* Header + Legend */}
          <div
            className="h-[44px] px-4 flex items-center justify-between border-b"
            style={{ borderColor: 'var(--divider)', background: 'var(--panel-bg-subtle)' }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: accent.stroke }} />
              <span className="font-handwriting-title text-[20px] font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                {title}
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {curves.map((c, idx) => {
                const cAccent = ACCENT_MAP[c.color] ?? accent;
                return (
                  <div
                    key={idx}
                    className="flex items-center gap-1.5 text-[11px] font-mono"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <span
                      className="inline-block w-3 h-0.5 rounded-full"
                      style={{
                        background: cAccent.stroke,
                        borderTop: c.dashed ? `2px dashed ${cAccent.stroke}` : undefined,
                      }}
                    />
                    <span className="max-w-[130px] truncate">{c.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Theme-Adaptive Vector SVG Coordinate Plane */}
          <div className="flex-1 flex items-center justify-center px-2.5 py-1.5">
            <svg width={svgW} height={svgH} viewBox={`0 0 ${svgW} ${svgH}`} className="overflow-visible">
              <defs>
                <clipPath id={`clip-${shape.id}`}>
                  <rect x={pad.left} y={pad.top} width={plotW} height={plotH} rx={4} />
                </clipPath>
              </defs>

              <rect
                x={pad.left}
                y={pad.top}
                width={plotW}
                height={plotH}
                rx={6}
                fill="var(--graph-plot-bg)"
                stroke="var(--graph-grid)"
              />

              {xTicks.map((t) => {
                const px = sx(t);
                return (
                  <g key={`x-${t}`}>
                    <line x1={px} y1={pad.top} x2={px} y2={pad.top + plotH} stroke="var(--graph-grid)" strokeWidth={1} />
                    <text
                      x={px}
                      y={pad.top + plotH + 15}
                      textAnchor="middle"
                      fill="var(--text-muted)"
                      fontSize={10}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {formatTick(t)}
                    </text>
                  </g>
                );
              })}

              {yTicks.map((t) => {
                const py = sy(t);
                return (
                  <g key={`y-${t}`}>
                    <line x1={pad.left} y1={py} x2={pad.left + plotW} y2={py} stroke="var(--graph-grid)" strokeWidth={1} />
                    <text
                      x={pad.left - 8}
                      y={py + 3.5}
                      textAnchor="end"
                      fill="var(--text-muted)"
                      fontSize={10}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {formatTick(t)}
                    </text>
                  </g>
                );
              })}

              {zeroY !== null && (
                <line x1={pad.left} y1={zeroY} x2={pad.left + plotW} y2={zeroY} stroke="var(--graph-axis)" strokeWidth={1.4} />
              )}
              {zeroX !== null && (
                <line x1={zeroX} y1={pad.top} x2={zeroX} y2={pad.top + plotH} stroke="var(--graph-axis)" strokeWidth={1.4} />
              )}

              <text
                x={pad.left + plotW - 4}
                y={zeroY !== null ? zeroY - 6 : pad.top + plotH - 6}
                textAnchor="end"
                fill="var(--text-secondary)"
                fontSize={11}
                fontWeight={600}
              >
                {xLabel}
              </text>
              <text
                x={zeroX !== null ? zeroX + 7 : pad.left + 8}
                y={pad.top + 13}
                textAnchor="start"
                fill="var(--text-secondary)"
                fontSize={11}
                fontWeight={600}
              >
                {yLabel}
              </text>

              <g clipPath={`url(#clip-${shape.id})`}>
                {curves.map((curve, cIdx) => {
                  const cAccent = ACCENT_MAP[curve.color] ?? accent;
                  return curve.segments.map((seg, sIdx) => {
                    if (seg.length < 2) return null;
                    const d = seg
                      .map((pt, i) => `${i === 0 ? 'M' : 'L'}${sx(pt[0]).toFixed(1)},${sy(pt[1]).toFixed(1)}`)
                      .join(' ');
                    return (
                      <g key={`c-${cIdx}-${sIdx}`}>
                        <path
                          d={d}
                          fill="none"
                          stroke={cAccent.stroke}
                          strokeOpacity={0.14}
                          strokeWidth={6}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <path
                          d={d}
                          fill="none"
                          stroke={cAccent.stroke}
                          strokeWidth={2.6}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeDasharray={curve.dashed ? '6 5' : undefined}
                          className={curve.dashed ? undefined : 'concept-curve-path'}
                        />
                      </g>
                    );
                  });
                })}
              </g>

              {markers.map((m, idx) => {
                const mx = sx(m.x);
                const my = sy(m.y);
                const mAccent = ACCENT_MAP[m.color] ?? ACCENT_MAP.emerald;
                const labelY = my > pad.top + plotH - 22 ? my - 11 : my + 16;
                return (
                  <g key={`m-${idx}`}>
                    <circle cx={mx} cy={my} r={7} fill={mAccent.stroke} fillOpacity={0.18} />
                    <circle cx={mx} cy={my} r={4} fill={mAccent.stroke} stroke="#FFFFFF" strokeWidth={1.6} />
                    <text
                      x={mx}
                      y={labelY}
                      textAnchor="middle"
                      fill={mAccent.badge}
                      fontSize={10.5}
                      fontWeight={700}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {m.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </HTMLContainer>
    );
  }

  override indicator(shape: FunctionGraphShape) {
    return <rect width={shape.props.w} height={shape.props.h} rx={16} />;
  }
}

function computeTicks(min: number, max: number, approxCount: number): number[] {
  const span = max - min;
  if (span <= 0) return [min];
  const rawStep = span / approxCount;
  const pow10 = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / pow10;
  let step = pow10;
  if (norm >= 5) step = 5 * pow10;
  else if (norm >= 2) step = 2 * pow10;

  const ticks: number[] = [];
  const start = Math.ceil(min / step) * step;
  for (let v = start; v <= max + step * 1e-6; v += step) {
    const clean = Math.abs(v) < 1e-9 ? 0 : Number(v.toFixed(4));
    ticks.push(clean);
  }
  return ticks;
}

function formatTick(v: number): string {
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}
