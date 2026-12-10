import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { LAB06_PRESETS, type Lab06Preset } from '../../data/presets';
import { prepareHiDpiCanvas, useElementSize, usePrefersReducedMotion } from '../../hooks/useCanvasSize';
import { RATIO_FIX_THRESHOLD, simulateRtk } from '../../sim/rtk';
import { SliderControl, TelemetryCard, ToggleSwitch } from '../common/Controls';
import { LabShell } from '../common/LabShell';

const DEFAULT_PRESET = LAB06_PRESETS[0];

function formatCmOrM(m: number): string {
  if (m < 0.2) return `${(m * 100).toFixed(1)} cm`;
  return `${m.toFixed(2)} m`;
}

export function Lab06RtkConvergence() {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [activePresetId, setActivePresetId] = useState<string | null>(DEFAULT_PRESET.id);
  const [baselineKm, setBaselineKm] = useState<number>(DEFAULT_PRESET.baselineKm);
  const [dualFrequency, setDualFrequency] = useState<boolean>(DEFAULT_PRESET.dualFrequency);
  const [epochSec, setEpochSec] = useState<number>(DEFAULT_PRESET.epochSec);
  const [showComparisonCurves, setShowComparisonCurves] = useState<boolean>(DEFAULT_PRESET.showComparisonCurves);
  const [playing, setPlaying] = useState<boolean>(false); // 默认静态展示 preset 历元，支持手动播放

  useEffect(() => {
    if (prefersReducedMotion) setPlaying(false);
  }, [prefersReducedMotion]);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setEpochSec((prev) => (prev >= 120 ? 0 : prev + 1));
    }, 120);
    return () => window.clearInterval(timer);
  }, [playing]);

  const applyPreset = useCallback((preset: Lab06Preset) => {
    setActivePresetId(preset.id);
    setBaselineKm(preset.baselineKm);
    setDualFrequency(preset.dualFrequency);
    setEpochSec(preset.epochSec);
    setShowComparisonCurves(preset.showComparisonCurves);
    setPlaying(false);
  }, []);

  const handleSelectPreset = useCallback(
    (id: string) => {
      const found = LAB06_PRESETS.find((p) => p.id === id);
      if (found) applyPreset(found);
    },
    [applyPreset],
  );

  const handleReset = useCallback(() => applyPreset(DEFAULT_PRESET), [applyPreset]);

  const rtk = useMemo(
    () => simulateRtk({ baselineKm, dualFrequency, epochSec }),
    [baselineKm, dualFrequency, epochSec],
  );

  const geomWrapRef = useRef<HTMLDivElement>(null);
  const geomCanvasRef = useRef<HTMLCanvasElement>(null);
  const ambWrapRef = useRef<HTMLDivElement>(null);
  const ambCanvasRef = useRef<HTMLCanvasElement>(null);
  const curveWrapRef = useRef<HTMLDivElement>(null);
  const curveCanvasRef = useRef<HTMLCanvasElement>(null);

  const { width: geomW } = useElementSize(geomWrapRef);
  const { width: ambW } = useElementSize(ambWrapRef);
  const { width: curveW } = useElementSize(curveWrapRef);

  // 1. 基站-流动站空间双差与大气去相关示意图
  useEffect(() => {
    if (geomW <= 0) return;
    const canvas = geomCanvasRef.current;
    if (!canvas) return;
    const h = 156;
    const ctx = prepareHiDpiCanvas(canvas, geomW, h);
    if (!ctx) return;

    ctx.fillStyle = '#070D1A';
    ctx.fillRect(0, 0, geomW, h);

    // 大气电离层/对流层带（随基线拉长呈现更明显空间梯度变化）
    const grad = ctx.createLinearGradient(0, 44, geomW, 74);
    grad.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
    grad.addColorStop(0.5, 'rgba(168, 85, 247, 0.18)');
    grad.addColorStop(1, baselineKm > 30 ? 'rgba(244, 63, 94, 0.24)' : 'rgba(56, 189, 248, 0.14)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 46, geomW, 30);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '10px JetBrains Mono, monospace';
    ctx.fillText(
      `电离层 + 对流层波前（共模抵消率 ${(rtk.cancellationRatio * 100).toFixed(1)}% · 双差残余 ${rtk.ddAtmosResidualCm.toFixed(2)} cm）`,
      12,
      64,
    );

    // 地面基线（基站位置固定左侧，流动站随基线向右滑动）
    const groundY = 128;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(20, groundY);
    ctx.lineTo(geomW - 20, groundY);
    ctx.stroke();

    const baseX = Math.max(60, geomW * 0.2);
    const maxSpan = Math.max(90, geomW * 0.62);
    const roverX = baseX + Math.min(1, Math.sqrt(baselineKm / 100)) * maxSpan;

    // 两颗卫星位置
    const sat1X = geomW * 0.34;
    const sat2X = geomW * 0.68;
    const satY = 20;

    // 4 条双差观测视线
    const drawRay = (x1: number, y1: number, x2: number, y2: number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };
    drawRay(sat1X, satY, baseX, groundY - 8, 'rgba(56,189,248,0.45)');
    drawRay(sat1X, satY, roverX, groundY - 8, 'rgba(56,189,248,0.45)');
    drawRay(sat2X, satY, baseX, groundY - 8, 'rgba(245,158,11,0.45)');
    drawRay(sat2X, satY, roverX, groundY - 8, 'rgba(245,158,11,0.45)');

    // 卫星图标
    for (const [sx, lbl, c] of [
      [sat1X, '卫星 j', '#38BDF8'],
      [sat2X, '参考星 k', '#F59E0B'],
    ] as const) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(sx, satY, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '10px Inter, sans-serif';
      ctx.fillText(lbl, sx + 9, satY + 4);
    }

    // 基线长度高亮线段
    ctx.strokeStyle = baselineKm <= 20 ? '#10B981' : baselineKm <= 40 ? '#F59E0B' : '#F43F5E';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(baseX, groundY);
    ctx.lineTo(roverX, groundY);
    ctx.stroke();

    // 基站与流动站标记
    ctx.fillStyle = '#10B981';
    ctx.fillRect(baseX - 6, groundY - 12, 12, 12);
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(roverX, groundY - 6, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '11px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('基准站 (已知坐标)', baseX, groundY + 18);
    ctx.fillText('流动站 (Rover)', roverX, groundY + 18);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 11px JetBrains Mono, monospace';
    ctx.fillText(`基线 B = ${baselineKm.toFixed(1)} km`, (baseX + roverX) / 2, groundY - 12);
    ctx.textAlign = 'start';
  }, [geomW, baselineKm, rtk]);

  // 2. 2D 整周模糊度搜索空间（Float 椭球 -> 整数格点锁定）
  useEffect(() => {
    if (ambW <= 0) return;
    const canvas = ambCanvasRef.current;
    if (!canvas) return;
    const h = 240;
    const ctx = prepareHiDpiCanvas(canvas, ambW, h);
    if (!ctx) return;

    const cx = ambW / 2;
    const cy = h / 2;
    const cellPx = Math.min(ambW, h) / 4.8;

    ctx.fillStyle = '#070D1A';
    ctx.fillRect(0, 0, ambW, h);

    // 坐标轴
    ctx.strokeStyle = 'rgba(148,163,184,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(16, cy);
    ctx.lineTo(ambW - 16, cy);
    ctx.moveTo(cx, 16);
    ctx.lineTo(cx, h - 16);
    ctx.stroke();

    const toPx = (n1: number, n2: number): [number, number] => [cx + n1 * cellPx, cy - n2 * cellPx];

    // 浮点置信椭圆
    const amb = rtk.ambiguity;
    const [fx, fy] = toPx(amb.floatN1, amb.floatN2);
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(-amb.angleRad);
    ctx.fillStyle = amb.status === 'Fix' ? 'rgba(16, 185, 129, 0.16)' : 'rgba(245, 158, 11, 0.16)';
    ctx.strokeStyle = amb.status === 'Fix' ? '#10B981' : '#F59E0B';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(
      0,
      0,
      Math.max(4, amb.sigmaMajorCycles * cellPx),
      Math.max(3, amb.sigmaMinorCycles * cellPx),
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 整周格点 (n1, n2)
    for (let n1 = -2; n1 <= 2; n1++) {
      for (let n2 = -2; n2 <= 2; n2++) {
        const [gx, gy] = toPx(n1, n2);
        const isBest = n1 === amb.bestInteger[0] && n2 === amb.bestInteger[1];
        const isSecond = n1 === amb.secondInteger[0] && n2 === amb.secondInteger[1];
        const isTrue = n1 === 0 && n2 === 0;

        ctx.fillStyle = isBest
          ? amb.status === 'Fix'
            ? '#10B981'
            : '#38BDF8'
          : isSecond
            ? '#F43F5E'
            : '#475569';
        ctx.beginPath();
        ctx.arc(gx, gy, isBest || isTrue ? 5 : 3, 0, Math.PI * 2);
        ctx.fill();

        if (isTrue) {
          ctx.strokeStyle = '#10B981';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(gx, gy, 9, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    // 浮点估计点十字
    ctx.strokeStyle = '#FCD34D';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(fx - 6, fy);
    ctx.lineTo(fx + 6, fy);
    ctx.moveTo(fx, fy - 6);
    ctx.lineTo(fx, fy + 6);
    ctx.stroke();

    ctx.fillStyle = '#94A3B8';
    ctx.font = '10px JetBrains Mono, monospace';
    ctx.fillText('整周格点空间 (ΔN₁, ΔN₂) [周]', 10, 16);
    ctx.fillStyle = amb.status === 'Fix' ? '#6EE7B7' : '#FCD34D';
    ctx.fillText(
      `Ratio = ${amb.ratio.toFixed(2)} ${amb.ratio >= RATIO_FIX_THRESHOLD ? '≥ 3.0 (Fix)' : '< 3.0 (Float)'}`,
      10,
      h - 10,
    );
  }, [ambW, rtk]);

  // 3. 历元误差收敛曲线（对数纵轴：0.005 m -> 5 m）
  useEffect(() => {
    if (curveW <= 0) return;
    const canvas = curveCanvasRef.current;
    if (!canvas) return;
    const h = 240;
    const ctx = prepareHiDpiCanvas(canvas, curveW, h);
    if (!ctx) return;

    const padL = 46;
    const padR = 14;
    const padT = 18;
    const padB = 30;
    const plotW = curveW - padL - padR;
    const plotH = h - padT - padB;

    const logMin = Math.log10(0.005); // 5 mm
    const logMax = Math.log10(5.0); // 5 m

    const toX = (t: number) => padL + (t / 120) * plotW;
    const toY = (m: number) => {
      const lm = Math.log10(Math.max(0.005, Math.min(5, m)));
      return padT + ((logMax - lm) / (logMax - logMin)) * plotH;
    };

    ctx.fillStyle = '#070D1A';
    ctx.fillRect(0, 0, curveW, h);

    // 对数参考线
    const yTicks = [
      { v: 2.0, label: '2 m' },
      { v: 0.5, label: '50 cm' },
      { v: 0.1, label: '10 cm' },
      { v: 0.02, label: '2 cm' },
    ];
    ctx.font = '10px JetBrains Mono, monospace';
    for (const tk of yTicks) {
      const py = toY(tk.v);
      ctx.strokeStyle = 'rgba(148,163,184,0.14)';
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(padL + plotW, py);
      ctx.stroke();
      ctx.fillStyle = '#64748B';
      ctx.textAlign = 'right';
      ctx.fillText(tk.label, padL - 6, py + 3);
    }
    ctx.textAlign = 'center';
    for (const t of [0, 30, 60, 90, 120]) {
      ctx.fillStyle = '#64748B';
      ctx.fillText(`${t}s`, toX(t), h - 10);
    }
    ctx.textAlign = 'start';

    const drawSeries = (getter: (s: (typeof rtk.series)[number]) => number, color: string, width = 1.6) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      rtk.series.forEach((s, idx) => {
        const px = toX(s.t);
        const py = toY(getter(s));
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    };

    if (showComparisonCurves) {
      drawSeries((s) => s.sppErrorM, 'rgba(244, 63, 94, 0.72)', 1.4);
      drawSeries((s) => s.dgnssErrorM, 'rgba(56, 189, 248, 0.78)', 1.5);
    }

    // RTK 曲线（Float 琥珀色，Fix 跃迁为翠绿色）
    for (let i = 1; i < rtk.series.length; i++) {
      const prev = rtk.series[i - 1];
      const curr = rtk.series[i];
      ctx.strokeStyle = curr.status === 'Fix' ? '#10B981' : '#F59E0B';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(toX(prev.t), toY(prev.rtkErrorM));
      ctx.lineTo(toX(curr.t), toY(curr.rtkErrorM));
      ctx.stroke();
    }

    // 当前历元竖线游标
    const curX = toX(epochSec);
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(curX, padT);
    ctx.lineTo(curX, padT + plotH);
    ctx.stroke();
    ctx.restore();

    const curY = toY(rtk.currentRtkErrorM);
    ctx.fillStyle = rtk.currentStatus === 'Fix' ? '#10B981' : '#F59E0B';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(curX, curY, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 右上小图例
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '10px Inter, sans-serif';
    ctx.fillText('绿: RTK Fix · 橙: Float', padL + 8, padT + 12);
    if (showComparisonCurves) {
      ctx.fillStyle = '#FDA4AF';
      ctx.fillText('红: SPP', padL + 132, padT + 12);
      ctx.fillStyle = '#7DD3FC';
      ctx.fillText('蓝: DGNSS', padL + 180, padT + 12);
    }
  }, [curveW, rtk, epochSec, showComparisonCurves]);

  return (
    <LabShell
      labId="LAB 06"
      anchorId="lab-06"
      title="RTK 双差空间去相关与整周模糊度收敛实验室"
      subtitle="调节基站-流动站基线长度与双频开关，观察大气空间相关性抵消、模糊度椭球收缩及 Ratio 检验触发 Float → Fix 的厘米级跃迁。"
      presets={LAB06_PRESETS}
      activePresetId={activePresetId}
      onSelectPreset={handleSelectPreset}
      onReset={handleReset}
      telemetry={
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6">
          <TelemetryCard
            label="RTK 解算状态"
            value={rtk.currentStatus === 'Fix' ? 'Fix 固定解' : 'Float 浮点解'}
            sub={rtk.timeToFixSec !== null ? `首次固定 t = ${rtk.timeToFixSec} s` : '120s 内未固定'}
            tone={rtk.currentStatus === 'Fix' ? 'emerald' : 'amber'}
          />
          <TelemetryCard
            label="RTK 三维精度"
            value={formatCmOrM(rtk.currentRtkErrorM)}
            sub={`历元 t = ${epochSec} s`}
            tone={rtk.currentStatus === 'Fix' ? 'emerald' : 'amber'}
          />
          <TelemetryCard
            label="Ratio 检验值"
            value={rtk.currentRatio.toFixed(2)}
            sub={`固定阈值 ≥ ${RATIO_FIX_THRESHOLD.toFixed(1)}`}
            tone={rtk.currentRatio >= RATIO_FIX_THRESHOLD ? 'emerald' : 'rose'}
          />
          <TelemetryCard
            label="双差大气残余"
            value={`${rtk.ddAtmosResidualCm.toFixed(2)} cm`}
            sub={`抵消率 ${(rtk.cancellationRatio * 100).toFixed(1)}%`}
            tone={rtk.ddAtmosResidualCm < 3 ? 'cyan' : 'rose'}
          />
          <TelemetryCard label="DGNSS 码差分" value={formatCmOrM(rtk.currentDgnssErrorM)} sub="伪距差分参考" />
          <TelemetryCard label="SPP 单点定位" value={formatCmOrM(rtk.currentSppErrorM)} sub="无差分参考" />
        </div>
      }
    >
      <div className="space-y-5">
        {/* 顶部空间双差几何 */}
        <div ref={geomWrapRef} className="overflow-hidden rounded-xl border border-slate-800 bg-[#070D1A]">
          <canvas ref={geomCanvasRef} style={{ width: '100%', height: '156px' }} className="block" />
        </div>

        {/* 中部双联画布 */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div ref={ambWrapRef} className="overflow-hidden rounded-xl border border-slate-800 bg-[#070D1A] lg:col-span-5">
            <canvas ref={ambCanvasRef} style={{ width: '100%', height: '240px' }} className="block" />
          </div>
          <div ref={curveWrapRef} className="overflow-hidden rounded-xl border border-slate-800 bg-[#070D1A] lg:col-span-7">
            <canvas ref={curveCanvasRef} style={{ width: '100%', height: '240px' }} className="block" />
          </div>
        </div>

        {/* 底部参数控制栏 */}
        <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-800 bg-[#0B1222] p-4 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <SliderControl
              label="基站-流动站基线长度 B"
              value={baselineKm}
              min={0.5}
              max={100}
              step={0.5}
              displayValue={`${baselineKm.toFixed(1)} km`}
              onChange={(v) => {
                setActivePresetId(null);
                setBaselineKm(v);
              }}
              hint="典型 RTK 有效作业半径 10–30 km；超长基线大气去相关导致整周模糊度难以固定。"
            />
            <div className="flex items-end gap-3">
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className="mb-1 inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-sky-500/50 bg-sky-500/15 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/25"
              >
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {playing ? '暂停' : '播放历元'}
              </button>
              <div className="min-w-0 flex-1">
                <SliderControl
                  label="观测历元时间 t"
                  value={epochSec}
                  min={0}
                  max={120}
                  step={1}
                  displayValue={`${epochSec} s / 120 s`}
                  onChange={(v) => {
                    setActivePresetId(null);
                    setPlaying(false);
                    setEpochSec(v);
                  }}
                />
              </div>
            </div>
          </div>

          <div className="space-y-2.5 lg:col-span-5">
            <ToggleSwitch
              label="启用双频 RTK（L1 + L2/L5 宽巷辅助）"
              sub="大幅削弱电离层残差并加速模糊度固定"
              checked={dualFrequency}
              onChange={(v) => {
                setActivePresetId(null);
                setDualFrequency(v);
              }}
            />
            <ToggleSwitch
              label="同屏叠加 SPP 与 DGNSS 精度对比曲线"
              sub="对数纵轴展示米级 → 亚米级 → 厘米级跨越"
              checked={showComparisonCurves}
              onChange={(v) => {
                setActivePresetId(null);
                setShowComparisonCurves(v);
              }}
            />
          </div>
        </div>
      </div>
    </LabShell>
  );
}
