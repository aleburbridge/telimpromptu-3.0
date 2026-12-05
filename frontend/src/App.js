import React, { lazy, Suspense, useEffect, useState } from "react";
import "./App.css";
import HomePage from "./pages/HomePage";
import JoinRoomPage from "./pages/JoinRoomPage";
import WaitingRoomPage from "./pages/WaitingRoomPage";
import HeadlinePage from "./pages/HeadlinePage";
import TopicVotePage from "./pages/TopicVotePage";
import { Route, Routes, useLocation, useMatch, useSearchParams } from "react-router-dom";
import Footer from "./components/Footer";
import PromptAnswering from "./pages/PromptAnswering";
import Teleprompter from "./pages/Teleprompter";
import ScriptReview from "./pages/ScriptReview";
import FunniesDrawingPage from "./pages/FunniesDrawingPage";
import FunniesCaptionPage from "./pages/FunniesCaptionPage";
import FunniesShowcasePage from "./pages/FunniesShowcasePage";
import FunniesWinnersPage from "./pages/FunniesWinnersPage";
import SavedComicEditorPage from "./pages/SavedComicEditorPage";
import SiteHeader from "./components/SiteHeader";
import { readSavedComics, subscribeToSavedComics } from "./utils/funnies-comic-pool";
import useActiveRooms from "./utils/use-active-rooms";

const DevPreview = lazy(() => import("./preview/DevPreview"));
const ComicCatalog = lazy(() => import("./preview/ComicCatalog"));

function App() {
  const location = useLocation();
  const preview = useMatch("/dev-preview/:screenId?");
  const home = useMatch("/");
  if (preview) {
    if (preview.params.screenId === "comics") {
      return (
        <SiteLayout comics>
          <Suspense fallback={<p className="page-frame" role="status">Loading comic catalog…</p>}>
            <ComicCatalog />
          </Suspense>
        </SiteLayout>
      );
    }
    return (
      <Suspense fallback={<p className="page-frame" role="status">Loading screen previews…</p>}>
        <DevPreview screenId={preview.params.screenId} />
      </Suspense>
    );
  }
  if (home) return <HomeRoute />;

  const isTeleprompterPage = location.pathname.startsWith("/teleprompter");
  const isFunniesPage = location.pathname.startsWith("/funnies");

  return (
    <SiteLayout teleprompter={isTeleprompterPage} comics={isFunniesPage}>
      <Routes>
        <Route path="join-room" element={<JoinRoomPage />} />
        <Route path="/waiting-room" element={<WaitingRoomPage />} />
        <Route path="/headline" element={<HeadlinePage />} />
        <Route path="/topic-vote" element={<TopicVotePage />} />
        <Route path="/prompt-answering" element={<PromptAnswering />} />
        <Route path="/teleprompter" element={<Teleprompter />} />
        <Route path="/teleprompter/:roomName" element={<Teleprompter />} />
        <Route path="/teleprompter/replay/:resultId" element={<Teleprompter />} />
        <Route path="/script-review" element={<ScriptReview />} />
        <Route path="/funnies-draw" element={<FunniesDrawingPage />} />
        <Route path="/funnies-caption" element={<FunniesCaptionPage />} />
        <Route path="/funnies-showcase" element={<FunniesShowcasePage />} />
        <Route path="/funnies-winners/:resultId?" element={<FunniesWinnersPage />} />
        <Route path="/funnies-comics/:comicId/edit" element={<SavedComicEditorPage />} />
        <Route path="*" element={<p className="page-frame">Page not found.</p>} />
      </Routes>
    </SiteLayout>
  );
}

function HomeRoute() {
  const [searchParams] = useSearchParams();
  const create = searchParams.has("create");
  const { rooms, failed, retry } = useActiveRooms();
  const [savedComics, setSavedComics] = useState(readSavedComics);
  useEffect(() => subscribeToSavedComics(() => setSavedComics(readSavedComics())), []);

  const roomsStatus = failed ? (
    <div className="room-stack">
      <p role="alert">Could not load active rooms.</p>
      {retry && (
        <button type="button" className="btn btn-secondary justify-self-start" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  ) : <p className="sr-only" role="status">Loading active rooms…</p>;

  if (!create && (!rooms || failed) && !savedComics.length) {
    return <main className="page-frame">{roomsStatus}</main>;
  }
  return (
    <SiteLayout>
      <HomePage rooms={failed ? null : rooms} roomsStatus={roomsStatus} create={create}
        savedComics={savedComics} />
    </SiteLayout>
  );
}

function SiteLayout({ teleprompter, comics, children }) {
  return (
    <div className="App flex flex-col min-h-screen">
      {!teleprompter && <SiteHeader comics={comics} />}
      <main className="flex-grow">{children}</main>
      {!teleprompter && <Footer />}
    </div>
  );
}

export default App;
