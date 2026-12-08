import * as React from 'react';
import { cn } from '@/lib/utils';
import { DEAL_STAGES, getDealStageMeta } from '@/lib/constants';

export interface DealProgressProps extends React.HTMLAttributes<HTMLDivElement> {
  currentStage: number; // 1 to 7
  locale?: 'en' | 'ar';
}

/**
 * Canonical 7-step progress bar for the Marsa deal lifecycle.
 */
export function DealProgress({
  currentStage,
  locale = 'en',
  className,
  ...props
}: DealProgressProps) {
  const safeStage = Math.min(7, Math.max(1, Math.round(currentStage || 1)));
  const currentMeta = getDealStageMeta(safeStage);
  const isAr = locale === 'ar';

  return (
    <div className={cn('w-full', className)} {...props}>
      <div className="flex items-center justify-between relative">
        {/* Background track line */}
        <div className="absolute top-3 start-0 end-0 h-1 bg-[#D2DDDB] -z-10" />

        {/* Progress line */}
        <div
          className="absolute top-3 start-0 h-1 bg-[#0F4C5C] -z-10 transition-all duration-500 ease-in-out"
          style={{ width: `${((safeStage - 1) / (DEAL_STAGES.length - 1)) * 100}%` }}
        />

        {DEAL_STAGES.map((item) => {
          const isCompleted = item.stage < safeStage;
          const isCurrent = item.stage === safeStage;

          return (
            <div key={item.stage} className="flex flex-col items-center gap-2 max-w-[110px]">
              <div
                className={cn(
                  'flex items-center justify-center w-6 h-6 rounded-full border-2 transition-colors duration-300',
                  isCompleted
                    ? 'bg-[#0F4C5C] border-[#0F4C5C]'
                    : isCurrent
                    ? 'bg-[#F2B01E] border-[#F2B01E] shadow-sm'
                    : 'bg-white border-[#D2DDDB]'
                )}
              >
                {isCompleted && (
                  <svg
                    className="w-3 h-3 text-white"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={3}
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                )}
              </div>
              <span
                className={cn(
                  'text-[10px] sm:text-xs font-medium text-center hidden sm:block leading-tight',
                  isCurrent ? 'text-[#0A2F38] font-bold' : 'text-[#465A60]'
                )}
              >
                {isAr ? item.shortAr : item.shortEn}
              </span>
            </div>
          );
        })}
      </div>

      {/* Mobile Current Stage Label */}
      <div className="mt-3 text-center sm:hidden">
        <span className="text-sm font-semibold text-[#0A2F38]">
          {safeStage}. {isAr ? currentMeta.labelAr : currentMeta.labelEn}
        </span>
      </div>
    </div>
  );
}
