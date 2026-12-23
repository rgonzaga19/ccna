import { HashRouter, Routes, Route } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import HomePage from './features/home/HomePage';
import LearnPage from './features/learn/LearnPage';
import DomainPage from './features/learn/DomainPage';
import LessonPage from './features/learn/LessonPage';
import CheatSheetsPage from './features/learn/CheatSheetsPage';
import CheatSheetPage from './features/learn/CheatSheetPage';
import FlashcardsPage from './features/flashcards/FlashcardsPage';
import ReviewPage from './features/flashcards/ReviewPage';
import CreateCardPage from './features/flashcards/CreateCardPage';
import PracticePage from './features/practice/PracticePage';
import PracticeSessionPage from './features/practice/PracticeSessionPage';
import ExamPage from './features/exam/ExamPage';
import ExamSessionPage from './features/exam/ExamSessionPage';
import ExamResultsPage from './features/exam/ExamResultsPage';
import SubnettingPage from './features/subnetting/SubnettingPage';
import LabsPage from './features/labs/LabsPage';
import LabPage from './features/labs/LabPage';
import AiDomainPage from './features/ai/AiDomainPage';
import PromptSelectionPage from './features/ai/PromptSelectionPage';
import AssistantReviewPage from './features/ai/AssistantReviewPage';
import SyslogPage from './features/ai/SyslogPage';
import AiFlashPage from './features/ai/AiFlashPage';
import AiModulePage from './features/ai/AiModulePage';
import ProgressPage from './features/progress/ProgressPage';
import WeeklyReportPage from './features/progress/WeeklyReportPage';
import SettingsPage from './features/settings/SettingsPage';

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<HomePage />} />
          <Route path="learn" element={<LearnPage />} />
          <Route path="learn/domain/:domainId" element={<DomainPage />} />
          <Route path="learn/lesson/:topicId" element={<LessonPage />} />
          <Route path="learn/cheatsheets" element={<CheatSheetsPage />} />
          <Route path="learn/cheatsheets/:sheetId" element={<CheatSheetPage />} />
          <Route path="flashcards" element={<FlashcardsPage />} />
          <Route path="flashcards/review" element={<ReviewPage />} />
          <Route path="flashcards/new" element={<CreateCardPage />} />
          <Route path="practice" element={<PracticePage />} />
          <Route path="practice/session" element={<PracticeSessionPage />} />
          <Route path="exam" element={<ExamPage />} />
          <Route path="exam/session" element={<ExamSessionPage />} />
          <Route path="exam/results/:sessionId" element={<ExamResultsPage />} />
          <Route path="subnetting" element={<SubnettingPage />} />
          <Route path="labs" element={<LabsPage />} />
          <Route path="labs/:labId" element={<LabPage />} />
          <Route path="ai" element={<AiDomainPage />} />
          <Route path="ai/prompts" element={<PromptSelectionPage />} />
          <Route path="ai/review" element={<AssistantReviewPage />} />
          <Route path="ai/syslog" element={<SyslogPage />} />
          <Route path="ai/flash" element={<AiFlashPage />} />
          <Route path="ai/flash/:moduleId" element={<AiModulePage />} />
          <Route path="progress" element={<ProgressPage />} />
          <Route path="progress/report" element={<WeeklyReportPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
