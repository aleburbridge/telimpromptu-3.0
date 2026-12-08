import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link, matchPath, Navigate, useLocation, useNavigate } from "react-router-dom";
import Footer from "../components/Footer";
import SiteHeader from "../components/SiteHeader";
import { DRAWN_COMICS, GAME_TYPES } from "../constants/gameTypes";
import FunniesCaptionPage from "../pages/FunniesCaptionPage";
import FunniesDrawingPage from "../pages/FunniesDrawingPage";
import FunniesShowcasePage from "../pages/FunniesShowcasePage";
import FunniesWinnersPage from "../pages/FunniesWinnersPage";
import HeadlinePage from "../pages/HeadlinePage";
import HomePage from "../pages/HomePage";
import JoinRoomPage from "../pages/JoinRoomPage";
import PromptAnswering from "../pages/PromptAnswering";
import ScriptReview from "../pages/ScriptReview";
import Teleprompter from "../pages/Teleprompter";
import TopicVotePage from "../pages/TopicVotePage";
import WaitingRoomPage from "../pages/WaitingRoomPage";
import {
  broadcastRoom, captionPreview, comicsRoom, headline, playerId, players, promptRoom, rooms,
  scriptReview, showcasePreview, teleprompterLines, topicVoters, winningPanels,
} from "./sampleGames";
import "./DevPreview.css";

const rootPath = "/dev-preview";
const screenPath = id => `${rootPath}/${id}`;
const frameDocument = `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1"></head><body></body></html>`;
const rolePlayers = { playerId, players };
const waitingPlayers = players.map(({ id, playerName }) => ({ id, playerName, isReady: true }));

const screens = [
  {
    id: "home", label: "Home", Page: HomePage,
    data: ({ path, open }) => ({
      rooms,
      createPath: gameType => path("create-room", `?create=${gameType}`),
      openJoin: game => open(game === GAME_TYPES.FUNNIES ? "join-comics" : "join-room"),
      sessions: [
        { ...broadcastRoom, path: path("teleprompter-replay"), title: broadcastRoom.roomName, playerName: "Maya", role: "Host" },
        { ...comicsRoom, path: path("comic-winners"), title: comicsRoom.roomName, playerName: "Maya" },
      ],
    }),
  },
  {
    id: "create-room", label: "Create room", Page: HomePage,
    data: ({ open }) => ({
      create: true,
      openWaitingRoom: game => open(game === GAME_TYPES.FUNNIES ? "comics-waiting-room" : "broadcast-waiting-room"),
    }),
  },
  {
    id: "join-room", label: "Join broadcast room", Page: JoinRoomPage,
    data: ({ open }) => ({ room: broadcastRoom, onJoin: () => open("broadcast-waiting-room") }),
  },
  {
    id: "broadcast-waiting-room", label: "Broadcast waiting room", Page: WaitingRoomPage,
    data: ({ open }) => ({
      playerId, room: broadcastRoom, onStart: () => open("topic-vote"),
      players: waitingPlayers.map(player => player.id === playerId ? { ...player, isReady: false } : player),
    }),
  },
  {
    id: "topic-vote", label: "Topic vote", Page: TopicVotePage,
    data: ({ open }) => ({ playerId, players: topicVoters, onVote: () => open("headline") }),
  },
  {
    id: "headline", label: "Headline writer", Page: HeadlinePage,
    data: ({ open }) => ({ ...rolePlayers, room: broadcastRoom, headline, onSubmit: () => open("prompts") }),
  },
  {
    id: "headline-waiting", label: "Waiting for the headline", Page: HeadlinePage,
    data: () => ({ ...rolePlayers, playerId: players[1].id, room: broadcastRoom }),
  },
  {
    id: "prompts", label: "Broadcast prompts", Page: PromptAnswering,
    data: ({ open }) => ({ ...rolePlayers, room: promptRoom, onComplete: () => open("teleprompter") }),
  },
  {
    id: "teleprompter", label: "Live teleprompter", Page: Teleprompter, teleprompter: true,
    data: ({ path }) => ({
      lines: teleprompterLines, homePath: path("home"),
      livePath: screenPath("teleprompter"), sharePath: screenPath("teleprompter-replay"),
    }),
  },
  {
    id: "teleprompter-replay", label: "Teleprompter replay", Page: Teleprompter, teleprompter: true,
    data: ({ path }) => ({
      lines: teleprompterLines, homePath: path("home"), sharePath: screenPath("teleprompter-replay"),
    }),
  },
  {
    id: "join-comics", label: "Join Funnies room", Page: JoinRoomPage,
    data: ({ open }) => ({ room: comicsRoom, onJoin: () => open("comics-waiting-room") }),
  },
  {
    id: "comics-waiting-room", label: "Funnies waiting room", Page: WaitingRoomPage,
    data: ({ open }) => ({
      playerId, room: comicsRoom, players: waitingPlayers,
      onStart: source => open(source === DRAWN_COMICS ? "draw-comic" : "comic-captions"),
    }),
  },
  {
    id: "draw-comic", label: "Draw a comic", Page: FunniesDrawingPage, comics: true,
    data: ({ open }) => ({
      playerId, players: waitingPlayers, finishedPlayerIds: [players[1].id],
      onSubmit: () => open("comic-captions"),
    }),
  },
  { id: "comic-captions", label: "Write captions", Page: FunniesCaptionPage, comics: true, data: () => captionPreview },
  {
    id: "comic-showcase", label: "Caption showcase", Page: FunniesShowcasePage, comics: true,
    data: ({ open }) => ({ ...showcasePreview, onComplete: () => open("comic-winners") }),
  },
  {
    id: "comic-winners", label: "Comic winners", Page: FunniesWinnersPage, comics: true,
    data: () => ({ panels: winningPanels, sharePath: screenPath("comic-winners") }),
  },
  { id: "script-review", label: "Script review", Page: ScriptReview, data: () => scriptReview },
];

export default function DevPreview({ screenId }) {
  const { hash, key: locationKey } = useLocation();
  const navigate = useNavigate();
  const [device, setDevice] = useState(() => window.matchMedia("(max-width: 42rem)").matches ? "Mobile" : "Desktop");
  const [previewDocument, setPreviewDocument] = useState(null);
  const index = screens.findIndex(screen => screen.id === screenId);
  const focused = screens[index];
  const path = (id, search = "") => focused ? `${screenPath(id)}${search}` : `${rootPath}${search}#${id}`;
  const open = id => navigate(path(id));

  useEffect(() => {
    if (!previewDocument) return;
    if (hash) {
      previewDocument.getElementById(hash.slice(1))?.scrollIntoView();
    } else {
      previewDocument.defaultView.scrollTo(0, 0);
    }
  }, [previewDocument, screenId, hash, locationKey]);

  useEffect(() => {
    const oldTitle = document.title;
    document.title = "Dev preview · Telimpromptu";
    return () => { document.title = oldTitle; };
  }, []);

  async function loadViewport(event) {
    const doc = event.currentTarget.contentDocument;
    // Keep the router and game state in this React tree while using the frame's native CSS viewport.
    const loading = [];
    for (const stylesheet of document.head.querySelectorAll('style, link[rel="stylesheet"]')) {
      const copy = stylesheet.cloneNode(true);
      if (stylesheet.href) {
        copy.href = stylesheet.href;
        loading.push(new Promise(resolve => {
          copy.onload = copy.onerror = resolve;
        }));
      }
      doc.head.append(copy);
    }
    await Promise.all(loading);
    setPreviewDocument(doc);
  }

  function changeDevice(nextDevice) {
    if (device === nextDevice) return;
    const screen = [...(previewDocument?.querySelectorAll(".dev-preview-screen") ?? [])]
      .find(section => section.getBoundingClientRect().bottom > 0);
    const offset = Math.max(0, -(screen?.getBoundingClientRect().top ?? 0));
    setDevice(nextDevice);
    if (screen) {
      requestAnimationFrame(() => {
        if (!screen.isConnected) return;
        const { top, height } = screen.getBoundingClientRect();
        previewDocument.defaultView.scrollBy(0, top + Math.min(offset, height - 1));
      });
    }
  }

  function followPreviewLink(event) {
    // Plain anchors inside the preview should use the gallery's history too.
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest("a[href]");
    if (!link || link.target || link.hasAttribute("download")) return;
    const href = link.getAttribute("href");
    const url = new URL(href, window.location.href);
    if (url.origin !== window.location.origin || !matchPath("/dev-preview/:screenId?", url.pathname)) return;
    event.preventDefault();
    navigate(url.pathname + url.search + url.hash);
  }

  if (screenId && !focused) return <Navigate to={rootPath} replace />;

  return (
    <div className="dev-preview">
      <nav className="dev-preview-toolbar" aria-label="Screen previews">
        <h1 className="font-bold">Dev preview</h1>
        <select className="input" aria-label="Jump to a screen"
          value={focused?.id ?? ""} onChange={event => open(event.target.value)}>
          <option value="" disabled>Jump to a screen</option>
          {screens.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select>
        <div className="dev-preview-devices" role="group" aria-label="Preview viewport">
          {["Mobile", "Desktop"].map(label => (
            <button key={label} type="button" aria-pressed={device === label} onClick={() => changeDevice(label)}>
              {label}
            </button>
          ))}
        </div>
        <Link className="text-link" to={screenPath("comics")}>Comic catalog</Link>
        {focused && (
          <div className="dev-preview-controls">
            <Link className="text-link" to={`${rootPath}#${screenId}`}>All screens</Link>
            {screens[index - 1] && <Link className="text-link" to={screenPath(screens[index - 1].id)}>Previous</Link>}
            {screens[index + 1] && <Link className="text-link" to={screenPath(screens[index + 1].id)}>Next</Link>}
          </div>
        )}
      </nav>
      <div className="dev-preview-viewport" data-device={device}>
        <iframe title="Game screen preview" srcDoc={frameDocument} onLoad={loadViewport} />
      </div>
      {previewDocument && createPortal(
        <main className="dev-preview-screens" data-focused={Boolean(focused)} onClick={followPreviewLink}>
          {(focused ? [focused] : screens).map(({ id, label, Page, data, comics, teleprompter }) => (
            <section id={id} key={id} className="dev-preview-screen" aria-label={label}>
              {!focused && (
                <div className="dev-preview-screen-label">
                  <h2 className="font-semibold">{label}</h2>
                  <Link className="text-link" to={screenPath(id)} aria-label={`Open ${label} on its own`}>Open screen</Link>
                </div>
              )}
              <div className="dev-preview-app">
                {!teleprompter && <SiteHeader comics={comics} home={path("home")} />}
                <div className="dev-preview-content"><Page preview={data?.({ path, open })} /></div>
                {!teleprompter && <Footer />}
              </div>
            </section>
          ))}
        </main>,
        previewDocument.body,
      )}
    </div>
  );
}
