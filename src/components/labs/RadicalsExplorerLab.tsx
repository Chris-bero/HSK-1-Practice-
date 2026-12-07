import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Lightbulb,
  PenTool,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
  Volume2,
  XCircle,
} from 'lucide-react';
import { STORAGE_KEYS } from '../../config/appConfig';
import { useApp } from '../../context/AppContext';
import { HSK_RADICALS_DATA, RadicalItem } from '../../data/radicalsData';
import { ChapterData } from '../../types';
import { isChapterUnlocked } from '../../utils/accessControl';
import { speakChinese } from '../../utils/speech';
import { CurriculumLoadingState } from '../CurriculumLoadingState';
import { RadicalIllustration } from './RadicalIllustration';

interface RadicalsExplorerLabProps {
  onPracticeWord: (chapterId: number, wordId: string, matchedChar: string) => void;
}

type LabMode = 'explore' | 'drills';
type RadicalDrillType = 'meaning' | 'multiselect';

interface MatchedVocabWord {
  chapterId: number;
  wordId: string;
  hanzi: string;
  pinyin: string;
  meaningEn: string;
  matchedChars: string[];
}

interface CharTileInfo {
  char: string;
  pinyin: string;
  meaning: string;
  isTarget: boolean;
  radicalName: string;
}

interface MeaningDrillQuestion {
  radical: RadicalItem;
  options: Array<{
    radicalId: string;
    label: string;
    sublabel: string;
  }>;
}

interface MultiSelectDrillQuestion {
  radical: RadicalItem;
  tiles: CharTileInfo[];
  targetChars: string[];
}

interface MissedDrillReview {
  radicalGlyph: string;
  radicalName: string;
  prompt: string;
  userAnswer: string;
  correctAnswer: string;
  explanation: string;
}

interface RadicalsLocalStats {
  drillsCompleted: number;
  totalQuestions: number;
  totalCorrect: number;
  bestAccuracy: number;
  practicedRadicalIds: string[];
  lastPracticedAt: string | null;
}

const DEFAULT_LOCAL_STATS: RadicalsLocalStats = {
  drillsCompleted: 0,
  totalQuestions: 0,
  totalCorrect: 0,
  bestAccuracy: 0,
  practicedRadicalIds: [],
  lastPracticedAt: null,
};

const MEANING_SESSION_LENGTH = 8;
const MULTISELECT_SESSION_LENGTH = 6;

/** Curated concise glosses for single curriculum characters that appear mainly inside multi-character words */
const SINGLE_CHAR_GLOSS_FALLBACK: Record<string, { pinyin: string; meaning: string }> = {
  你: { pinyin: 'nǐ', meaning: 'you' },
  们: { pinyin: 'men', meaning: 'plural suffix' },
  他: { pinyin: 'tā', meaning: 'he / him' },
  休: { pinyin: 'xiū', meaning: 'rest' },
  作: { pinyin: 'zuò', meaning: 'work / make' },
  做: { pinyin: 'zuò', meaning: 'to do / make' },
  住: { pinyin: 'zhù', meaning: 'to live / stay' },
  件: { pinyin: 'jiàn', meaning: 'piece / item' },
  便: { pinyin: 'pián / biàn', meaning: 'convenient / cheap' },
  什: { pinyin: 'shén', meaning: 'what (in 什么)' },
  候: { pinyin: 'hòu', meaning: 'time / wait' },
  没: { pinyin: 'méi', meaning: 'not have' },
  法: { pinyin: 'fǎ', meaning: 'method / France' },
  汉: { pinyin: 'hàn', meaning: 'Chinese / Han' },
  漂: { pinyin: 'piào', meaning: 'pretty / float' },
  口: { pinyin: 'kǒu', meaning: 'mouth' },
  叫: { pinyin: 'jiào', meaning: 'to be called' },
  吗: { pinyin: 'ma', meaning: 'question particle' },
  呢: { pinyin: 'ne', meaning: 'question particle' },
  吃: { pinyin: 'chī', meaning: 'to eat' },
  喝: { pinyin: 'hē', meaning: 'to drink' },
  唱: { pinyin: 'chàng', meaning: 'to sing' },
  听: { pinyin: 'tīng', meaning: 'to listen' },
  问: { pinyin: 'wèn', meaning: 'to ask' },
  吧: { pinyin: 'ba', meaning: 'suggestion particle' },
  喂: { pinyin: 'wèi', meaning: 'hello (phone)' },
  哪: { pinyin: 'nǎ', meaning: 'which' },
  哥: { pinyin: 'gē', meaning: 'older brother' },
  同: { pinyin: 'tóng', meaning: 'same / together' },
  喜: { pinyin: 'xǐ', meaning: 'like / joy' },
  售: { pinyin: 'shòu', meaning: 'to sell' },
  员: { pinyin: 'yuán', meaning: 'staff / member' },
  号: { pinyin: 'hào', meaning: 'number / date' },
  商: { pinyin: 'shāng', meaning: 'commerce / shop' },
  回: { pinyin: 'huí', meaning: 'to return' },
  只: { pinyin: 'zhī / zhǐ', meaning: 'measure word / only' },
  和: { pinyin: 'hé', meaning: 'and / harmony' },
  可: { pinyin: 'kě', meaning: 'can / may' },
  知: { pinyin: 'zhī', meaning: 'to know' },
  名: { pinyin: 'míng', meaning: 'name' },
  司: { pinyin: 'sī', meaning: 'company / manage' },
  客: { pinyin: 'kè', meaning: 'guest' },
  菜: { pinyin: 'cài', meaning: 'vegetable / dish' },
  茶: { pinyin: 'chá', meaning: 'tea' },
  苹: { pinyin: 'píng', meaning: 'apple (in 苹果)' },
  药: { pinyin: 'yào', meaning: 'medicine' },
  请: { pinyin: 'qǐng', meaning: 'please / invite' },
  谢: { pinyin: 'xiè', meaning: 'to thank' },
  说: { pinyin: 'shuō', meaning: 'to speak' },
  话: { pinyin: 'huà', meaning: 'words / speech' },
  认: { pinyin: 'rèn', meaning: 'to recognize' },
  识: { pinyin: 'shí', meaning: 'to know / recognize' },
  读: { pinyin: 'dú', meaning: 'to read aloud' },
  课: { pinyin: 'kè', meaning: 'lesson / class' },
  谁: { pinyin: 'shéi', meaning: 'who' },
  语: { pinyin: 'yǔ', meaning: 'language' },
  女: { pinyin: 'nǚ', meaning: 'woman / female' },
  她: { pinyin: 'tā', meaning: 'she / her' },
  好: { pinyin: 'hǎo', meaning: 'good' },
  妈: { pinyin: 'mā', meaning: 'mom' },
  姐: { pinyin: 'jiě', meaning: 'older sister' },
  妹: { pinyin: 'mèi', meaning: 'younger sister' },
  奶: { pinyin: 'nǎi', meaning: 'milk / grandma' },
  桌: { pinyin: 'zhuō', meaning: 'table / desk' },
  椅: { pinyin: 'yǐ', meaning: 'chair' },
  本: { pinyin: 'běn', meaning: 'book / root' },
  校: { pinyin: 'xiào', meaning: 'school' },
  机: { pinyin: 'jī', meaning: 'machine / phone' },
  杯: { pinyin: 'bēi', meaning: 'cup / glass' },
  样: { pinyin: 'yàng', meaning: 'appearance / kind' },
  果: { pinyin: 'guǒ', meaning: 'fruit' },
  来: { pinyin: 'lái', meaning: 'to come' },
  床: { pinyin: 'chuáng', meaning: 'bed' },
  日: { pinyin: 'rì', meaning: 'sun / day' },
  明: { pinyin: 'míng', meaning: 'bright / tomorrow' },
  时: { pinyin: 'shí', meaning: 'time / hour' },
  早: { pinyin: 'zǎo', meaning: 'early / morning' },
  晚: { pinyin: 'wǎn', meaning: 'evening / late' },
  星: { pinyin: 'xīng', meaning: 'star / week' },
  昨: { pinyin: 'zuó', meaning: 'yesterday' },
  是: { pinyin: 'shì', meaning: 'to be' },
  间: { pinyin: 'jiān', meaning: 'room / between' },
  影: { pinyin: 'yǐng', meaning: 'shadow / film' },
  月: { pinyin: 'yuè', meaning: 'moon / month' },
  期: { pinyin: 'qī', meaning: 'period / week' },
  朋: { pinyin: 'péng', meaning: 'friend' },
  脑: { pinyin: 'nǎo', meaning: 'brain / computer' },
  服: { pinyin: 'fú', meaning: 'clothes / serve' },
  能: { pinyin: 'néng', meaning: 'can / able' },
  有: { pinyin: 'yǒu', meaning: 'to have' },
  胡: { pinyin: 'hú', meaning: 'alley (in 胡同)' },
  您: { pinyin: 'nín', meaning: 'you (polite)' },
  想: { pinyin: 'xiǎng', meaning: 'to think / want' },
  忙: { pinyin: 'máng', meaning: 'busy' },
  怎: { pinyin: 'zěn', meaning: 'how' },
  息: { pinyin: 'xī', meaning: 'rest / breath' },
  打: { pinyin: 'dǎ', meaning: 'to hit / play / call' },
  找: { pinyin: 'zhǎo', meaning: 'to look for' },
  接: { pinyin: 'jiē', meaning: 'to catch / pick up' },
  这: { pinyin: 'zhè', meaning: 'this' },
  边: { pinyin: 'biān', meaning: 'side / edge' },
  还: { pinyin: 'hái', meaning: 'still / also' },
  道: { pinyin: 'dào', meaning: 'road / way' },
  家: { pinyin: 'jiā', meaning: 'home / family' },
  安: { pinyin: 'ān', meaning: 'safe / peaceful' },
  宜: { pinyin: 'yi', meaning: 'suitable (in 便宜)' },
  字: { pinyin: 'zì', meaning: 'character / word' },
  它: { pinyin: 'tā', meaning: 'it' },
  饭: { pinyin: 'fàn', meaning: 'meal / cooked rice' },
  饺: { pinyin: 'jiǎo', meaning: 'dumpling' },
  看: { pinyin: 'kàn', meaning: 'to look / read' },
  睡: { pinyin: 'shuì', meaning: 'to sleep' },
  真: { pinyin: 'zhēn', meaning: 'really / true' },
  车: { pinyin: 'chē', meaning: 'vehicle / car' },
  雨: { pinyin: 'yǔ', meaning: 'rain' },
  雪: { pinyin: 'xuě', meaning: 'snow' },
  贵: { pinyin: 'guì', meaning: 'expensive' },
  货: { pinyin: 'huò', meaning: 'goods / product' },
  起: { pinyin: 'qǐ', meaning: 'to rise / get up' },
  超: { pinyin: 'chāo', meaning: 'super / exceed' },
};

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function formatDuration(ms: number): string {
  const totalSec = Math.max(1, Math.round(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${secs.toString().padStart(2, '0')}s`;
}

function loadLocalStats(studentId: string | undefined): RadicalsLocalStats {
  if (!studentId) return DEFAULT_LOCAL_STATS;
  try {
    const raw = localStorage.getItem(`${STORAGE_KEYS.RADICALS_STATS_PREFIX}${studentId}`);
    if (!raw) return DEFAULT_LOCAL_STATS;
    const parsed = JSON.parse(raw) as Partial<RadicalsLocalStats>;
    return {
      drillsCompleted: parsed.drillsCompleted ?? 0,
      totalQuestions: parsed.totalQuestions ?? 0,
      totalCorrect: parsed.totalCorrect ?? 0,
      bestAccuracy: parsed.bestAccuracy ?? 0,
      practicedRadicalIds: Array.isArray(parsed.practicedRadicalIds)
        ? parsed.practicedRadicalIds
        : [],
      lastPracticedAt: parsed.lastPracticedAt ?? null,
    };
  } catch {
    return DEFAULT_LOCAL_STATS;
  }
}

function saveLocalStats(studentId: string | undefined, stats: RadicalsLocalStats): void {
  if (!studentId) return;
  try {
    localStorage.setItem(
      `${STORAGE_KEYS.RADICALS_STATS_PREFIX}${studentId}`,
      JSON.stringify(stats)
    );
  } catch {
    // Ignore storage errors
  }
}

/** Build a fast lookup of every character -> Set of radical IDs that contain it, preventing ambiguous distractors */
function buildCharToRadicalIdsMap(): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const rad of HSK_RADICALS_DATA) {
    const allChars = [
      ...rad.matchChars,
      ...rad.bonusDrillChars.map((b) => b.char),
      ...(rad.standaloneForm ? [rad.standaloneForm] : []),
    ];
    for (const ch of allChars) {
      if (!map.has(ch)) map.set(ch, new Set());
      map.get(ch)!.add(rad.id);
    }
  }
  return map;
}

/** Build a lookup of character -> { pinyin, meaning } from bonusDrillChars + single-char fallback + curriculum vocab */
function buildCharGlossMap(chapters: ChapterData[]): Map<string, { pinyin: string; meaning: string }> {
  const map = new Map<string, { pinyin: string; meaning: string }>();
  for (const [ch, info] of Object.entries(SINGLE_CHAR_GLOSS_FALLBACK)) {
    map.set(ch, info);
  }
  for (const rad of HSK_RADICALS_DATA) {
    for (const bonus of rad.bonusDrillChars) {
      map.set(bonus.char, { pinyin: bonus.pinyin, meaning: bonus.meaning });
    }
  }
  for (const ch of chapters) {
    for (const vocab of ch.vocab) {
      const cleaned = vocab.hanzi.replace(/[^\u4e00-\u9fff]/g, '');
      if (cleaned.length === 1 && !map.has(cleaned)) {
        map.set(cleaned, { pinyin: vocab.pinyin, meaning: vocab.arabic });
      }
    }
  }
  return map;
}

function generateMeaningQuestions(priorityRadicalId?: string): MeaningDrillQuestion[] {
  const pool = [...HSK_RADICALS_DATA];
  let selected: RadicalItem[];

  if (priorityRadicalId) {
    const priority = pool.find((r) => r.id === priorityRadicalId);
    const others = shuffleArray(pool.filter((r) => r.id !== priorityRadicalId)).slice(
      0,
      MEANING_SESSION_LENGTH - 1
    );
    selected = priority ? [priority, ...others] : shuffleArray(pool).slice(0, MEANING_SESSION_LENGTH);
  } else {
    selected = shuffleArray(pool).slice(0, MEANING_SESSION_LENGTH);
  }

  return selected.map((radical) => {
    const distractors = shuffleArray(
      HSK_RADICALS_DATA.filter((item) => item.id !== radical.id)
    ).slice(0, 3);

    const options = shuffleArray([radical, ...distractors]).map((item) => ({
      radicalId: item.id,
      label: item.shortMeaning,
      sublabel: item.meaningEn,
    }));

    return { radical, options };
  });
}

function generateMultiSelectQuestions(
  charToRadicalIds: Map<string, Set<string>>,
  charGlossMap: Map<string, { pinyin: string; meaning: string }>,
  priorityRadicalId?: string
): MultiSelectDrillQuestion[] {
  const pool = [...HSK_RADICALS_DATA];
  let selected: RadicalItem[];

  if (priorityRadicalId) {
    const priority = pool.find((r) => r.id === priorityRadicalId);
    const others = shuffleArray(pool.filter((r) => r.id !== priorityRadicalId)).slice(
      0,
      MULTISELECT_SESSION_LENGTH - 1
    );
    selected = priority
      ? [priority, ...others]
      : shuffleArray(pool).slice(0, MULTISELECT_SESSION_LENGTH);
  } else {
    selected = shuffleArray(pool).slice(0, MULTISELECT_SESSION_LENGTH);
  }

  return selected.map((radical) => {
    // Combine verified curriculum matchChars and bonusDrillChars (deduplicated)
    const targetCandidateChars: string[] = [];
    const seenTargets = new Set<string>();
    for (const ch of [...radical.matchChars, ...radical.bonusDrillChars.map((b) => b.char)]) {
      if (!seenTargets.has(ch)) {
        seenTargets.add(ch);
        targetCandidateChars.push(ch);
      }
    }

    // Pick 3 or 4 true matches per question
    const targetCount = targetCandidateChars.length >= 4 && Math.random() > 0.45 ? 4 : 3;
    const chosenTargets = shuffleArray(targetCandidateChars).slice(0, targetCount);

    // Gather strictly non-overlapping distractors from OTHER radicals
    const distractorCandidates: Array<{ char: string; radicalName: string }> = [];
    const seenDistractors = new Set<string>(chosenTargets);

    for (const other of shuffleArray(HSK_RADICALS_DATA)) {
      if (other.id === radical.id) continue;
      const otherChars = [...other.matchChars, ...other.bonusDrillChars.map((b) => b.char)];
      for (const ch of otherChars) {
        if (seenDistractors.has(ch)) continue;
        // Skip if this character also belongs to the target radical
        const ownerSet = charToRadicalIds.get(ch);
        if (ownerSet && ownerSet.has(radical.id)) continue;
        // Skip standalone form of target radical
        if (radical.standaloneForm && ch === radical.standaloneForm) continue;
        seenDistractors.add(ch);
        distractorCandidates.push({ char: ch, radicalName: other.nameEn });
      }
    }

    const distractorCount = 8 - chosenTargets.length;
    const chosenDistractors = shuffleArray(distractorCandidates).slice(0, distractorCount);

    const tiles: CharTileInfo[] = shuffleArray([
      ...chosenTargets.map((ch) => {
        const gloss = charGlossMap.get(ch) ?? { pinyin: '', meaning: radical.nameEn };
        return {
          char: ch,
          pinyin: gloss.pinyin,
          meaning: gloss.meaning,
          isTarget: true,
          radicalName: radical.nameEn,
        };
      }),
      ...chosenDistractors.map(({ char, radicalName }) => {
        const gloss = charGlossMap.get(char) ?? { pinyin: '', meaning: radicalName };
        return {
          char,
          pinyin: gloss.pinyin,
          meaning: gloss.meaning,
          isTarget: false,
          radicalName,
        };
      }),
    ]);

    return {
      radical,
      tiles,
      targetChars: chosenTargets,
    };
  });
}

export function RadicalsExplorerLab({ onPracticeWord }: RadicalsExplorerLabProps) {
  const {
    chapters,
    currentStudent,
    unlockedAccess,
    isHydratingChapters,
    curriculumLoadError,
    ensureUnlockedChaptersLoaded,
    showPinyin,
    recordLabDrillSession,
  } = useApp();

  useEffect(() => {
    void ensureUnlockedChaptersLoaded();
  }, [ensureUnlockedChaptersLoaded]);

  const [labMode, setLabMode] = useState<LabMode>('explore');
  const [selectedRadicalId, setSelectedRadicalId] = useState<string>(HSK_RADICALS_DATA[0].id);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  // Per-student local stats
  const [localStats, setLocalStats] = useState<RadicalsLocalStats>(() =>
    loadLocalStats(currentStudent?.id)
  );

  useEffect(() => {
    setLocalStats(loadLocalStats(currentStudent?.id));
  }, [currentStudent?.id]);

  // Precomputed maps for drill generation
  const charToRadicalIds = useMemo(() => buildCharToRadicalIdsMap(), []);
  const charGlossMap = useMemo(() => buildCharGlossMap(chapters), [chapters]);

  // Drill session state
  const [drillType, setDrillType] = useState<RadicalDrillType>('meaning');
  const [meaningQuestions, setMeaningQuestions] = useState<MeaningDrillQuestion[]>(() =>
    generateMeaningQuestions()
  );
  const [multiSelectQuestions, setMultiSelectQuestions] = useState<MultiSelectDrillQuestion[]>(() =>
    generateMultiSelectQuestions(buildCharToRadicalIdsMap(), buildCharGlossMap([]))
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [selectedChars, setSelectedChars] = useState<string[]>([]);
  const [isChecked, setIsChecked] = useState(false);
  const [sessionCorrect, setSessionCorrect] = useState(0);
  const [missedReviews, setMissedReviews] = useState<MissedDrillReview[]>([]);
  const [sessionFinished, setSessionFinished] = useState(false);
  const [sessionDurationMs, setSessionDurationMs] = useState(0);
  const [syncSavedLabel, setSyncSavedLabel] = useState<string | null>(null);

  const sessionStartRef = useRef<number>(Date.now());
  const sessionLoggedRef = useRef<boolean>(false);

  const unlockedChapters = useMemo(
    () => chapters.filter((ch) => isChapterUnlocked(unlockedAccess, ch.id)),
    [chapters, unlockedAccess]
  );

  const activeRadical: RadicalItem = useMemo(
    () =>
      HSK_RADICALS_DATA.find((r) => r.id === selectedRadicalId) ?? HSK_RADICALS_DATA[0],
    [selectedRadicalId]
  );

  const matchedWordsByRadical = useMemo(() => {
    const map = new Map<string, MatchedVocabWord[]>();
    for (const rad of HSK_RADICALS_DATA) {
      const matches: MatchedVocabWord[] = [];
      const charSet = new Set(rad.matchChars);
      for (const ch of unlockedChapters) {
        for (const vocab of ch.vocab) {
          const found = Array.from(vocab.hanzi).filter((c) => charSet.has(c));
          if (found.length > 0) {
            matches.push({
              chapterId: ch.id,
              wordId: vocab.id,
              hanzi: vocab.hanzi,
              pinyin: vocab.pinyin,
              meaningEn: vocab.arabic,
              matchedChars: Array.from(new Set(found)),
            });
          }
        }
      }
      map.set(rad.id, matches);
    }
    return map;
  }, [unlockedChapters]);

  const activeWords = matchedWordsByRadical.get(activeRadical.id) ?? [];

  const handleSpeak = useCallback((id: string, text: string) => {
    setSpeakingId(id);
    speakChinese(text, 0.85, {
      onEnd: () => {
        setSpeakingId((prev) => (prev === id ? null : prev));
      },
      onError: () => {
        setSpeakingId((prev) => (prev === id ? null : prev));
      },
    });
  }, []);

  const startDrillSession = useCallback(
    (type: RadicalDrillType, priorityRadicalId?: string) => {
      setDrillType(type);
      setCurrentIndex(0);
      setSelectedOptionId(null);
      setSelectedChars([]);
      setIsChecked(false);
      setSessionCorrect(0);
      setMissedReviews([]);
      setSessionFinished(false);
      setSessionDurationMs(0);
      setSyncSavedLabel(null);
      sessionStartRef.current = Date.now();
      sessionLoggedRef.current = false;

      if (type === 'meaning') {
        setMeaningQuestions(generateMeaningQuestions(priorityRadicalId));
      } else {
        setMultiSelectQuestions(
          generateMultiSelectQuestions(charToRadicalIds, charGlossMap, priorityRadicalId)
        );
      }
    },
    [charToRadicalIds, charGlossMap]
  );

  const handleLaunchDrillForActiveRadical = (type: RadicalDrillType) => {
    setLabMode('drills');
    startDrillSession(type, activeRadical.id);
  };

  const totalQuestions =
    drillType === 'meaning' ? meaningQuestions.length : multiSelectQuestions.length;

  const finalizeSession = useCallback(
    async (
      finalCorrect: number,
      finalMissed: MissedDrillReview[],
      practicedIds: string[]
    ) => {
      if (sessionLoggedRef.current) return;
      sessionLoggedRef.current = true;

      const durationMs = Math.max(1500, Date.now() - sessionStartRef.current);
      setSessionDurationMs(durationMs);
      setSessionFinished(true);

      const accuracy =
        totalQuestions > 0 ? Math.round((finalCorrect / totalQuestions) * 100) : 0;

      // Update per-student local Radicals Lab stats
      setLocalStats((prev) => {
        const mergedIds = Array.from(new Set([...prev.practicedRadicalIds, ...practicedIds]));
        const next: RadicalsLocalStats = {
          drillsCompleted: prev.drillsCompleted + 1,
          totalQuestions: prev.totalQuestions + totalQuestions,
          totalCorrect: prev.totalCorrect + finalCorrect,
          bestAccuracy: Math.max(prev.bestAccuracy, accuracy),
          practicedRadicalIds: mergedIds,
          lastPracticedAt: new Date().toISOString(),
        };
        saveLocalStats(currentStudent?.id, next);
        return next;
      });

      const activityName =
        drillType === 'meaning'
          ? 'Radical Meaning & Visual Identification'
          : 'Multi-Select Characters by Radical';
      const kind = drillType === 'meaning' ? 'radicals-meaning' : 'radicals-multiselect';

      const syncRes = await recordLabDrillSession({
        lesson: 'Radicals Lab',
        activity: activityName,
        kind,
        correct: finalCorrect,
        total: totalQuestions,
        durationMs,
        wrongItems: finalMissed.map((m) => ({
          question: m.prompt,
          userAnswer: m.userAnswer,
          correctAnswer: m.correctAnswer,
        })),
      });

      if (syncRes?.syncedRemotely) {
        setSyncSavedLabel('Progress saved & synced to your study record');
      } else {
        setSyncSavedLabel('Progress saved locally on this device');
      }
    },
    [currentStudent?.id, drillType, recordLabDrillSession, totalQuestions]
  );

  // Meaning drill answer handler
  const handleSelectMeaningOption = (optionRadicalId: string) => {
    if (isChecked) return;
    const question = meaningQuestions[currentIndex];
    if (!question) return;

    setSelectedOptionId(optionRadicalId);
    setIsChecked(true);

    const isRight = optionRadicalId === question.radical.id;
    if (isRight) {
      setSessionCorrect((prev) => prev + 1);
    } else {
      const pickedOption = question.options.find((o) => o.radicalId === optionRadicalId);
      setMissedReviews((prev) => [
        ...prev,
        {
          radicalGlyph: question.radical.radical,
          radicalName: question.radical.nameEn,
          prompt: `Meaning of radical ${question.radical.radical} (${question.radical.pinyin})`,
          userAnswer: pickedOption?.label ?? 'Not answered',
          correctAnswer: question.radical.shortMeaning,
          explanation: question.radical.explanation,
        },
      ]);
    }
  };

  // Multi-select toggle handler
  const handleToggleCharTile = (char: string) => {
    if (isChecked) return;
    setSelectedChars((prev) =>
      prev.includes(char) ? prev.filter((c) => c !== char) : [...prev, char]
    );
  };

  // Multi-select submit handler
  const handleCheckMultiSelect = () => {
    if (isChecked || selectedChars.length === 0) return;
    const question = multiSelectQuestions[currentIndex];
    if (!question) return;

    setIsChecked(true);

    const targetSet = new Set(question.targetChars);
    const selectedSet = new Set(selectedChars);
    const allTargetsSelected = question.targetChars.every((ch) => selectedSet.has(ch));
    const noWrongSelected = selectedChars.every((ch) => targetSet.has(ch));
    const isExactMatch = allTargetsSelected && noWrongSelected;

    if (isExactMatch) {
      setSessionCorrect((prev) => prev + 1);
    } else {
      setMissedReviews((prev) => [
        ...prev,
        {
          radicalGlyph: question.radical.radical,
          radicalName: question.radical.nameEn,
          prompt: `Select characters containing ${question.radical.radical} (${question.radical.nameEn})`,
          userAnswer: selectedChars.join(', '),
          correctAnswer: question.targetChars.join(', '),
          explanation: question.radical.explanation,
        },
      ]);
    }
  };

  const handleNextQuestion = () => {
    if (currentIndex + 1 < totalQuestions) {
      setCurrentIndex((prev) => prev + 1);
      setSelectedOptionId(null);
      setSelectedChars([]);
      setIsChecked(false);
    } else {
      const practicedIds =
        drillType === 'meaning'
          ? meaningQuestions.map((q) => q.radical.id)
          : multiSelectQuestions.map((q) => q.radical.id);
      void finalizeSession(sessionCorrect, missedReviews, practicedIds);
    }
  };

  const currentMeaningQuestion = meaningQuestions[currentIndex];
  const currentMultiQuestion = multiSelectQuestions[currentIndex];

  const multiSelectOutcome = useMemo(() => {
    if (!isChecked || drillType !== 'multiselect' || !currentMultiQuestion) return null;
    const targetSet = new Set(currentMultiQuestion.targetChars);
    const selectedSet = new Set(selectedChars);
    const matchedCount = currentMultiQuestion.targetChars.filter((c) => selectedSet.has(c)).length;
    const missedCount = currentMultiQuestion.targetChars.length - matchedCount;
    const wrongCount = selectedChars.filter((c) => !targetSet.has(c)).length;
    return {
      isExactMatch: missedCount === 0 && wrongCount === 0,
      matchedCount,
      missedCount,
      wrongCount,
    };
  }, [currentMultiQuestion, drillType, isChecked, selectedChars]);

  return (
    <div className="space-y-6">
      {/* Top Workspace Header & Mode Switcher */}
      <div className="neo-frame rounded-xl p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
              Radicals Explorer &amp; Interactive Drills
            </h2>
            <p className="text-sm text-[#57534E] dark:text-[#A8A29E] flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>{HSK_RADICALS_DATA.length} Core HSK Radicals</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {localStats.drillsCompleted} {localStats.drillsCompleted === 1 ? 'Drill' : 'Drills'} Completed
              </span>
              {localStats.drillsCompleted > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums font-semibold text-[#15803D] dark:text-[#4ADE80]">
                    Best {localStats.bestAccuracy}%
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {localStats.practicedRadicalIds.length}/{HSK_RADICALS_DATA.length} Practiced
              </span>
            </p>
          </div>

          {/* Interactive Segmented Mode Tabs */}
          <div
            role="tablist"
            aria-label="Radicals Lab Mode"
            className="inline-flex rounded-lg border border-[#E5DEC9] dark:border-[#2E2A26] bg-[#F4EFE4] dark:bg-[#141210] p-1 self-start md:self-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={labMode === 'explore'}
              onClick={() => setLabMode('explore')}
              className={`min-h-[40px] px-4 py-2 rounded-md text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                labMode === 'explore'
                  ? 'bg-[#FFFFFF] dark:bg-[#24211E] text-[#B91C1C] dark:text-[#EF4444] shadow-xs border border-[#E5DEC9]/70 dark:border-[#3A3530]'
                  : 'text-[#57534E] dark:text-[#A8A29E] hover:text-[#1C1917] dark:hover:text-[#F5F2EB]'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Explore Radicals</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={labMode === 'drills'}
              onClick={() => {
                setLabMode('drills');
                if (sessionFinished) {
                  startDrillSession(drillType);
                }
              }}
              className={`min-h-[40px] px-4 py-2 rounded-md text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                labMode === 'drills'
                  ? 'bg-[#FFFFFF] dark:bg-[#24211E] text-[#B91C1C] dark:text-[#EF4444] shadow-xs border border-[#E5DEC9]/70 dark:border-[#3A3530]'
                  : 'text-[#57534E] dark:text-[#A8A29E] hover:text-[#1C1917] dark:hover:text-[#F5F2EB]'
              }`}
            >
              <Target className="w-4 h-4" />
              <span>Radical Drills</span>
            </button>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* MODE 1: EXPLORE RADICALS                                              */}
      {/* ===================================================================== */}
      {labMode === 'explore' && (
        <div className="space-y-6">
          {/* 20-Radical Selector Grid */}
          <div className="neo-frame rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h3 className="text-base font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                  Choose a Radical to Inspect
                </h3>
                <p className="text-xs text-[#57534E] dark:text-[#A8A29E]">
                  Each radical carries a core visual meaning that helps you decode unfamiliar HSK characters.
                </p>
              </div>
              <span className="text-xs font-medium text-[#57534E] dark:text-[#A8A29E] tabular-nums">
                Showing words from {unlockedChapters.length} unlocked{' '}
                {unlockedChapters.length === 1 ? 'chapter' : 'chapters'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
              {HSK_RADICALS_DATA.map((rad) => {
                const isSelected = rad.id === activeRadical.id;
                const count = matchedWordsByRadical.get(rad.id)?.length ?? 0;
                const isPracticed = localStats.practicedRadicalIds.includes(rad.id);
                return (
                  <button
                    key={rad.id}
                    type="button"
                    onClick={() => setSelectedRadicalId(rad.id)}
                    className={`rounded-lg border p-3 text-left transition-all cursor-pointer flex flex-col gap-2 min-h-[92px] ${
                      isSelected
                        ? 'border-[#B91C1C] dark:border-[#EF4444] bg-[#B91C1C]/[0.06] dark:bg-[#EF4444]/[0.12] ring-1 ring-[#B91C1C]/30 dark:ring-[#EF4444]/30'
                        : 'border-[#E5DEC9] dark:border-[#2E2A26] bg-[#FFFFFF] dark:bg-[#1E1C1A] hover:border-[#B91C1C]/50 dark:hover:border-[#EF4444]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-hanzi text-2xl sm:text-3xl font-bold text-[#1C1917] dark:text-[#F5F2EB] leading-none">
                        {rad.radical}
                      </span>
                      <RadicalIllustration
                        illustrationKey={rad.illustrationKey}
                        className="w-8 h-8 shrink-0 opacity-90"
                      />
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-xs font-bold text-[#1C1917] dark:text-[#F5F2EB] truncate">
                        {rad.nameEn}
                      </p>
                      <div className="flex items-center justify-between gap-1 text-[11px] text-[#57534E] dark:text-[#A8A29E] tabular-nums">
                        <span>{count > 0 ? `${count} words` : `${rad.bonusDrillChars.length} examples`}</span>
                        {isPracticed && (
                          <CheckCircle2
                            className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80] shrink-0"
                            aria-label="Practiced in drills"
                          />
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Radical Spotlight & Verified Words */}
          <div className="neo-frame rounded-xl p-5 sm:p-6 space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5 pb-5 border-b border-[#E5DEC9] dark:border-[#2E2A26]">
              <div className="flex items-start gap-4 sm:gap-5">
                {/* Radical Glyph + Visual Cue Frame */}
                <div className="flex items-center gap-2 shrink-0">
                  <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl bg-[#F9F6F0] dark:bg-[#141210] border-2 border-[#B91C1C]/35 dark:border-[#EF4444]/40 flex flex-col items-center justify-center relative">
                    <span className="font-hanzi text-4xl sm:text-5xl font-bold text-[#B91C1C] dark:text-[#EF4444] leading-none">
                      {activeRadical.radical}
                    </span>
                    {activeRadical.standaloneForm && (
                      <span className="mt-1 text-[11px] font-medium text-[#57534E] dark:text-[#A8A29E]">
                        Base:{' '}
                        <span className="font-hanzi font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                          {activeRadical.standaloneForm}
                        </span>
                      </span>
                    )}
                  </div>
                  <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl bg-[#F9F6F0] dark:bg-[#141210] border border-[#E5DEC9] dark:border-[#2E2A26] flex items-center justify-center p-2">
                    <RadicalIllustration
                      illustrationKey={activeRadical.illustrationKey}
                      className="w-16 h-16 sm:w-[70px] sm:h-[70px]"
                    />
                  </div>
                </div>

                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                    <h3 className="text-xl sm:text-2xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                      {activeRadical.nameEn}
                    </h3>
                    <span className="text-sm font-semibold text-[#B91C1C] dark:text-[#EF4444]">
                      {activeRadical.pinyin}
                    </span>
                    <span className="text-xs text-[#57534E] dark:text-[#A8A29E]">
                      · {activeRadical.positionTag} Position
                    </span>
                  </div>
                  <p className="text-sm font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                    {activeRadical.meaningEn}
                  </p>
                  <p className="text-xs text-[#57534E] dark:text-[#A8A29E]">
                    {activeRadical.positionalLabel}
                  </p>
                </div>
              </div>

              {/* Action Controls */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    handleSpeak(
                      `rad-${activeRadical.id}`,
                      activeRadical.standaloneForm ?? activeRadical.matchChars[0] ?? activeRadical.radical
                    )
                  }
                  className={`min-h-[40px] px-3.5 py-2 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    speakingId === `rad-${activeRadical.id}`
                      ? 'border-[#B91C1C] text-[#B91C1C] dark:text-[#EF4444] bg-[#B91C1C]/10'
                      : 'border-[#E5DEC9] dark:border-[#2E2A26] bg-[#FFFFFF] dark:bg-[#1E1C1A] text-[#1C1917] dark:text-[#F5F2EB] hover:border-[#B91C1C]'
                  }`}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Listen</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleLaunchDrillForActiveRadical('meaning')}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg border border-[#E5DEC9] dark:border-[#2E2A26] bg-[#FFFFFF] dark:bg-[#1E1C1A] text-xs font-semibold text-[#1C1917] dark:text-[#F5F2EB] hover:border-[#B91C1C] hover:text-[#B91C1C] dark:hover:text-[#EF4444] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Target className="w-3.5 h-3.5" />
                  <span>Meaning Drill</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleLaunchDrillForActiveRadical('multiselect')}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] dark:bg-[#DC2626] dark:hover:bg-[#B91C1C] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Spot Characters Drill</span>
                </button>
              </div>
            </div>

            {/* Visual Memory Cue */}
            <div className="rounded-lg bg-[#D97706]/[0.07] dark:bg-[#F59E0B]/[0.09] border border-[#D97706]/25 dark:border-[#F59E0B]/25 p-4 flex items-start gap-3">
              <Lightbulb className="w-4 h-4 text-[#B45309] dark:text-[#FBBF24] shrink-0 mt-0.5" />
              <div className="space-y-1 text-sm">
                <p className="font-bold text-[#92400E] dark:text-[#FCD34D]">Visual Memory Tip</p>
                <p className="text-[#44403C] dark:text-[#D6D3D1] leading-relaxed">
                  {activeRadical.memoryTip}
                </p>
              </div>
            </div>

            {/* Verified Curriculum Words Grid */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                  HSK 1 Curriculum Words Containing{' '}
                  <span className="font-hanzi text-[#B91C1C] dark:text-[#EF4444]">
                    {activeRadical.radical}
                  </span>{' '}
                  <span className="font-normal text-[#57534E] dark:text-[#A8A29E] tabular-nums">
                    ({activeWords.length})
                  </span>
                </h4>
                <span className="text-xs text-[#57534E] dark:text-[#A8A29E]">
                  Characters containing this radical are highlighted in red
                </span>
              </div>

              {(isHydratingChapters || curriculumLoadError) && activeWords.length === 0 ? (
                <CurriculumLoadingState
                  compact
                  title="Loading unlocked chapter vocabulary..."
                  subtitle="Fetching your authorized HSK 1 words so matching characters appear below."
                  error={curriculumLoadError}
                  onRetry={() => void ensureUnlockedChaptersLoaded()}
                />
              ) : activeWords.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#D6CEBA] dark:border-[#3A3530] p-6 text-center space-y-1.5">
                  <p className="text-sm font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                    No words with {activeRadical.radical} appear in your currently unlocked chapters yet.
                  </p>
                  <p className="text-xs text-[#57534E] dark:text-[#A8A29E]">
                    As more HSK 1 chapters are unlocked, matching curriculum words will appear here. Explore the verified examples below in the meantime.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {activeWords.map((item) => {
                    const matchedSet = new Set(item.matchedChars);
                    const isSpeaking = speakingId === item.wordId;
                    return (
                      <div
                        key={`${item.chapterId}-${item.wordId}`}
                        className="rounded-lg border border-[#E5DEC9] dark:border-[#2E2A26] bg-[#FFFFFF] dark:bg-[#1E1C1A] p-4 flex flex-col justify-between gap-3 hover:border-[#B91C1C]/45 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <p className="font-hanzi text-2xl font-bold tracking-wide text-[#1C1917] dark:text-[#F5F2EB]">
                              {Array.from(item.hanzi).map((ch, idx) =>
                                matchedSet.has(ch) ? (
                                  <span
                                    key={idx}
                                    className="text-[#B91C1C] dark:text-[#EF4444] underline decoration-[#B91C1C]/45 underline-offset-4"
                                    title={`Contains radical ${activeRadical.radical}`}
                                  >
                                    {ch}
                                  </span>
                                ) : (
                                  <span key={idx}>{ch}</span>
                                )
                              )}
                            </p>
                            {showPinyin && (
                              <p className="text-xs font-medium text-[#57534E] dark:text-[#A8A29E]">
                                {item.pinyin}
                              </p>
                            )}
                            <p className="text-sm font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                              {item.meaningEn}
                            </p>
                          </div>

                          <span className="text-[11px] font-semibold text-[#57534E] dark:text-[#A8A29E] shrink-0 tabular-nums">
                            Chapter {item.chapterId}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 pt-2.5 border-t border-[#E5DEC9]/70 dark:border-[#2E2A26]">
                          <button
                            type="button"
                            onClick={() => handleSpeak(item.wordId, item.hanzi)}
                            className={`min-h-[36px] px-2.5 py-1.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                              isSpeaking
                                ? 'border-[#B91C1C] text-[#B91C1C] dark:text-[#EF4444] bg-[#B91C1C]/10'
                                : 'border-[#E5DEC9] dark:border-[#2E2A26] text-[#1C1917] dark:text-[#F5F2EB] hover:border-[#B91C1C]'
                            }`}
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>Listen</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              onPracticeWord(item.chapterId, item.wordId, item.matchedChars[0])
                            }
                            className="flex-1 min-h-[36px] px-2.5 py-1.5 rounded-md bg-[#F4EFE4] dark:bg-[#26231F] hover:bg-[#B91C1C] hover:text-white text-xs font-semibold text-[#1C1917] dark:text-[#F5F2EB] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <PenTool className="w-3.5 h-3.5" />
                            <span>Practice Writing</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Verified Radical Recognition Examples (used in drills as well) */}
            <div className="space-y-3 pt-4 border-t border-[#E5DEC9] dark:border-[#2E2A26]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                  More High-Frequency Characters with{' '}
                  <span className="font-hanzi text-[#B91C1C] dark:text-[#EF4444]">
                    {activeRadical.radical}
                  </span>
                </h4>
                <span className="text-xs text-[#57534E] dark:text-[#A8A29E]">
                  Great practice characters featured in Multi-Select Radical Drills
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {activeRadical.bonusDrillChars.map((ex) => {
                  const exId = `bonus-${activeRadical.id}-${ex.char}`;
                  const isSpeaking = speakingId === exId;
                  return (
                    <button
                      key={ex.char}
                      type="button"
                      onClick={() => handleSpeak(exId, ex.wordExample ?? ex.char)}
                      className={`rounded-lg border p-3 text-left transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                        isSpeaking
                          ? 'border-[#B91C1C] bg-[#B91C1C]/[0.06] dark:bg-[#EF4444]/[0.12]'
                          : 'border-[#E5DEC9] dark:border-[#2E2A26] bg-[#F9F6F0]/70 dark:bg-[#161412] hover:border-[#B91C1C]/50'
                      }`}
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-baseline gap-2">
                          <span className="font-hanzi text-2xl font-bold text-[#B91C1C] dark:text-[#EF4444]">
                            {ex.char}
                          </span>
                          {showPinyin && (
                            <span className="text-xs font-medium text-[#57534E] dark:text-[#A8A29E]">
                              {ex.pinyin}
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-semibold text-[#1C1917] dark:text-[#F5F2EB] truncate">
                          {ex.meaning}
                        </p>
                        {ex.wordExample && (
                          <p className="text-[11px] text-[#57534E] dark:text-[#A8A29E] truncate">
                            <span className="font-hanzi">{ex.wordExample}</span> — {ex.wordMeaning}
                          </p>
                        )}
                      </div>
                      <Volume2 className="w-3.5 h-3.5 text-[#78716C] shrink-0 mt-1" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODE 2: INTERACTIVE RADICAL DRILLS (ENGLISH-ONLY)                     */}
      {/* ===================================================================== */}
      {labMode === 'drills' && (
        <div className="space-y-5">
          {/* Drill Type Selector Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => startDrillSession('meaning')}
              className={`rounded-xl border p-4 text-left transition-all cursor-pointer flex items-start gap-3.5 ${
                drillType === 'meaning'
                  ? 'border-[#B91C1C] dark:border-[#EF4444] bg-[#B91C1C]/[0.05] dark:bg-[#EF4444]/[0.10]'
                  : 'border-[#E5DEC9] dark:border-[#2E2A26] bg-[#FFFFFF] dark:bg-[#1E1C1A] hover:border-[#B91C1C]/45'
              }`}
            >
              <div
                className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                  drillType === 'meaning'
                    ? 'bg-[#B91C1C] text-white'
                    : 'bg-[#F4EFE4] dark:bg-[#26231F] text-[#57534E] dark:text-[#A8A29E]'
                }`}
              >
                <Target className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                  1. Meaning &amp; Visual Identification
                </p>
                <p className="text-xs text-[#57534E] dark:text-[#A8A29E]">
                  Inspect a radical and its illustration, then choose its exact English meaning ({MEANING_SESSION_LENGTH} questions).
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => startDrillSession('multiselect')}
              className={`rounded-xl border p-4 text-left transition-all cursor-pointer flex items-start gap-3.5 ${
                drillType === 'multiselect'
                  ? 'border-[#B91C1C] dark:border-[#EF4444] bg-[#B91C1C]/[0.05] dark:bg-[#EF4444]/[0.10]'
                  : 'border-[#E5DEC9] dark:border-[#2E2A26] bg-[#FFFFFF] dark:bg-[#1E1C1A] hover:border-[#B91C1C]/45'
              }`}
            >
              <div
                className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                  drillType === 'multiselect'
                    ? 'bg-[#B91C1C] text-white'
                    : 'bg-[#F4EFE4] dark:bg-[#26231F] text-[#57534E] dark:text-[#A8A29E]'
                }`}
              >
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                  2. Multi-Select Characters by Radical
                </p>
                <p className="text-xs text-[#57534E] dark:text-[#A8A29E]">
                  Spot and select every character in an 8-tile grid that contains the target radical ({MULTISELECT_SESSION_LENGTH} rounds).
                </p>
              </div>
            </button>
          </div>

          {/* Drill Session Summary Screen */}
          {sessionFinished ? (
            <div className="neo-frame rounded-xl p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E5DEC9] dark:border-[#2E2A26]">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-xl bg-[#15803D]/12 dark:bg-[#4ADE80]/15 text-[#15803D] dark:text-[#4ADE80] flex items-center justify-center shrink-0">
                    <Trophy className="w-6 h-6" />
                  </div>
                  <div className="space-y-0.5">
                    <h3 className="text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                      Radical Drill Complete
                    </h3>
                    <p className="text-sm text-[#57534E] dark:text-[#A8A29E]">
                      {drillType === 'meaning'
                        ? 'Meaning & Visual Identification'
                        : 'Multi-Select Characters by Radical'}
                    </p>
                  </div>
                </div>
                {syncSavedLabel && (
                  <span className="text-xs font-medium text-[#15803D] dark:text-[#4ADE80] inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{syncSavedLabel}</span>
                  </span>
                )}
              </div>

              {/* Session Metrics */}
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg border border-[#E5DEC9] dark:border-[#2E2A26] bg-[#FFFFFF] dark:bg-[#1E1C1A] p-4">
                  <p className="text-xs font-medium text-[#57534E] dark:text-[#A8A29E]">Score</p>
                  <p className="mt-1 text-2xl font-bold text-[#1C1917] dark:text-[#F5F2EB] tabular-nums">
                    {sessionCorrect} / {totalQuestions}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E5DEC9] dark:border-[#2E2A26] bg-[#FFFFFF] dark:bg-[#1E1C1A] p-4">
                  <p className="text-xs font-medium text-[#57534E] dark:text-[#A8A29E]">Accuracy</p>
                  <p className="mt-1 text-2xl font-bold text-[#15803D] dark:text-[#4ADE80] tabular-nums">
                    {totalQuestions > 0 ? Math.round((sessionCorrect / totalQuestions) * 100) : 0}%
                  </p>
                </div>
                <div className="rounded-lg border border-[#E5DEC9] dark:border-[#2E2A26] bg-[#FFFFFF] dark:bg-[#1E1C1A] p-4">
                  <p className="text-xs font-medium text-[#57534E] dark:text-[#A8A29E] inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Time</span>
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[#1C1917] dark:text-[#F5F2EB] tabular-nums">
                    {formatDuration(sessionDurationMs)}
                  </p>
                </div>
              </div>

              {/* Missed Items Review */}
              {missedReviews.length > 0 ? (
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                    Items to Review ({missedReviews.length})
                  </h4>
                  <div className="space-y-2.5">
                    {missedReviews.map((item, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-[#E5DEC9] dark:border-[#2E2A26] bg-[#FFFFFF] dark:bg-[#1E1C1A] p-4 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="font-hanzi text-2xl font-bold text-[#B91C1C] dark:text-[#EF4444]">
                              {item.radicalGlyph}
                            </span>
                            <span className="text-sm font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                              {item.radicalName}
                            </span>
                          </div>
                          <div className="text-xs flex flex-wrap items-center gap-3">
                            <span className="text-[#B91C1C] dark:text-[#F87171]">
                              Your answer: <strong className="font-hanzi">{item.userAnswer}</strong>
                            </span>
                            <span className="text-[#15803D] dark:text-[#4ADE80]">
                              Correct: <strong className="font-hanzi">{item.correctAnswer}</strong>
                            </span>
                          </div>
                        </div>
                        <p className="text-xs text-[#57534E] dark:text-[#A8A29E] leading-relaxed">
                          {item.explanation}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-[#15803D]/30 bg-[#15803D]/[0.07] dark:bg-[#4ADE80]/[0.09] p-4 flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#15803D] dark:text-[#4ADE80] shrink-0" />
                  <p className="text-sm font-medium text-[#166534] dark:text-[#86EFAC]">
                    Perfect round! You identified every radical cleanly without a single mistake.
                  </p>
                </div>
              )}

              {/* Summary Actions */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => startDrillSession(drillType)}
                  className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] dark:bg-[#DC2626] dark:hover:bg-[#B91C1C] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Practice Again</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    startDrillSession(drillType === 'meaning' ? 'multiselect' : 'meaning')
                  }
                  className="min-h-[44px] px-5 py-2.5 rounded-lg border border-[#E5DEC9] dark:border-[#2E2A26] bg-[#FFFFFF] dark:bg-[#1E1C1A] hover:border-[#B91C1C] text-sm font-semibold text-[#1C1917] dark:text-[#F5F2EB] inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <ArrowRight className="w-4 h-4" />
                  <span>
                    {drillType === 'meaning'
                      ? 'Switch to Multi-Select Drill'
                      : 'Switch to Meaning Drill'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setLabMode('explore')}
                  className="min-h-[44px] px-4 py-2.5 rounded-lg text-sm font-semibold text-[#57534E] dark:text-[#A8A29E] hover:text-[#1C1917] dark:hover:text-[#F5F2EB] cursor-pointer"
                >
                  Back to Explorer
                </button>
              </div>
            </div>
          ) : (
            /* Active Drill Question Workspace */
            <div className="neo-frame rounded-xl p-5 sm:p-7 space-y-6">
              {/* Progress Bar & Question Counter */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-[#57534E] dark:text-[#A8A29E] tabular-nums">
                  <span>
                    Question {currentIndex + 1} of {totalQuestions}
                  </span>
                  <span>
                    Score: <strong className="text-[#1C1917] dark:text-[#F5F2EB]">{sessionCorrect}</strong>
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#EFE9DA] dark:bg-[#26231F] overflow-hidden">
                  <div
                    className="h-full bg-[#B91C1C] dark:bg-[#EF4444] transition-all duration-300"
                    style={{
                      width: `${Math.round(
                        ((currentIndex + (isChecked ? 1 : 0)) / Math.max(1, totalQuestions)) * 100
                      )}%`,
                    }}
                  />
                </div>
              </div>

              {/* ----------------------------------------------------------- */}
              {/* DRILL A: MEANING & VISUAL IDENTIFICATION                    */}
              {/* ----------------------------------------------------------- */}
              {drillType === 'meaning' && currentMeaningQuestion && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row items-center gap-5 p-5 rounded-xl bg-[#F9F6F0] dark:bg-[#141210] border border-[#E5DEC9] dark:border-[#2E2A26]">
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="w-24 h-24 rounded-xl bg-[#FFFFFF] dark:bg-[#1E1C1A] border-2 border-[#B91C1C]/35 dark:border-[#EF4444]/40 flex flex-col items-center justify-center">
                        <span className="font-hanzi text-5xl font-bold text-[#B91C1C] dark:text-[#EF4444] leading-none">
                          {currentMeaningQuestion.radical.radical}
                        </span>
                        {currentMeaningQuestion.radical.standaloneForm && (
                          <span className="mt-1 text-[11px] text-[#57534E] dark:text-[#A8A29E]">
                            Base:{' '}
                            <span className="font-hanzi font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                              {currentMeaningQuestion.radical.standaloneForm}
                            </span>
                          </span>
                        )}
                      </div>
                      <div className="w-24 h-24 rounded-xl bg-[#FFFFFF] dark:bg-[#1E1C1A] border border-[#E5DEC9] dark:border-[#2E2A26] flex items-center justify-center p-2">
                        <RadicalIllustration
                          illustrationKey={currentMeaningQuestion.radical.illustrationKey}
                          className="w-18 h-18"
                        />
                      </div>
                    </div>

                    <div className="text-center sm:text-left space-y-1.5">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#B91C1C] dark:text-[#EF4444]">
                        Meaning &amp; Visual Identification
                      </p>
                      <h3 className="text-lg sm:text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                        What is the meaning of this radical?
                      </h3>
                      <p className="text-xs text-[#57534E] dark:text-[#A8A29E]">
                        {currentMeaningQuestion.radical.positionalLabel}
                      </p>
                    </div>
                  </div>

                  {/* 4 Multiple-Choice Options */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {currentMeaningQuestion.options.map((option, idx) => {
                      const letter = String.fromCharCode(65 + idx);
                      const isCorrectOption =
                        option.radicalId === currentMeaningQuestion.radical.id;
                      const isSelected = selectedOptionId === option.radicalId;

                      let stateClass =
                        'border-[#E5DEC9] dark:border-[#2E2A26] bg-[#FFFFFF] dark:bg-[#1E1C1A] hover:border-[#B91C1C]';
                      if (isChecked) {
                        if (isCorrectOption) {
                          stateClass =
                            'border-[#15803D] dark:border-[#4ADE80] bg-[#15803D]/[0.08] dark:bg-[#4ADE80]/[0.12]';
                        } else if (isSelected) {
                          stateClass =
                            'border-[#B91C1C] dark:border-[#EF4444] bg-[#B91C1C]/[0.08] dark:bg-[#EF4444]/[0.12]';
                        } else {
                          stateClass =
                            'border-[#E5DEC9]/60 dark:border-[#2E2A26]/60 bg-[#FFFFFF]/60 dark:bg-[#1E1C1A]/50 opacity-60';
                        }
                      }

                      return (
                        <button
                          key={option.radicalId}
                          type="button"
                          disabled={isChecked}
                          onClick={() => handleSelectMeaningOption(option.radicalId)}
                          className={`min-h-[60px] rounded-xl border p-4 text-left transition-all flex items-center justify-between gap-3 ${
                            isChecked ? 'cursor-default' : 'cursor-pointer'
                          } ${stateClass}`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-7 h-7 rounded-md border border-[#D6CEBA] dark:border-[#3A3530] bg-[#F9F6F0] dark:bg-[#141210] text-xs font-bold text-[#57534E] dark:text-[#A8A29E] flex items-center justify-center shrink-0">
                              {letter}
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                                {option.label}
                              </p>
                              <p className="text-xs text-[#57534E] dark:text-[#A8A29E] truncate">
                                {option.sublabel}
                              </p>
                            </div>
                          </div>

                          {isChecked && isCorrectOption && (
                            <CheckCircle2
                              className="w-5 h-5 text-[#15803D] dark:text-[#4ADE80] shrink-0"
                              aria-label="Correct answer"
                            />
                          )}
                          {isChecked && isSelected && !isCorrectOption && (
                            <XCircle
                              className="w-5 h-5 text-[#B91C1C] dark:text-[#EF4444] shrink-0"
                              aria-label="Incorrect choice"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Immediate Feedback Panel */}
                  {isChecked && (
                    <div
                      className={`rounded-xl border p-4 space-y-3 ${
                        selectedOptionId === currentMeaningQuestion.radical.id
                          ? 'border-[#15803D]/35 bg-[#15803D]/[0.07] dark:bg-[#4ADE80]/[0.09]'
                          : 'border-[#B91C1C]/35 bg-[#B91C1C]/[0.06] dark:bg-[#EF4444]/[0.10]'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-bold text-sm">
                        {selectedOptionId === currentMeaningQuestion.radical.id ? (
                          <>
                            <CheckCircle2 className="w-5 h-5 text-[#15803D] dark:text-[#4ADE80] shrink-0" />
                            <span className="text-[#166534] dark:text-[#86EFAC]">
                              Correct — {currentMeaningQuestion.radical.radical} means{' '}
                              {currentMeaningQuestion.radical.shortMeaning} ({currentMeaningQuestion.radical.pinyin})
                            </span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-5 h-5 text-[#B91C1C] dark:text-[#EF4444] shrink-0" />
                            <span className="text-[#991B1B] dark:text-[#FCA5A5]">
                              Not quite — {currentMeaningQuestion.radical.radical} means{' '}
                              {currentMeaningQuestion.radical.shortMeaning} ({currentMeaningQuestion.radical.pinyin})
                            </span>
                          </>
                        )}
                      </div>
                      <p className="text-sm text-[#44403C] dark:text-[#D6D3D1] leading-relaxed">
                        {currentMeaningQuestion.radical.explanation}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-[#57534E] dark:text-[#A8A29E]">
                        <span className="font-semibold">Example characters:</span>
                        {[
                          ...currentMeaningQuestion.radical.matchChars.slice(0, 3),
                          ...currentMeaningQuestion.radical.bonusDrillChars
                            .slice(0, 2)
                            .map((b) => b.char),
                        ]
                          .slice(0, 5)
                          .map((ch) => (
                            <span
                              key={ch}
                              className="font-hanzi text-base font-bold text-[#1C1917] dark:text-[#F5F2EB] px-2 py-0.5 rounded bg-[#FFFFFF]/80 dark:bg-[#1E1C1A]/80 border border-[#E5DEC9] dark:border-[#2E2A26]"
                            >
                              {ch}
                            </span>
                          ))}
                      </div>
                    </div>
                  )}

                  {isChecked && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleNextQuestion}
                        className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] dark:bg-[#DC2626] dark:hover:bg-[#B91C1C] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <span>
                          {currentIndex + 1 < totalQuestions ? 'Next Question' : 'View Results'}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* ----------------------------------------------------------- */}
              {/* DRILL B: MULTI-SELECT CHARACTERS CONTAINING A RADICAL       */}
              {/* ----------------------------------------------------------- */}
              {drillType === 'multiselect' && currentMultiQuestion && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row items-center gap-5 p-5 rounded-xl bg-[#F9F6F0] dark:bg-[#141210] border border-[#E5DEC9] dark:border-[#2E2A26]">
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="w-20 h-20 rounded-xl bg-[#FFFFFF] dark:bg-[#1E1C1A] border-2 border-[#B91C1C]/35 dark:border-[#EF4444]/40 flex items-center justify-center">
                        <span className="font-hanzi text-4xl font-bold text-[#B91C1C] dark:text-[#EF4444] leading-none">
                          {currentMultiQuestion.radical.radical}
                        </span>
                      </div>
                      <div className="w-20 h-20 rounded-xl bg-[#FFFFFF] dark:bg-[#1E1C1A] border border-[#E5DEC9] dark:border-[#2E2A26] flex items-center justify-center p-2">
                        <RadicalIllustration
                          illustrationKey={currentMultiQuestion.radical.illustrationKey}
                          className="w-16 h-16"
                        />
                      </div>
                    </div>

                    <div className="text-center sm:text-left space-y-1">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#B91C1C] dark:text-[#EF4444]">
                        Multi-Select Radical Spotting
                      </p>
                      <h3 className="text-lg sm:text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                        Select all characters containing the {currentMultiQuestion.radical.nameEn}{' '}
                        radical ({currentMultiQuestion.radical.radical})
                      </h3>
                      <p className="text-xs text-[#57534E] dark:text-[#A8A29E]">
                        {currentMultiQuestion.radical.positionalLabel} · Choose{' '}
                        <strong className="text-[#1C1917] dark:text-[#F5F2EB] tabular-nums">
                          {currentMultiQuestion.targetChars.length}
                        </strong>{' '}
                        matching characters from the grid below.
                      </p>
                    </div>
                  </div>

                  {/* 8-Tile Multi-Select Character Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {currentMultiQuestion.tiles.map((tile) => {
                      const isSelected = selectedChars.includes(tile.char);
                      const isMatched = isChecked && tile.isTarget && isSelected;
                      const isMissed = isChecked && tile.isTarget && !isSelected;
                      const isWrong = isChecked && !tile.isTarget && isSelected;

                      let tileStyle =
                        'border-[#E5DEC9] dark:border-[#2E2A26] bg-[#FFFFFF] dark:bg-[#1E1C1A] hover:border-[#B91C1C]/60';
                      if (!isChecked && isSelected) {
                        tileStyle =
                          'border-[#B91C1C] dark:border-[#EF4444] bg-[#B91C1C]/[0.07] dark:bg-[#EF4444]/[0.14] ring-1 ring-[#B91C1C]/35';
                      } else if (isMatched) {
                        tileStyle =
                          'border-[#15803D] dark:border-[#4ADE80] bg-[#15803D]/[0.08] dark:bg-[#4ADE80]/[0.12]';
                      } else if (isMissed) {
                        tileStyle =
                          'border-[#D97706] dark:border-[#FBBF24] bg-[#D97706]/[0.09] dark:bg-[#FBBF24]/[0.12]';
                      } else if (isWrong) {
                        tileStyle =
                          'border-[#B91C1C] dark:border-[#EF4444] bg-[#B91C1C]/[0.09] dark:bg-[#EF4444]/[0.14]';
                      } else if (isChecked) {
                        tileStyle =
                          'border-[#E5DEC9]/60 dark:border-[#2E2A26]/60 bg-[#FFFFFF]/55 dark:bg-[#1E1C1A]/50 opacity-65';
                      }

                      return (
                        <button
                          key={tile.char}
                          type="button"
                          disabled={isChecked}
                          aria-pressed={isSelected}
                          onClick={() => handleToggleCharTile(tile.char)}
                          className={`rounded-xl border p-4 text-center transition-all flex flex-col items-center justify-center gap-1.5 min-h-[112px] relative ${
                            isChecked ? 'cursor-default' : 'cursor-pointer'
                          } ${tileStyle}`}
                        >
                          {/* Selection / Validation Corner Indicator */}
                          <span className="absolute top-2.5 right-2.5">
                            {!isChecked && isSelected && (
                              <span className="w-5 h-5 rounded-full bg-[#B91C1C] dark:bg-[#EF4444] text-white flex items-center justify-center">
                                <Check className="w-3.5 h-3.5" />
                              </span>
                            )}
                            {isMatched && (
                              <CheckCircle2 className="w-5 h-5 text-[#15803D] dark:text-[#4ADE80]" />
                            )}
                            {isMissed && (
                              <AlertCircle className="w-5 h-5 text-[#D97706] dark:text-[#FBBF24]" />
                            )}
                            {isWrong && (
                              <XCircle className="w-5 h-5 text-[#B91C1C] dark:text-[#EF4444]" />
                            )}
                          </span>

                          <span className="font-hanzi text-4xl font-bold text-[#1C1917] dark:text-[#F5F2EB] leading-none">
                            {tile.char}
                          </span>

                          {isChecked ? (
                            <div className="space-y-0.5 pt-1">
                              <p className="text-xs font-semibold text-[#57534E] dark:text-[#A8A29E]">
                                {tile.pinyin}
                              </p>
                              <p className="text-[11px] font-medium text-[#1C1917] dark:text-[#F5F2EB] line-clamp-1">
                                {tile.meaning}
                              </p>
                              <p
                                className={`text-[10px] font-bold uppercase tracking-wide ${
                                  isMatched
                                    ? 'text-[#15803D] dark:text-[#4ADE80]'
                                    : isMissed
                                      ? 'text-[#B45309] dark:text-[#FBBF24]'
                                      : isWrong
                                        ? 'text-[#B91C1C] dark:text-[#F87171]'
                                        : 'text-[#78716C]'
                                }`}
                              >
                                {isMatched
                                  ? 'Matched'
                                  : isMissed
                                    ? 'Missed'
                                    : isWrong
                                      ? 'Wrong'
                                      : tile.radicalName}
                              </p>
                            </div>
                          ) : (
                            <span className="text-[11px] text-[#78716C] dark:text-[#A8A29E]">
                              {isSelected ? 'Selected' : 'Tap to select'}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Feedback Panel after Check */}
                  {isChecked && multiSelectOutcome && (
                    <div
                      className={`rounded-xl border p-4 space-y-2 ${
                        multiSelectOutcome.isExactMatch
                          ? 'border-[#15803D]/35 bg-[#15803D]/[0.07] dark:bg-[#4ADE80]/[0.09]'
                          : 'border-[#B91C1C]/35 bg-[#B91C1C]/[0.06] dark:bg-[#EF4444]/[0.10]'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-sm font-bold">
                        {multiSelectOutcome.isExactMatch ? (
                          <>
                            <CheckCircle2 className="w-5 h-5 text-[#15803D] dark:text-[#4ADE80] shrink-0" />
                            <span className="text-[#166534] dark:text-[#86EFAC]">
                              Exact match! You spotted all {currentMultiQuestion.targetChars.length}{' '}
                              characters containing {currentMultiQuestion.radical.radical}.
                            </span>
                          </>
                        ) : (
                          <>
                            <AlertCircle className="w-5 h-5 text-[#B91C1C] dark:text-[#EF4444] shrink-0" />
                            <span className="text-[#991B1B] dark:text-[#FCA5A5]">
                              Matched {multiSelectOutcome.matchedCount} of{' '}
                              {currentMultiQuestion.targetChars.length}
                              {multiSelectOutcome.missedCount > 0
                                ? ` · ${multiSelectOutcome.missedCount} missed`
                                : ''}
                              {multiSelectOutcome.wrongCount > 0
                                ? ` · ${multiSelectOutcome.wrongCount} incorrect`
                                : ''}
                              . Characters with {currentMultiQuestion.radical.radical}:{' '}
                              <span className="font-hanzi">
                                {currentMultiQuestion.targetChars.join('、')}
                              </span>
                            </span>
                          </>
                        )}
                      </div>
                      <p className="text-sm text-[#44403C] dark:text-[#D6D3D1] leading-relaxed">
                        {currentMultiQuestion.radical.explanation}
                      </p>
                    </div>
                  )}

                  {/* Multi-Select Action Footer */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    {!isChecked ? (
                      <>
                        <span className="text-xs font-medium text-[#57534E] dark:text-[#A8A29E] tabular-nums">
                          {selectedChars.length} of {currentMultiQuestion.targetChars.length} selected
                        </span>
                        <div className="flex items-center gap-2">
                          {selectedChars.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setSelectedChars([])}
                              className="min-h-[42px] px-3.5 py-2 rounded-lg border border-[#E5DEC9] dark:border-[#2E2A26] text-xs font-semibold text-[#57534E] dark:text-[#A8A29E] hover:text-[#1C1917] dark:hover:text-[#F5F2EB] cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={selectedChars.length === 0}
                            onClick={handleCheckMultiSelect}
                            className="min-h-[42px] px-5 py-2 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-45 disabled:cursor-not-allowed dark:bg-[#DC2626] dark:hover:bg-[#B91C1C] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                          >
                            <Check className="w-4 h-4" />
                            <span>Check Selection</span>
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="w-full flex justify-end">
                        <button
                          type="button"
                          onClick={handleNextQuestion}
                          className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] dark:bg-[#DC2626] dark:hover:bg-[#B91C1C] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                        >
                          <span>
                            {currentIndex + 1 < totalQuestions ? 'Next Round' : 'View Results'}
                          </span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
