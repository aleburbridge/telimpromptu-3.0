import React from "react";
import "./App.css";
import HomePage from "./pages/HomePage";
import JoinRoomPage from "./pages/JoinRoomPage";
import WaitingRoomPage from "./pages/WaitingRoomPage";
import HeadlinePage from "./pages/HeadlinePage";
import TopicVotePage from "./pages/TopicVotePage";
import { Route, Routes, Link, useLocation, useMatch } from "react-router-dom";
import { SecretPage } from "./pages/SecretPage";
// import { ScriptWritingPage } from './pages/ScriptWritingPage';
import Footer from "./components/Footer";
import PromptAnswering from "./pages/PromptAnswering";
import Teleprompter from "./pages/Teleprompter";
import ScriptReview from "./pages/ScriptReview";
import { UnderDevelopment } from "./pages/UnderDevelopment";
import FunniesCaptionPage from "./pages/FunniesCaptionPage";
import FunniesShowcasePage from "./pages/FunniesShowcasePage";
import FunniesWinnersPage from "./pages/FunniesWinnersPage";
import { COMICS_TITLE } from "./constants/gameTypes";

function App() {
  const location = useLocation();
  const isTeleprompterPage = location.pathname.startsWith("/teleprompter");
  const isFunniesPage = location.pathname.startsWith("/funnies");
  const isFunniesShowcasePage = Boolean(useMatch("/funnies-showcase"));
  const isFunniesWinnersPage = Boolean(useMatch("/funnies-winners/:resultId?"));
  const showFooterComicCredits = isFunniesPage && !isFunniesShowcasePage && !isFunniesWinnersPage;

  return (
    <div className="App flex flex-col min-h-screen">
      {!isTeleprompterPage && (
        <header className="site-header">
          <Link to="/" className="wordmark">
            {isFunniesPage ? `Telimpromptu ${COMICS_TITLE}` : "Telimpromptu"}
          </Link>
        </header>
      )}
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
          <Route path="/funnies-caption" element={<FunniesCaptionPage />} />
          <Route path="/funnies-showcase" element={<FunniesShowcasePage />} />
          <Route path="/funnies-winners/:resultId?" element={<FunniesWinnersPage />} />
        </Routes>
      </main>
      {!isTeleprompterPage && <Footer showComicCredits={showFooterComicCredits} />}
    </div>
  );
}

export default App;
