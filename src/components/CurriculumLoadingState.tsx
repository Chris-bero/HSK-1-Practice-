import { AlertCircle, ArrowLeft, Loader2, RotateCcw } from 'lucide-react';

interface CurriculumLoadingStateProps {
  title?: string;
  subtitle?: string;
  error?: string | null;
  onRetry?: () => void;
  onBack?: () => void;
  backLabel?: string;
  compact?: boolean;
}

export function CurriculumLoadingState({
  title = 'Loading Chapter Content...',
  subtitle = 'Fetching your authorized lesson materials securely into session memory.',
  error = null,
  onRetry,
  onBack,
  backLabel = 'Go Back',
  compact = false,
}: CurriculumLoadingStateProps) {
  if (compact) {
    return (
      <div className="rounded-xl border border-[#1C1917]/12 dark:border-[#F5F2EB]/12 bg-white dark:bg-[#1E1C1A] px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {error ? (
            <AlertCircle className="w-5 h-5 text-[#B91C1C] dark:text-[#EF4444] shrink-0" />
          ) : (
            <Loader2 className="w-5 h-5 text-[#B91C1C] dark:text-[#EF4444] animate-spin shrink-0" />
          )}
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#1C1917] dark:text-[#F5F2EB]">
              {error ? 'Could not load chapter content' : title}
            </p>
            <p className="text-xs text-[#57534E] dark:text-[#A8A29E] truncate">
              {error || subtitle}
            </p>
          </div>
        </div>

        {error && onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] dark:bg-[#EF4444] dark:hover:bg-[#DC2626] text-white text-xs font-bold transition-colors shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="neo-frame rounded-xl p-8 sm:p-12 bg-white dark:bg-[#1E1C1A] text-center space-y-5 max-w-xl mx-auto my-6">
      <div className="mx-auto w-14 h-14 rounded-xl border border-[#B91C1C]/25 dark:border-[#EF4444]/30 bg-[#B91C1C]/8 dark:bg-[#EF4444]/12 flex items-center justify-center">
        {error ? (
          <AlertCircle className="w-7 h-7 text-[#B91C1C] dark:text-[#EF4444]" />
        ) : (
          <Loader2 className="w-7 h-7 text-[#B91C1C] dark:text-[#EF4444] animate-spin" />
        )}
      </div>

      <div className="space-y-2">
        <h2 className="text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
          {error ? 'Unable to Load Lesson Content' : title}
        </h2>
        <p className="text-sm text-[#57534E] dark:text-[#A8A29E] leading-relaxed">
          {error || subtitle}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
        {error && onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] dark:bg-[#EF4444] dark:hover:bg-[#DC2626] text-white text-sm font-bold transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Try Again</span>
          </button>
        )}

        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-lg border border-[#1C1917]/15 dark:border-[#F5F2EB]/15 bg-[#F9F6F0] dark:bg-[#121110] text-sm font-bold text-[#1C1917] dark:text-[#F5F2EB] hover:border-[#B91C1C]/40 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{backLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
}
