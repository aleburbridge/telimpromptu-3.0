import { useEffect } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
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
import { SecretPage } from "../pages/SecretPage";
import Teleprompter from "../pages/Teleprompter";
import TopicVotePage from "../pages/TopicVotePage";
import { UnderDevelopment } from "../pages/UnderDevelopment";
import WaitingRoomPage from "../pages/WaitingRoomPage";
import {
  broadcastRoom, captionPreview, comicsRoom, headline, playerId, players, promptRoom, rooms,
  scriptReview, showcasePreview, teleprompterLines, topicVoters, winningPanels,
} from "./sampleGames";
import "./DevPreview.css";

const rootPath = "/dev-preview";
const screenPath = id => `${rootPath}/${id}`;
const rolePlayers = { playerId, players };
const waitingPlayers = players.map(({ id, playerName }) => ({ id, playerName, isReady: true }));

const screens = [
  {
    id: "home", label: "Home", Page: HomePage,
    data: ({ path, open }) => ({
      rooms,
      createPath: path("create-room"),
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
      rooms, create: true, openJoin: game => open(game === GAME_TYPES.FUNNIES ? "join-comics" : "join-room"),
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
  { id: "script-writing", label: "Script writing", Page: UnderDevelopment },
  { id: "secret-page", label: "Secret page", Page: SecretPage },
];

export default function DevPreview({ screenId }) {
  const { hash, key: locationKey } = useLocation();
  const navigate = useNavigate();
  const index = screens.findIndex(screen => screen.id === screenId);
  const focused = screens[index];
  const path = id => focused ? screenPath(id) : `${rootPath}#${id}`;
  const open = id => navigate(path(id));

  useEffect(() => {
    if (hash) {
      document.getElementById(hash.slice(1))?.scrollIntoView();
    } else {
      window.scrollTo(0, 0);
    }
  }, [screenId, hash, locationKey]);

  useEffect(() => {
    const oldTitle = document.title;
    document.title = "Dev preview · Telimpromptu";
    return () => { document.title = oldTitle; };
  }, []);

  if (screenId && !focused) return <Navigate to={rootPath} replace />;

  return (
    <div className="dev-preview" data-focused={Boolean(focused)}>
      <nav className="dev-preview-toolbar" aria-label="Screen previews">
        <h1 className="font-bold">Dev preview</h1>
        <select className="input" aria-label="Jump to a screen"
          value={focused?.id ?? ""} onChange={event => open(event.target.value)}>
          <option value="" disabled>Jump to a screen</option>
          {screens.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select>
        {focused && (
          <div className="dev-preview-controls">
            <Link className="text-link" to={`${rootPath}#${screenId}`}>All screens</Link>
            {screens[index - 1] && <Link className="text-link" to={screenPath(screens[index - 1].id)}>Previous</Link>}
            {screens[index + 1] && <Link className="text-link" to={screenPath(screens[index + 1].id)}>Next</Link>}
          </div>
        )}
      </nav>
      <main>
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
      </main>
    </div>
  );
}
