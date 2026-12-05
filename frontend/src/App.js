import React, { lazy, Suspense } from "react";
import "./App.css";
import HomePage from "./pages/HomePage";
import JoinRoomPage from "./pages/JoinRoomPage";
import WaitingRoomPage from "./pages/WaitingRoomPage";
import HeadlinePage from "./pages/HeadlinePage";
import TopicVotePage from "./pages/TopicVotePage";
import { Route, Routes, useLocation, useMatch } from "react-router-dom";
import { SecretPage } from "./pages/SecretPage";
// import { ScriptWritingPage } from './pages/ScriptWritingPage';
import Footer from "./components/Footer";
import PromptAnswering from "./pages/PromptAnswering";
import Teleprompter from "./pages/Teleprompter";
import ScriptReview from "./pages/ScriptReview";
import { UnderDevelopment } from "./pages/UnderDevelopment";
import FunniesDrawingPage from "./pages/FunniesDrawingPage";
import FunniesCaptionPage from "./pages/FunniesCaptionPage";
import FunniesShowcasePage from "./pages/FunniesShowcasePage";
import FunniesWinnersPage from "./pages/FunniesWinnersPage";
import SiteHeader from "./components/SiteHeader";

const DevPreview = lazy(() => import("./preview/DevPreview"));

function App() {
  const location = useLocation();
  const preview = useMatch("/dev-preview/:screenId?");
  if (preview) {
    return (
      <Suspense fallback={<p className="page-frame" role="status">Loading screen previews…</p>}>
        <DevPreview screenId={preview.params.screenId} />
      </Suspense>
    );
  }
  const isTeleprompterPage = location.pathname.startsWith("/teleprompter");
  const isFunniesPage = location.pathname.startsWith("/funnies");

  return (
    <div className="App flex flex-col min-h-screen">
      {!isTeleprompterPage && <SiteHeader comics={isFunniesPage} />}
      <main className="flex-grow">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="join-room" element={<JoinRoomPage />} />
          <Route path="/waiting-room" element={<WaitingRoomPage />} />
          <Route path="/headline" element={<HeadlinePage />} />
          <Route path="/topic-vote" element={<TopicVotePage />} />
          <Route path="/secret-page" element={<SecretPage />} />
          <Route path="/script-writing" element={<UnderDevelopment />} />
          <Route path="/prompt-answering" element={<PromptAnswering />} />
          <Route path="/teleprompter" element={<Teleprompter />} />
          <Route path="/teleprompter/:roomName" element={<Teleprompter />} />
          <Route path="/teleprompter/replay/:resultId" element={<Teleprompter />} />
          <Route path="/script-review" element={<ScriptReview />} />
          <Route path="/funnies-draw" element={<FunniesDrawingPage />} />
          <Route path="/funnies-caption" element={<FunniesCaptionPage />} />
          <Route path="/funnies-showcase" element={<FunniesShowcasePage />} />
          <Route path="/funnies-winners/:resultId?" element={<FunniesWinnersPage />} />
        </Routes>
      </main>
      {!isTeleprompterPage && <Footer />}
    </div>
  );
}

export default App;
