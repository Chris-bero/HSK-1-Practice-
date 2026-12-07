import { useEffect, useMemo, useState } from 'react';
import { AnalyticsView } from './components/AnalyticsView';
import { ChapterExamView } from './components/ChapterExamView';
import { ChapterHubView } from './components/ChapterHubView';
import { ChaptersGridView } from './components/ChaptersGridView';
import { CollectionsView } from './components/CollectionsView';
import { CustomQuizBuilderView } from './components/CustomQuizBuilderView';
import { DrillSessionRunner, DrillSessionSource } from './components/drills/DrillSessionRunner';
import { FinalExamRunnerView } from './components/FinalExamRunnerView';
import { FinalExamsPortalView } from './components/FinalExamsPortalView';
import { HomeView } from './components/HomeView';
import { LoginGate } from './components/LoginGate';
import { Navbar } from './components/Navbar';
import { SkillLabTab, SkillsLabsView } from './components/SkillsLabsView';
import { TeacherBroadcastBanner } from './components/TeacherBroadcastBanner';
import { VaultView } from './components/VaultView';
import { AppProvider, useApp } from './context/AppContext';
import {
  AppView,
  ChapterData,
  CustomQuizConfig,
  FinalExamModelId,
  QuizMode,
  SessionDrillKey,
} from './types';
import { isChapterUnlocked } from './utils/accessControl';

function MainShell() {
  const { currentStudent, unlockedAccess, chapters, ensureChapterLoaded } = useApp();
  const [view, setView] = useState<AppView>('home');
  const [activeChapterId, setActiveChapterId] = useState<number | null>(null);
  const [quizMode, setQuizMode] = useState<QuizMode>('practice');
  const [sessionSource, setSessionSource] = useState<DrillSessionSource | null>(null);
  const [sessionReturnView, setSessionReturnView] = useState<AppView>('home');
  const [labConfig, setLabConfig] = useState<{
    tab: SkillLabTab;
    chapterId?: number;
    nonce: number;
  }>({ tab: 'writing', nonce: 0 });
  const [activeFinalExam, setActiveFinalExam] = useState<{
    modelId: FinalExamModelId;
    chapterIds: number[];
  } | null>(null);

  const activeChapter = useMemo(
    () => (activeChapterId !== null ? chapters.find((c) => c.id === activeChapterId) ?? null : null),
    [activeChapterId, chapters]
  );

  // Clear active navigation state immediately upon sign-out
  useEffect(() => {
    if (!currentStudent) {
      setActiveChapterId(null);
      setSessionSource(null);
      setActiveFinalExam(null);
      setView('home');
    }
  }, [currentStudent]);

  if (!currentStudent) {
    return <LoginGate />;
  }

  const handleNavigate = (nextView: AppView) => {
    setView(nextView);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenLab = (tab: SkillLabTab, chapterId?: number) => {
    setLabConfig((prev) => ({
      tab,
      chapterId,
      nonce: prev.nonce + 1,
    }));
    setView('labs');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectChapter = (chapter: ChapterData) => {
    if (!isChapterUnlocked(unlockedAccess, chapter.id)) return;
    setActiveChapterId(chapter.id);
    setView('chapter-hub');
    void ensureChapterLoaded(chapter.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartChapterDrill = (drillKey: SessionDrillKey) => {
    if (!activeChapter) return;
    void ensureChapterLoaded(activeChapter.id);
    setSessionSource({
      kind: 'chapter',
      chapter: activeChapter,
      drillKey,
      mode: quizMode,
    });
    setSessionReturnView('chapter-hub');
    setView('drill');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartChapterExam = () => {
    if (!activeChapter) return;
    void ensureChapterLoaded(activeChapter.id);
    setView('chapter-exam');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartFinalExam = (modelId: FinalExamModelId, chapterIds: number[]) => {
    setActiveFinalExam({ modelId, chapterIds });
    setView('final-exam-runner');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartCustomQuiz = (config: CustomQuizConfig) => {
    setSessionSource({
      kind: 'custom',
      config,
    });
    setSessionReturnView('custom-builder');
    setView('drill');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartMistakeReview = () => {
    setSessionSource({ kind: 'mistakes' });
    setSessionReturnView(view === 'analytics' ? 'analytics' : 'home');
    setView('drill');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen paper-lattice bg-[#F9F6F0] dark:bg-[#121110] text-[#1C1917] dark:text-[#F5F2EB] flex flex-col">
      <Navbar
        currentView={view}
        onNavigate={handleNavigate}
        onSelectChapter={handleSelectChapter}
        onStartMistakeReview={handleStartMistakeReview}
      />
      <TeacherBroadcastBanner />

      <main className="flex-1">
        {view === 'home' && (
          <HomeView
            onNavigate={handleNavigate}
            onStartMistakeReview={handleStartMistakeReview}
          />
        )}

        {view === 'chapters' && <ChaptersGridView onSelectChapter={handleSelectChapter} />}

        {view === 'chapter-hub' && activeChapter && (
          <ChapterHubView
            chapter={activeChapter}
            selectedMode={quizMode}
            onModeChange={setQuizMode}
            onStartDrill={handleStartChapterDrill}
            onStartChapterExam={handleStartChapterExam}
            onOpenLab={handleOpenLab}
            onBack={() => handleNavigate('chapters')}
          />
        )}

        {view === 'chapter-exam' && activeChapter && (
          <ChapterExamView
            chapter={activeChapter}
            onExit={() => handleNavigate('chapter-hub')}
          />
        )}

        {view === 'final-exams' && (
          <FinalExamsPortalView
            onStartFinalExam={handleStartFinalExam}
            onBack={() => handleNavigate('home')}
          />
        )}

        {view === 'final-exam-runner' && activeFinalExam && (
          <FinalExamRunnerView
            modelId={activeFinalExam.modelId}
            chapterIds={activeFinalExam.chapterIds}
            onExit={() => handleNavigate('final-exams')}
          />
        )}

        {view === 'custom-builder' && (
          <CustomQuizBuilderView
            onStartCustomQuiz={handleStartCustomQuiz}
            onBack={() => handleNavigate('home')}
          />
        )}

        {view === 'collections' && <CollectionsView />}

        {view === 'labs' && (
          <SkillsLabsView
            initialTab={labConfig.tab}
            initialChapterId={labConfig.chapterId}
            launchNonce={labConfig.nonce}
          />
        )}

        {view === 'vault' && <VaultView onNavigate={handleNavigate} />}

        {view === 'drill' && sessionSource && (
          <DrillSessionRunner
            source={sessionSource}
            onExit={() => handleNavigate(sessionReturnView)}
          />
        )}

        {view === 'analytics' && (
          <AnalyticsView onStartMistakeReview={handleStartMistakeReview} />
        )}
      </main>

      <footer className="border-t border-[#1C1917]/10 dark:border-[#F5F2EB]/10 py-6 mt-12">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#57534E] dark:text-[#A8A29E]">
          <span>HSK 3.0 Level 1 Practice Portal</span>
          <span>Interactive Training Platform · 15 Chapters · 11 Drill Modes</span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <MainShell />
    </AppProvider>
  );
}
