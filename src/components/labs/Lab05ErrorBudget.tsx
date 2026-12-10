import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LAB05_PRESETS, type Lab05Preset } from '../../data/presets';
import { prepareHiDpiCanvas, useElementSize } from '../../hooks/useCanvasSize';
import { simulateErrorBudget, type IonoMode, type MultipathEnv } from '../../sim/errorBudget';
import { SliderControl, TelemetryCard, ToggleSwitch } from '../common/Controls';
import { LabShell } from '../common/LabShell';

const DEFAULT_PRESET = LAB05_PRESETS[0];

function formatMeters(m: number): string {
  if (m >= 1000) return `${(m / 1000).toFixed(2)} km`;
  if (m >= 100) return `${m.toFixed(1)} m`;
  return `${m.toFixed(2)} m`;
}

export function Lab05ErrorBudget() {
  const [activePresetId, setActivePresetId] = useState<string | null>(DEFAULT_PRESET.id);
  const [relativityCorrected, setRelativityCorrected] = useState<boolean>(DEFAULT_PRESET.relativityCorrected);
  const [operationHours, setOperationHours] = useState<number>(DEFAULT_PRESET.operationHours);
  const [ionoMode, setIonoMode] = useState<IonoMode>(DEFAULT_PRESET.ionoMode);
  const [vtecTecu, setVtecTecu] = useState<number>(DEFAULT_PRESET.vtecTecu);
  const [troposphereCorrected, setTroposphereCorrected] = useState<boolean>(DEFAULT_PRESET.troposphereCorrected);
  const [elevationDeg, setElevationDeg] = useState<number>(DEFAULT_PRESET.elevationDeg);
  const [multipathEnv, setMultipathEnv] = useState<MultipathEnv>(DEFAULT_PRESET.multipathEnv);
  const [logScale, setLogScale] = useState<boolean>(DEFAULT_PRESET.logScale);

  const scatterWrapRef = useRef<HTMLDivElement>(null);
  const scatterCanvasRef = useRef<HTMLCanvasElement>(null);
  const { width: scatterW } = useElementSize(scatterWrapRef);

  const applyPreset = useCallback((preset: Lab05Preset) => {
    setActivePresetId(preset.id);
    setRelativityCorrected(preset.relativityCorrected);
    setOperationHours(preset.operationHours);
    setIonoMode(preset.ionoMode);
    setVtecTecu(preset.vtecTecu);
    setTroposphereCorrected(preset.troposphereCorrected);
    setElevationDeg(preset.elevationDeg);
    setMultipathEnv(preset.multipathEnv);
    setLogScale(preset.logScale);
  }, []);

  const handleSelectPreset = useCallback(
    (id: string) => {
      const found = LAB05_PRESETS.find((p) => p.id === id);
      if (found) applyPreset(found);
    },
    [applyPreset],
  );

  const handleReset = useCallback(() => applyPreset(DEFAULT_PRESET), [applyPreset]);

  const budget = useMemo(
    () =>
      simulateErrorBudget({
        relativityCorrected,
        operationHours,
        ionoMode,
        vtecTecu,
        troposphereCorrected,
        elevationDeg,
        multipathEnv,
        pdop: 2.0,
      }),
    [relativityCorrected, operationHours, ionoMode, vtecTecu, troposphereCorrected, elevationDeg, multipathEnv],
  );

  // 2D 散点靶盘渲染
  useEffect(() => {
    if (scatterW <= 0) return;
    const canvas = scatterCanvasRef.current;
    if (!canvas) return;
    const size = Math.min(260, Math.max(200, Math.round(scatterW)));
    const ctx = prepareHiDpiCanvas(canvas, scatterW, size);
    if (!ctx) return;

    const w = scatterW;
    const h = size;
    const cx = w / 2;
    const cy = h / 2;
    const maxR = Math.min(w, h) * 0.41;

    ctx.fillStyle = '#070D1A';
    ctx.fillRect(0, 0, w, h);

    // 动态靶盘量程
    const rangeM = Math.max(5, budget.cep95M * 1.45);
    const scale = maxR / rangeM;

    // 同心靶圈
    for (const frac of [0.33, 0.66, 1.0]) {
      ctx.strokeStyle = 'rgba(148,163,184,0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, maxR * frac, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(148,163,184,0.22)';
    ctx.beginPath();
    ctx.moveTo(cx - maxR - 8, cy);
    ctx.lineTo(cx + maxR + 8, cy);
    ctx.moveTo(cx, cy - maxR - 8);
    ctx.lineTo(cx, cy + maxR + 8);
    ctx.stroke();

    // 95% CEP 圆
    const cepPx = Math.min(maxR, budget.cep95M * scale);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.10)';
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, cepPx, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 散点样本
    ctx.fillStyle = budget.uereM > 50 ? 'rgba(239, 68, 68, 0.78)' : 'rgba(56, 189, 248, 0.72)';
    for (const pt of budget.scatterPoints) {
      const sx = cx + pt.dxM * scale;
      const sy = cy - pt.dyM * scale;
      if (Math.hypot(sx - cx, sy - cy) > maxR + 4) continue;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // 真值中心
    ctx.fillStyle = '#10B981';
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#94A3B8';
    ctx.font = '10px JetBrains Mono, monospace';
    ctx.fillText(`外圈量程 ±${formatMeters(rangeM)}`, 10, 16);
    ctx.fillStyle = '#38BDF8';
    ctx.fillText(`95% 圆半径: ${formatMeters(budget.cep95M)}`, 10, h - 10);
  }, [scatterW, budget]);

  const maxBarVal = Math.max(5, ...budget.items.map((i) => i.valueM));
  const barWidthPct = (val: number) => {
    if (val <= 1e-6) return 0;
    if (logScale) {
      const denom = Math.log10(1 + Math.max(100, maxBarVal));
      return Math.min(100, (Math.log10(1 + val) / denom) * 100);
    }
    return Math.min(100, (val / maxBarVal) * 100);
  };

  return (
    <LabShell
      labId="LAB 05"
      anchorId="lab-05"
      title="GNSS 误差预算与物理修正模拟器"
      subtitle="独立开关相对论频偏、电离层单/双频组合、对流层映射与多径环境，实时定量评估总等效测距误差 UERE 与单点定位偏差。"
      presets={LAB05_PRESETS}
      activePresetId={activePresetId}
      onSelectPreset={handleSelectPreset}
      onReset={handleReset}
      telemetry={
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          <TelemetryCard
            label="总 UERE (RSS)"
            value={formatMeters(budget.uereM)}
            sub="√(Σ σₖ²)"
            tone={budget.uereM < 3 ? 'emerald' : budget.uereM < 15 ? 'amber' : 'rose'}
          />
          <TelemetryCard
            label="估计 95% 水平误差"
            value={formatMeters(budget.cep95M)}
            sub="参考 PDOP = 2.0"
            tone="cyan"
          />
          <TelemetryCard
            label="相对论净频偏"
            value={`+${budget.relativityNetUsPerDay.toFixed(2)} μs/天`}
            sub={`24h 漂移 ${budget.relativityDrift24hKm.toFixed(2)} km`}
            tone={relativityCorrected ? 'emerald' : 'rose'}
          />
          <TelemetryCard
            label="电离层残余"
            value={formatMeters(budget.ionoResidualM)}
            sub={`L1 原始 ${budget.ionoL1RawM.toFixed(1)} m`}
            tone={budget.ionoResidualM < 0.01 ? 'emerald' : 'amber'}
          />
          <TelemetryCard
            label="双频噪声放大因子"
            value={`${budget.dualFreqNoiseFactor.toFixed(2)}×`}
            sub={ionoMode === 'dual_if' ? 'L1+L5 无电离层代价' : '单频无放大'}
          />
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* 左侧：分项条形图 + 散点靶盘 */}
        <div className="space-y-5 lg:col-span-7">
          <div className="rounded-xl border border-slate-800 bg-[#0B1222] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200">分项测距误差预算（米）</span>
              <div className="inline-flex rounded-lg border border-slate-700 bg-[#162033] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setLogScale(false)}
                  className={`rounded-md px-2.5 py-0.5 ${!logScale ? 'bg-sky-500/25 text-sky-200' : 'text-slate-400'}`}
                >
                  线性刻度
                </button>
                <button
                  type="button"
                  onClick={() => setLogScale(true)}
                  className={`rounded-md px-2.5 py-0.5 ${logScale ? 'bg-sky-500/25 text-sky-200' : 'text-slate-400'}`}
                >
                  对数刻度
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {budget.items.map((item) => (
                <div key={item.key}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-200">{item.label}</span>
                    <span className="font-mono-num text-slate-100">{formatMeters(item.valueM)}</span>
                  </div>
                  <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-800/90">
                    <div
                      className="h-full rounded-full transition-[width] duration-200"
                      style={{
                        width: `${barWidthPct(item.valueM)}%`,
                        backgroundColor: item.color,
                      }}
                    />
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">{item.note}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0B1222] p-4">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200">单点定位水平散布靶盘（80 历元样本）</span>
              <span className="font-mono-num text-[11px] text-slate-400">
                狭义 {budget.relativitySrUsPerDay.toFixed(2)} + 广义 +{budget.relativityGrUsPerDay.toFixed(2)} μs/天
              </span>
            </div>
            <div ref={scatterWrapRef} className="overflow-hidden rounded-lg border border-slate-800 bg-[#070D1A]">
              <canvas ref={scatterCanvasRef} style={{ width: '100%', height: '240px' }} className="block" />
            </div>
          </div>
        </div>

        {/* 右侧：物理修正参数控制台 */}
        <div className="space-y-4 rounded-xl border border-slate-800 bg-[#0B1222] p-4 lg:col-span-5">
          <ToggleSwitch
            label="相对论频偏出厂修正（−4.465×10⁻¹⁰）"
            sub={relativityCorrected ? '已开启：彻底抵消每日 +38.6 μs 钟漂' : '已关闭：每秒漂移 ~0.13 m，误差随时间线性暴涨'}
            badgeColor={relativityCorrected ? '#10B981' : '#EF4444'}
            checked={relativityCorrected}
            onChange={(v) => {
              setActivePresetId(null);
              setRelativityCorrected(v);
              if (!v) setLogScale(true);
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
            hint="关闭相对论修正时，观察从 6 分钟到 24 小时的 km 级误差飙升。"
          />

          <div className="space-y-1.5 border-t border-slate-800 pt-3">
            <div className="text-xs font-medium text-slate-200">电离层色散改正策略</div>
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
            hint="平静夜间 ~10 TECU；正午 ~30 TECU；强磁暴可达 100+ TECU。"
          />

          <ToggleSwitch
            label="对流层 Saastamoinen 模型修正"
            sub={troposphereCorrected ? '干分量基本消除，仅余厘米/分米湿延迟' : '未修正中性大气总延迟（天顶约 2.5 m）'}
            checked={troposphereCorrected}
            onChange={(v) => {
              setActivePresetId(null);
              setTroposphereCorrected(v);
            }}
          />

          <SliderControl
            label="卫星仰角 El（大气斜路径映射）"
            value={elevationDeg}
            min={5}
            max={90}
            step={1}
            displayValue={`${elevationDeg}°`}
            onChange={(v) => {
              setActivePresetId(null);
              setElevationDeg(v);
            }}
            hint="低仰角信号斜穿更厚大气层，电离层与对流层延迟显著放大。"
          />

          <div className="space-y-1.5 border-t border-slate-800 pt-3">
            <div className="text-xs font-medium text-slate-200">多径反射环境</div>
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
        </div>
      </div>
    </LabShell>
  );
}
