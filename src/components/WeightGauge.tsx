import { motion } from 'motion/react';

interface WeightGaugeProps {
  completed: number;
  total: number;
}

export function WeightGauge({ completed, total }: WeightGaugeProps) {
  const percent = total === 0 ? 0 : Math.round((completed / total) * 100);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-4">
        <span className="font-mono-label text-[11px] tracking-[0.2em] text-[#333333] uppercase">
          COMPLETION GAUGE
        </span>
        <span className="font-pixel text-base text-[#111111] tabular-nums">
          {percent}%{' '}
          <span className="font-dm-mono text-[11px] text-[#777777]">
            ({completed}/{total})
          </span>
        </span>
      </div>

      {/* Rounded pill bar matching WEIGHT gauge in the reference image */}
      <div
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Task completion progress"
        className="h-3.5 w-full overflow-hidden rounded-full border-[1.5px] border-[#111111] bg-[#F6F4EE]"
      >
        <motion.div
          initial={false}
          animate={{ width: `${percent}%` }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="h-full bg-[#111111]"
        />
      </div>

      <div className="flex items-center justify-between font-dm-mono text-[10px] text-[#777777] tabular-nums">
        <span>0%</span>
        <span>50%</span>
        <span>100%</span>
      </div>
    </div>
  );
}
