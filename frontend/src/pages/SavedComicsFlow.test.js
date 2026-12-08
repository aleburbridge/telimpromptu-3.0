import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { collection, doc, getDocFromServer, setDoc } from "firebase/firestore";
import { MemoryRouter } from "react-router-dom";
import App from "../App";
import { deleteSavedComic, sampleComicPool } from "../utils/funnies-comic-pool";

jest.mock("../config/firebase", () => ({}));
jest.mock("../config/axios", () => ({}));
jest.mock("../utils/use-active-rooms", () => () => ({ rooms: [], failed: false }));
jest.mock("firebase/firestore", () => ({
  collection: jest.fn(),
  doc: jest.fn(),
  getDocFromServer: jest.fn(),
  setDoc: jest.fn(),
}));

const originalId = "drawing_oldRoom_bea";
const originalImage = "data:image/jpeg;base64,AA==";
const editedImage = "data:image/png;base64,AQ==";
const storageKey = `funnies:comic-pool:${originalId}`;

function openHome() {
  render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <App />
    </MemoryRouter>,
  );
}

function gallery() {
  return within(screen.getByRole("region", { name: "Saved comics" }));
}

function openGallery() {
  fireEvent.click(gallery().getByRole("button", { name: "Saved comics", expanded: false }));
}

async function editComic() {
  fireEvent.click(gallery().getByRole("link", { name: "Edit saved comic 1" }));
  expect(screen.queryByRole("timer")).toBeNull();
  const copy = await screen.findByRole("button", { name: "Save a copy" });
  await waitFor(() => expect(copy.disabled).toBe(false));
  expect(screen.getByRole("button", { name: "Overwrite original" }).disabled).toBe(true);

  const canvas = screen.getByLabelText("Comic drawing canvas");
  canvas.setPointerCapture = jest.fn();
  jest.spyOn(canvas, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 720, height: 480 });
  fireEvent(canvas, new MouseEvent("pointerdown", { bubbles: true, clientX: 100, clientY: 120 }));
}

let drawings;
beforeEach(() => {
  drawings = new Map([[originalId, { image: originalImage }]]);
  collection.mockImplementation((db, name) => name);
  doc.mockImplementation((db, collectionName, id) => ({ id: id ?? "Version1" }));
  getDocFromServer.mockImplementation(async ({ id }) => ({ data: () => drawings.get(id) }));
  setDoc.mockImplementation(async ({ id }, data) => { drawings.set(id, data); });

  jest.spyOn(window, "Image").mockImplementation(() => ({
    set src(value) { Promise.resolve(value).then(() => this.onload?.()); },
  }));
  jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function () {
    return {
      canvas: this,
      clearRect: jest.fn(),
      drawImage: jest.fn(),
      getImageData: () => ({ data: new Uint8ClampedArray([0, 0, 0, 255]) }),
      putImageData: jest.fn(),
      save: jest.fn(),
      restore: jest.fn(),
      beginPath: jest.fn(),
      arc: jest.fn(),
      fill: jest.fn(),
    };
  });
  jest.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(editedImage);
});

afterEach(() => {
  localStorage.clear();
  jest.restoreAllMocks();
});

test("hides the gallery when there are no saved drawings", () => {
  openHome();
  expect(screen.queryByRole("region", { name: "Saved comics" })).toBeNull();
});

test("copies an edited legacy drawing and deletes only the selected saved entry", async () => {
  localStorage.setItem(storageKey, "1");
  openHome();
  expect(gallery().queryByRole("link", { name: "Edit saved comic 1" })).toBeNull();
  openGallery();
  expect((await gallery().findByRole("img")).getAttribute("src")).toBe(originalImage);
  fireEvent.click(gallery().getByRole("button", { name: "Saved comics", expanded: true }));
  expect(gallery().queryByRole("img")).toBeNull();
  openGallery();

  await editComic();
  fireEvent.click(screen.getByRole("button", { name: "Save a copy" }));
  expect(await screen.findByText("Comic copy saved.")).toBeTruthy();
  expect((await gallery().findAllByRole("img")).map(img => img.getAttribute("src")))
    .toEqual([originalImage, editedImage]);
  expect(new Set(sampleComicPool())).toEqual(new Set([originalId, "drawing_saved-Version1_bea"]));

  fireEvent.click(gallery().getByRole("button", { name: "Delete saved comic 2" }));
  fireEvent.click(gallery().getByRole("button", { name: "Cancel" }));
  expect(gallery().getAllByRole("listitem")).toHaveLength(2);
  fireEvent.click(gallery().getByRole("button", { name: "Delete saved comic 2" }));
  fireEvent.click(gallery().getByRole("button", { name: "Confirm delete" }));
  expect(sampleComicPool()).toEqual([originalId]);
  fireEvent.click(gallery().getByRole("button", { name: "Delete saved comic 1" }));
  fireEvent.click(gallery().getByRole("button", { name: "Confirm delete" }));
  expect(screen.queryByRole("region", { name: "Saved comics" })).toBeNull();
  expect(drawings.get(originalId)).toEqual({ image: originalImage });
});

test("overwrites a saved drawing after a retry while preserving its shared original", async () => {
  localStorage.setItem(storageKey, "1");
  openHome();
  openGallery();
  await gallery().findByRole("img");
  await editComic();

  setDoc.mockRejectedValueOnce(new Error("Write failed"));
  fireEvent.click(screen.getByRole("button", { name: "Overwrite original" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Could not save this comic. Try again.");
  expect(sampleComicPool()).toEqual([originalId]);
  fireEvent.click(screen.getByRole("button", { name: "Overwrite original" }));

  expect(await screen.findByText("Comic overwritten.")).toBeTruthy();
  expect((await gallery().findByRole("img")).getAttribute("src")).toBe(editedImage);
  expect(drawings.get(originalId)).toEqual({ image: originalImage });
  expect(sampleComicPool()).toEqual(["drawing_saved-Version1_bea"]);
});

test("does not restore a comic deleted while an overwrite is in progress", async () => {
  localStorage.setItem(storageKey, "1");
  openHome();
  openGallery();
  await gallery().findByRole("img");
  await editComic();

  let finishWrite;
  setDoc.mockImplementationOnce(() => new Promise(resolve => { finishWrite = resolve; }));
  fireEvent.click(screen.getByRole("button", { name: "Overwrite original" }));
  await waitFor(() => expect(finishWrite).toBeDefined());
  deleteSavedComic(originalId);
  finishWrite();

  expect((await screen.findByRole("alert")).textContent).toMatch(/This saved comic changed/);
  expect(sampleComicPool()).toEqual([]);
  expect(screen.getByRole("button", { name: "Save a copy" }).disabled).toBe(false);
});
