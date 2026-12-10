import type { ReactNode } from 'react';

interface TelemetryCardProps {
  label: string;
  value: string;
  sub?: string;
  tone?: 'default' | 'cyan' | 'emerald' | 'amber' | 'rose';
}

const TONE_TEXT: Record<NonNullable<TelemetryCardProps['tone']>, string> = {
  default: 'text-slate-100',
  cyan: 'text-sky-300',
  emerald: 'text-emerald-300',
  amber: 'text-amber-300',
  rose: 'text-rose-400',
};

export function TelemetryCard({ label, value, sub, tone = 'default' }: TelemetryCardProps) {
  return (
    <div className="rounded-xl border border-slate-800/90 bg-[#111B30] px-3 py-2">
      <div className="text-[11px] font-medium text-slate-400">{label}</div>
      <div className={`font-mono-num mt-0.5 text-sm font-semibold sm:text-base ${TONE_TEXT[tone]}`}>
        {value}
      </div>
      {sub && <div className="font-mono-num mt-0.5 text-[11px] text-slate-400">{sub}</div>}
    </div>
  );
}

interface SliderControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  displayValue: string;
  onChange: (val: number) => void;
  disabled?: boolean;
  hint?: string;
}

export function SliderControl({
  label,
  value,
  min,
  max,
  step,
  displayValue,
  onChange,
  disabled = false,
  hint,
}: SliderControlProps) {
  return (
    <div className={`space-y-1.5 ${disabled ? 'opacity-50' : ''}`}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-slate-200">{label}</span>
        <span className="font-mono-num rounded bg-[#162033] px-2 py-0.5 text-sky-300">{displayValue}</span>
      </div>
      <input
        type="range"
        className="gnss-slider"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
      {hint && <div className="text-[11px] text-slate-400">{hint}</div>}
    </div>
  );
}

interface ToggleSwitchProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  badgeColor?: string;
  sub?: string;
}

export function ToggleSwitch({ label, checked, onChange, badgeColor, sub }: ToggleSwitchProps) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-[#111B30] px-3 py-2 transition hover:border-slate-700">
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
          {badgeColor && (
            <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: badgeColor }} />
          )}
          <span className="truncate">{label}</span>
        </div>
        {sub && <div className="mt-0.5 text-[11px] text-slate-400">{sub}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition ${
          checked ? 'bg-sky-500' : 'bg-slate-700'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition ${
            checked ? 'translate-x-4.5' : 'translate-x-1'
          }`}
        />
      </button>
    </label>
  );
}

interface CalloutProps {
  title: string;
  children: ReactNode;
  tone?: 'info' | 'warning';
}

export function EngineeringCallout({ title, children, tone = 'info' }: CalloutProps) {
  const border = tone === 'warning' ? 'border-amber-500/40 bg-amber-500/5' : 'border-sky-500/35 bg-sky-500/5';
  const titleColor = tone === 'warning' ? 'text-amber-300' : 'text-sky-300';
  return (
    <aside className={`my-5 rounded-xl border px-4 py-3.5 text-sm leading-relaxed text-slate-300 ${border}`}>
      <div className={`mb-1 text-xs font-semibold tracking-wider uppercase ${titleColor}`}>{title}</div>
      <div>{children}</div>
    </aside>
  );
}
