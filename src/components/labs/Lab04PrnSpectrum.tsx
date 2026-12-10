import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, RadioTower } from 'lucide-react';
import { LAB04_PRESETS, type Lab04Preset } from '../../data/presets';
import { prepareHiDpiCanvas, useElementSize } from '../../hooks/useCanvasSize';
import { CONSTELLATION_META } from '../../sim/constants';
import {
  GOLD_CODE_LENGTH,
  L_BAND_SIGNALS,
  evaluateSignalPsd,
  simulateCorrelator,
  type SignalSpec,
} from '../../sim/prnCode';
import { SliderControl, TelemetryCard, ToggleSwitch } from '../common/Controls';
import { LabShell } from '../common/LabShell';

const DEFAULT_PRESET = LAB04_PRESETS[0];

export function Lab04PrnSpectrum() {
  const [activePresetId, setActivePresetId] = useState<string | null>(DEFAULT_PRESET.id);
  const [tab, setTab] = useState<'correlator' | 'spectrum'>(DEFAULT_PRESET.tab);
  const [satPrn, setSatPrn] = useState<number>(DEFAULT_PRESET.satPrn);
  const [localPrn, setLocalPrn] = useState<number>(DEFAULT_PRESET.localPrn);
  const [localDelayChips, setLocalDelayChips] = useState<number>(DEFAULT_PRESET.localDelayChips);
  const [multipathAmp, setMultipathAmp] = useState<number>(DEFAULT_PRESET.multipathAmp);
  const [multipathDelayChips, setMultipathDelayChips] = useState<number>(DEFAULT_PRESET.multipathDelayChips);
  const [noiseEnabled, setNoiseEnabled] = useState<boolean>(DEFAULT_PRESET.noiseEnabled);
  const [spectrumZoomL1, setSpectrumZoomL1] = useState<boolean>(DEFAULT_PRESET.spectrumZoomL1);
  const [activeSignals, setActiveSignals] = useState<string[]>([...DEFAULT_PRESET.activeSignals]);
  const [hoveredSignal, setHoveredSignal] = useState<SignalSpec | null>(L_BAND_SIGNALS[0]);

  const chipWrapRef = useRef<HTMLDivElement>(null);
  const chipCanvasRef = useRef<HTMLCanvasElement>(null);
  const corrCanvasRef = useRef<HTMLCanvasElement>(null);
  const { width: canvasW } = useElementSize(chipWrapRef);

  const applyPreset = useCallback((preset: Lab04Preset) => {
    setActivePresetId(preset.id);
    setTab(preset.tab);
    setSatPrn(preset.satPrn);
    setLocalPrn(preset.localPrn);
    setLocalDelayChips(preset.localDelayChips);
    setMultipathAmp(preset.multipathAmp);
    setMultipathDelayChips(preset.multipathDelayChips);
    setNoiseEnabled(preset.noiseEnabled);
    setSpectrumZoomL1(preset.spectrumZoomL1);
    setActiveSignals([...preset.activeSignals]);
  }, []);

  const handleSelectPreset = useCallback(
    (id: string) => {
      const found = LAB04_PRESETS.find((p) => p.id === id);
      if (found) applyPreset(found);
    },
    [applyPreset],
  );

  const handleReset = useCallback(() => applyPreset(DEFAULT_PRESET), [applyPreset]);

  const corr = useMemo(
    () =>
      simulateCorrelator({
        satPrn,
        localPrn,
        localDelayChips,
        multipathAmp,
        multipathDelayChips,
        noiseEnabled,
      }),
    [satPrn, localPrn, localDelayChips, multipathAmp, multipathDelayChips, noiseEnabled],
  );

  // 绘制时域码片对齐条
  useEffect(() => {
    if (tab !== 'correlator' || canvasW <= 0) return;
    const canvas = chipCanvasRef.current;
    if (!canvas) return;
    const h = 112;
    const ctx = prepareHiDpiCanvas(canvas, canvasW, h);
    if (!ctx) return;

    ctx.fillStyle = '#070D1A';
    ctx.fillRect(0, 0, canvasW, h);

    const visibleChips = 24;
    const padX = 14;
    const chipW = (canvasW - padX * 2) / visibleChips;
    const intShift = Math.round(localDelayChips);
    const fracShift = localDelayChips - intShift;

    ctx.font = '10px JetBrains Mono, monospace';
    ctx.fillStyle = '#94A3B8';
    ctx.fillText(`卫星接收 PRN #${satPrn} (63-chip Gold 码截取片段)`, padX, 16);
    ctx.fillText(
      `本地复现 PRN #${localPrn}（时延 τ = ${localDelayChips >= 0 ? '+' : ''}${localDelayChips.toFixed(2)} chip）`,
      padX,
      68,
    );

    for (let i = 0; i < visibleChips; i++) {
      const satBit = corr.satCode[i % GOLD_CODE_LENGTH];
      const localIdx = (((i - intShift) % GOLD_CODE_LENGTH) + GOLD_CODE_LENGTH) % GOLD_CODE_LENGTH;
      const localBit = corr.localCode[localIdx];
      const matched = satBit === localBit && Math.abs(fracShift) < 0.25;

      const x = padX + i * chipW;
      // 卫星码片条
      ctx.fillStyle = satBit > 0 ? 'rgba(56, 189, 248, 0.28)' : 'rgba(30, 41, 59, 0.7)';
      ctx.strokeStyle = satBit > 0 ? '#38BDF8' : '#334155';
      ctx.lineWidth = 1;
      ctx.fillRect(x + 1, 24, chipW - 2, 24);
      ctx.strokeRect(x + 1, 24, chipW - 2, 24);

      // 本地复现码片条（带亚码片水平微偏移）
      const lx = x + fracShift * chipW;
      ctx.fillStyle = matched
        ? 'rgba(16, 185, 129, 0.34)'
        : localBit > 0
          ? 'rgba(245, 158, 11, 0.24)'
          : 'rgba(244, 63, 94, 0.16)';
      ctx.strokeStyle = matched ? '#10B981' : '#64748B';
      ctx.fillRect(lx + 1, 76, chipW - 2, 24);
      ctx.strokeRect(lx + 1, 76, chipW - 2, 24);

      if (chipW >= 18) {
        ctx.fillStyle = '#E2E8F0';
        ctx.textAlign = 'center';
        ctx.fillText(satBit > 0 ? '+1' : '-1', x + chipW / 2, 40);
        ctx.fillText(localBit > 0 ? '+1' : '-1', lx + chipW / 2, 92);
        ctx.textAlign = 'start';
      }
    }
  }, [tab, canvasW, satPrn, localPrn, localDelayChips, corr]);

  // 绘制自相关/互相关函数曲线 R(tau) 与 Early-Prompt-Late 鉴相点
  useEffect(() => {
    if (tab !== 'correlator' || canvasW <= 0) return;
    const canvas = corrCanvasRef.current;
    if (!canvas) return;
    const h = 240;
    const ctx = prepareHiDpiCanvas(canvas, canvasW, h);
    if (!ctx) return;

    const padL = 44;
    const padR = 16;
    const padT = 20;
    const padB = 34;
    const plotW = canvasW - padL - padR;
    const plotH = h - padT - padB;

    const tauMin = -4;
    const tauMax = 4;
    const yMin = -0.4;
    const yMax = 1.45;

    const toX = (tau: number) => padL + ((tau - tauMin) / (tauMax - tauMin)) * plotW;
    const toY = (val: number) => padT + ((yMax - val) / (yMax - yMin)) * plotH;

    ctx.fillStyle = '#070D1A';
    ctx.fillRect(0, 0, canvasW, h);

    // 水平参考线
    ctx.font = '10px JetBrains Mono, monospace';
    for (const yTick of [-0.25, 0, 0.5, 1.0]) {
      const py = toY(yTick);
      ctx.strokeStyle = yTick === 0 ? 'rgba(148,163,184,0.35)' : 'rgba(148,163,184,0.12)';
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(padL + plotW, py);
      ctx.stroke();
      ctx.fillStyle = '#64748B';
      ctx.textAlign = 'right';
      ctx.fillText(yTick.toFixed(2), padL - 6, py + 3);
    }

    // 垂直网格（整数码片）
    for (let t = -4; t <= 4; t++) {
      const px = toX(t);
      ctx.strokeStyle = t === 0 ? 'rgba(56,189,248,0.28)' : 'rgba(148,163,184,0.10)';
      ctx.beginPath();
      ctx.moveTo(px, padT);
      ctx.lineTo(px, padT + plotH);
      ctx.stroke();
      ctx.fillStyle = '#64748B';
      ctx.textAlign = 'center';
      ctx.fillText(`${t >= 0 ? '+' : ''}${t}`, px, h - 14);
    }
    ctx.fillStyle = '#94A3B8';
    ctx.fillText('码相位偏移 τ (chips，1 chip ≈ 293.05 m)', padL + plotW / 2, h - 2);
    ctx.textAlign = 'start';

    // 理想直射相关曲线（虚线青蓝）
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    corr.curve.forEach((pt, idx) => {
      const px = toX(pt.tau);
      const py = toY(pt.ideal);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.restore();

    // 复合相关曲线（含多径与噪声）
    ctx.strokeStyle = multipathAmp > 0 ? '#F59E0B' : '#10B981';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    corr.curve.forEach((pt, idx) => {
      const px = toX(pt.tau);
      const py = toY(pt.composite);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // 多径造成的鉴相锁定零点偏置竖线
    if (satPrn === localPrn && multipathAmp > 0 && Math.abs(corr.trackingBiasChips) > 0.005) {
      const bx = toX(corr.trackingBiasChips);
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = '#F43F5E';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(bx, padT);
      ctx.lineTo(bx, padT + plotH);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#FDA4AF';
      ctx.font = 'bold 10px JetBrains Mono, monospace';
      ctx.fillText(`DLL锁定偏移 +${corr.multipathRangeErrorM.toFixed(1)}m`, Math.min(bx + 6, canvasW - 145), padT + 14);
    }

    // Early / Prompt / Late 三个当前采样点
    const epl = [
      { label: 'E', tau: localDelayChips - 0.25, val: corr.earlyComposite, color: '#38BDF8' },
      { label: 'P', tau: localDelayChips, val: corr.promptComposite, color: '#10B981' },
      { label: 'L', tau: localDelayChips + 0.25, val: corr.lateComposite, color: '#F43F5E' },
    ];
    for (const pt of epl) {
      if (pt.tau < tauMin || pt.tau > tauMax) continue;
      const px = toX(pt.tau);
      const py = toY(pt.val);
      ctx.fillStyle = pt.color;
      ctx.strokeStyle = '#070B14';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F8FAFC';
      ctx.font = 'bold 10px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(pt.label, px, py - 8);
    }
    ctx.textAlign = 'start';
  }, [tab, canvasW, corr, localDelayChips, multipathAmp, satPrn, localPrn]);

  // 频谱 SVG 采样路径计算
  const freqMin = spectrumZoomL1 ? 1555 : 1150;
  const freqMax = spectrumZoomL1 ? 1615 : 1625;
  const specW = 680;
  const specH = 260;
  const specPadL = 44;
  const specPadR = 16;
  const specPadT = 22;
  const specPadB = 34;

  const spectrumPaths = useMemo(() => {
    const plotW = specW - specPadL - specPadR;
    const plotH = specH - specPadT - specPadB;
    const samples = 420;

    return L_BAND_SIGNALS.filter((s) => activeSignals.includes(s.id)).map((sig) => {
      const pts: string[] = [];
      for (let i = 0; i <= samples; i++) {
        const f = freqMin + (i / samples) * (freqMax - freqMin);
        const psd = evaluateSignalPsd(sig, f);
        const x = specPadL + (i / samples) * plotW;
        const y = specPadT + (1 - psd) * plotH;
        pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
      }
      const baseY = specPadT + plotH;
      const areaD = `${pts.join(' ')} L${(specPadL + plotW).toFixed(1)},${baseY} L${specPadL},${baseY} Z`;
      return { sig, lineD: pts.join(' '), areaD };
    });
  }, [activeSignals, freqMin, freqMax]);

  const toggleSignal = (id: string) => {
    setActivePresetId(null);
    setActiveSignals((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <LabShell
      labId="LAB 04"
      anchorId="lab-04"
      title="PRN 码自相关与 L 波段频谱调制实验室"
      subtitle="左侧滑动本地复现 Gold 码时延观察尖锐相关峰、CDMA 异码隔离与多径拉偏效应；切换频谱视图对比 BPSK、BOC(1,1) 裂谱与 GLONASS FDMA。"
      presets={LAB04_PRESETS}
      activePresetId={activePresetId}
      onSelectPreset={handleSelectPreset}
      onReset={handleReset}
      telemetry={
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          <TelemetryCard
            label="当前 Prompt 相关值"
            value={corr.promptComposite.toFixed(3)}
            sub={satPrn === localPrn ? '同码自相关模式' : `PRN #${satPrn} vs #${localPrn} 互相关`}
            tone={corr.promptComposite > 0.7 ? 'emerald' : 'cyan'}
          />
          <TelemetryCard
            label="最大整数旁瓣"
            value={corr.maxSidelobe.toFixed(3)}
            sub="理论界 ≤ 17/63 (0.270)"
          />
          <TelemetryCard
            label="E − L 鉴相误差"
            value={(corr.earlyComposite - corr.lateComposite).toFixed(3)}
            sub={`E=${corr.earlyComposite.toFixed(2)} · L=${corr.lateComposite.toFixed(2)}`}
            tone="amber"
          />
          <TelemetryCard
            label="多径测距偏移"
            value={`${corr.multipathRangeErrorM >= 0 ? '+' : ''}${corr.multipathRangeErrorM.toFixed(1)} m`}
            sub={`DLL 偏移 ${corr.trackingBiasChips.toFixed(3)} chip`}
            tone={Math.abs(corr.multipathRangeErrorM) > 10 ? 'rose' : 'emerald'}
          />
          <TelemetryCard
            label="物理码片尺度"
            value="293.05 m"
            sub="L1 载波波长 λ = 19.03 cm"
            tone="cyan"
          />
        </div>
      }
    >
      {/* 视图切换标签 */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-800 bg-[#0B1222] p-1">
          <button
            type="button"
            onClick={() => setTab('correlator')}
            data-testid="lab-04-tab-correlator"
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
              tab === 'correlator' ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Activity className="h-3.5 w-3.5" /> 视图 A：时域 PRN 相关器与多径畸变
          </button>
          <button
            type="button"
            onClick={() => setTab('spectrum')}
            data-testid="lab-04-tab-spectrum"
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
              tab === 'spectrum' ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <RadioTower className="h-3.5 w-3.5" /> 视图 B：L 波段频谱与 BPSK/BOC/FDMA
          </button>
        </div>
        <span className="font-mono-num text-[11px] text-slate-400">
          {tab === 'correlator'
            ? '教学可视化：63-chip Gold 码（标准 GPS C/A 为 1023-chip @ 1.023 Mcps）'
            : '归一化功率谱密度 PSD（1150 – 1625 MHz）'}
        </span>
      </div>

      {tab === 'correlator' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div ref={chipWrapRef} className="space-y-3 lg:col-span-8">
            <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#070D1A]">
              <canvas ref={chipCanvasRef} style={{ width: '100%', height: '112px' }} className="block" />
            </div>
            <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#070D1A]">
              <canvas ref={corrCanvasRef} style={{ width: '100%', height: '240px' }} className="block" />
            </div>
          </div>

          <div className="space-y-4 rounded-xl border border-slate-800 bg-[#0B1222] p-4 lg:col-span-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-slate-300">发射卫星 PRN</label>
                <select
                  value={satPrn}
                  onChange={(e) => {
                    setActivePresetId(null);
                    setSatPrn(Number(e.target.value));
                  }}
                  className="font-mono-num w-full rounded-lg border border-slate-700 bg-[#162033] px-2.5 py-1.5 text-xs text-slate-100"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <option key={n} value={n}>
                      PRN #{n}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">本地复现 PRN</label>
                <select
                  value={localPrn}
                  onChange={(e) => {
                    setActivePresetId(null);
                    setLocalPrn(Number(e.target.value));
                  }}
                  className="font-mono-num w-full rounded-lg border border-slate-700 bg-[#162033] px-2.5 py-1.5 text-xs text-slate-100"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <option key={n} value={n}>
                      PRN #{n}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <SliderControl
              label="本地复现码时延 τ"
              value={localDelayChips}
              min={-4}
              max={4}
              step={0.05}
              displayValue={`${localDelayChips >= 0 ? '+' : ''}${localDelayChips.toFixed(2)} chip (${corr.apparentDelayM.toFixed(0)} m)`}
              onChange={(v) => {
                setActivePresetId(null);
                setLocalDelayChips(v);
              }}
            />
            <SliderControl
              label="多径反射相对幅度 α"
              value={multipathAmp}
              min={0}
              max={0.7}
              step={0.05}
              displayValue={`${(multipathAmp * 100).toFixed(0)}%`}
              onChange={(v) => {
                setActivePresetId(null);
                setMultipathAmp(v);
              }}
              hint="模拟建筑物/地面同相反射信号叠加。"
            />
            <SliderControl
              label="多径额外传播延迟"
              value={multipathDelayChips}
              min={0.1}
              max={1.5}
              step={0.05}
              displayValue={`+${multipathDelayChips.toFixed(2)} chip`}
              disabled={multipathAmp === 0}
              onChange={(v) => {
                setActivePresetId(null);
                setMultipathDelayChips(v);
              }}
            />
            <ToggleSwitch
              label="叠加信道高斯白噪声"
              checked={noiseEnabled}
              onChange={(v) => {
                setActivePresetId(null);
                setNoiseEnabled(v);
              }}
            />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-8">
            <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#070D1A] p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono-num text-xs text-slate-300">
                  频窗范围：{freqMin} – {freqMax} MHz
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setActivePresetId(null);
                      setSpectrumZoomL1(false);
                    }}
                    className={`rounded-md border px-2.5 py-1 text-xs ${
                      !spectrumZoomL1
                        ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                        : 'border-slate-700 bg-[#162033] text-slate-300'
                    }`}
                  >
                    全 L 波段
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActivePresetId(null);
                      setSpectrumZoomL1(true);
                    }}
                    className={`rounded-md border px-2.5 py-1 text-xs ${
                      spectrumZoomL1
                        ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                        : 'border-slate-700 bg-[#162033] text-slate-300'
                    }`}
                  >
                    放大 L1/B1/E1/G1 核心窗
                  </button>
                </div>
              </div>

              <svg viewBox={`0 0 ${specW} ${specH}`} className="h-auto w-full">
                {/* 网格 */}
                {[0, 0.25, 0.5, 0.75, 1.0].map((v) => {
                  const y = specPadT + (1 - v) * (specH - specPadT - specPadB);
                  return (
                    <g key={v}>
                      <line
                        x1={specPadL}
                        y1={y}
                        x2={specW - specPadR}
                        y2={y}
                        stroke="rgba(148,163,184,0.12)"
                      />
                      <text
                        x={specPadL - 6}
                        y={y + 3}
                        textAnchor="end"
                        fill="#64748B"
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {v.toFixed(2)}
                      </text>
                    </g>
                  );
                })}

                {/* 频率刻度 */}
                {(spectrumZoomL1 ? [1560, 1575.42, 1590, 1602, 1610] : [1176.45, 1227.6, 1268.52, 1400, 1575.42, 1602]).map(
                  (f) => {
                    const x = specPadL + ((f - freqMin) / (freqMax - freqMin)) * (specW - specPadL - specPadR);
                    if (x < specPadL || x > specW - specPadR) return null;
                    return (
                      <g key={f}>
                        <line
                          x1={x}
                          y1={specPadT}
                          x2={x}
                          y2={specH - specPadB}
                          stroke="rgba(148,163,184,0.16)"
                          strokeDasharray="3 3"
                        />
                        <text
                          x={x}
                          y={specH - 12}
                          textAnchor="middle"
                          fill="#94A3B8"
                          fontSize="10"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {f}
                        </text>
                      </g>
                    );
                  },
                )}

                {/* 频谱曲线 */}
                {spectrumPaths.map(({ sig, lineD, areaD }) => {
                  const color = CONSTELLATION_META[sig.constellation].color;
                  return (
                    <g
                      key={sig.id}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredSignal(sig)}
                      onClick={() => setHoveredSignal(sig)}
                    >
                      <path d={areaD} fill={color} fillOpacity={0.14} />
                      <path d={lineD} fill="none" stroke={color} strokeWidth={2} />
                    </g>
                  );
                })}
              </svg>
            </div>

            {hoveredSignal && (
              <div className="rounded-xl border border-slate-800 bg-[#0B1222] p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-100">{hoveredSignal.name}</span>
                  <span className="font-mono-num text-sky-300">
                    中心 {hoveredSignal.centerFreqMHz.toFixed(2)} MHz · 码率 {hoveredSignal.chipRateMcps} Mcps ·{' '}
                    {hoveredSignal.modulation}
                  </span>
                </div>
                <p className="mt-1 text-slate-400">{hoveredSignal.description}</p>
              </div>
            )}
          </div>

          <div className="space-y-2 rounded-xl border border-slate-800 bg-[#0B1222] p-3.5 lg:col-span-4">
            <div className="text-xs font-semibold text-slate-200">信号频谱图层</div>
            {L_BAND_SIGNALS.map((sig) => (
              <ToggleSwitch
                key={sig.id}
                label={sig.name}
                sub={`${sig.centerFreqMHz.toFixed(2)} MHz · ${sig.modulation}`}
                badgeColor={CONSTELLATION_META[sig.constellation].color}
                checked={activeSignals.includes(sig.id)}
                onChange={() => {
                  setHoveredSignal(sig);
                  toggleSignal(sig.id);
                }}
              />
            ))}
          </div>
        </div>
      )}
    </LabShell>
  );
}
