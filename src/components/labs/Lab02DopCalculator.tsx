import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Copy, Plus, Trash2 } from 'lucide-react';
import { LAB02_PRESETS, type Lab02Preset } from '../../data/presets';
import { CONSTELLATION_META, DEG2RAD, RAD2DEG } from '../../sim/constants';
import { computeDop, type DopGrade, type SkySatellite } from '../../sim/dop';
import { SliderControl, TelemetryCard } from '../common/Controls';
import { LabShell } from '../common/LabShell';

const DEFAULT_PRESET = LAB02_PRESETS[0];

const GRADE_STYLE: Record<DopGrade, string> = {
  excellent: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  good: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  moderate: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  poor: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  invalid: 'border-rose-500/50 bg-rose-500/20 text-rose-300',
};

const GRADE_TONE: Record<DopGrade, 'emerald' | 'cyan' | 'amber' | 'rose'> = {
  excellent: 'emerald',
  good: 'cyan',
  moderate: 'amber',
  poor: 'rose',
  invalid: 'rose',
};

const SKY_SIZE = 340;
const SKY_CX = SKY_SIZE / 2;
const SKY_CY = SKY_SIZE / 2;
const SKY_R = 136;

function polarToSvg(azDeg: number, elDeg: number): [number, number] {
  const r = ((90 - elDeg) / 90) * SKY_R;
  const az = azDeg * DEG2RAD;
  return [SKY_CX + r * Math.sin(az), SKY_CY - r * Math.cos(az)];
}

function svgToPolar(x: number, y: number): { azDeg: number; elDeg: number } {
  const dx = x - SKY_CX;
  const dy = SKY_CY - y;
  const dist = Math.min(SKY_R, Math.hypot(dx, dy));
  const elDeg = Math.max(0, Math.min(90, 90 - (dist / SKY_R) * 90));
  let azDeg = Math.atan2(dx, dy) * RAD2DEG;
  if (azDeg < 0) azDeg += 360;
  return { azDeg, elDeg };
}

export function Lab02DopCalculator() {
  const [activePresetId, setActivePresetId] = useState<string | null>(DEFAULT_PRESET.id);
  const [satellites, setSatellites] = useState<SkySatellite[]>(() =>
    DEFAULT_PRESET.satellites.map((s) => ({ ...s })),
  );
  const [elevationMaskDeg, setElevationMaskDeg] = useState<number>(DEFAULT_PRESET.elevationMaskDeg);
  const [uereM, setUereM] = useState<number>(DEFAULT_PRESET.uereM);
  const [selectedId, setSelectedId] = useState<string | null>(DEFAULT_PRESET.satellites[0].id);
  const [showMatrix, setShowMatrix] = useState(false);
  const [copied, setCopied] = useState(false);

  const svgRef = useRef<SVGSVGElement>(null);
  const draggingIdxRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  const applyPreset = useCallback((preset: Lab02Preset) => {
    setActivePresetId(preset.id);
    setSatellites(preset.satellites.map((s) => ({ ...s })));
    setElevationMaskDeg(preset.elevationMaskDeg);
    setUereM(preset.uereM);
    setSelectedId(preset.satellites[0]?.id ?? null);
  }, []);

  const handleSelectPreset = useCallback(
    (id: string) => {
      const found = LAB02_PRESETS.find((p) => p.id === id);
      if (found) applyPreset(found);
    },
    [applyPreset],
  );

  const handleReset = useCallback(() => applyPreset(DEFAULT_PRESET), [applyPreset]);

  const dop = useMemo(
    () => computeDop(satellites, elevationMaskDeg, uereM),
    [satellites, elevationMaskDeg, uereM],
  );

  const clientToSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * SKY_SIZE,
      y: ((clientY - rect.top) / rect.height) * SKY_SIZE,
    };
  };

  const handleSatPointerDown = (idx: number, e: React.PointerEvent<SVGGElement>) => {
    e.stopPropagation();
    draggingIdxRef.current = idx;
    setSelectedId(satellites[idx].id);
    svgRef.current?.setPointerCapture(e.pointerId);
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingIdxRef.current === null) return;
    const pt = clientToSvgCoords(e.clientX, e.clientY);
    if (!pt) return;
    const { azDeg, elDeg } = svgToPolar(pt.x, pt.y);
    const targetIdx = draggingIdxRef.current;
    setActivePresetId(null);
    setSatellites((prev) =>
      prev.map((s, i) =>
        i === targetIdx
          ? { ...s, azDeg: Math.round(azDeg * 10) / 10, elDeg: Math.round(elDeg * 10) / 10 }
          : s,
      ),
    );
  };

  const handleSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingIdxRef.current !== null) {
      draggingIdxRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handleSkyClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (satellites.length >= 12) return;
    const pt = clientToSvgCoords(e.clientX, e.clientY);
    if (!pt) return;
    if (Math.hypot(pt.x - SKY_CX, pt.y - SKY_CY) > SKY_R) return;
    const { azDeg, elDeg } = svgToPolar(pt.x, pt.y);
    const nextNum = satellites.length + 1;
    const newId = `S${String(nextNum).padStart(2, '0')}`;
    setActivePresetId(null);
    setSatellites((prev) => [
      ...prev,
      { id: newId, azDeg: Math.round(azDeg), elDeg: Math.round(elDeg), constellation: 'GPS' },
    ]);
    setSelectedId(newId);
  };

  const addSatellite = () => {
    if (satellites.length >= 12) return;
    const newId = `S${String(satellites.length + 1).padStart(2, '0')}`;
    const azDeg = Math.round(((satellites.length * 67 + 25) % 360));
    const elDeg = 20 + ((satellites.length * 17) % 55);
    setActivePresetId(null);
    setSatellites((prev) => [...prev, { id: newId, azDeg, elDeg, constellation: 'BDS' }]);
    setSelectedId(newId);
  };

  const removeSelected = () => {
    if (satellites.length <= 3) return;
    setActivePresetId(null);
    setSatellites((prev) => {
      const idx = prev.findIndex((s) => s.id === selectedId);
      const drop = idx >= 0 ? idx : prev.length - 1;
      const next = prev.filter((_, i) => i !== drop);
      setSelectedId(next[0]?.id ?? null);
      return next;
    });
  };

  const maskRadius = ((90 - elevationMaskDeg) / 90) * SKY_R;

  // 误差椭圆缩放：自适应显示半径
  const ellipseScaleMaxM = useMemo(() => {
    if (!dop.ellipse95) return 20;
    const major = dop.ellipse95.semiMajorM;
    if (major < 5) return 6;
    if (major < 12) return 15;
    if (major < 30) return 35;
    if (major < 80) return 90;
    return Math.ceil(major * 1.25);
  }, [dop.ellipse95]);

  const telemetryItems = useMemo(
    () => [
      {
        label: 'GDOP（几何综合）',
        value: dop.gdop !== null ? dop.gdop.toFixed(2) : '不可解',
        sub: dop.gradeLabel,
        tone: GRADE_TONE[dop.grade],
      },
      {
        label: 'PDOP（三维位置）',
        value: dop.pdop !== null ? dop.pdop.toFixed(2) : '—',
        sub:
          dop.sigma3dM !== null
            ? `σ₃D ≈ ${dop.sigma3dM.toFixed(2)} m`
            : dop.reason === 'singular'
              ? '几何奇异'
              : '有效星不足',
        tone: 'cyan' as const,
      },
      {
        label: 'HDOP（水平）',
        value: dop.hdop !== null ? dop.hdop.toFixed(2) : '—',
        sub: dop.sigmaHorizontalM !== null ? `σ_H ≈ ${dop.sigmaHorizontalM.toFixed(2)} m` : '—',
        tone: 'default' as const,
      },
      {
        label: 'VDOP（高程）',
        value: dop.vdop !== null ? dop.vdop.toFixed(2) : '—',
        sub: dop.sigmaVerticalM !== null ? `σ_V ≈ ${dop.sigmaVerticalM.toFixed(2)} m` : '—',
        tone: 'amber' as const,
      },
      {
        label: 'TDOP（钟差）',
        value: dop.tdop !== null ? dop.tdop.toFixed(2) : '—',
        sub: '时间精度因子',
        tone: 'default' as const,
      },
      {
        label: '有效可见星',
        value: `${dop.visibleCount} / ${dop.totalCount}`,
        sub: `截止角 ≥ ${elevationMaskDeg}°`,
        tone: (dop.visibleCount >= 4 ? 'emerald' : 'rose') as 'emerald' | 'rose',
      },
    ],
    [dop, elevationMaskDeg],
  );

  const handleCopyTelemetry = useCallback(async () => {
    const lines = [
      'LAB-02 天空视图与 DOP 遥测摘要',
      ...telemetryItems.map((item) =>
        item.sub && item.sub !== '—'
          ? `${item.label}: ${item.value}（${item.sub}）`
          : `${item.label}: ${item.value}`,
      ),
      `基准 UERE: ${uereM.toFixed(1)} m · 几何评级: ${dop.gradeLabel}`,
    ];
    if (dop.solvable && dop.ellipse95) {
      lines.push(
        `95% 水平误差椭圆: a = ${dop.ellipse95.semiMajorM.toFixed(2)} m, b = ${dop.ellipse95.semiMinorM.toFixed(2)} m`,
      );
    }
    const formatted = lines.join('\n');

    let ok = false;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(formatted);
        ok = true;
      } catch {
        ok = false;
      }
    }

    if (!ok && isMountedRef.current && typeof document !== 'undefined' && document.body) {
      const textarea = document.createElement('textarea');
      textarea.value = formatted;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '0';
      textarea.style.left = '0';
      textarea.style.opacity = '0';
      textarea.style.pointerEvents = 'none';
      document.body.appendChild(textarea);
      try {
        textarea.select();
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      } finally {
        textarea.remove();
      }
    }

    if (ok && isMountedRef.current) {
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        if (isMountedRef.current) {
          setCopied(false);
        }
      }, 2500);
    }
  }, [telemetryItems, uereM, dop.gradeLabel, dop.solvable, dop.ellipse95]);

  return (
    <LabShell
      labId="LAB 02"
      anchorId="lab-02"
      title="天空视图（Skyplot）与 DOP 实时计算器"
      subtitle="在极坐标天空视图拖拽卫星或点击空白处加星，调节截止高度角掩膜，实时观察设计矩阵 H、协因数矩阵 Q 与 95% 水平误差椭圆变化。"
      presets={LAB02_PRESETS}
      activePresetId={activePresetId}
      onSelectPreset={handleSelectPreset}
      onReset={handleReset}
      telemetry={
        <div className="space-y-2.5">
          {/* 仅 LAB 02 局部遥测操作栏（按当前改动范围约束不上提至 LabShell） */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono-num text-[11px] font-medium tracking-wider text-slate-400 uppercase">
              实时 DOP 遥测读数
            </span>
            <button
              type="button"
              onClick={() => void handleCopyTelemetry()}
              data-testid="lab-02-copy-telemetry"
              aria-live="polite"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-sky-400 ${
                copied
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-700 bg-[#162033] text-slate-200 hover:border-sky-500/60 hover:text-sky-200'
              }`}
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-300" />
                  已复制
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  复制 DOP 遥测摘要
                </>
              )}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6">
            {telemetryItems.map((item) => (
              <TelemetryCard
                key={item.label}
                label={item.label}
                value={item.value}
                sub={item.sub}
                tone={item.tone}
              />
            ))}
          </div>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* 左侧：交互天空视图 Skyplot */}
        <div className="flex flex-col items-center lg:col-span-6">
          <div className="w-full max-w-[380px] rounded-xl border border-slate-800 bg-[#070D1A] p-3">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${SKY_SIZE} ${SKY_SIZE}`}
              className="h-auto w-full select-none"
              style={{ touchAction: 'none' }}
              onPointerMove={handleSvgPointerMove}
              onPointerUp={handleSvgPointerUp}
              onPointerCancel={handleSvgPointerUp}
              onClick={handleSkyClick}
            >
              {/* 截止高度角遮挡环（0° 到 elevationMaskDeg） */}
              <circle cx={SKY_CX} cy={SKY_CY} r={SKY_R} fill="rgba(244, 63, 94, 0.10)" />
              <circle cx={SKY_CX} cy={SKY_CY} r={maskRadius} fill="#070D1A" />

              {/* 同心仰角圈 0° / 30° / 60° */}
              {[0, 30, 60].map((el) => {
                const r = ((90 - el) / 90) * SKY_R;
                return (
                  <g key={el}>
                    <circle
                      cx={SKY_CX}
                      cy={SKY_CY}
                      r={r}
                      fill="none"
                      stroke="rgba(148,163,184,0.22)"
                      strokeWidth={el === 0 ? 1.5 : 1}
                      strokeDasharray={el === 0 ? undefined : '4 4'}
                    />
                    <text
                      x={SKY_CX + 4}
                      y={SKY_CY - r + 12}
                      fill="#64748B"
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {el}°
                    </text>
                  </g>
                );
              })}

              {/* 截止高度角掩膜圈 */}
              {elevationMaskDeg > 0 && (
                <circle
                  cx={SKY_CX}
                  cy={SKY_CY}
                  r={maskRadius}
                  fill="none"
                  stroke="#F43F5E"
                  strokeWidth={1.5}
                  strokeDasharray="6 4"
                />
              )}

              {/* 方位角辐射线 */}
              {[0, 45, 90, 135, 180, 225, 270, 315].map((az) => {
                const [x2, y2] = polarToSvg(az, 0);
                return (
                  <line
                    key={az}
                    x1={SKY_CX}
                    y1={SKY_CY}
                    x2={x2}
                    y2={y2}
                    stroke="rgba(148,163,184,0.14)"
                    strokeWidth={1}
                  />
                );
              })}

              {/* 四方位标注 */}
              <text x={SKY_CX} y={18} textAnchor="middle" fill="#38BDF8" fontSize="12" fontWeight="bold">
                N (0°)
              </text>
              <text x={SKY_SIZE - 12} y={SKY_CY + 4} textAnchor="end" fill="#94A3B8" fontSize="11">
                E (90°)
              </text>
              <text x={SKY_CX} y={SKY_SIZE - 10} textAnchor="middle" fill="#94A3B8" fontSize="11">
                S (180°)
              </text>
              <text x={12} y={SKY_CY + 4} textAnchor="start" fill="#94A3B8" fontSize="11">
                W (270°)
              </text>

              {/* 卫星连线（突出空间构型多边形） */}
              {satellites
                .filter((s) => s.elDeg >= elevationMaskDeg)
                .map((s) => {
                  const [sx, sy] = polarToSvg(s.azDeg, s.elDeg);
                  return (
                    <line
                      key={`ray-${s.id}`}
                      x1={SKY_CX}
                      y1={SKY_CY}
                      x2={sx}
                      y2={sy}
                      stroke="rgba(56,189,248,0.18)"
                      strokeWidth={1}
                    />
                  );
                })}

              {/* 卫星节点 */}
              {satellites.map((sat, idx) => {
                const [sx, sy] = polarToSvg(sat.azDeg, sat.elDeg);
                const visible = sat.elDeg >= elevationMaskDeg - 1e-9;
                const color = sat.constellation ? CONSTELLATION_META[sat.constellation].color : '#38BDF8';
                const isSelected = sat.id === selectedId;
                return (
                  <g
                    key={sat.id}
                    transform={`translate(${sx}, ${sy})`}
                    className="cursor-grab active:cursor-grabbing"
                    onPointerDown={(e) => handleSatPointerDown(idx, e)}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {isSelected && (
                      <circle r={15} fill="none" stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={1.5} />
                    )}
                    <circle
                      r={10}
                      fill={visible ? '#0F172A' : '#1E293B'}
                      stroke={visible ? color : '#64748B'}
                      strokeWidth={visible ? 2.2 : 1.2}
                      strokeDasharray={visible ? undefined : '2 2'}
                    />
                    <circle r={3.5} fill={visible ? color : '#64748B'} />
                    <text
                      y={-13}
                      textAnchor="middle"
                      fill={visible ? '#F1F5F9' : '#64748B'}
                      fontSize="10"
                      fontWeight="600"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {sat.id}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="mt-2.5 flex w-full max-w-[380px] flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span>拖拽卫星改方位/仰角，点击天空加星</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={addSatellite}
                disabled={satellites.length >= 12}
                className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#162033] px-2.5 py-1 text-xs text-slate-200 hover:border-sky-500 disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" /> 加星
              </button>
              <button
                type="button"
                onClick={removeSelected}
                disabled={satellites.length <= 3}
                className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#162033] px-2.5 py-1 text-xs text-slate-200 hover:border-rose-500 disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" /> 删星
              </button>
            </div>
          </div>
        </div>

        {/* 右侧：95% 水平误差椭圆 + 控制 + H/Q 矩阵 */}
        <div className="flex flex-col gap-4 lg:col-span-6">
          {/* 95% 误差椭圆与高程对比 */}
          <div className="rounded-xl border border-slate-800 bg-[#0B1222] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200">95% 水平误差椭圆（ENU）与高程误差</span>
              <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${GRADE_STYLE[dop.grade]}`}>
                {dop.gradeLabel}
              </span>
            </div>

            {dop.solvable && dop.ellipse95 ? (
              <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
                <svg viewBox="0 0 200 180" className="mx-auto h-44 w-full max-w-[200px]">
                  {/* 网格十字 */}
                  <line x1="20" y1="90" x2="180" y2="90" stroke="rgba(148,163,184,0.22)" />
                  <line x1="100" y1="12" x2="100" y2="168" stroke="rgba(148,163,184,0.22)" />
                  <circle cx="100" cy="90" r="68" fill="none" stroke="rgba(148,163,184,0.14)" strokeDasharray="3 3" />
                  <text x="178" y="85" textAnchor="end" fill="#64748B" fontSize="9">
                    +E ({ellipseScaleMaxM}m)
                  </text>
                  <text x="104" y="20" fill="#64748B" fontSize="9">
                    +N
                  </text>
                  {/* 真实椭圆（SVG Y 向下，故角度取负） */}
                  <ellipse
                    cx="100"
                    cy="90"
                    rx={Math.min(72, Math.max(3, (dop.ellipse95.semiMajorM / ellipseScaleMaxM) * 68))}
                    ry={Math.min(72, Math.max(3, (dop.ellipse95.semiMinorM / ellipseScaleMaxM) * 68))}
                    transform={`rotate(${(-dop.ellipse95.angleFromEastRad * RAD2DEG).toFixed(2)} 100 90)`}
                    fill="rgba(56, 189, 248, 0.16)"
                    stroke="#38BDF8"
                    strokeWidth="2"
                  />
                  <circle cx="100" cy="90" r="3" fill="#10B981" />
                </svg>

                <div className="space-y-2.5 text-xs">
                  <div className="rounded-lg border border-slate-800 bg-[#111B30] p-2.5">
                    <div className="text-slate-400">水平 95% 椭圆长/短半轴</div>
                    <div className="font-mono-num mt-1 text-sm font-semibold text-sky-300">
                      a = {dop.ellipse95.semiMajorM.toFixed(2)} m · b = {dop.ellipse95.semiMinorM.toFixed(2)} m
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#111B30] p-2.5">
                    <div className="flex items-center justify-between text-slate-400">
                      <span>水平 σ_H vs 垂直 σ_V</span>
                      <span className="font-mono-num text-amber-300">
                        比值 {(dop.vdop! / dop.hdop!).toFixed(2)}×
                      </span>
                    </div>
                    <div className="mt-2 space-y-1.5">
                      <div>
                        <div className="font-mono-num flex justify-between text-[11px] text-slate-300">
                          <span>σ_H = HDOP·UERE</span>
                          <span>{dop.sigmaHorizontalM!.toFixed(2)} m</span>
                        </div>
                        <div className="mt-0.5 h-1.5 rounded bg-slate-800">
                          <div
                            className="h-full rounded bg-sky-400"
                            style={{
                              width: `${Math.min(100, (dop.sigmaHorizontalM! / Math.max(dop.sigmaHorizontalM!, dop.sigmaVerticalM!, 1)) * 100)}%`,
                            }}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="font-mono-num flex justify-between text-[11px] text-slate-300">
                          <span>σ_V = VDOP·UERE</span>
                          <span>{dop.sigmaVerticalM!.toFixed(2)} m</span>
                        </div>
                        <div className="mt-0.5 h-1.5 rounded bg-slate-800">
                          <div
                            className="h-full rounded bg-amber-400"
                            style={{
                              width: `${Math.min(100, (dop.sigmaVerticalM! / Math.max(dop.sigmaHorizontalM!, dop.sigmaVerticalM!, 1)) * 100)}%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 text-center text-xs text-rose-200">
                {dop.reason === 'underdetermined'
                  ? `当前有效卫星仅 ${dop.visibleCount} 颗（需 ≥ 4 颗解算 E, N, U, δtᵣ），请降低截止高度角或添加卫星。`
                  : '当前卫星几何共面/奇异导致 HᵀH 不可逆，请调整卫星分布。'}
              </div>
            )}
          </div>

          {/* 滑块控制 */}
          <div className="space-y-4 rounded-xl border border-slate-800 bg-[#0B1222] p-4">
            <SliderControl
              label="截止高度角掩膜 (Elevation Mask)"
              value={elevationMaskDeg}
              min={0}
              max={45}
              step={1}
              displayValue={`${elevationMaskDeg}°`}
              onChange={(v) => {
                setActivePresetId(null);
                setElevationMaskDeg(v);
              }}
              hint="低于掩膜角的卫星因大气延迟与多径严重而被剔除解算。"
            />
            <SliderControl
              label="等效用户测距误差 (UERE)"
              value={uereM}
              min={0.5}
              max={10}
              step={0.5}
              displayValue={`${uereM.toFixed(1)} m`}
              onChange={(v) => {
                setActivePresetId(null);
                setUereM(v);
              }}
              hint="定位精度 σ_pos = DOP × UERE，用于缩放 95% 误差椭圆。"
            />
          </div>

          {/* 可折叠 H / Q 矩阵数值检视 */}
          <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0B1222]">
            <button
              type="button"
              onClick={() => setShowMatrix((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-medium text-slate-200 hover:bg-slate-800/40"
            >
              <span>查看实时设计矩阵 H ({dop.visibleCount}×4) 与协因数矩阵 Q = (HᵀH)⁻¹</span>
              <ChevronDown className={`h-4 w-4 text-slate-400 transition ${showMatrix ? 'rotate-180' : ''}`} />
            </button>
            {showMatrix && (
              <div className="space-y-3 border-t border-slate-800 p-3.5 text-[11px]">
                {dop.Q ? (
                  <div>
                    <div className="mb-1 text-slate-400">协因数矩阵 Q (对角线分别为 q_EE, q_NN, q_UU, q_tt)：</div>
                    <div className="overflow-x-auto">
                      <table className="font-mono-num w-full text-right text-slate-200">
                        <tbody>
                          {dop.Q.map((row, rIdx) => (
                            <tr key={rIdx}>
                              {row.map((val, cIdx) => (
                                <td
                                  key={cIdx}
                                  className={`px-2 py-1 ${rIdx === cIdx ? 'font-bold text-sky-300' : 'text-slate-400'}`}
                                >
                                  {val.toFixed(3)}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="text-rose-300">矩阵不可逆（有效卫星不足 4 颗或构型奇异）。</div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </LabShell>
  );
}
