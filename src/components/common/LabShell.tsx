import type { ReactNode } from 'react';
import { RotateCcw, SlidersHorizontal } from 'lucide-react';

export interface PresetOption {
  id: string;
  label: string;
  description: string;
}

interface LabShellProps {
  labId: string;
  anchorId: string;
  title: string;
  subtitle: string;
  presets: PresetOption[];
  activePresetId: string | null;
  onSelectPreset: (id: string) => void;
  onReset: () => void;
  telemetry?: ReactNode;
  children: ReactNode;
}

export function LabShell({
  labId,
  anchorId,
  title,
  subtitle,
  presets,
  activePresetId,
  onSelectPreset,
  onReset,
  telemetry,
  children,
}: LabShellProps) {
  const activePreset = presets.find((p) => p.id === activePresetId);

  return (
    <section
      id={anchorId}
      aria-label={`${labId} ${title}`}
      className="my-8 overflow-hidden rounded-2xl border border-slate-800 bg-[#0F172A]/95 shadow-[0_12px_40px_rgba(0,0,0,0.45)]"
    >
      {/* 顶栏 */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/90 bg-[#0B1222] px-4 py-3.5 sm:px-6">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono-num inline-flex items-center gap-1.5 rounded-md border border-sky-500/40 bg-sky-500/10 px-2 py-0.5 text-xs font-semibold tracking-wider text-sky-300">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {labId}
            </span>
            <h3 className="text-base font-semibold text-slate-100 sm:text-lg">{title}</h3>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-400 sm:text-sm">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={onReset}
          data-testid={`${anchorId}-reset`}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-sky-500/60 hover:bg-slate-800 hover:text-sky-200 focus-visible:outline-2 focus-visible:outline-sky-400"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          一键重置
        </button>
      </div>

      {/* 工况预设栏 */}
      <div className="border-b border-slate-800/80 bg-[#0C1426] px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono-num mr-1 text-[11px] font-medium tracking-wider text-slate-400 uppercase">
            典型工况预设
          </span>
          {presets.map((preset) => {
            const isActive = preset.id === activePresetId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset.id)}
                data-testid={`${anchorId}-preset-${preset.id}`}
                aria-pressed={isActive}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-sky-400 ${
                  isActive
                    ? 'border-sky-400 bg-sky-500/20 text-sky-200 shadow-[0_0_12px_rgba(56,189,248,0.18)]'
                    : 'border-slate-700/80 bg-[#162033] text-slate-300 hover:border-slate-500 hover:text-slate-100'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
        {activePreset && (
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            <span className="font-medium text-sky-300/90">当前场景：</span>
            {activePreset.description}
          </p>
        )}
      </div>

      {/* 遥测仪表区 */}
      {telemetry && (
        <div className="border-b border-slate-800/80 bg-[#0B1222]/80 px-4 py-3 sm:px-6">{telemetry}</div>
      )}

      {/* 主画布与控件内容 */}
      <div className="p-4 sm:p-6">{children}</div>
    </section>
  );
}
