import { useEffect } from 'react';
import {
  AlertCircle,
  BookOpenText,
  CheckCircle2,
  RotateCcw,
  X,
  XCircle,
} from 'lucide-react';
import { SpeakChineseButton } from './drills/SpeakChineseButton';

export interface WrongQuestionSummaryItem {
  id: string;
  questionNumber: number;
  categoryLabel: string;
  prompt: string;
  promptPinyin?: string;
  isHanziPrompt?: boolean;
  dialogueLines?: Array<{ speaker: string; hanzi: string; pinyin?: string }>;
  passageHanzi?: string;
  passagePinyin?: string;
  userAnswer: string;
  correctAnswer: string;
  correctPinyin?: string;
  correctedHanzi?: string;
  correctedPinyin?: string;
  explanation?: string;
  audioText?: string;
}

interface WrongQuestionsSummaryModalProps {
  isOpen: boolean;
  title?: string;
  contextLabel: string;
  totalQuestions: number;
  wrongItems: WrongQuestionSummaryItem[];
  showPinyin: boolean;
  onRetryWrong: () => void;
  onClose: () => void;
}

export function WrongQuestionsSummaryModal({
  isOpen,
  title = 'Wrong Questions Summary',
  contextLabel,
  totalQuestions,
  wrongItems,
  showPinyin,
  onRetryWrong,
  onClose,
}: WrongQuestionsSummaryModalProps) {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || wrongItems.length === 0) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wrong-summary-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-5 bg-[#1C1917]/60 dark:bg-black/75 backdrop-blur-xs overflow-hidden"
    >
      <div className="w-full max-w-3xl max-h-[92dvh] min-w-0 flex flex-col rounded-xl border border-[#1C1917]/15 dark:border-[#F5F2EB]/15 bg-[#F9F6F0] dark:bg-[#171513] shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="shrink-0 flex items-start justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4 border-b border-[#1C1917]/10 dark:border-[#F5F2EB]/10 bg-white dark:bg-[#1E1C1A]">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-lg bg-[#B91C1C]/10 dark:bg-[#EF4444]/15 text-[#B91C1C] dark:text-[#EF4444] flex items-center justify-center shrink-0 mt-0.5">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <h2
                id="wrong-summary-modal-title"
                className="text-base sm:text-lg font-bold text-[#1C1917] dark:text-[#F5F2EB] break-words"
              >
                {title}
              </h2>
              <p className="text-xs text-[#57534E] dark:text-[#A8A29E] flex flex-wrap items-center gap-x-2 gap-y-0.5 break-words">
                <span className="font-medium">{contextLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="font-bold text-[#B91C1C] dark:text-[#EF4444] tabular-nums">
                  {wrongItems.length} {wrongItems.length === 1 ? 'wrong answer' : 'wrong answers'} of{' '}
                  {totalQuestions}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close wrong questions summary"
            className="w-10 h-10 rounded-lg border border-[#1C1917]/12 dark:border-[#F5F2EB]/12 bg-[#F9F6F0] dark:bg-[#141312] hover:border-[#B91C1C]/45 text-[#57534E] dark:text-[#A8A29E] hover:text-[#1C1917] dark:hover:text-[#F5F2EB] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Wrong Questions List */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 py-4 sm:px-6 sm:py-5 space-y-3.5">
          {wrongItems.map((item) => (
            <article
              key={item.id}
              className="rounded-xl border border-[#1C1917]/10 dark:border-[#F5F2EB]/10 bg-white dark:bg-[#1E1C1A] p-4 sm:p-5 space-y-3 min-w-0"
            >
              {/* Item Header */}
              <div className="flex items-start justify-between gap-2.5 min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#57534E] dark:text-[#A8A29E] min-w-0">
                  <span className="font-bold tabular-nums text-[#B91C1C] dark:text-[#EF4444]">
                    Question {item.questionNumber}
                  </span>
                  {item.categoryLabel && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="break-words">{item.categoryLabel}</span>
                    </>
                  )}
                </div>

                {item.audioText && (
                  <div className="shrink-0">
                    <SpeakChineseButton text={item.audioText} compact showSlow={false} />
                  </div>
                )}
              </div>

              {/* Optional Reading / Dialogue Context (for Final Exam Part III) */}
              {(item.dialogueLines || item.passageHanzi) && (
                <div className="rounded-lg border border-[#1C1917]/10 dark:border-[#F5F2EB]/10 bg-[#F9F6F0]/80 dark:bg-[#141312] p-3 space-y-1.5 min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#B91C1C] dark:text-[#EF4444]">
                    <BookOpenText className="w-3.5 h-3.5 shrink-0" />
                    <span>Context</span>
                  </div>
                  {item.dialogueLines ? (
                    <div className="space-y-1">
                      {item.dialogueLines.map((line, lineIdx) => (
                        <div key={lineIdx} className="text-xs sm:text-sm break-words">
                          <span className="font-bold text-[#B91C1C] dark:text-[#EF4444] mr-1.5">
                            {line.speaker}:
                          </span>
                          <span className="font-hanzi font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                            {line.hanzi}
                          </span>
                          {showPinyin && line.pinyin && (
                            <span className="block font-pinyin text-xs text-[#D97706] dark:text-[#F59E0B] pl-4">
                              {line.pinyin}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-0.5">
                      <p className="font-hanzi text-sm sm:text-base font-bold text-[#1C1917] dark:text-[#F5F2EB] break-words">
                        {item.passageHanzi}
                      </p>
                      {showPinyin && item.passagePinyin && (
                        <p className="font-pinyin text-xs text-[#D97706] dark:text-[#F59E0B] break-words">
                          {item.passagePinyin}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Question Prompt */}
              <div className="space-y-1 min-w-0">
                <p
                  dir="ltr"
                  className={`font-bold text-[#1C1917] dark:text-[#F5F2EB] break-words leading-snug ${
                    item.isHanziPrompt ? 'font-hanzi text-lg sm:text-xl' : 'text-sm sm:text-base'
                  }`}
                >
                  {item.prompt}
                </p>
                {showPinyin && item.promptPinyin && (
                  <p className="font-pinyin text-xs text-[#D97706] dark:text-[#F59E0B] break-words">
                    {item.promptPinyin}
                  </p>
                )}
              </div>

              {/* Your Answer vs Correct Answer */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 min-w-0">
                <div className="rounded-lg border border-[#B91C1C]/25 dark:border-[#EF4444]/30 bg-[#B91C1C]/[0.06] dark:bg-[#EF4444]/[0.10] px-3 py-2.5 space-y-1 min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#B91C1C] dark:text-[#F87171]">
                    <XCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Your Answer</span>
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-[#991B1B] dark:text-[#FCA5A5] break-words">
                    {item.userAnswer || 'Not answered'}
                  </p>
                </div>

                <div className="rounded-lg border border-[#15803D]/25 dark:border-[#22C55E]/30 bg-[#15803D]/[0.06] dark:bg-[#22C55E]/[0.10] px-3 py-2.5 space-y-1 min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#15803D] dark:text-[#4ADE80]">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Correct Answer</span>
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-[#166534] dark:text-[#86EFAC] break-words">
                    {item.correctAnswer}
                  </p>
                  {showPinyin && item.correctPinyin && (
                    <p className="font-pinyin text-xs text-[#57534E] dark:text-[#A8A29E] break-words">
                      {item.correctPinyin}
                    </p>
                  )}
                </div>
              </div>

              {/* Corrected Chinese Sentence (when available) */}
              {item.correctedHanzi && (
                <div className="rounded-lg border border-[#15803D]/20 dark:border-[#22C55E]/25 bg-[#F9F6F0]/75 dark:bg-[#141312] px-3 py-2 space-y-0.5 min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#15803D] dark:text-[#4ADE80]">
                    Complete Correct Sentence
                  </p>
                  <p
                    dir="ltr"
                    className="font-hanzi text-sm sm:text-base font-bold text-[#1C1917] dark:text-[#F5F2EB] break-words"
                  >
                    {item.correctedHanzi}
                  </p>
                  {showPinyin && item.correctedPinyin && (
                    <p className="font-pinyin text-xs text-[#D97706] dark:text-[#F59E0B] break-words">
                      {item.correctedPinyin}
                    </p>
                  )}
                </div>
              )}

              {/* Brief English Explanation / Note */}
              {item.explanation && (
                <p className="text-xs sm:text-sm text-[#57534E] dark:text-[#A8A29E] leading-relaxed break-words pt-0.5">
                  <strong className="text-[#1C1917] dark:text-[#F5F2EB] mr-1">Note:</strong>
                  {item.explanation}
                </p>
              )}
            </article>
          ))}
        </div>

        {/* Modal Footer */}
        <div className="shrink-0 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 px-4 py-3.5 sm:px-6 sm:py-4 border-t border-[#1C1917]/10 dark:border-[#F5F2EB]/10 bg-white dark:bg-[#1E1C1A]">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-lg border border-[#1C1917]/15 dark:border-[#F5F2EB]/15 bg-[#F9F6F0] dark:bg-[#141312] hover:border-[#B91C1C]/45 text-sm font-bold text-[#1C1917] dark:text-[#F5F2EB] transition-colors cursor-pointer"
          >
            Continue to Full Report
          </button>

          <button
            type="button"
            onClick={onRetryWrong}
            className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] dark:bg-[#EF4444] dark:hover:bg-[#DC2626] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span>
              Retry Wrong {wrongItems.length === 1 ? 'Question' : 'Questions'} ({wrongItems.length})
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
