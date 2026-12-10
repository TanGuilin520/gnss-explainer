import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, FastForward, Play, Plus, RotateCcw, StepForward, Trash2 } from 'lucide-react';
import { LAB01_PRESETS, type Lab01Preset } from '../../data/presets';
import { prepareHiDpiCanvas, useElementSize } from '../../hooks/useCanvasSize';
import { solveTrilateration2D, type Sat2D } from '../../sim/trilateration';
import { SliderControl, TelemetryCard } from '../common/Controls';
import { LabShell } from '../common/LabShell';

type DragTarget =
  | { kind: 'sat'; index: number }
  | { kind: 'receiver' }
  | { kind: 'guess' }
  | null;

const DEFAULT_PRESET = LAB01_PRESETS[1]; // 默认「石英钟差 +1.5 μs」最能展现 GNSS 钟差本质

function formatDist(meters: number, orbital: boolean): string {
  if (orbital || Math.abs(meters) >= 10_000) {
    return `${(meters / 1000).toFixed(2)} km`;
  }
  return `${meters.toFixed(2)} m`;
}

export function Lab01Trilateration() {
  const [activePresetId, setActivePresetId] = useState<string | null>(DEFAULT_PRESET.id);
  const [satellites, setSatellites] = useState<Sat2D[]>(() => DEFAULT_PRESET.satellites.map((s) => ({ ...s })));
  const [trueReceiver, setTrueReceiver] = useState(() => ({ ...DEFAULT_PRESET.trueReceiver }));
  const [trueClockBiasNs, setTrueClockBiasNs] = useState<number>(DEFAULT_PRESET.trueClockBiasNs);
  const [initialGuess, setInitialGuess] = useState(() => ({ ...DEFAULT_PRESET.initialGuess }));
  const [noiseSigmaM, setNoiseSigmaM] = useState<number>(DEFAULT_PRESET.noiseSigmaM);
  const [scaleMode, setScaleMode] = useState<'local' | 'orbital'>(DEFAULT_PRESET.scaleMode);
  const [visibleIter, setVisibleIter] = useState<number>(99);

  const canvasWrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { width: wrapW } = useElementSize(canvasWrapRef);
  const dragRef = useRef<DragTarget>(null);
  const [hoverLabel, setHoverLabel] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const applyPreset = useCallback((preset: Lab01Preset) => {
    setActivePresetId(preset.id);
    setSatellites(preset.satellites.map((s) => ({ ...s })));
    setTrueReceiver({ ...preset.trueReceiver });
    setTrueClockBiasNs(preset.trueClockBiasNs);
    setInitialGuess({ ...preset.initialGuess });
    setNoiseSigmaM(preset.noiseSigmaM);
    setScaleMode(preset.scaleMode);
    setVisibleIter(99);
  }, []);

  const handleSelectPreset = useCallback(
    (id: string) => {
      const found = LAB01_PRESETS.find((p) => p.id === id);
      if (found) applyPreset(found);
    },
    [applyPreset],
  );

  const handleReset = useCallback(() => {
    applyPreset(DEFAULT_PRESET);
  }, [applyPreset]);

  const result = useMemo(
    () =>
      solveTrilateration2D({
        satellites,
        trueReceiver,
        trueClockBiasNs,
        initialGuess,
        noiseSigmaM,
      }),
    [satellites, trueReceiver, trueClockBiasNs, initialGuess, noiseSigmaM],
  );

  const maxIterIdx = result.steps.length - 1;
  const shownIterIdx = Math.min(visibleIter, maxIterIdx);
  const currentStep = result.steps[shownIterIdx] ?? result.steps[0];
  const worldHalfExtent = scaleMode === 'orbital' ? 25_000_000 : 3_600;
  const canvasHeight = wrapW > 0 ? Math.min(440, Math.max(300, Math.round(wrapW * 0.72))) : 380;

  // 坐标互转
  const worldToScreen = useCallback(
    (wx: number, wy: number, w: number, h: number): [number, number] => {
      const scale = Math.min(w, h) / (2 * worldHalfExtent);
      return [w / 2 + wx * scale, h / 2 - wy * scale];
    },
    [worldHalfExtent],
  );

  const screenToWorld = useCallback(
    (sx: number, sy: number, w: number, h: number): [number, number] => {
      const scale = Math.min(w, h) / (2 * worldHalfExtent);
      return [(sx - w / 2) / scale, (h / 2 - sy) / scale];
    },
    [worldHalfExtent],
  );

  // Canvas 2D 高清绘制
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || wrapW <= 0) return;
    const ctx = prepareHiDpiCanvas(canvas, wrapW, canvasHeight);
    if (!ctx) return;

    const w = wrapW;
    const h = canvasHeight;
    const scale = Math.min(w, h) / (2 * worldHalfExtent);

    // 1. 深空底色与工程坐标网格
    ctx.fillStyle = '#070D1A';
    ctx.fillRect(0, 0, w, h);

    const gridStep = scaleMode === 'orbital' ? 5_000_000 : 1_000;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.10)';
    ctx.lineWidth = 1;
    for (let g = -worldHalfExtent; g <= worldHalfExtent; g += gridStep) {
      const [gx] = worldToScreen(g, 0, w, h);
      const [, gy] = worldToScreen(0, g, w, h);
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    // 坐标轴
    const [ox, oy] = worldToScreen(0, 0, w, h);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.beginPath();
    ctx.moveTo(0, oy);
    ctx.lineTo(w, oy);
    ctx.moveTo(ox, 0);
    ctx.lineTo(ox, h);
    ctx.stroke();

    // 网格比例尺标注
    ctx.fillStyle = '#64748B';
    ctx.font = '11px JetBrains Mono, Consolas, monospace';
    ctx.fillText(
      scaleMode === 'orbital' ? '网格步长: 5,000 km（轨道尺度）' : '网格步长: 1,000 m（局域等比例）',
      12,
      h - 12,
    );

    // 2. 绘制每颗卫星的真实距离虚线圆 & 含钟差伪距实线圆
    satellites.forEach((sat, idx) => {
      const [sx, sy] = worldToScreen(sat.x, sat.y, w, h);
      const rTruePx = result.trueRangesM[idx] * scale;
      const rPseudoPx = Math.max(2, result.pseudorangesM[idx] * scale);

      // 真实几何距离圆（青蓝虚线）
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.32)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(sx, sy, rTruePx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 含钟差伪距测量圆（琥珀金实线）
      ctx.strokeStyle =
        Math.abs(trueClockBiasNs) > 1 || noiseSigmaM > 0
          ? 'rgba(245, 158, 11, 0.58)'
          : 'rgba(56, 189, 248, 0.62)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sx, sy, rPseudoPx, 0, Math.PI * 2);
      ctx.stroke();
    });

    // 3. 高斯-牛顿迭代收敛轨迹 x^(0) -> ... -> x^(k)
    if (shownIterIdx >= 1) {
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i <= shownIterIdx; i++) {
        const st = result.steps[i];
        const [px, py] = worldToScreen(st.x, st.y, w, h);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // 中间迭代节点圆点
      for (let i = 1; i < shownIterIdx; i++) {
        const st = result.steps[i];
        const [px, py] = worldToScreen(st.x, st.y, w, h);
        ctx.fillStyle = '#0EA5E9';
        ctx.beginPath();
        ctx.arc(px, py, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4. 初始猜测点 x^(0)（可拖拽菱形）
    {
      const [gx, gy] = worldToScreen(initialGuess.x, initialGuess.y, w, h);
      ctx.fillStyle = '#F59E0B';
      ctx.strokeStyle = '#070B14';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(gx, gy - 7);
      ctx.lineTo(gx + 7, gy);
      ctx.lineTo(gx, gy + 7);
      ctx.lineTo(gx - 7, gy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FCD34D';
      ctx.font = 'bold 11px JetBrains Mono, Consolas, monospace';
      ctx.fillText('x⁽⁰⁾ 初值', gx + 10, gy + 4);
    }

    // 5. 真实接收机位置（绿色十字靶标，可拖拽）
    {
      const [rx, ry] = worldToScreen(trueReceiver.x, trueReceiver.y, w, h);
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rx, ry, 9, 0, Math.PI * 2);
      ctx.moveTo(rx - 14, ry);
      ctx.lineTo(rx + 14, ry);
      ctx.moveTo(rx, ry - 14);
      ctx.lineTo(rx, ry + 14);
      ctx.stroke();

      ctx.fillStyle = '#6EE7B7';
      ctx.font = 'bold 11px JetBrains Mono, Consolas, monospace';
      ctx.fillText('真实接收机', rx + 13, ry - 8);
    }

    // 6. 当前迭代估计点 x^(k)
    if (currentStep && result.status !== 'underdetermined') {
      const [ex, ey] = worldToScreen(currentStep.x, currentStep.y, w, h);
      ctx.fillStyle = '#38BDF8';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(ex, ey, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#BAE6FD';
      ctx.font = 'bold 11px JetBrains Mono, Consolas, monospace';
      ctx.fillText(`解算 x⁽${currentStep.k}⁾`, ex + 10, ey + 15);
    }

    // 7. 卫星节点（可拖拽）
    satellites.forEach((sat) => {
      const [sx, sy] = worldToScreen(sat.x, sat.y, w, h);
      ctx.fillStyle = '#0F172A';
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 太阳能帆板小示意
      ctx.strokeStyle = '#7DD3FC';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx - 16, sy);
      ctx.lineTo(sx - 10, sy);
      ctx.moveTo(sx + 10, sy);
      ctx.lineTo(sx + 16, sy);
      ctx.stroke();

      ctx.fillStyle = '#E0F2FE';
      ctx.font = 'bold 11px JetBrains Mono, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(sat.id, sx, sy - 14);
      ctx.textAlign = 'start';
    });

    // 右上角图例
    const legendItems = [
      { color: 'rgba(56,189,248,0.7)', label: '虚线：真实几何距 ρᵢ', dashed: true },
      { color: '#F59E0B', label: '实线：含钟差伪距 Pᵢ', dashed: false },
      { color: '#38BDF8', label: '折线：高斯-牛顿收敛路径', dashed: false },
    ];
    ctx.fillStyle = 'rgba(7, 11, 20, 0.82)';
    ctx.fillRect(w - 196, 10, 186, 62);
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 1;
    ctx.strokeRect(w - 196, 10, 186, 62);

    legendItems.forEach((item, i) => {
      const ly = 25 + i * 18;
      ctx.save();
      ctx.strokeStyle = item.color;
      ctx.lineWidth = 2;
      if (item.dashed) ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(w - 186, ly);
      ctx.lineTo(w - 166, ly);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '11px Inter, sans-serif';
      ctx.fillText(item.label, w - 160, ly + 4);
    });
  }, [
    wrapW,
    canvasHeight,
    worldHalfExtent,
    scaleMode,
    satellites,
    trueReceiver,
    initialGuess,
    trueClockBiasNs,
    noiseSigmaM,
    result,
    shownIterIdx,
    currentStep,
    worldToScreen,
  ]);

  // Pointer 拖拽交互
  const pickTarget = useCallback(
    (clientX: number, clientY: number): DragTarget => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;

      for (let i = 0; i < satellites.length; i++) {
        const [sx, sy] = worldToScreen(satellites[i].x, satellites[i].y, rect.width, rect.height);
        if (Math.hypot(px - sx, py - sy) < 20) return { kind: 'sat', index: i };
      }
      const [rx, ry] = worldToScreen(trueReceiver.x, trueReceiver.y, rect.width, rect.height);
      if (Math.hypot(px - rx, py - ry) < 18) return { kind: 'receiver' };

      const [gx, gy] = worldToScreen(initialGuess.x, initialGuess.y, rect.width, rect.height);
      if (Math.hypot(px - gx, py - gy) < 18) return { kind: 'guess' };
      return null;
    },
    [satellites, trueReceiver, initialGuess, worldToScreen],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const target = pickTarget(e.clientX, e.clientY);
    if (!target) return;
    dragRef.current = target;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();

    if (!dragRef.current) {
      const hit = pickTarget(e.clientX, e.clientY);
      setHoverLabel(
        hit?.kind === 'sat'
          ? `拖动卫星 ${satellites[hit.index].id}`
          : hit?.kind === 'receiver'
            ? '拖动真实接收机'
            : hit?.kind === 'guess'
              ? '拖动初始猜测 x⁽⁰⁾'
              : null,
      );
      return;
    }

    const px = Math.max(16, Math.min(rect.width - 16, e.clientX - rect.left));
    const py = Math.max(16, Math.min(rect.height - 16, e.clientY - rect.top));
    const [wx, wy] = screenToWorld(px, py, rect.width, rect.height);

    setActivePresetId(null);
    const drag = dragRef.current;
    if (drag.kind === 'sat') {
      setSatellites((prev) => prev.map((s, idx) => (idx === drag.index ? { ...s, x: wx, y: wy } : s)));
    } else if (drag.kind === 'receiver') {
      setTrueReceiver({ x: wx, y: wy });
    } else if (drag.kind === 'guess') {
      setInitialGuess({ x: wx, y: wy });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current) {
      dragRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const addSatellite = () => {
    if (satellites.length >= 6) return;
    setActivePresetId(null);
    const angle = (satellites.length * 1.15 + 0.4) * Math.PI;
    const r = worldHalfExtent * 0.72;
    setSatellites((prev) => [
      ...prev,
      { id: `S${prev.length + 1}`, x: Math.cos(angle) * r, y: Math.sin(angle) * r },
    ]);
  };

  const removeSatellite = () => {
    if (satellites.length <= 2) return;
    setActivePresetId(null);
    setSatellites((prev) => prev.slice(0, -1));
  };

  const statusMeta =
    result.status === 'converged'
      ? { label: '已收敛', tone: 'emerald' as const }
      : result.status === 'underdetermined'
        ? { label: '欠定 (卫星<3)', tone: 'rose' as const }
        : result.status === 'singular'
          ? { label: '奇异矩阵', tone: 'rose' as const }
          : { label: '达到迭代上限', tone: 'amber' as const };

  const currentPosErr = Math.hypot(currentStep.x - trueReceiver.x, currentStep.y - trueReceiver.y);

  const handleCopyTelemetry = useCallback(async () => {
    const posErrText =
      result.status === 'underdetermined' ? '—' : formatDist(currentPosErr, scaleMode === 'orbital');
    const finalErrText = formatDist(result.positionErrorM, scaleMode === 'orbital');
    const trueClockText = `${trueClockBiasNs >= 0 ? '+' : ''}${trueClockBiasNs.toFixed(0)} ns`;
    const trueClockMText = `${result.trueClockBiasM >= 0 ? '+' : ''}${result.trueClockBiasM.toFixed(1)} m`;
    const estClockText =
      result.status === 'underdetermined' || result.status === 'singular'
        ? '—'
        : `${currentStep.clockBiasNs >= 0 ? '+' : ''}${currentStep.clockBiasNs.toFixed(1)} ns`;
    const estClockMText = `${currentStep.clockBiasM >= 0 ? '+' : ''}${currentStep.clockBiasM.toFixed(1)} m`;
    const rmsText = formatDist(currentStep.residualRmsM, scaleMode === 'orbital');

    const formatted = [
      'LAB-01 伪距交会与高斯-牛顿迭代遥测读数',
      `求解器状态: ${statusMeta.label}（第 ${currentStep.k} / ${maxIterIdx} 步）`,
      `当前定位误差: ${posErrText}（最终 ${finalErrText}）`,
      `真实钟差 δtᵣ: ${trueClockText}（等效 ${trueClockMText}）`,
      `解算钟差 δt̂ᵣ: ${estClockText}（等效 ${estClockMText}）`,
      `伪距残差 RMS: ${rmsText}（卫星数 N = ${satellites.length}）`,
    ].join('\n');

    let ok = false;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(formatted);
        ok = true;
      } catch {
        ok = false;
      }
    }

    if (!ok && typeof document !== 'undefined') {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = formatted;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        ok = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        ok = false;
      }
    }

    if (ok) {
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 2500);
    }
  }, [
    result.status,
    result.positionErrorM,
    result.trueClockBiasM,
    currentPosErr,
    scaleMode,
    trueClockBiasNs,
    currentStep,
    maxIterIdx,
    statusMeta.label,
    satellites.length,
  ]);

  return (
    <LabShell
      labId="LAB 01"
      anchorId="lab-01"
      title="伪距交会与高斯-牛顿迭代实验室"
      subtitle="直接拖拽画布中的卫星、真实接收机或初始猜测 x⁽⁰⁾，调节接收机钟差 δtᵣ 观察伪距圆分离与非线性最小二乘迭代收敛。"
      presets={LAB01_PRESETS}
      activePresetId={activePresetId}
      onSelectPreset={handleSelectPreset}
      onReset={handleReset}
      telemetry={
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono-num text-[11px] font-medium tracking-wider text-slate-400 uppercase">
              实时遥测读数
            </span>
            <button
              type="button"
              onClick={() => void handleCopyTelemetry()}
              data-testid="lab-01-copy-telemetry"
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
                  复制当前遥测读数
                </>
              )}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            <TelemetryCard label="求解器状态" value={statusMeta.label} sub={`第 ${currentStep.k} / ${maxIterIdx} 步`} tone={statusMeta.tone} />
            <TelemetryCard
              label="当前定位误差"
              value={result.status === 'underdetermined' ? '—' : formatDist(currentPosErr, scaleMode === 'orbital')}
              sub={`最终 ${formatDist(result.positionErrorM, scaleMode === 'orbital')}`}
              tone={currentPosErr < 1 ? 'emerald' : currentPosErr < 50 ? 'cyan' : 'amber'}
            />
            <TelemetryCard
              label="真实钟差 δtᵣ"
              value={`${trueClockBiasNs >= 0 ? '+' : ''}${trueClockBiasNs.toFixed(0)} ns`}
              sub={`等效 ${result.trueClockBiasM >= 0 ? '+' : ''}${result.trueClockBiasM.toFixed(1)} m`}
              tone="amber"
            />
            <TelemetryCard
              label="解算钟差 δt̂ᵣ"
              value={
                result.status === 'underdetermined' || result.status === 'singular'
                  ? '—'
                  : `${currentStep.clockBiasNs >= 0 ? '+' : ''}${currentStep.clockBiasNs.toFixed(1)} ns`
              }
              sub={`等效 ${currentStep.clockBiasM >= 0 ? '+' : ''}${currentStep.clockBiasM.toFixed(1)} m`}
              tone="cyan"
            />
            <TelemetryCard
              label="伪距残差 RMS"
              value={formatDist(currentStep.residualRmsM, scaleMode === 'orbital')}
              sub={`卫星数 N = ${satellites.length}`}
            />
          </div>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 画布区 */}
        <div className="lg:col-span-7">
          <div
            ref={canvasWrapRef}
            className="relative overflow-hidden rounded-xl border border-slate-800 bg-[#070D1A]"
          >
            <canvas
              ref={canvasRef}
              style={{ width: '100%', height: `${canvasHeight}px`, touchAction: 'none' }}
              className={hoverLabel ? 'block cursor-grab active:cursor-grabbing' : 'block cursor-crosshair'}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            />
            {hoverLabel && (
              <div className="pointer-events-none absolute top-2.5 left-2.5 rounded-md border border-sky-500/40 bg-[#070B14]/90 px-2.5 py-1 text-xs text-sky-200">
                {hoverLabel}
              </div>
            )}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span>提示：拖拽任意卫星 / 接收机 / 初值点均可实时重算方程。</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={addSatellite}
                disabled={satellites.length >= 6}
                className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#162033] px-2.5 py-1 text-xs text-slate-200 hover:border-sky-500 disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" /> 加星
              </button>
              <button
                type="button"
                onClick={removeSatellite}
                disabled={satellites.length <= 2}
                className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#162033] px-2.5 py-1 text-xs text-slate-200 hover:border-rose-500 disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" /> 减星
              </button>
            </div>
          </div>
        </div>

        {/* 右侧控制与迭代追踪表 */}
        <div className="flex flex-col gap-4 lg:col-span-5">
          <div className="space-y-4 rounded-xl border border-slate-800 bg-[#0B1222] p-4">
            <SliderControl
              label="接收机真实钟差 δtᵣ"
              value={trueClockBiasNs}
              min={-5000}
              max={5000}
              step={50}
              displayValue={`${trueClockBiasNs >= 0 ? '+' : ''}${(trueClockBiasNs / 1000).toFixed(2)} μs (${result.trueClockBiasM >= 0 ? '+' : ''}${result.trueClockBiasM.toFixed(0)} m)`}
              onChange={(v) => {
                setActivePresetId(null);
                setTrueClockBiasNs(v);
              }}
              hint="钟差不为 0 时，所有伪距圆半径同时增减 c·δtᵣ，不再交于一点。"
            />

            <SliderControl
              label="伪距随机测距噪声 σ"
              value={noiseSigmaM}
              min={0}
              max={30}
              step={1}
              displayValue={`${noiseSigmaM.toFixed(0)} m`}
              onChange={(v) => {
                setActivePresetId(null);
                setNoiseSigmaM(v);
              }}
              hint="多于 3 颗卫星时，超定最小二乘自动平差抑制随机噪声。"
            />

            {/* 迭代步进控制 */}
            <div className="border-t border-slate-800 pt-3">
              <div className="mb-2 flex items-center justify-between text-xs text-slate-300">
                <span className="font-medium">高斯-牛顿迭代步进控制</span>
                <span className="font-mono-num text-sky-300">
                  k = {shownIterIdx} / {maxIterIdx}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setVisibleIter(0)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#162033] px-2.5 py-1.5 text-xs text-slate-200 hover:border-sky-500"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> 回到初值
                </button>
                <button
                  type="button"
                  onClick={() => setVisibleIter((prev) => Math.min(maxIterIdx, (prev >= maxIterIdx ? 0 : prev) + 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-500/50 bg-sky-500/15 px-2.5 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/25"
                >
                  <StepForward className="h-3.5 w-3.5" /> 单步迭代
                </button>
                <button
                  type="button"
                  onClick={() => setVisibleIter(maxIterIdx)}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25"
                >
                  <FastForward className="h-3.5 w-3.5" /> 全部收敛
                </button>
              </div>
            </div>
          </div>

          {/* 迭代收敛历史记录 */}
          <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0B1222]">
            <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2 text-xs font-medium text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <Play className="h-3 w-3 text-sky-400" /> 迭代收敛记录表
              </span>
              <span className="font-mono-num text-[11px] text-slate-400">收敛阈值 10⁻⁴ m</span>
            </div>
            <div className="max-h-60 overflow-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="sticky top-0 bg-[#111B30] text-slate-400">
                  <tr>
                    <th className="px-2.5 py-1.5">k</th>
                    <th className="px-2.5 py-1.5">步长 ‖Δx‖</th>
                    <th className="px-2.5 py-1.5">估算钟差 (ns)</th>
                    <th className="px-2.5 py-1.5">残差 RMS</th>
                  </tr>
                </thead>
                <tbody className="font-mono-num divide-y divide-slate-800/70">
                  {result.steps.map((st) => {
                    const active = st.k === shownIterIdx;
                    return (
                      <tr
                        key={st.k}
                        onClick={() => setVisibleIter(st.k)}
                        className={`cursor-pointer transition ${
                          active ? 'bg-sky-500/15 text-sky-200' : 'text-slate-300 hover:bg-slate-800/50'
                        }`}
                      >
                        <td className="px-2.5 py-1.5 font-semibold">{st.k}</td>
                        <td className="px-2.5 py-1.5">
                          {st.k === 0 ? '—' : formatDist(st.stepNormM, scaleMode === 'orbital')}
                        </td>
                        <td className="px-2.5 py-1.5">{st.clockBiasNs.toFixed(2)}</td>
                        <td className="px-2.5 py-1.5">{formatDist(st.residualRmsM, scaleMode === 'orbital')}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </LabShell>
  );
}
