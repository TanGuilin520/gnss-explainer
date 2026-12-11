import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Compass, ShieldAlert } from 'lucide-react';
import {
  LAB05B_PRESETS,
  LAB05B_SKY_PRESETS,
  type Lab05bPreset,
  type Lab05bSkyPresetId,
} from '../../data/presets';
import { prepareHiDpiCanvas, useElementSize, usePrefersReducedMotion } from '../../hooks/useCanvasSize';
import { CONSTELLATION_META, DEG2RAD, RAD2DEG } from '../../sim/constants';
import type { IonoMode, MultipathEnv } from '../../sim/errorBudget';
import {
  BOTTLENECK_DOMINANCE_RATIO,
  NOMINAL_PDOP_REF,
  NOMINAL_UERE_REF_M,
  evaluatePositionAccuracy,
  type AccuracySeverity,
  type BottleneckPrimary,
} from '../../sim/positionAccuracy';
import { SliderControl, TelemetryCard, ToggleSwitch } from '../common/Controls';
import { LabShell } from '../common/LabShell';

const DEFAULT_PRESET = LAB05B_PRESETS[0];

const SKY_OPTIONS: ReadonlyArray<{ id: Lab05bSkyPresetId; label: string; tag: string }> = [
  { id: 'open-8', label: '8 星开阔覆盖', tag: 'PDOP ~1.5' },
  { id: 'open-6', label: '6 星标准覆盖', tag: 'PDOP ~2.0' },
  { id: 'urban-canyon', label: '城市南北峡谷', tag: 'E-W 遮挡' },
  { id: 'zenith-cluster', label: '天顶聚簇高 VDOP', tag: '高 PDOP' },
  { id: 'underdetermined-3', label: '3 星欠定测试', tag: 'N < 4' },
  { id: 'singular-coplanar', label: '同仰角奇异测试', tag: 'HᵀH 奇异' },
];

const SEVERITY_BADGE: Record<
  AccuracySeverity,
  { text: string; pillClass: string; borderClass: string; tone: 'emerald' | 'amber' | 'rose' }
> = {
  nominal: {
    text: '精度良好 (< 5 m)',
    pillClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
    borderClass: 'border-emerald-500/35 bg-emerald-500/5',
    tone: 'emerald',
  },
  elevated: {
    text: '误差偏高 (5–15 m)',
    pillClass: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
    borderClass: 'border-amber-500/35 bg-amber-500/5',
    tone: 'amber',
  },
  severe: {
    text: '显著恶化 (15–50 m)',
    pillClass: 'border-amber-500/50 bg-amber-500/20 text-amber-200',
    borderClass: 'border-amber-500/45 bg-amber-500/10',
    tone: 'amber',
  },
  critical: {
    text: '严重超限 / 不可解',
    pillClass: 'border-rose-500/50 bg-rose-500/20 text-rose-300',
    borderClass: 'border-rose-500/45 bg-rose-500/10',
    tone: 'rose',
  },
};

const PRIMARY_BADGE_STYLE: Record<BottleneckPrimary, string> = {
  geometry: 'border-sky-400/45 bg-sky-500/15 text-sky-200',
  pseudorange: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
  balanced: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
  underdetermined: 'border-rose-400/50 bg-rose-500/20 text-rose-200',
  singular: 'border-rose-400/50 bg-rose-500/20 text-rose-200',
};

function formatMeters(m: number): string {
  if (m >= 1000) return `${(m / 1000).toFixed(2)} km`;
  if (m >= 100) return `${m.toFixed(1)} m`;
  return `${m.toFixed(2)} m`;
}

function getPlaneMax(val: number, baseMax: number): number {
  if (!Number.isFinite(val) || val <= baseMax * 0.82) return baseMax;
  const exp = Math.pow(10, Math.floor(Math.log10(val * 1.35)));
  const norm = (val * 1.35) / exp;
  const step = norm <= 1.5 ? 1.5 : norm <= 2 ? 2 : norm <= 3 ? 3 : norm <= 5 ? 5 : 10;
  return Math.max(baseMax, step * exp);
}

const MINI_SKY_SIZE = 220;
const MINI_SKY_CX = MINI_SKY_SIZE / 2;
const MINI_SKY_CY = MINI_SKY_SIZE / 2;
const MINI_SKY_R = 84;

function polarToMiniSvg(azDeg: number, elDeg: number): [number, number] {
  const r = ((90 - elDeg) / 90) * MINI_SKY_R;
  const az = azDeg * DEG2RAD;
  return [MINI_SKY_CX + r * Math.sin(az), MINI_SKY_CY - r * Math.cos(az)];
}

export function Lab05bPositionAccuracy() {
  const [activePresetId, setActivePresetId] = useState<string | null>(DEFAULT_PRESET.id);
  const [skyPresetId, setSkyPresetId] = useState<Lab05bSkyPresetId>(DEFAULT_PRESET.skyPresetId);
  const [elevationMaskDeg, setElevationMaskDeg] = useState<number>(DEFAULT_PRESET.elevationMaskDeg);
  const [relativityCorrected, setRelativityCorrected] = useState<boolean>(DEFAULT_PRESET.relativityCorrected);
  const [operationHours, setOperationHours] = useState<number>(DEFAULT_PRESET.operationHours);
  const [ionoMode, setIonoMode] = useState<IonoMode>(DEFAULT_PRESET.ionoMode);
  const [vtecTecu, setVtecTecu] = useState<number>(DEFAULT_PRESET.vtecTecu);
  const [troposphereCorrected, setTroposphereCorrected] = useState<boolean>(DEFAULT_PRESET.troposphereCorrected);
  const [multipathEnv, setMultipathEnv] = useState<MultipathEnv>(DEFAULT_PRESET.multipathEnv);

  const reducedMotion = usePrefersReducedMotion();
  const planeWrapRef = useRef<HTMLDivElement>(null);
  const planeCanvasRef = useRef<HTMLCanvasElement>(null);
  const { width: planeW } = useElementSize(planeWrapRef);

  const activeSatellites = useMemo(() => LAB05B_SKY_PRESETS[skyPresetId].satellites, [skyPresetId]);

  const applyPreset = useCallback((preset: Lab05bPreset) => {
    setActivePresetId(preset.id);
    setSkyPresetId(preset.skyPresetId);
    setElevationMaskDeg(preset.elevationMaskDeg);
    setRelativityCorrected(preset.relativityCorrected);
    setOperationHours(preset.operationHours);
    setIonoMode(preset.ionoMode);
    setVtecTecu(preset.vtecTecu);
    setTroposphereCorrected(preset.troposphereCorrected);
    setMultipathEnv(preset.multipathEnv);
  }, []);

  const handleSelectPreset = useCallback(
    (id: string) => {
      const found = LAB05B_PRESETS.find((p) => p.id === id);
      if (found) applyPreset(found);
    },
    [applyPreset],
  );

  const handleReset = useCallback(() => applyPreset(DEFAULT_PRESET), [applyPreset]);

  const result = useMemo(
    () =>
      evaluatePositionAccuracy({
        satellites: activeSatellites,
        elevationMaskDeg,
        relativityCorrected,
        operationHours,
        ionoMode,
        vtecTecu,
        troposphereCorrected,
        multipathEnv,
      }),
    [
      activeSatellites,
      elevationMaskDeg,
      relativityCorrected,
      operationHours,
      ionoMode,
      vtecTecu,
      troposphereCorrected,
      multipathEnv,
    ],
  );

  // DOP × UERE 对数耦合平面图渲染（HiDPI Canvas 2D）
  useEffect(() => {
    if (planeW <= 0) return;
    const canvas = planeCanvasRef.current;
    if (!canvas) return;
    const height = Math.min(310, Math.max(245, Math.round(planeW * 0.56)));
    const ctx = prepareHiDpiCanvas(canvas, planeW, height);
    if (!ctx) return;

    const w = planeW;
    const h = height;
    const pad = { top: 26, right: 20, bottom: 38, left: 50 };
    const plotW = Math.max(80, w - pad.left - pad.right);
    const plotH = Math.max(80, h - pad.top - pad.bottom);

    ctx.fillStyle = '#070D1A';
    ctx.fillRect(0, 0, w, h);

    const pdopMin = 1.0;
    const pdopMax = getPlaneMax(result.dop.pdop ?? 2.0, 16);
    const uereMin = 1.0;
    const uereMax = getPlaneMax(result.uereM, 100);

    const logPdopMin = Math.log10(pdopMin);
    const logPdopMax = Math.log10(pdopMax);
    const logUereMin = Math.log10(uereMin);
    const logUereMax = Math.log10(uereMax);

    const toX = (pdop: number) => {
      const clamped = Math.max(pdopMin, Math.min(pdopMax, pdop));
      return pad.left + ((Math.log10(clamped) - logPdopMin) / (logPdopMax - logPdopMin)) * plotW;
    };
    const toY = (uere: number) => {
      const clamped = Math.max(uereMin, Math.min(uereMax, uere));
      return pad.top + plotH - ((Math.log10(clamped) - logUereMin) / (logUereMax - logUereMin)) * plotH;
    };

    ctx.save();
    ctx.beginPath();
    ctx.rect(pad.left, pad.top, plotW, plotH);
    ctx.clip();

    // 1. 均衡走廊阴影带：1/1.35 <= (PDOP/2)/(UERE/2) <= 1.35
    const bandSteps = 40;
    const upperPts: Array<[number, number]> = [];
    const lowerPts: Array<[number, number]> = [];
    for (let i = 0; i <= bandSteps; i++) {
      const pd = pdopMin * Math.pow(pdopMax / pdopMin, i / bandSteps);
      const uUpper = (pd / NOMINAL_PDOP_REF) * BOTTLENECK_DOMINANCE_RATIO * NOMINAL_UERE_REF_M;
      const uLower = (pd / NOMINAL_PDOP_REF / BOTTLENECK_DOMINANCE_RATIO) * NOMINAL_UERE_REF_M;
      upperPts.push([toX(pd), toY(uUpper)]);
      lowerPts.push([toX(pd), toY(uLower)]);
    }
    ctx.fillStyle = 'rgba(16, 185, 129, 0.08)';
    ctx.beginPath();
    upperPts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    for (let i = lowerPts.length - 1; i >= 0; i--) {
      ctx.lineTo(lowerPts[i][0], lowerPts[i][1]);
    }
    ctx.closePath();
    ctx.fill();

    // 走廊边界虚线
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.35)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    for (const pts of [upperPts, lowerPts]) {
      ctx.beginPath();
      pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // 2. 坐标网格线
    const pdopTicks = [1, 2, 4, 8, 16, 32].filter((v) => v >= pdopMin && v <= pdopMax);
    const uereTicks = [1, 2, 5, 10, 20, 50, 100, 200, 500].filter((v) => v >= uereMin && v <= uereMax);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.13)';
    ctx.lineWidth = 1;
    for (const p of pdopTicks) {
      const x = toX(p);
      ctx.beginPath();
      ctx.moveTo(x, pad.top);
      ctx.lineTo(x, pad.top + plotH);
      ctx.stroke();
    }
    for (const u of uereTicks) {
      const y = toY(u);
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + plotW, y);
      ctx.stroke();
    }

    // 3. 等三维 RMS 精度轮廓线 (5 m, 15 m, 50 m)
    const contours: Array<{ rms: number; color: string; label: string }> = [
      { rms: 5, color: 'rgba(16, 185, 129, 0.65)', label: '3D=5m' },
      { rms: 15, color: 'rgba(245, 158, 11, 0.65)', label: '3D=15m' },
      { rms: 50, color: 'rgba(244, 63, 94, 0.72)', label: '3D=50m' },
    ];
    for (const c of contours) {
      ctx.strokeStyle = c.color;
      ctx.lineWidth = 1.25;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      let started = false;
      let labelPos: [number, number] | null = null;
      for (let i = 0; i <= 48; i++) {
        const pd = pdopMin * Math.pow(pdopMax / pdopMin, i / 48);
        const u = c.rms / pd;
        if (u >= uereMin && u <= uereMax) {
          const px = toX(pd);
          const py = toY(u);
          if (!started) {
            ctx.moveTo(px, py);
            started = true;
          } else {
            ctx.lineTo(px, py);
          }
          if (!labelPos && px > pad.left + 14 && py < pad.top + plotH - 10) {
            labelPos = [px, py];
          }
        }
      }
      ctx.stroke();
      ctx.setLineDash([]);
      if (labelPos) {
        ctx.fillStyle = c.color;
        ctx.font = '10px JetBrains Mono, monospace';
        ctx.fillText(c.label, labelPos[0] + 4, Math.max(pad.top + 11, labelPos[1] - 4));
      }
    }

    // 4. 标称参考十字线 (PDOP = 2.0, UERE = 2.0 m)
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.32)';
    ctx.lineWidth = 1;
    const refX = toX(NOMINAL_PDOP_REF);
    const refY = toY(NOMINAL_UERE_REF_M);
    ctx.beginPath();
    ctx.moveTo(refX, pad.top);
    ctx.lineTo(refX, pad.top + plotH);
    ctx.moveTo(pad.left, refY);
    ctx.lineTo(pad.left + plotW, refY);
    ctx.stroke();

    // 区域提示标注
    ctx.font = '10px Inter, Noto Sans SC, sans-serif';
    ctx.fillStyle = 'rgba(245, 158, 11, 0.78)';
    ctx.fillText('伪距误差主导区', pad.left + 8, pad.top + 14);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.78)';
    ctx.textAlign = 'right';
    ctx.fillText('空间几何主导区', pad.left + plotW - 8, pad.top + plotH - 8);
    ctx.textAlign = 'left';

    // 5. 当前工作点（可解 vs 不可解）
    if (result.solvable && result.dop.pdop !== null && result.rms3dM !== null) {
      const ptX = toX(result.dop.pdop);
      const ptY = toY(result.uereM);
      const ptColor =
        result.bottleneck.severity === 'nominal'
          ? '#10B981'
          : result.bottleneck.severity === 'critical'
            ? '#F43F5E'
            : '#F59E0B';

      // 工作点十字准星
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(ptX, pad.top + plotH);
      ctx.lineTo(ptX, ptY);
      ctx.moveTo(pad.left, ptY);
      ctx.lineTo(ptX, ptY);
      ctx.stroke();
      ctx.setLineDash([]);

      // 外光环与实心点
      ctx.fillStyle = `${ptColor}33`;
      ctx.beginPath();
      ctx.arc(ptX, ptY, 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = ptColor;
      ctx.strokeStyle = '#070B14';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ptX, ptY, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 读数浮标
      const tag = `(${result.dop.pdop.toFixed(2)}, ${formatMeters(result.uereM)})`;
      ctx.font = '600 10px JetBrains Mono, monospace';
      const tagW = ctx.measureText(tag).width + 10;
      const boxX = ptX + 12 + tagW > pad.left + plotW ? ptX - tagW - 10 : ptX + 10;
      const boxY = Math.max(pad.top + 4, Math.min(pad.top + plotH - 22, ptY - 10));
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.strokeStyle = ptColor;
      ctx.lineWidth = 1;
      ctx.fillRect(boxX, boxY, tagW, 18);
      ctx.strokeRect(boxX, boxY, tagW, 18);
      ctx.fillStyle = '#F8FAFC';
      ctx.fillText(tag, boxX + 5, boxY + 12.5);
    } else {
      // 不可解状态：绘制当前 UERE 水平参考线 + 居中告警提示
      const uY = toY(result.uereM);
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(pad.left, uY);
      ctx.lineTo(pad.left + plotW, uY);
      ctx.stroke();
      ctx.setLineDash([]);

      const msg =
        result.status === 'singular'
          ? `几何奇异不可解 (HᵀH 不可逆) · UERE = ${formatMeters(result.uereM)}`
          : `可见星不足 (${result.dop.visibleCount}/4 颗) · UERE = ${formatMeters(result.uereM)}`;
      ctx.font = '600 11px Inter, Noto Sans SC, sans-serif';
      const boxW = Math.min(plotW - 20, ctx.measureText(msg).width + 24);
      const boxX = pad.left + (plotW - boxW) / 2;
      const boxY = pad.top + plotH / 2 - 16;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.75)';
      ctx.lineWidth = 1.2;
      ctx.fillRect(boxX, boxY, boxW, 32);
      ctx.strokeRect(boxX, boxY, boxW, 32);
      ctx.fillStyle = '#FDA4AF';
      ctx.textAlign = 'center';
      ctx.fillText(msg, pad.left + plotW / 2, boxY + 20);
      ctx.textAlign = 'left';
    }

    ctx.restore();

    // 外框与坐标轴刻度标签
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 1;
    ctx.strokeRect(pad.left, pad.top, plotW, plotH);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '10px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    for (const p of pdopTicks) {
      ctx.fillText(String(p), toX(p), pad.top + plotH + 14);
    }
    ctx.textAlign = 'right';
    for (const u of uereTicks) {
      ctx.fillText(`${u}m`, pad.left - 6, toY(u) + 3.5);
    }

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '10px Inter, Noto Sans SC, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('空间几何因子 PDOP（对数坐标 · 标称基准 2.0）', pad.left + plotW / 2, h - 8);

    ctx.save();
    ctx.translate(13, pad.top + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('UERE (m)', 0, 0);
    ctx.restore();

    ctx.fillStyle = '#94A3B8';
    ctx.font = '10px JetBrains Mono, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('DOP × UERE 端到端精度耦合平面（均衡走廊 0.74 ≤ ratio ≤ 1.35）', pad.left, 16);
  }, [planeW, result]);

  const severityMeta = SEVERITY_BADGE[result.bottleneck.severity];
  const maskRadius = ((90 - elevationMaskDeg) / 90) * MINI_SKY_R;

  const ellipseScaleMaxM = useMemo(() => {
    const ell = result.dop.ellipse95;
    if (!ell) return 20;
    const major = ell.semiMajorM;
    if (major < 5) return 6;
    if (major < 12) return 15;
    if (major < 30) return 35;
    if (major < 80) return 90;
    return Math.ceil(major * 1.25);
  }, [result.dop.ellipse95]);

  const telemetryCards = useMemo(() => {
    const statusSub =
      result.status === 'singular'
        ? '几何奇异 (HᵀH 不可逆)'
        : `可见星 ${result.dop.visibleCount}/4 颗 (欠定)`;
    return [
      {
        label: '水平精度 (HRMS / H95)',
        value: result.hrmsM !== null ? formatMeters(result.hrmsM) : '不可解',
        sub: result.h95M !== null ? `H95: ${formatMeters(result.h95M)}` : statusSub,
        tone: result.hrmsM === null ? ('rose' as const) : result.h95M! < 5 ? ('emerald' as const) : result.h95M! < 20 ? ('amber' as const) : ('rose' as const),
      },
      {
        label: '垂直精度 (VRMS / V95)',
        value: result.vrmsM !== null ? formatMeters(result.vrmsM) : '不可解',
        sub: result.v95M !== null ? `V95: ${formatMeters(result.v95M)}` : statusSub,
        tone: result.vrmsM === null ? ('rose' as const) : ('amber' as const),
      },
      {
        label: '三维精度 (3D RMS / P95)',
        value: result.rms3dM !== null ? formatMeters(result.rms3dM) : '不可解',
        sub: result.p95_3dM !== null ? `P95: ${formatMeters(result.p95_3dM)}` : statusSub,
        tone: severityMeta.tone,
      },
      {
        label: '空间几何 (PDOP / HDOP)',
        value: result.dop.pdop !== null ? result.dop.pdop.toFixed(2) : '不可解',
        sub:
          result.dop.hdop !== null
            ? `HDOP ${result.dop.hdop.toFixed(2)} · ${result.dop.visibleCount}星`
            : `可见 ${result.dop.visibleCount}/${result.dop.totalCount}星`,
        tone: result.dop.pdop === null ? ('rose' as const) : ('cyan' as const),
      },
      {
        label: '等效测距误差 (UERE)',
        value: formatMeters(result.uereM),
        sub:
          ionoMode === 'dual_if'
            ? `双频噪声 ${result.dualFreqNoiseFactor.toFixed(2)}×`
            : `主项: ${result.bottleneck.dominantErrorLabel}`,
        tone: result.uereM < 3 ? ('emerald' as const) : result.uereM < 12 ? ('amber' as const) : ('rose' as const),
      },
      {
        label: '主瓶颈诊断',
        value: result.bottleneck.label,
        sub:
          result.bottleneck.dominanceRatio !== null
            ? `优势比 ${result.bottleneck.dominanceRatio.toFixed(2)} · 映射仰角 ${result.effectiveElevationDeg.toFixed(0)}°`
            : `UERE ${formatMeters(result.uereM)}`,
        tone:
          result.bottleneck.primary === 'balanced' && result.bottleneck.severity === 'nominal'
            ? ('emerald' as const)
            : result.bottleneck.primary === 'geometry'
              ? ('cyan' as const)
              : result.bottleneck.primary === 'pseudorange'
                ? ('amber' as const)
                : ('rose' as const),
      },
    ];
  }, [result, severityMeta.tone, ionoMode]);

  return (
    <LabShell
      labId="LAB 05B"
      anchorId="lab-05b"
      title="端到端定位精度评估与瓶颈诊断（DOP × UERE）"
      subtitle="将第 2 章空间几何因子（DOP）与第 5 章伪距误差预算（UERE）实时耦合，量化 3D/水平/垂直定位误差并自动诊断主瓶颈与工程优化路径。"
      presets={LAB05B_PRESETS}
      activePresetId={activePresetId}
      onSelectPreset={handleSelectPreset}
      onReset={handleReset}
      telemetry={
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {telemetryCards.map((card) => (
            <TelemetryCard
              key={card.label}
              label={card.label}
              value={card.value}
              sub={card.sub}
              tone={card.tone}
            />
          ))}
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* 左侧主视口：瓶颈诊断卡 + DOP×UERE 耦合平面 + 天空视图/误差椭圆 + 方差贡献 */}
        <div className="space-y-5 lg:col-span-7">
          {/* 1. 瓶颈诊断横幅与工程优化建议卡 */}
          <div
            data-testid="lab-05b-diagnosis"
            className={`rounded-xl border p-4 ${severityMeta.borderClass}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {result.bottleneck.severity === 'nominal' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                ) : result.bottleneck.severity === 'critical' ? (
                  <ShieldAlert className="h-4 w-4 text-rose-400" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-amber-300" />
                )}
                <span
                  data-testid="lab-05b-bottleneck-badge"
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${PRIMARY_BADGE_STYLE[result.bottleneck.primary]}`}
                >
                  {result.bottleneck.label}
                </span>
                <span className={`font-mono-num rounded-full border px-2 py-0.5 text-[11px] font-medium ${severityMeta.pillClass}`}>
                  {severityMeta.text}
                </span>
              </div>

              <span className="font-mono-num text-xs text-slate-300">
                {result.bottleneck.dominanceRatio !== null
                  ? `ratio = ${result.bottleneck.dominanceRatio.toFixed(2)} (几何 ${result.bottleneck.geometryFactor!.toFixed(2)}× / 伪距 ${result.bottleneck.pseudorangeFactor.toFixed(2)}×)`
                  : `伪距因子 ${result.bottleneck.pseudorangeFactor.toFixed(2)}× · 几何不可解`}
              </span>
            </div>

            {/* 几何 vs 伪距贡献分流条 */}
            <div className="mt-3">
              <div className="font-mono-num mb-1 flex items-center justify-between text-[11px] text-slate-300">
                <span>空间几何占比 {result.bottleneck.geometrySharePct.toFixed(1)}%</span>
                <span>伪距误差占比 {result.bottleneck.pseudorangeSharePct.toFixed(1)}%</span>
              </div>
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full bg-sky-400 ${reducedMotion ? '' : 'transition-[width] duration-200'}`}
                  style={{ width: `${result.bottleneck.geometrySharePct}%` }}
                />
                <div
                  className={`h-full bg-amber-400 ${reducedMotion ? '' : 'transition-[width] duration-200'}`}
                  style={{ width: `${result.bottleneck.pseudorangeSharePct}%` }}
                />
              </div>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-slate-200">{result.bottleneck.summary}</p>

            <div className="mt-3 border-t border-slate-800/80 pt-2.5">
              <div className="mb-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                工程优化建议
              </div>
              <ul className="space-y-1 text-xs leading-relaxed text-slate-300">
                {result.bottleneck.recommendations.map((rec, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="font-mono-num mt-0.5 text-[11px] text-sky-400">{idx + 1}.</span>
                    <span>{rec}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* 2. DOP × UERE 耦合平面图（HiDPI Canvas 2D） */}
          <div className="rounded-xl border border-slate-800 bg-[#0B1222] p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-200">DOP × UERE 耦合平面（等 3D RMS 精度等高线）</span>
              <span className="font-mono-num text-[11px] text-slate-400">
                σ₃D = PDOP × UERE · 95% 球半径 = 1.614 × σ₃D
              </span>
            </div>
            <div ref={planeWrapRef} className="overflow-hidden rounded-lg border border-slate-800 bg-[#070D1A]">
              <canvas
                ref={planeCanvasRef}
                data-testid="lab-05b-coupling-canvas"
                className="block w-full"
              />
            </div>
          </div>

          {/* 3. 紧凑天空视图 + 95% 水平误差椭圆 + 误差方差贡献条 */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* 紧凑天空视图 */}
            <div className="rounded-xl border border-slate-800 bg-[#0B1222] p-3.5">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                  <Compass className="h-3.5 w-3.5 text-sky-400" />
                  天空视图 ({result.dop.visibleCount}/{result.dop.totalCount} 可见)
                </span>
                <span className="font-mono-num text-[11px] text-slate-400">掩膜 {elevationMaskDeg}°</span>
              </div>
              <svg viewBox={`0 0 ${MINI_SKY_SIZE} ${MINI_SKY_SIZE}`} className="mx-auto h-48 w-full max-w-[220px]">
                <circle cx={MINI_SKY_CX} cy={MINI_SKY_CY} r={MINI_SKY_R} fill="rgba(244, 63, 94, 0.10)" />
                <circle cx={MINI_SKY_CX} cy={MINI_SKY_CY} r={maskRadius} fill="#070D1A" />
                {[0, 30, 60].map((el) => (
                  <circle
                    key={el}
                    cx={MINI_SKY_CX}
                    cy={MINI_SKY_CY}
                    r={((90 - el) / 90) * MINI_SKY_R}
                    fill="none"
                    stroke="rgba(148,163,184,0.22)"
                    strokeWidth={el === 0 ? 1.2 : 0.8}
                    strokeDasharray={el === 0 ? undefined : '3 3'}
                  />
                ))}
                {elevationMaskDeg > 0 && (
                  <circle
                    cx={MINI_SKY_CX}
                    cy={MINI_SKY_CY}
                    r={maskRadius}
                    fill="none"
                    stroke="#F43F5E"
                    strokeWidth={1.2}
                    strokeDasharray="4 3"
                  />
                )}
                <line x1={MINI_SKY_CX - MINI_SKY_R} y1={MINI_SKY_CY} x2={MINI_SKY_CX + MINI_SKY_R} y2={MINI_SKY_CY} stroke="rgba(148,163,184,0.14)" />
                <line x1={MINI_SKY_CX} y1={MINI_SKY_CY - MINI_SKY_R} x2={MINI_SKY_CX} y2={MINI_SKY_CY + MINI_SKY_R} stroke="rgba(148,163,184,0.14)" />
                <text x={MINI_SKY_CX} y={14} textAnchor="middle" fill="#38BDF8" fontSize="10" fontWeight="bold">N</text>
                <text x={MINI_SKY_SIZE - 10} y={MINI_SKY_CY + 3} textAnchor="end" fill="#94A3B8" fontSize="9">E</text>
                <text x={MINI_SKY_CX} y={MINI_SKY_SIZE - 8} textAnchor="middle" fill="#94A3B8" fontSize="9">S</text>
                <text x={10} y={MINI_SKY_CY + 3} textAnchor="start" fill="#94A3B8" fontSize="9">W</text>

                {activeSatellites.map((sat) => {
                  const [sx, sy] = polarToMiniSvg(sat.azDeg, sat.elDeg);
                  const visible = sat.elDeg >= elevationMaskDeg - 1e-9;
                  const meta = sat.constellation ? CONSTELLATION_META[sat.constellation] : null;
                  const color = meta?.color ?? '#38BDF8';
                  return (
                    <g key={sat.id} transform={`translate(${sx}, ${sy})`}>
                      <circle
                        r={7}
                        fill={visible ? '#0F172A' : '#1E293B'}
                        stroke={visible ? color : '#64748B'}
                        strokeWidth={visible ? 1.8 : 1}
                        strokeDasharray={visible ? undefined : '2 2'}
                      />
                      <text
                        y={2.5}
                        textAnchor="middle"
                        fill={visible ? color : '#64748B'}
                        fontSize="7.5"
                        fontWeight="700"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {meta?.badge ?? 'S'}
                      </text>
                    </g>
                  );
                })}
              </svg>
              <div className="mt-1.5 flex flex-wrap justify-center gap-2 text-[10px] text-slate-400">
                {Object.values(CONSTELLATION_META).map((c) => (
                  <span key={c.short} className="font-mono-num inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c.color }} />
                    [{c.badge}]
                  </span>
                ))}
              </div>
            </div>

            {/* 95% 水平误差椭圆 */}
            <div className="rounded-xl border border-slate-800 bg-[#0B1222] p-3.5">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200">95% 水平误差椭圆 (ENU)</span>
                {result.dop.vdop !== null && result.dop.hdop !== null && (
                  <span className="font-mono-num text-[11px] text-amber-300">
                    V/H {(result.dop.vdop / result.dop.hdop).toFixed(2)}×
                  </span>
                )}
              </div>

              {result.solvable && result.dop.ellipse95 ? (
                <>
                  <svg viewBox="0 0 200 176" className="mx-auto h-40 w-full max-w-[200px]">
                    <line x1="20" y1="88" x2="180" y2="88" stroke="rgba(148,163,184,0.22)" />
                    <line x1="100" y1="12" x2="100" y2="164" stroke="rgba(148,163,184,0.22)" />
                    <circle cx="100" cy="88" r="64" fill="none" stroke="rgba(148,163,184,0.14)" strokeDasharray="3 3" />
                    <text x="178" y="83" textAnchor="end" fill="#64748B" fontSize="9">
                      +E ({ellipseScaleMaxM}m)
                    </text>
                    <text x="104" y="20" fill="#64748B" fontSize="9">
                      +N
                    </text>
                    <ellipse
                      cx="100"
                      cy="88"
                      rx={Math.min(68, Math.max(3, (result.dop.ellipse95.semiMajorM / ellipseScaleMaxM) * 64))}
                      ry={Math.min(68, Math.max(3, (result.dop.ellipse95.semiMinorM / ellipseScaleMaxM) * 64))}
                      transform={`rotate(${(-result.dop.ellipse95.angleFromEastRad * RAD2DEG).toFixed(2)} 100 88)`}
                      fill="rgba(56, 189, 248, 0.16)"
                      stroke="#38BDF8"
                      strokeWidth="2"
                    />
                    <circle cx="100" cy="88" r="3" fill="#10B981" />
                  </svg>
                  <div className="font-mono-num mt-1 text-center text-[11px] text-sky-300">
                    a = {formatMeters(result.dop.ellipse95.semiMajorM)} · b = {formatMeters(result.dop.ellipse95.semiMinorM)}
                  </div>
                </>
              ) : (
                <div className="flex h-44 items-center justify-center rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-center text-xs text-rose-200">
                  {result.status === 'singular'
                    ? '矩阵奇异不可逆，无法构建水平误差椭圆，请切换非共面星座构型。'
                    : `有效星仅 ${result.dop.visibleCount} 颗（需 ≥ 4 颗），方程欠定无法求解。`}
                </div>
              )}
            </div>
          </div>

          {/* 排序后的 UERE 方差贡献条 */}
          <div className="rounded-xl border border-slate-800 bg-[#0B1222] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200">UERE 误差源方差贡献排序（σₖ² / UERE²）</span>
              <span className="font-mono-num text-[11px] text-slate-400">
                总 UERE = {formatMeters(result.uereM)}
              </span>
            </div>
            <div className="space-y-2.5">
              {result.contributions.map((item) => (
                <div key={item.key}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-200">{item.label}</span>
                    <span className="font-mono-num text-slate-100">
                      {formatMeters(item.valueM)}{' '}
                      <span className="text-slate-400">({item.varianceSharePct.toFixed(1)}%)</span>
                    </span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-800/90">
                    <div
                      className={`h-full rounded-full ${reducedMotion ? '' : 'transition-[width] duration-200'}`}
                      style={{
                        width: `${Math.min(100, Math.max(item.valueM > 1e-6 ? 1.5 : 0, item.varianceSharePct))}%`,
                        backgroundColor: item.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 右侧控制台：天空几何选择器 + 物理误差源控制 */}
        <div className="space-y-4 lg:col-span-5">
          {/* 天空几何构型选择 */}
          <div className="space-y-3 rounded-xl border border-slate-800 bg-[#0B1222] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">天空星座几何构型</span>
              <span className="font-mono-num text-[11px] text-slate-400">
                可见 {result.dop.visibleCount}/{result.dop.totalCount} 颗
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {SKY_OPTIONS.map((opt) => {
                const active = skyPresetId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`lab-05b-sky-${opt.id}`}
                    aria-pressed={active}
                    onClick={() => {
                      setActivePresetId(null);
                      setSkyPresetId(opt.id);
                      setElevationMaskDeg(LAB05B_SKY_PRESETS[opt.id].recommendedMaskDeg);
                    }}
                    className={`flex flex-col items-start rounded-lg border px-2.5 py-2 text-left transition ${
                      active
                        ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                        : 'border-slate-700 bg-[#162033] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <span className="text-xs font-medium">{opt.label}</span>
                    <span className="font-mono-num mt-0.5 text-[10px] text-slate-400">{opt.tag}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] leading-relaxed text-slate-400">
              {LAB05B_SKY_PRESETS[skyPresetId].description}
            </p>

            <div className="border-t border-slate-800 pt-3">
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
                hint="抬高掩膜角可剔除多径严重的低仰角星，但过多剔除会恶化 PDOP 甚至导致欠定。"
              />
            </div>
          </div>

          {/* 物理误差源与改正控制 */}
          <div className="space-y-4 rounded-xl border border-slate-800 bg-[#0B1222] p-4">
            <div className="text-xs font-semibold text-slate-200">物理误差源与修正策略</div>

            <div className="space-y-1.5">
              <div className="text-xs font-medium text-slate-300">电离层色散改正策略</div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                {(
                  [
                    { id: 'single_raw', label: '单频无修正' },
                    { id: 'single_klobuchar', label: 'Klobuchar' },
                    { id: 'dual_if', label: 'L1+L5 双频' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`lab-05b-iono-${opt.id}`}
                    aria-pressed={ionoMode === opt.id}
                    onClick={() => {
                      setActivePresetId(null);
                      setIonoMode(opt.id);
                    }}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                      ionoMode === opt.id
                        ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                        : 'border-slate-700 bg-[#162033] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <SliderControl
              label="垂直总电子含量 (VTEC)"
              value={vtecTecu}
              min={5}
              max={120}
              step={5}
              displayValue={`${vtecTecu} TECU`}
              onChange={(v) => {
                setActivePresetId(null);
                setVtecTecu(v);
              }}
              hint="正午平静约 25–30 TECU；强太阳磁暴期间可达 100+ TECU。"
            />

            <div className="space-y-1.5 border-t border-slate-800 pt-3">
              <div className="text-xs font-medium text-slate-300">多径反射环境</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'open', label: '开阔空地' },
                    { id: 'suburban', label: '城郊建筑' },
                    { id: 'urban', label: '城市峡谷' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`lab-05b-multipath-${opt.id}`}
                    aria-pressed={multipathEnv === opt.id}
                    onClick={() => {
                      setActivePresetId(null);
                      setMultipathEnv(opt.id);
                    }}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                      multipathEnv === opt.id
                        ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                        : 'border-slate-700 bg-[#162033] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <ToggleSwitch
              label="对流层 Saastamoinen 模型修正"
              sub={troposphereCorrected ? '已改正干分量，仅余厘米/分米湿残差' : '未改正中性大气延迟（天顶约 2.5 m）'}
              checked={troposphereCorrected}
              onChange={(v) => {
                setActivePresetId(null);
                setTroposphereCorrected(v);
              }}
            />

            <ToggleSwitch
              label="相对论频偏出厂修正（−4.465×10⁻¹⁰）"
              sub={relativityCorrected ? '已抵消每日 +38.6 μs 净钟漂' : '未修正：误差随运行时间线性飙升至 km 级'}
              badgeColor={relativityCorrected ? '#10B981' : '#EF4444'}
              checked={relativityCorrected}
              onChange={(v) => {
                setActivePresetId(null);
                setRelativityCorrected(v);
              }}
            />

            <SliderControl
              label="持续运行累积时间"
              value={operationHours}
              min={0.1}
              max={24}
              step={0.1}
              disabled={relativityCorrected}
              displayValue={
                operationHours < 1 ? `${Math.round(operationHours * 60)} 分钟` : `${operationHours.toFixed(1)} 小时`
              }
              onChange={(v) => {
                setActivePresetId(null);
                setOperationHours(v);
              }}
              hint="关闭相对论修正时激活，定量观察星钟累积漂移如何压倒其他所有误差。"
            />
          </div>
        </div>
      </div>
    </LabShell>
  );
}
