import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { doc, runTransaction } from "firebase/firestore";
import { MemoryRouter } from "react-router-dom";
import { FUNNIES_IMAGE_PATHS } from "../constants/funniesImages";
import { NoProvidedComicsError, startRoom } from "../utils/room-utils";
import ComicCatalog from "./ComicCatalog";

jest.mock("../config/firebase", () => ({
  db: "db", playerCollectionRef: "players", roomsCollectionRef: "rooms",
}));
jest.mock("../config/axios", () => ({}));
jest.mock("firebase/firestore", () => ({ doc: jest.fn(), runTransaction: jest.fn() }));

const [firstPanel, secondPanel, ...remainingPanels] = FUNNIES_IMAGE_PATHS;
const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
  jest.clearAllMocks();
});

test("requires the script editor key and removes a panel after the server confirms deletion", async () => {
  let removedImages = remainingPanels;
  global.fetch = jest.fn(async (url, request) => {
    if (request.headers.Authorization !== "Bearer script-editor-key") {
      return { ok: false, json: async () => ({ message: "The editor key was not accepted." }) };
    }
    if (request.method === "DELETE") {
      removedImages = [...removedImages, JSON.parse(request.body).imageId];
      return { ok: true };
    }
    return { ok: true, json: async () => ({ removedImages }) };
  });
  render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ComicCatalog />
    </MemoryRouter>,
  );

  function unlock(key) {
    fireEvent.change(screen.getByLabelText("Script editor key"), { target: { value: key } });
    fireEvent.click(screen.getByRole("button", { name: "Unlock" }));
  }

  unlock("wrong-key");
  expect((await screen.findByRole("alert")).textContent).toBe("The editor key was not accepted.");
  expect(screen.queryByRole("list", { name: "Available comic panels" })).toBeNull();

  unlock("script-editor-key");
  const removeButton = await screen.findByRole("button", { name: "Delete Panel 1" });
  fireEvent.click(removeButton);
  expect(global.fetch).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole("button", { name: "Confirm delete" }));
  await waitFor(() => expect(screen.queryByRole("link", { name: "Open Panel 1 at full size" })).toBeNull());
  expect(removedImages).toContain(firstPanel);

  fireEvent.click(screen.getByRole("button", { name: "Lock catalog" }));
  unlock("script-editor-key");
  await screen.findByRole("button", { name: "Delete Panel 2" });
  expect(screen.queryByRole("link", { name: "Open Panel 1 at full size" })).toBeNull();
});

test("assigns only available panels when starting a provided-comics room", async () => {
  const players = ["alex", "bea", "chris"].map(id => ({ id, isReady: true, roomId: "room" }));
  const room = { gameType: "funnies", players: players.map(player => player.id) };
  let removedImages = [firstPanel, ...remainingPanels];
  doc.mockImplementation((collection, name, id) => id ?? `${collection}/${name}`);
  const update = jest.fn();
  runTransaction.mockImplementation((db, execute) => execute({
    get: async ref => ({
      id: ref.split("/").at(-1),
      data: () => {
        if (ref === "rooms/room") return room;
        if (ref === "provided") return { removedImages };
        return players.find(player => ref === `players/${player.id}`);
      },
    }),
    update,
  }));

  await expect(startRoom("room", "alex", players)).resolves.toBe(true);
  expect(update).toHaveBeenCalledWith("rooms/room", { isJoinable: false, funnies: { images: [secondPanel] } });

  removedImages = FUNNIES_IMAGE_PATHS;
  await expect(startRoom("room", "alex", players)).rejects.toBeInstanceOf(NoProvidedComicsError);
  expect(update).toHaveBeenCalledTimes(1);
});
