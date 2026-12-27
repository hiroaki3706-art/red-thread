import { GAUGE_MAX } from '@/lib/game/constants';

interface GaugeProps {
  label: string;
  value: number;
  barClass: string;
  /** 目標ラインの位置（怒りだけ） */
  goal?: number;
  note: string;
}

export function Gauge({ label, value, barClass, goal, note }: GaugeProps) {
  return (
    <div>
      <div className="flex items-baseline justify-between text-xs">
        <span className="font-bold">
          {label} <span className="font-normal text-ink/60">{note}</span>
        </span>
        <span className="text-base font-black tabular-nums">{value}</span>
      </div>
      <div
        role="meter"
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={GAUGE_MAX}
        className="relative h-3 overflow-hidden rounded-full bg-ink/10"
      >
        <div className={`h-full transition-[width] duration-700 ${barClass}`} style={{ width: `${value}%` }} />
        {goal !== undefined && <div className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: `${goal}%` }} />}
      </div>
    </div>
  );
}
