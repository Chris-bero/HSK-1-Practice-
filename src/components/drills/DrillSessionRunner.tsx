import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useApp } from '../../context/AppContext';
import { CurriculumLoadingState } from '../CurriculumLoadingState';
import {
  WrongQuestionSummaryItem,
  WrongQuestionsSummaryModal,
} from '../WrongQuestionsSummaryModal';
import { DRILL_METADATA } from '../../data/chaptersData';
import {
  ChapterData,
  CustomQuizConfig,
  DrillQuestion,
  DrillType,
  MistakeItem,
  QuestionAnswerRecord,
  QuizMode,
  SessionDrillKey,
} from '../../types';
import {
  generateCustomQuizQuestions,
  generateDrillQuestions,
  generateMistakeReviewQuestions,
  stopChineseSpeech,
} from '../../utils/drillGenerators';
import { ArabicToHanziDrill } from './ArabicToHanziDrill';
import { FillInBlankDrill } from './FillInBlankDrill';
import { HanziToArabicDrill } from './HanziToArabicDrill';
import { HanziToPinyinDrill } from './HanziToPinyinDrill';
import { ListeningDrill } from './ListeningDrill';
import { MatchingThreeColDrill } from './MatchingThreeColDrill';
import { MatchingTwoColDrill } from './MatchingTwoColDrill';
import { SentenceBuilderDrill } from './SentenceBuilderDrill';
import { SentenceTranslationDrill } from './SentenceTranslationDrill';
import { SpeakChineseButton } from './SpeakChineseButton';
import { TrueFalseDrill } from './TrueFalseDrill';

export type DrillSessionSource =
  | { kind: 'chapter'; chapter: ChapterData; drillKey: SessionDrillKey; mode: QuizMode }
  | { kind: 'custom'; config: CustomQuizConfig }
  | { kind: 'mistakes' };

interface DrillSessionRunnerProps {
  source: DrillSessionSource;
  onExit: () => void;
}

function formatStopwatch(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function DrillSessionRunner({ source, onExit }: DrillSessionRunnerProps) {
  const {
    showPinyin,
    progress,
    chapters,
    isHydratingChapters,
    curriculumLoadError,
    ensureChaptersLoaded,
    recordCompletedSession,
    addDrillElapsedTime,
  } = useApp();

  const mode: QuizMode =
    source.kind === 'chapter'
      ? source.mode
      : source.kind === 'custom'
        ? source.config.mode
        : 'practice';

  const [sessionSeed, setSessionSeed] = useState(0);
  const [retryQuestionsOverride, setRetryQuestionsOverride] = useState<DrillQuestion[] | null>(
    null
  );
  const [retryRound, setRetryRound] = useState(0);
  // Capture a stable snapshot of mistakes at session start so questions do not shift during review
  const [mistakesSnapshot, setMistakesSnapshot] = useState<MistakeItem[]>(
    () => progress?.mistakes ?? []
  );

  const requiredChapterIds = useMemo(() => {
    if (source.kind === 'chapter') return [source.chapter.id];
    if (source.kind === 'custom') return source.config.chapterIds;
    return Array.from(new Set(mistakesSnapshot.map((m) => m.chapterId)));
  }, [source, mistakesSnapshot]);

  const missingChapterIds = useMemo(() => {
    const chapterMap = new Map(chapters.map((c) => [c.id, c]));
    return requiredChapterIds.filter((id) => {
      const ch = chapterMap.get(id);
      if (!ch) return false;
      const expected = (ch.vocabCount ?? 0) + (ch.sentenceCount ?? 0);
      return expected > 0 && ch.vocab.length === 0 && ch.sentences.length === 0;
    });
  }, [chapters, requiredChapterIds]);

  useEffect(() => {
    if (missingChapterIds.length > 0) {
      void ensureChaptersLoaded(missingChapterIds);
    }
  }, [missingChapterIds, ensureChaptersLoaded]);

  const questions = useMemo<DrillQuestion[]>(() => {
    if (retryQuestionsOverride && retryQuestionsOverride.length > 0) {
      return retryQuestionsOverride;
    }
    if (missingChapterIds.length > 0) {
      return [];
    }
    if (source.kind === 'chapter') {
      const liveChapter = chapters.find((c) => c.id === source.chapter.id) ?? source.chapter;
      return generateDrillQuestions(liveChapter, source.drillKey);
    }
    if (source.kind === 'custom') {
      return generateCustomQuizQuestions(chapters, source.config);
    }
    return generateMistakeReviewQuestions(chapters, mistakesSnapshot);
  }, [retryQuestionsOverride, missingChapterIds.length, source, chapters, mistakesSnapshot, sessionSeed]);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, QuestionAnswerRecord>>({});
  const [lockedQuestions, setLockedQuestions] = useState<Record<string, boolean>>({});
  const [isFinished, setIsFinished] = useState(false);
  const [showWrongSummaryModal, setShowWrongSummaryModal] = useState(false);
  const [syncSavedMessage, setSyncSavedMessage] = useState<string>('');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const drillTimeRef = useRef<Partial<Record<DrillType, number>>>({});
  const flushedTimeRef = useRef(false);
  const currentDrillTypeRef = useRef<DrillType | null>(null);
  const addDrillElapsedTimeRef = useRef(addDrillElapsedTime);

  useEffect(() => {
    addDrillElapsedTimeRef.current = addDrillElapsedTime;
  }, [addDrillElapsedTime]);

  const currentQuestion = questions[currentIndex];
  const currentRecord = currentQuestion ? answers[currentQuestion.id] : undefined;
  const isCurrentLocked = currentQuestion ? Boolean(lockedQuestions[currentQuestion.id]) : false;

  useEffect(() => {
    currentDrillTypeRef.current = currentQuestion?.drillType ?? null;
  }, [currentQuestion]);

  // Live session stopwatch (pauses on completion or hidden tab, accumulates seconds per drill type)
  useEffect(() => {
    if (isFinished || questions.length === 0) return;

    const timerId = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      setElapsedSeconds((prev) => prev + 1);
      const activeType = currentDrillTypeRef.current;
      if (activeType) {
        drillTimeRef.current[activeType] = (drillTimeRef.current[activeType] ?? 0) + 1;
      }
    }, 1000);

    return () => {
      window.clearInterval(timerId);
    };
  }, [isFinished, questions.length, sessionSeed]);

  // Flush accumulated study time on early exit or unmount without double counting
  const flushElapsedTimeOnExit = () => {
    if (flushedTimeRef.current) return;
    const captured = { ...drillTimeRef.current };
    const hasTime = Object.values(captured).some((s) => (s ?? 0) > 0);
    flushedTimeRef.current = true;
    drillTimeRef.current = {};
    if (hasTime) {
      addDrillElapsedTimeRef.current(captured);
    }
  };

  useEffect(() => {
    return () => {
      stopChineseSpeech();
      if (!flushedTimeRef.current) {
        const captured = { ...drillTimeRef.current };
        const hasTime = Object.values(captured).some((s) => (s ?? 0) > 0);
        flushedTimeRef.current = true;
        drillTimeRef.current = {};
        if (hasTime) {
          addDrillElapsedTimeRef.current(captured);
        }
      }
    };
  }, []);

  const chapterTitleMap = useMemo(
    () => new Map(chapters.map((ch) => [ch.id, ch.titleAr])),
    [chapters]
  );

  const sessionContextLabel = useMemo(() => {
    if (source.kind === 'chapter') {
      return `${source.chapter.titleAr} · ${mode === 'practice' ? 'Practice Mode' : 'Exam Mode'}`;
    }
    if (source.kind === 'custom') {
      const chCount = source.config.chapterIds.length;
      const chLabel =
        chCount === 1
          ? (chapterTitleMap.get(source.config.chapterIds[0]) ?? '1 Chapter')
          : `${chCount} Chapters Selected`;
      return `Custom Session · ${chLabel} · ${mode === 'practice' ? 'Practice Mode' : 'Exam Mode'}`;
    }
    return 'Past Mistakes Review · Practice Mode';
  }, [source, mode, chapterTitleMap]);

  const isWrongRetryMode = Boolean(retryQuestionsOverride && retryQuestionsOverride.length > 0);

  const sessionTitle = useMemo(() => {
    let baseTitle: string;
    if (source.kind === 'chapter') {
      baseTitle =
        source.drillKey === 'mixed'
          ? 'Comprehensive Chapter Quiz'
          : DRILL_METADATA[source.drillKey].titleAr;
    } else if (source.kind === 'custom') {
      baseTitle =
        source.config.drillScope === 'all'
          ? 'Custom Practice (All Drill Types)'
          : DRILL_METADATA[source.config.drillScope].titleAr;
    } else {
      baseTitle = 'Review My Mistakes';
    }
    return isWrongRetryMode ? `${baseTitle} — Wrong Questions Retry` : baseTitle;
  }, [source, isWrongRetryMode]);

  const isMultiDrillSession =
    (source.kind === 'chapter' && source.drillKey === 'mixed') ||
    (source.kind === 'custom' && source.config.drillScope === 'all') ||
    source.kind === 'mistakes';

  const answeredCount = questions.filter((q) => answers[q.id]?.isAnswered).length;

  const handleExitClick = () => {
    stopChineseSpeech();
    flushElapsedTimeOnExit();
    onExit();
  };

  const handleRestart = () => {
    stopChineseSpeech();
    if (source.kind === 'mistakes') {
      setMistakesSnapshot(progress?.mistakes ?? []);
    }
    drillTimeRef.current = {};
    flushedTimeRef.current = false;
    setRetryQuestionsOverride(null);
    setShowWrongSummaryModal(false);
    setElapsedSeconds(0);
    setSessionSeed((s) => s + 1);
    setCurrentIndex(0);
    setAnswers({});
    setLockedQuestions({});
    setIsFinished(false);
    setSyncSavedMessage('');
  };

  const handleRetryWrongQuestions = () => {
    const wrongList = questions.filter((q) => !answers[q.id]?.isCorrect);
    if (wrongList.length === 0) {
      setShowWrongSummaryModal(false);
      return;
    }
    stopChineseSpeech();
    drillTimeRef.current = {};
    flushedTimeRef.current = false;
    setShowWrongSummaryModal(false);
    setRetryQuestionsOverride(wrongList);
    setRetryRound((r) => r + 1);
    setElapsedSeconds(0);
    setCurrentIndex(0);
    setAnswers({});
    setLockedQuestions({});
    setIsFinished(false);
    setSyncSavedMessage('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectOption = (optionId: string, label: string, isCorrect: boolean) => {
    if (!currentQuestion) return;
    setAnswers((prev) => ({
      ...prev,
      [currentQuestion.id]: {
        questionId: currentQuestion.id,
        chapterId: currentQuestion.chapterId,
        sourceItemId: currentQuestion.sourceItemId,
        drillType: currentQuestion.drillType,
        isAnswered: true,
        isCorrect,
        selectedOptionId: optionId,
        userDisplay: label,
      },
    }));

    if (mode === 'practice') {
      setLockedQuestions((prev) => ({ ...prev, [currentQuestion.id]: true }));
    }
  };

  const handleMatchingComplete = (
    correctPairs: number,
    totalPairs: number,
    summaryDisplay: string
  ) => {
    if (!currentQuestion) return;
    const allPerfect = correctPairs === totalPairs;
    setAnswers((prev) => ({
      ...prev,
      [currentQuestion.id]: {
        questionId: currentQuestion.id,
        chapterId: currentQuestion.chapterId,
        sourceItemId: currentQuestion.sourceItemId,
        drillType: currentQuestion.drillType,
        isAnswered: true,
        isCorrect: allPerfect,
        matchedCorrectPairs: correctPairs,
        totalMatchingPairs: totalPairs,
        userDisplay: summaryDisplay,
      },
    }));

    if (mode === 'practice') {
      setLockedQuestions((prev) => ({ ...prev, [currentQuestion.id]: true }));
    }
  };

  const handleUpdateBuilderTiles = (
    nextTileIds: string[],
    assembledText: string,
    isCorrect: boolean
  ) => {
    if (!currentQuestion) return;
    const expectedCount = currentQuestion.shuffledSegments?.length ?? 0;
    const isComplete = nextTileIds.length === expectedCount && expectedCount > 0;

    setAnswers((prev) => ({
      ...prev,
      [currentQuestion.id]: {
        questionId: currentQuestion.id,
        chapterId: currentQuestion.chapterId,
        sourceItemId: currentQuestion.sourceItemId,
        drillType: currentQuestion.drillType,
        isAnswered: mode === 'exam' ? nextTileIds.length > 0 : isComplete,
        isCorrect: isComplete && isCorrect,
        assembledTileIds: nextTileIds,
        userDisplay: assembledText || 'Sentence not arranged',
      },
    }));
  };

  const handlePracticeBuilderCheck = () => {
    if (!currentQuestion) return;
    setLockedQuestions((prev) => ({ ...prev, [currentQuestion.id]: true }));
  };

  const finalizeSession = async () => {
    stopChineseSpeech();
    const finalRecords: QuestionAnswerRecord[] = questions.map((q) => {
      const existing = answers[q.id];
      const promptText = q.sentenceWithBlank || q.promptPrimary || q.audioText || q.id;
      const expectedAnswer =
        q.drillType === 'true-false'
          ? q.isStatementTrue
            ? 'TRUE'
            : `FALSE (${q.correctedHanzi ?? q.correctDisplay})`
          : q.correctDisplay;

      if (existing) {
        return {
          ...existing,
          questionPrompt: promptText,
          correctDisplay: expectedAnswer,
        };
      }
      return {
        questionId: q.id,
        chapterId: q.chapterId,
        sourceItemId: q.sourceItemId,
        drillType: q.drillType,
        isAnswered: true,
        isCorrect: false,
        userDisplay: 'Not answered',
        questionPrompt: promptText,
        correctDisplay: expectedAnswer,
      };
    });

    const capturedDrillTime = { ...drillTimeRef.current };
    drillTimeRef.current = {};
    flushedTimeRef.current = true;

    const lessonLabel =
      source.kind === 'chapter'
        ? `Chapter ${source.chapter.id}`
        : source.kind === 'custom'
          ? source.config.chapterIds.length === 1
            ? `Chapter ${source.config.chapterIds[0]}`
            : `Custom (${source.config.chapterIds.length} ch.)`
          : 'Mistake Review';

    const sessionKind = isWrongRetryMode
      ? 'wrong-retry'
      : source.kind === 'mistakes'
        ? 'mistake-review'
        : source.kind === 'custom'
          ? `custom-${mode}`
          : mode === 'exam'
            ? 'drill-exam'
            : 'drill-practice';

    const hasWrongAnswers = finalRecords.some((rec) => !rec.isCorrect);
    setIsFinished(true);
    setShowWrongSummaryModal(hasWrongAnswers);

    const syncRes = await recordCompletedSession(finalRecords, capturedDrillTime, {
      isMistakeReview: source.kind === 'mistakes' || isWrongRetryMode,
      lesson: lessonLabel,
      activity: sessionTitle,
      kind: sessionKind,
      durationMs: Math.max(0, elapsedSeconds * 1000),
    });
    if (syncRes) {
      setSyncSavedMessage(
        syncRes.syncedRemotely
          ? 'Results saved and automatically synced to the teacher log.'
          : 'Results saved locally and queued for automatic sync when online.'
      );
    }
  };

  if (missingChapterIds.length > 0 && (!retryQuestionsOverride || retryQuestionsOverride.length === 0)) {
    return (
      <section className="mx-auto max-w-3xl px-4 sm:px-6 py-12">
        <CurriculumLoadingState
          title="Loading Drill Content..."
          subtitle={
            isHydratingChapters
              ? 'Fetching chapter vocabulary and sentences into session memory.'
              : 'Preparing your practice session...'
          }
          error={curriculumLoadError}
          onRetry={() => void ensureChaptersLoaded(missingChapterIds)}
          onBack={handleExitClick}
          backLabel="Go Back"
        />
      </section>
    );
  }

  if (questions.length === 0) {
    return (
      <section className="mx-auto max-w-3xl px-4 sm:px-6 py-14 text-center space-y-4">
        <h2 className="text-2xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
          {source.kind === 'mistakes'
            ? 'No mistakes recorded for review right now'
            : 'No questions available for this selection'}
        </h2>
        <p className="text-sm text-[#57534E] dark:text-[#A8A29E]">
          {source.kind === 'mistakes'
            ? 'Great work! You have mastered all previously missed items.'
            : 'There are not enough items to launch this drill right now.'}
        </p>
        <button
          type="button"
          onClick={handleExitClick}
          className="px-6 py-3 rounded-lg bg-[#B91C1C] dark:bg-[#EF4444] text-white text-sm font-bold"
        >
          Go Back
        </button>
      </section>
    );
  }

  // Final results & answer review screen
  if (isFinished) {
    const total = questions.length;
    const correctTotal = questions.filter((q) => answers[q.id]?.isCorrect).length;
    const wrongTotal = total - correctTotal;
    const scorePercent = Math.round((correctTotal / total) * 100);
    const remainingMistakesCount = progress?.mistakes.length ?? 0;

    const wrongSummaryItems: WrongQuestionSummaryItem[] = questions.reduce<
      WrongQuestionSummaryItem[]
    >((acc, q, idx) => {
      const rec = answers[q.id];
      if (rec?.isCorrect) return acc;

      const isFillBlank = q.drillType === 'fill-in-blank' && Boolean(q.sentenceWithBlank);
      const expectedAnswer =
        q.drillType === 'true-false'
          ? q.isStatementTrue
            ? 'TRUE'
            : 'FALSE'
          : q.correctDisplay;

      const noteParts: string[] = [];
      if (q.explanation) {
        noteParts.push(q.explanation);
      } else if (isFillBlank && q.promptPrimary) {
        noteParts.push(`Sentence meaning: ${q.promptPrimary}`);
      } else if (q.drillType === 'sentence-builder' && q.promptPrimary) {
        noteParts.push(`Arrange the Mandarin words to express: "${q.promptPrimary}".`);
      } else if (q.drillType === 'listening') {
        noteParts.push('Replay the audio and connect the spoken Mandarin syllables with their characters.');
      }

      const categorySuffix =
        source.kind !== 'chapter'
          ? ` · ${chapterTitleMap.get(q.chapterId) ?? `Chapter ${q.chapterId}`}`
          : '';

      acc.push({
        id: q.id,
        questionNumber: idx + 1,
        categoryLabel: `${DRILL_METADATA[q.drillType].titleAr}${categorySuffix}`,
        prompt: q.sentenceWithBlank || q.promptPrimary,
        promptPinyin: q.drillType !== 'hanzi-to-pinyin' ? q.promptPinyin : undefined,
        isHanziPrompt: Boolean(
          q.sentenceWithBlank ||
            q.drillType === 'hanzi-to-arabic' ||
            q.drillType === 'hanzi-to-pinyin' ||
            q.drillType === 'sentence-hanzi-to-arabic' ||
            q.drillType === 'true-false'
        ),
        userAnswer: rec?.userDisplay ?? 'Not answered',
        correctAnswer: expectedAnswer,
        correctPinyin: q.correctPinyinDisplay,
        correctedHanzi:
          q.drillType === 'true-false' && !q.isStatementTrue ? q.correctedHanzi : undefined,
        correctedPinyin:
          q.drillType === 'true-false' && !q.isStatementTrue ? q.correctedPinyin : undefined,
        explanation: noteParts.length > 0 ? noteParts.join(' ') : undefined,
        audioText: q.audioText,
      });
      return acc;
    }, []);

    return (
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="mx-auto max-w-4xl px-4 sm:px-6 py-10 space-y-8"
      >
        <WrongQuestionsSummaryModal
          isOpen={showWrongSummaryModal}
          contextLabel={`${sessionContextLabel} · ${sessionTitle}`}
          totalQuestions={total}
          wrongItems={wrongSummaryItems}
          showPinyin={showPinyin}
          onRetryWrong={handleRetryWrongQuestions}
          onClose={() => setShowWrongSummaryModal(false)}
        />

        {/* Overall score summary card */}
        <div className="neo-frame rounded-xl p-8 text-center space-y-6 bg-white dark:bg-[#1E1C1A]">
          <div className="mx-auto cinnabar-seal w-16 h-16 rounded-lg flex items-center justify-center bg-[#B91C1C]/5 dark:bg-[#EF4444]/10">
            <Award className="w-8 h-8 text-[#B91C1C] dark:text-[#EF4444]" />
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#57534E] dark:text-[#A8A29E]">
              {sessionContextLabel} · {sessionTitle}
            </p>
            <h1 className="text-3xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
              Session Complete —{' '}
              <span className="tabular-nums text-[#B91C1C] dark:text-[#EF4444]">
                {scorePercent}%
              </span>
            </h1>

            {(source.kind === 'mistakes' || isWrongRetryMode) && correctTotal > 0 && (
              <p className="text-xs font-semibold text-[#15803D] dark:text-[#22C55E] pt-1">
                {correctTotal} mastered {correctTotal === 1 ? 'item was' : 'items were'} automatically
                updated in your mistakes list.
              </p>
            )}

            {syncSavedMessage && (
              <p className="text-xs font-semibold text-[#15803D] dark:text-[#22C55E] pt-1">
                {syncSavedMessage}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 max-w-xl mx-auto pt-2">
            <div className="rounded-lg border border-[#1C1917]/10 dark:border-[#F5F2EB]/10 p-3.5 bg-[#F9F6F0] dark:bg-[#121110]">
              <p className="text-xs text-[#57534E] dark:text-[#A8A29E] mb-1">Total</p>
              <p className="text-xl font-bold tabular-nums">{total}</p>
            </div>
            <div className="rounded-lg border border-[#15803D]/25 dark:border-[#22C55E]/25 p-3.5 bg-[#15803D]/8 dark:bg-[#22C55E]/10">
              <p className="text-xs text-[#15803D] dark:text-[#22C55E] mb-1">Correct</p>
              <p className="text-xl font-bold tabular-nums text-[#15803D] dark:text-[#22C55E]">
                {correctTotal}
              </p>
            </div>
            <div className="rounded-lg border border-[#B91C1C]/25 dark:border-[#EF4444]/25 p-3.5 bg-[#B91C1C]/8 dark:bg-[#EF4444]/10">
              <p className="text-xs text-[#B91C1C] dark:text-[#EF4444] mb-1">Incorrect</p>
              <p className="text-xl font-bold tabular-nums text-[#B91C1C] dark:text-[#EF4444]">
                {wrongTotal}
              </p>
            </div>
            <div className="rounded-lg border border-[#D97706]/25 dark:border-[#F59E0B]/25 p-3.5 bg-[#D97706]/8 dark:bg-[#F59E0B]/10">
              <p className="text-xs text-[#D97706] dark:text-[#F59E0B] mb-1">Duration</p>
              <p className="text-xl font-bold tabular-nums text-[#92400E] dark:text-[#F59E0B]">
                {formatStopwatch(elapsedSeconds)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {wrongSummaryItems.length > 0 && (
              <button
                type="button"
                onClick={() => setShowWrongSummaryModal(true)}
                className="inline-flex items-center gap-2 px-5 py-3 min-h-[46px] rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] dark:bg-[#EF4444] dark:hover:bg-[#DC2626] text-white text-sm font-bold transition-colors cursor-pointer"
              >
                <AlertCircle className="w-4 h-4" />
                <span>Wrong Questions Summary ({wrongSummaryItems.length})</span>
              </button>
            )}

            {(source.kind !== 'mistakes' || remainingMistakesCount > 0) && (
              <button
                type="button"
                onClick={handleRestart}
                className={`inline-flex items-center gap-2 px-6 py-3 min-h-[46px] rounded-lg text-sm font-bold transition-colors cursor-pointer ${
                  wrongSummaryItems.length > 0
                    ? 'border border-[#B91C1C]/35 dark:border-[#EF4444]/40 bg-[#B91C1C]/8 dark:bg-[#EF4444]/12 text-[#B91C1C] dark:text-[#EF4444] hover:bg-[#B91C1C]/15'
                    : 'bg-[#B91C1C] hover:bg-[#991B1B] dark:bg-[#EF4444] dark:hover:bg-[#DC2626] text-white'
                }`}
              >
                <RotateCcw className="w-4 h-4" />
                <span>
                  {source.kind === 'mistakes'
                    ? `Review Remaining Mistakes (${remainingMistakesCount})`
                    : isWrongRetryMode
                      ? 'Retry Full Drill'
                      : 'Retry Drill'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExitClick}
              className="inline-flex items-center gap-2 px-6 py-3 min-h-[46px] rounded-lg border border-[#1C1917]/15 dark:border-[#F5F2EB]/15 bg-[#F9F6F0] dark:bg-[#121110] hover:border-[#B91C1C]/40 text-sm font-bold transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>
                {source.kind === 'chapter'
                  ? 'Back to Chapter Hub'
                  : source.kind === 'custom'
                    ? 'Back to Custom Quiz Builder'
                    : 'Back to Home'}
              </span>
            </button>
          </div>
        </div>

        {/* Detailed per-question review */}
        <div className="rounded-xl border border-[#1C1917]/10 dark:border-[#F5F2EB]/10 bg-white dark:bg-[#1E1C1A] p-6 sm:p-8 space-y-5">
          <h2 className="text-lg font-bold text-[#1C1917] dark:text-[#F5F2EB] border-b border-[#1C1917]/10 dark:border-[#F5F2EB]/10 pb-4">
            Answer Review
          </h2>

          <div className="divide-y divide-[#1C1917]/8 dark:divide-[#F5F2EB]/8">
            {questions.map((q, idx) => {
              const rec = answers[q.id];
              const isRight = Boolean(rec?.isCorrect);
              const isFillBlank = q.drillType === 'fill-in-blank' && Boolean(q.sentenceWithBlank);
              const blankParts = isFillBlank ? (q.sentenceWithBlank ?? '').split('____') : [];
              const targetBlank = q.targetBlank ?? q.correctDisplay;
              const wrongUserChoice =
                !isRight && rec?.userDisplay && rec.userDisplay !== 'Not answered'
                  ? rec.userDisplay
                  : null;

              return (
                <div key={q.id} className="py-4 flex items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E] dark:text-[#A8A29E]">
                      <span className="tabular-nums font-bold">Question {idx + 1}</span>
                      <span aria-hidden="true">·</span>
                      <span>{DRILL_METADATA[q.drillType].titleAr}</span>
                      {source.kind !== 'chapter' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{chapterTitleMap.get(q.chapterId) ?? `Chapter ${q.chapterId}`}</span>
                        </>
                      )}
                    </div>

                    {isFillBlank && blankParts.length >= 2 ? (
                      <div className="space-y-1">
                        <div
                          dir="ltr"
                          className="font-hanzi text-lg sm:text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB] flex flex-wrap items-center justify-start gap-1"
                        >
                          <span>{blankParts[0]}</span>
                          <span className="inline-flex items-center gap-1 mx-0.5">
                            {wrongUserChoice && (
                              <span className="line-through decoration-2 text-[#B91C1C] dark:text-[#EF4444] bg-[#B91C1C]/10 dark:bg-[#EF4444]/15 px-1.5 py-0.5 rounded">
                                {wrongUserChoice}
                              </span>
                            )}
                            <span className="text-[#15803D] dark:text-[#22C55E] bg-[#15803D]/12 dark:bg-[#22C55E]/18 px-2 py-0.5 rounded border border-[#15803D]/30 dark:border-[#22C55E]/35">
                              {targetBlank}
                            </span>
                          </span>
                          <span>{blankParts.slice(1).join('____')}</span>
                        </div>
                        <p className="text-xs text-[#57534E] dark:text-[#A8A29E]">
                          Meaning: {q.promptPrimary}
                        </p>
                      </div>
                    ) : (
                      <p className="text-base font-bold text-[#1C1917] dark:text-[#F5F2EB] break-words">
                        {q.sentenceWithBlank ?? q.promptPrimary}
                      </p>
                    )}

                      {q.drillType === 'true-false' ? (
                        <div className="space-y-1.5 pt-1 text-xs">
                          <p className="text-[#57534E] dark:text-[#A8A29E]">
                            Your answer:{' '}
                            <strong
                              className={
                                isRight
                                  ? 'text-[#15803D] dark:text-[#22C55E]'
                                  : 'text-[#B91C1C] dark:text-[#EF4444]'
                              }
                            >
                              {rec?.userDisplay ?? 'Not answered'}
                            </strong>
                            <span className="mx-1.5 text-[#1C1917]/25 dark:text-[#F5F2EB]/25">·</span>
                            Correct verdict:{' '}
                            <strong
                              className={
                                q.isStatementTrue
                                  ? 'text-[#15803D] dark:text-[#22C55E]'
                                  : 'text-[#B91C1C] dark:text-[#EF4444]'
                              }
                            >
                              {q.isStatementTrue ? 'TRUE' : 'FALSE'}
                            </strong>
                          </p>

                          {!q.isStatementTrue && q.correctedHanzi && (
                            <p className="text-[#15803D] dark:text-[#22C55E]">
                              Corrected sentence:{' '}
                              <strong className="font-hanzi text-sm">{q.correctedHanzi}</strong>
                              {showPinyin && q.correctedPinyin && (
                                <span className="font-pinyin ml-2 text-[#57534E] dark:text-[#A8A29E]">
                                  ({q.correctedPinyin})
                                </span>
                              )}
                            </p>
                          )}

                          {q.explanation && (
                            <p className="text-[#57534E] dark:text-[#A8A29E] leading-relaxed">
                              {q.explanation}
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="text-xs space-y-1 pt-1">
                          <p className="text-[#57534E] dark:text-[#A8A29E]">
                            Your answer:{' '}
                            <strong
                              className={
                                isRight
                                  ? 'text-[#15803D] dark:text-[#22C55E]'
                                  : 'text-[#B91C1C] dark:text-[#EF4444]'
                              }
                            >
                              {rec?.userDisplay ?? 'Not answered'}
                            </strong>
                          </p>

                          {!isRight && (
                            <p className="text-[#15803D] dark:text-[#22C55E]">
                              Correct answer: <strong>{q.correctDisplay}</strong>
                              {showPinyin && q.correctPinyinDisplay && (
                                <span className="font-pinyin ml-2 text-[#57534E] dark:text-[#A8A29E]">
                                  ({q.correctPinyinDisplay})
                                </span>
                              )}
                            </p>
                          )}
                        </div>
                      )}
                  </div>

                  <div className="shrink-0 mt-1 flex flex-col items-end gap-2">
                    {isRight ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#15803D] dark:text-[#22C55E]">
                        <CheckCircle2 className="w-5 h-5" />
                        <span>Correct</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#B91C1C] dark:text-[#EF4444]">
                        <XCircle className="w-5 h-5" />
                        <span>Incorrect</span>
                      </span>
                    )}

                    {q.audioText && (
                      <SpeakChineseButton text={q.audioText} compact showSlow={false} />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </motion.section>
    );
  }

  const progressRatio = Math.round(((currentIndex + 1) / questions.length) * 100);
  const canProceedPractice = isCurrentLocked;
  const isLastQuestion = currentIndex === questions.length - 1;

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="mx-auto max-w-4xl px-4 sm:px-6 py-8 sm:py-10 space-y-6"
    >
      {/* Session header with live stopwatch */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1C1917]/10 dark:border-[#F5F2EB]/10 pb-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleExitClick}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-md border border-[#1C1917]/15 dark:border-[#F5F2EB]/15 bg-white dark:bg-[#1E1C1A] text-xs font-bold hover:border-[#B91C1C]/40 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Exit</span>
          </button>

          <div>
            <p className="text-xs text-[#57534E] dark:text-[#A8A29E]">{sessionContextLabel}</p>
            <h1 className="text-base sm:text-lg font-bold text-[#1C1917] dark:text-[#F5F2EB]">
              {sessionTitle}
              {isMultiDrillSession && currentQuestion && (
                <span className="text-xs font-normal text-[#57534E] dark:text-[#A8A29E] ml-2">
                  ({DRILL_METADATA[currentQuestion.drillType].titleAr})
                </span>
              )}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div
            aria-label="Elapsed session time"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#1C1917]/12 dark:border-[#F5F2EB]/12 bg-white dark:bg-[#1E1C1A] text-xs sm:text-sm font-bold tabular-nums text-[#D97706] dark:text-[#F59E0B]"
          >
            <Clock className="w-4 h-4 shrink-0" />
            <span>{formatStopwatch(elapsedSeconds)}</span>
          </div>

          <div className="text-xs sm:text-sm font-bold tabular-nums text-[#1C1917] dark:text-[#F5F2EB]">
            Question {currentIndex + 1} of {questions.length}
          </div>
        </div>
      </div>

      {/* Progress bar */}
      <div className="h-1.5 w-full rounded-full bg-[#1C1917]/10 dark:bg-[#F5F2EB]/10 overflow-hidden">
        <div
          className="h-full bg-[#B91C1C] dark:bg-[#EF4444] transition-all duration-200"
          style={{ width: `${progressRatio}%` }}
        />
      </div>

      {/* Free question navigation bar in Exam Mode */}
      {mode === 'exam' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1C1917]/10 dark:border-[#F5F2EB]/10 bg-white dark:bg-[#1E1C1A] px-4 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {questions.map((q, idx) => {
              const answered = Boolean(answers[q.id]?.isAnswered);
              const active = idx === currentIndex;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    stopChineseSpeech();
                    setCurrentIndex(idx);
                  }}
                  className={`w-9 h-9 rounded-md text-xs font-bold tabular-nums border transition-colors ${
                    active
                      ? 'border-[#B91C1C] dark:border-[#EF4444] bg-[#B91C1C] dark:bg-[#EF4444] text-white'
                      : answered
                        ? 'border-[#D97706]/50 dark:border-[#F59E0B]/50 bg-[#D97706]/12 dark:bg-[#F59E0B]/15 text-[#92400E] dark:text-[#F59E0B]'
                        : 'border-[#1C1917]/12 dark:border-[#F5F2EB]/12 bg-[#F9F6F0] dark:bg-[#121110] text-[#57534E] dark:text-[#A8A29E] hover:border-[#1C1917]/30'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <span className="text-xs text-[#57534E] dark:text-[#A8A29E] tabular-nums">
            Answered {answeredCount} of {questions.length}
          </span>
        </div>
      )}

      {/* Active drill engine */}
      <div key={`${currentQuestion.id}-r${retryRound}`} className="pt-2">
        {currentQuestion.drillType === 'hanzi-to-arabic' && (
          <HanziToArabicDrill
            question={currentQuestion}
            mode={mode}
            showPinyin={showPinyin}
            selectedOptionId={currentRecord?.selectedOptionId}
            isLocked={isCurrentLocked}
            onSelectOption={handleSelectOption}
          />
        )}

        {currentQuestion.drillType === 'arabic-to-hanzi' && (
          <ArabicToHanziDrill
            question={currentQuestion}
            mode={mode}
            showPinyin={showPinyin}
            selectedOptionId={currentRecord?.selectedOptionId}
            isLocked={isCurrentLocked}
            onSelectOption={handleSelectOption}
          />
        )}

        {currentQuestion.drillType === 'hanzi-to-pinyin' && (
          <HanziToPinyinDrill
            question={currentQuestion}
            mode={mode}
            selectedOptionId={currentRecord?.selectedOptionId}
            isLocked={isCurrentLocked}
            onSelectOption={handleSelectOption}
          />
        )}

        {currentQuestion.drillType === 'match-2-col' && (
          <MatchingTwoColDrill
            question={currentQuestion}
            mode={mode}
            showPinyin={showPinyin}
            onComplete={handleMatchingComplete}
          />
        )}

        {currentQuestion.drillType === 'match-3-col' && (
          <MatchingThreeColDrill
            question={currentQuestion}
            mode={mode}
            onComplete={handleMatchingComplete}
          />
        )}

        {currentQuestion.drillType === 'listening' && (
          <ListeningDrill
            question={currentQuestion}
            mode={mode}
            showPinyin={showPinyin}
            selectedOptionId={currentRecord?.selectedOptionId}
            isLocked={isCurrentLocked}
            onSelectOption={handleSelectOption}
          />
        )}

        {(currentQuestion.drillType === 'sentence-hanzi-to-arabic' ||
          currentQuestion.drillType === 'sentence-arabic-to-hanzi') && (
          <SentenceTranslationDrill
            question={currentQuestion}
            mode={mode}
            showPinyin={showPinyin}
            selectedOptionId={currentRecord?.selectedOptionId}
            isLocked={isCurrentLocked}
            onSelectOption={handleSelectOption}
          />
        )}

        {currentQuestion.drillType === 'sentence-builder' && (
          <SentenceBuilderDrill
            question={currentQuestion}
            mode={mode}
            showPinyin={showPinyin}
            assembledTileIds={currentRecord?.assembledTileIds ?? []}
            isLocked={isCurrentLocked}
            onUpdateTiles={handleUpdateBuilderTiles}
            onPracticeCheck={handlePracticeBuilderCheck}
          />
        )}

        {currentQuestion.drillType === 'fill-in-blank' && (
          <FillInBlankDrill
            question={currentQuestion}
            mode={mode}
            showPinyin={showPinyin}
            selectedOptionId={currentRecord?.selectedOptionId}
            isLocked={isCurrentLocked}
            onSelectOption={handleSelectOption}
          />
        )}

        {currentQuestion.drillType === 'true-false' && (
          <TrueFalseDrill
            question={currentQuestion}
            mode={mode}
            showPinyin={showPinyin}
            selectedOptionId={currentRecord?.selectedOptionId}
            isLocked={isCurrentLocked}
            onSelectOption={handleSelectOption}
          />
        )}
      </div>

      {/* Instant feedback card in Practice Mode for multiple-choice drills */}
      {mode === 'practice' &&
        isCurrentLocked &&
        currentQuestion.drillType !== 'sentence-builder' &&
        currentQuestion.drillType !== 'fill-in-blank' &&
        currentQuestion.drillType !== 'true-false' && (
          <div
            className={`rounded-xl border p-4 flex items-start justify-between gap-3 ${
              currentRecord?.isCorrect
                ? 'border-[#15803D]/35 dark:border-[#22C55E]/40 bg-[#15803D]/10 dark:bg-[#22C55E]/12 text-[#15803D] dark:text-[#22C55E]'
                : 'border-[#B91C1C]/35 dark:border-[#EF4444]/40 bg-[#B91C1C]/10 dark:bg-[#EF4444]/12 text-[#B91C1C] dark:text-[#EF4444]'
            }`}
          >
            <div className="flex items-start gap-3">
              {currentRecord?.isCorrect ? (
                <CheckCircle2 className="w-5 h-5 mt-0.5 shrink-0" />
              ) : (
                <XCircle className="w-5 h-5 mt-0.5 shrink-0" />
              )}
              <div className="space-y-1 text-sm">
                <p className="font-bold">
                  {currentRecord?.isCorrect
                    ? 'Correct! Well done.'
                    : 'Incorrect — review the correct answer below:'}
                </p>
                {!currentRecord?.isCorrect && (
                  <p className="text-[#1C1917] dark:text-[#F5F2EB]">
                    Correct answer: <strong>{currentQuestion.correctDisplay}</strong>
                    {showPinyin && currentQuestion.correctPinyinDisplay && (
                      <span className="font-pinyin ml-2 text-[#57534E] dark:text-[#A8A29E]">
                        ({currentQuestion.correctPinyinDisplay})
                      </span>
                    )}
                  </p>
                )}
              </div>
            </div>

            {currentQuestion.audioText &&
              (currentQuestion.drillType === 'arabic-to-hanzi' ||
                currentQuestion.drillType === 'sentence-arabic-to-hanzi') && (
                <SpeakChineseButton text={currentQuestion.audioText} compact />
              )}
          </div>
        )}

      {/* Footer navigation controls */}
      <div className="pt-4 border-t border-[#1C1917]/10 dark:border-[#F5F2EB]/10 flex flex-wrap items-center justify-between gap-3">
        {mode === 'exam' ? (
          <>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => {
                  stopChineseSpeech();
                  setCurrentIndex((i) => Math.max(0, i - 1));
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg border border-[#1C1917]/15 dark:border-[#F5F2EB]/15 bg-white dark:bg-[#1E1C1A] text-sm font-bold disabled:opacity-40"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>

              {!isLastQuestion && (
                <button
                  type="button"
                  onClick={() => {
                    stopChineseSpeech();
                    setCurrentIndex((i) => Math.min(questions.length - 1, i + 1));
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg border border-[#1C1917]/15 dark:border-[#F5F2EB]/15 bg-white dark:bg-[#1E1C1A] hover:border-[#B91C1C]/45 text-sm font-bold"
                >
                  <span>Next</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={finalizeSession}
              className="inline-flex items-center gap-2 px-6 py-2.5 min-h-[46px] rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] dark:bg-[#EF4444] dark:hover:bg-[#DC2626] text-white text-sm font-bold transition-colors"
            >
              <ClipboardCheck className="w-4 h-4" />
              <span>Submit Exam</span>
            </button>
          </>
        ) : (
          <div className="w-full flex justify-end">
            <button
              type="button"
              disabled={!canProceedPractice}
              onClick={() => {
                stopChineseSpeech();
                if (isLastQuestion) {
                  void finalizeSession();
                } else {
                  setCurrentIndex((i) => i + 1);
                }
              }}
              className="inline-flex items-center gap-2 px-7 py-3 min-h-[46px] rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] dark:bg-[#EF4444] dark:hover:bg-[#DC2626] text-white text-sm font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span>{isLastQuestion ? 'View Final Score' : 'Next Question'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </motion.section>
  );
}
