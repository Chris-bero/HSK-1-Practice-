import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ClipboardCheck,
  GraduationCap,
  Headphones,
  Layers,
  Lock,
  PenTool,
  SlidersHorizontal,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import { DRILL_METADATA } from '../data/chaptersData';
import { ChapterData, CustomQuizConfig, DrillType, QuizMode } from '../types';
import { isChapterUnlocked } from '../utils/accessControl';
import { countAvailableQuestionsForConfig } from '../utils/drillGenerators';
import { CurriculumLoadingState } from './CurriculumLoadingState';
import { LockedAccessModal } from './LockedAccessModal';

interface CustomQuizBuilderViewProps {
  onStartCustomQuiz: (config: CustomQuizConfig) => void;
  onBack: () => void;
}

const QUESTION_LIMIT_OPTIONS: { value: 10 | 20 | 40 | 'all'; label: string }[] = [
  { value: 10, label: '10 Questions' },
  { value: 20, label: '20 Questions' },
  { value: 40, label: '40 Questions' },
  { value: 'all', label: 'All' },
];

interface BuilderDrillItem {
  type: DrillType;
  numberLabel: string;
  skillLabel: string;
  difficultyLabel: 'Easy' | 'Medium' | 'Advanced';
  tone: 'jade' | 'gold' | 'cinnabar';
}

interface BuilderSkillGroup {
  id: string;
  title: string;
  accent: 'jade' | 'gold' | 'cinnabar';
  drills: BuilderDrillItem[];
}

const BUILDER_SKILL_GROUPS: BuilderSkillGroup[] = [
  {
    id: 'vocab',
    title: 'Vocabulary & Character Recognition',
    accent: 'jade',
    drills: [
      {
        type: 'hanzi-to-arabic',
        numberLabel: '01',
        skillLabel: 'Recognition',
        difficultyLabel: 'Easy',
        tone: 'jade',
      },
      {
        type: 'arabic-to-hanzi',
        numberLabel: '02',
        skillLabel: 'Recall',
        difficultyLabel: 'Easy',
        tone: 'jade',
      },
      {
        type: 'match-2-col',
        numberLabel: '05',
        skillLabel: 'Pairing',
        difficultyLabel: 'Medium',
        tone: 'gold',
      },
      {
        type: 'match-3-col',
        numberLabel: '06',
        skillLabel: 'Triple Link',
        difficultyLabel: 'Medium',
        tone: 'gold',
      },
    ],
  },
  {
    id: 'tones',
    title: 'Pronunciation, Tones & Listening',
    accent: 'gold',
    drills: [
      {
        type: 'hanzi-to-pinyin',
        numberLabel: '03',
        skillLabel: 'Pinyin & Tones',
        difficultyLabel: 'Medium',
        tone: 'gold',
      },
      {
        type: 'listening',
        numberLabel: '04',
        skillLabel: 'Audio',
        difficultyLabel: 'Medium',
        tone: 'gold',
      },
    ],
  },
  {
    id: 'sentences',
    title: 'Sentences, Translation & Grammar',
    accent: 'cinnabar',
    drills: [
      {
        type: 'sentence-hanzi-to-arabic',
        numberLabel: '07',
        skillLabel: 'Translation',
        difficultyLabel: 'Medium',
        tone: 'gold',
      },
      {
        type: 'sentence-arabic-to-hanzi',
        numberLabel: '08',
        skillLabel: 'Translation',
        difficultyLabel: 'Medium',
        tone: 'gold',
      },
      {
        type: 'fill-in-blank',
        numberLabel: '09',
        skillLabel: 'Grammar',
        difficultyLabel: 'Medium',
        tone: 'gold',
      },
      {
        type: 'sentence-builder',
        numberLabel: '10',
        skillLabel: 'Word Order',
        difficultyLabel: 'Advanced',
        tone: 'cinnabar',
      },
      {
        type: 'true-false',
        numberLabel: '11',
        skillLabel: 'Grammar Logic',
        difficultyLabel: 'Advanced',
        tone: 'cinnabar',
      },
    ],
  },
];

function getToneTextClass(tone: 'jade' | 'gold' | 'cinnabar'): string {
  if (tone === 'jade') return 'text-[#15803D] dark:text-[#22C55E]';
  if (tone === 'gold') return 'text-[#B45309] dark:text-[#F59E0B]';
  return 'text-[#B91C1C] dark:text-[#EF4444]';
}

export function CustomQuizBuilderView({
  onStartCustomQuiz,
  onBack,
}: CustomQuizBuilderViewProps) {
  const {
    unlockedAccess,
    chapters,
    isHydratingChapters,
    curriculumLoadError,
    ensureUnlockedChaptersLoaded,
  } = useApp();
  const [lockedChapterModal, setLockedChapterModal] = useState<ChapterData | null>(null);

  useEffect(() => {
    void ensureUnlockedChaptersLoaded();
  }, [ensureUnlockedChaptersLoaded]);

  const populatedUnlockedChapterIds = useMemo(
    () =>
      chapters
        .filter(
          (ch) =>
            ((ch.vocabCount ?? ch.vocab.length) > 0 ||
              (ch.sentenceCount ?? ch.sentences.length) > 0) &&
            isChapterUnlocked(unlockedAccess, ch.id)
        )
        .map((ch) => ch.id),
    [chapters, unlockedAccess]
  );

  const [selectedChapterIds, setSelectedChapterIds] = useState<number[]>(
    populatedUnlockedChapterIds
  );
  const [drillScope, setDrillScope] = useState<DrillType | 'all'>('all');
  const [questionLimit, setQuestionLimit] = useState<10 | 20 | 40 | 'all'>(20);
  const [mode, setMode] = useState<QuizMode>('practice');

  useEffect(() => {
    setSelectedChapterIds((prev) => {
      const stillValid = prev.filter((id) => populatedUnlockedChapterIds.includes(id));
      return stillValid.length > 0 ? stillValid : populatedUnlockedChapterIds;
    });
  }, [populatedUnlockedChapterIds]);

  const availableQuestionsCount = useMemo(
    () => countAvailableQuestionsForConfig(chapters, selectedChapterIds, drillScope),
    [chapters, selectedChapterIds, drillScope]
  );

  const effectiveQuestionCount =
    questionLimit === 'all'
      ? availableQuestionsCount
      : Math.min(availableQuestionsCount, questionLimit);

  const allPopulatedSelected =
    populatedUnlockedChapterIds.length > 0 &&
    populatedUnlockedChapterIds.every((id) => selectedChapterIds.includes(id));

  const toggleChapter = (chapter: ChapterData) => {
    if (!isChapterUnlocked(unlockedAccess, chapter.id)) {
      setLockedChapterModal(chapter);
      return;
    }
    setSelectedChapterIds((prev) =>
      prev.includes(chapter.id) ? prev.filter((id) => id !== chapter.id) : [...prev, chapter.id]
    );
  };

  const handleSelectAllPopulated = () => {
    setSelectedChapterIds(populatedUnlockedChapterIds);
  };

  const handleClearChapters = () => {
    setSelectedChapterIds([]);
  };

  const canStart = selectedChapterIds.length > 0 && availableQuestionsCount > 0;

  const handleLaunch = () => {
    if (!canStart) return;
    onStartCustomQuiz({
      chapterIds: selectedChapterIds,
      drillScope,
      questionLimit,
      mode,
    });
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="mx-auto max-w-6xl px-4 sm:px-6 py-10 space-y-8"
    >
      {/* Header & Back Button */}
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#57534E] dark:text-[#A8A29E] hover:text-[#B91C1C] dark:hover:text-[#EF4444] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </button>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#1C1917]/10 dark:border-[#F5F2EB]/10 pb-6">
          <div className="flex items-center gap-4">
            <span className="cinnabar-seal w-14 h-14 rounded-lg flex items-center justify-center bg-white dark:bg-[#1E1C1A] shrink-0">
              <SlidersHorizontal className="w-6 h-6 text-[#B91C1C] dark:text-[#EF4444]" />
            </span>
            <div>
              <div className="flex items-center gap-2 text-xs text-[#57534E] dark:text-[#A8A29E] mb-1">
                <span>Custom Quiz Builder</span>
                <span aria-hidden="true">·</span>
                <span>Multi-Chapter &amp; Multi-Skill</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                Configure Your Practice Session
              </h1>
            </div>
          </div>

          <p className="text-sm text-[#57534E] dark:text-[#A8A29E] max-w-md">
            Select one or more chapters, choose a specific skill or all 11 drill modes, and run in
            Practice or Exam mode.
          </p>
        </div>
      </div>

      {(isHydratingChapters || curriculumLoadError) && (
        <CurriculumLoadingState
          compact
          title="Loading unlocked chapters into memory..."
          subtitle="Fetching chapter vocabulary and sentences for custom question counts."
          error={curriculumLoadError}
          onRetry={() => void ensureUnlockedChaptersLoaded()}
        />
      )}

      {/* 1. Chapter Selection */}
      <div className="rounded-xl border border-[#1C1917]/10 dark:border-[#F5F2EB]/10 bg-white dark:bg-[#1E1C1A] p-6 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1C1917]/8 dark:border-[#F5F2EB]/8 pb-4">
          <div>
            <h2 className="text-lg font-bold text-[#1C1917] dark:text-[#F5F2EB]">
              1. Select Chapters
            </h2>
            <p className="text-xs text-[#57534E] dark:text-[#A8A29E] mt-0.5 tabular-nums">
              Selected: {selectedChapterIds.length} of {populatedUnlockedChapterIds.length} unlocked
              chapters
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSelectAllPopulated}
              disabled={allPopulatedSelected}
              className="px-3.5 py-2 min-h-[38px] rounded-md border border-[#1C1917]/15 dark:border-[#F5F2EB]/15 bg-[#F9F6F0] dark:bg-[#121110] text-xs font-bold text-[#1C1917] dark:text-[#F5F2EB] hover:border-[#B91C1C]/45 disabled:opacity-45 transition-colors"
            >
              Select All
            </button>
            <button
              type="button"
              onClick={handleClearChapters}
              disabled={selectedChapterIds.length === 0}
              className="px-3.5 py-2 min-h-[38px] rounded-md border border-[#1C1917]/12 dark:border-[#F5F2EB]/12 text-xs font-semibold text-[#57534E] dark:text-[#A8A29E] hover:text-[#B91C1C] dark:hover:text-[#EF4444] disabled:opacity-40 transition-colors"
            >
              Clear Selection
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {chapters.map((chapter) => {
            const vocabCount = chapter.vocabCount ?? chapter.vocab.length;
            const sentenceCount = chapter.sentenceCount ?? chapter.sentences.length;
            const isEmpty = vocabCount === 0 && sentenceCount === 0;
            const isUnlocked = isChapterUnlocked(unlockedAccess, chapter.id);
            const isSelected = isUnlocked && selectedChapterIds.includes(chapter.id);

            return (
              <button
                key={chapter.id}
                type="button"
                disabled={isUnlocked && isEmpty}
                onClick={() => toggleChapter(chapter)}
                aria-pressed={isSelected}
                className={`text-left rounded-xl border p-4 flex items-center justify-between gap-3 transition-all duration-150 ${
                  !isUnlocked
                    ? 'border-[#D97706]/25 dark:border-[#F59E0B]/25 bg-[#F2ECE1]/65 dark:bg-[#181614] hover:border-[#D97706]/55'
                    : isEmpty
                      ? 'border-[#1C1917]/8 dark:border-[#F5F2EB]/8 bg-[#F2ECE1]/45 dark:bg-[#181614] opacity-55 cursor-not-allowed'
                      : isSelected
                        ? 'border-[#B91C1C] dark:border-[#EF4444] bg-[#B91C1C]/7 dark:bg-[#EF4444]/12 ring-1 ring-[#B91C1C]/25 dark:ring-[#EF4444]/25'
                        : 'border-[#1C1917]/12 dark:border-[#F5F2EB]/12 bg-[#F9F6F0]/60 dark:bg-[#121110]/60 hover:border-[#B91C1C]/40'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`font-hanzi w-9 h-9 rounded-md border flex items-center justify-center text-sm font-bold shrink-0 ${
                      !isUnlocked
                        ? 'border-[#D97706]/35 bg-[#D97706]/10 text-[#B45309] dark:text-[#F59E0B]'
                        : isSelected
                          ? 'border-[#B91C1C] dark:border-[#EF4444] bg-[#B91C1C] dark:bg-[#EF4444] text-white'
                          : 'border-[#1C1917]/12 dark:border-[#F5F2EB]/12 bg-white dark:bg-[#1E1C1A] text-[#1C1917] dark:text-[#F5F2EB]'
                    }`}
                  >
                    {chapter.chineseNumeral}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#1C1917] dark:text-[#F5F2EB] truncate">
                      {chapter.titleAr}
                    </p>
                    <p className="text-xs text-[#57534E] dark:text-[#A8A29E] truncate tabular-nums">
                      {!isUnlocked
                        ? 'Locked · Click to unlock'
                        : isEmpty
                          ? 'Coming soon'
                          : `${vocabCount} vocab · ${sentenceCount} sentences`}
                    </p>
                  </div>
                </div>

                {!isUnlocked ? (
                  <Lock className="w-4 h-4 text-[#B45309] dark:text-[#F59E0B] shrink-0" />
                ) : (
                  !isEmpty && (
                    <span
                      className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                        isSelected
                          ? 'border-[#B91C1C] dark:border-[#EF4444] bg-[#B91C1C] dark:bg-[#EF4444] text-white'
                          : 'border-[#1C1917]/25 dark:border-[#F5F2EB]/25 bg-white dark:bg-[#1E1C1A]'
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5" />}
                    </span>
                  )
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Drill Skill Scope */}
      <div className="rounded-xl border border-[#1C1917]/10 dark:border-[#F5F2EB]/10 bg-white dark:bg-[#1E1C1A] p-6 sm:p-7 space-y-6">
        <div className="border-b border-[#1C1917]/8 dark:border-[#F5F2EB]/8 pb-4">
          <h2 className="text-lg font-bold text-[#1C1917] dark:text-[#F5F2EB]">
            2. Select Drill Skill
          </h2>
          <p className="text-xs text-[#57534E] dark:text-[#A8A29E] mt-0.5">
            Combine all 11 drill modes together or target a single skill from the 3 domains below.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setDrillScope('all')}
          className={`w-full text-left rounded-xl border p-4 sm:p-5 flex items-center justify-between gap-4 transition-all duration-150 ${
            drillScope === 'all'
              ? 'border-[#B91C1C] dark:border-[#EF4444] bg-[#B91C1C]/7 dark:bg-[#EF4444]/12 ring-1 ring-[#B91C1C]/25 dark:ring-[#EF4444]/25'
              : 'border-[#1C1917]/12 dark:border-[#F5F2EB]/12 bg-[#F9F6F0]/60 dark:bg-[#121110]/60 hover:border-[#B91C1C]/40'
          }`}
        >
          <div className="flex items-center gap-3.5">
            <span className="w-10 h-10 rounded-lg border border-[#D97706]/30 dark:border-[#F59E0B]/30 bg-[#D97706]/10 dark:bg-[#F59E0B]/12 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5 text-[#B45309] dark:text-[#F59E0B]" />
            </span>
            <div>
              <p className="text-sm sm:text-base font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                All 11 Drill Modes (Full Curriculum Mix)
              </p>
              <p className="text-xs text-[#57534E] dark:text-[#A8A29E] mt-0.5">
                Balanced blend of vocabulary, Pinyin tones, listening, matching, translation,
                grammar blanks, sentence builder, and True/False
              </p>
            </div>
          </div>
          <span className="text-xs font-bold tabular-nums text-[#57534E] dark:text-[#A8A29E] shrink-0">
            {countAvailableQuestionsForConfig(chapters, selectedChapterIds, 'all')} Qs
          </span>
        </button>

        {/* Grouped Skill Domains */}
        <div className="space-y-6">
          {BUILDER_SKILL_GROUPS.map((group) => {
            const GroupIcon =
              group.accent === 'jade'
                ? BookOpen
                : group.accent === 'gold'
                  ? Headphones
                  : PenTool;

            return (
              <div key={group.id} className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider ${getToneTextClass(
                      group.accent
                    )}`}
                  >
                    <GroupIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>{group.title}</span>
                  </div>
                  <span className="text-[11px] font-medium text-[#57534E] dark:text-[#A8A29E] tabular-nums">
                    {group.drills.length} modes
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {group.drills.map((item) => {
                    const meta = DRILL_METADATA[item.type];
                    const countForDrill = countAvailableQuestionsForConfig(
                      chapters,
                      selectedChapterIds,
                      item.type
                    );
                    const isSelected = drillScope === item.type;

                    return (
                      <button
                        key={item.type}
                        type="button"
                        onClick={() => setDrillScope(item.type)}
                        className={`text-left rounded-xl border p-4 flex flex-col justify-between gap-2.5 transition-all duration-150 ${
                          isSelected
                            ? 'border-[#B91C1C] dark:border-[#EF4444] bg-[#B91C1C]/7 dark:bg-[#EF4444]/12 ring-1 ring-[#B91C1C]/25 dark:ring-[#EF4444]/25'
                            : 'border-[#1C1917]/12 dark:border-[#F5F2EB]/12 bg-[#F9F6F0]/55 dark:bg-[#121110]/55 hover:border-[#B91C1C]/40 dark:hover:border-[#EF4444]/40'
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                            <span className="flex items-center gap-1.5 text-[#57534E] dark:text-[#A8A29E]">
                              <strong className="text-[#1C1917]/80 dark:text-[#F5F2EB]/80">
                                {item.numberLabel}
                              </strong>
                              <span aria-hidden="true">·</span>
                              <span>{item.skillLabel}</span>
                              <span aria-hidden="true">·</span>
                              <strong className={getToneTextClass(item.tone)}>
                                {item.difficultyLabel}
                              </strong>
                            </span>
                            <span className="font-bold text-[#1C1917] dark:text-[#F5F2EB] shrink-0">
                              {countForDrill} Qs
                            </span>
                          </div>
                          <p className="text-sm font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                            {meta.titleAr}
                          </p>
                          <p className="text-xs text-[#57534E] dark:text-[#A8A29E] line-clamp-2 leading-relaxed">
                            {meta.descriptionAr}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Question Limit & 4. Session Mode */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-[#1C1917]/10 dark:border-[#F5F2EB]/10 bg-white dark:bg-[#1E1C1A] p-6 space-y-4">
          <h2 className="text-base font-bold text-[#1C1917] dark:text-[#F5F2EB]">
            3. Question Count
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {QUESTION_LIMIT_OPTIONS.map((opt) => {
              const active = questionLimit === opt.value;
              return (
                <button
                  key={String(opt.value)}
                  type="button"
                  onClick={() => setQuestionLimit(opt.value)}
                  className={`py-3 px-3 min-h-[46px] rounded-lg border text-sm font-bold transition-colors ${
                    active
                      ? 'border-[#B91C1C] dark:border-[#EF4444] bg-[#B91C1C] dark:bg-[#EF4444] text-white'
                      : 'border-[#1C1917]/12 dark:border-[#F5F2EB]/12 bg-[#F9F6F0] dark:bg-[#121110] text-[#1C1917] dark:text-[#F5F2EB] hover:border-[#B91C1C]/40'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-[#1C1917]/10 dark:border-[#F5F2EB]/10 bg-white dark:bg-[#1E1C1A] p-6 space-y-4">
          <h2 className="text-base font-bold text-[#1C1917] dark:text-[#F5F2EB]">
            4. Session Mode
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setMode('practice')}
              className={`p-3.5 rounded-lg border text-left transition-all ${
                mode === 'practice'
                  ? 'border-[#15803D] dark:border-[#22C55E] bg-[#15803D]/10 dark:bg-[#22C55E]/15 text-[#15803D] dark:text-[#22C55E]'
                  : 'border-[#1C1917]/12 dark:border-[#F5F2EB]/12 bg-[#F9F6F0] dark:bg-[#121110] text-[#57534E] dark:text-[#A8A29E]'
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-sm mb-1">
                <GraduationCap className="w-4 h-4 shrink-0" />
                <span>Practice Mode</span>
              </div>
              <p className="text-xs opacity-85">Instant grading and feedback after each item</p>
            </button>

            <button
              type="button"
              onClick={() => setMode('exam')}
              className={`p-3.5 rounded-lg border text-left transition-all ${
                mode === 'exam'
                  ? 'border-[#B91C1C] dark:border-[#EF4444] bg-[#B91C1C]/10 dark:bg-[#EF4444]/15 text-[#B91C1C] dark:text-[#EF4444]'
                  : 'border-[#1C1917]/12 dark:border-[#F5F2EB]/12 bg-[#F9F6F0] dark:bg-[#121110] text-[#57534E] dark:text-[#A8A29E]'
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-sm mb-1">
                <ClipboardCheck className="w-4 h-4 shrink-0" />
                <span>Exam Mode</span>
              </div>
              <p className="text-xs opacity-85">Free navigation with full review upon submission</p>
            </button>
          </div>
        </div>
      </div>

      {/* Launch Bar */}
      <div className="neo-frame rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-[#1E1C1A]">
        <div className="space-y-1">
          <p className="text-xs text-[#57534E] dark:text-[#A8A29E]">Custom Session Summary</p>
          <p className="text-base font-bold text-[#1C1917] dark:text-[#F5F2EB] tabular-nums">
            {canStart
              ? `Ready to start ${effectiveQuestionCount} questions (of ${availableQuestionsCount} available) in ${
                  mode === 'practice' ? 'Practice Mode' : 'Exam Mode'
                }`
              : 'Please select at least one available chapter to begin'}
          </p>
        </div>

        <button
          type="button"
          disabled={!canStart}
          onClick={handleLaunch}
          className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 min-h-[48px] rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] dark:bg-[#EF4444] dark:hover:bg-[#DC2626] text-white font-bold text-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
        >
          <span>Start Custom Session</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
      <LockedAccessModal
        isOpen={Boolean(lockedChapterModal)}
        itemTitle={
          lockedChapterModal
            ? `${lockedChapterModal.titleAr} (第${lockedChapterModal.id}课)`
            : ''
        }
        itemType="chapter"
        onClose={() => setLockedChapterModal(null)}
      />
    </motion.section>
  );
}
