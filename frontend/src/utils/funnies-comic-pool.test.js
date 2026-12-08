import { doc, getDocFromServer, setDoc } from "firebase/firestore";
import { selectSuppliedComics } from "./funnies-comic-pool";
import { saveDrawingVersion } from "./funnies-drawings";

jest.mock("../config/firebase", () => ({}));
jest.mock("firebase/firestore", () => ({
  collection: jest.fn(),
  doc: jest.fn(),
  getDocFromServer: jest.fn(),
  setDoc: jest.fn(),
}));

const original = "drawing_room_artist";
const image = "data:image/png;base64,AA==";
const editedImage = "data:image/png;base64,AQ==";
const provided = ["one", "two", "three", "four"];
let drawings;
let random;

beforeEach(() => {
  drawings = new Map([[original, { image }]]);
  let version = 0;
  doc.mockImplementation((_db, _collection, id) => ({ id: id ?? `Version${++version}` }));
  getDocFromServer.mockImplementation(async ({ id }) => ({ data: () => drawings.get(id) }));
  setDoc.mockImplementation(async ({ id }, data) => { drawings.set(id, data); });
  random = jest.spyOn(Math, "random").mockReturnValue(0.99);
});

afterEach(() => random.mockRestore());

async function chooseComics(...picks) {
  const images = await selectSuppliedComics(
    { get: getDocFromServer }, provided, picks.map(comicPoolPicks => ({ comicPoolPicks })),
  );
  expect(images).toHaveLength(4);
  return images.filter(id => !provided.includes(id));
}

test("keeps the comic ID through successive edits and copies, and prefers the edit", async () => {
  const copy = await saveDrawingVersion(original, image);
  const edit = await saveDrawingVersion(copy, editedImage);
  const editCopy = await saveDrawingVersion(edit, editedImage);
  expect(drawings.get(copy)).toMatchObject({ comicId: "artist", isEdited: false });
  expect(drawings.get(edit)).toMatchObject({ comicId: "artist", isEdited: true });
  expect(drawings.get(editCopy)).toMatchObject({ comicId: "artist", isEdited: true });

  random.mockReturnValueOnce(0.6);
  expect(await chooseComics([original, copy], [edit])).toEqual([edit]);
});

test("takes one version of an older comic and fills the round with other comics", async () => {
  const legacyEdit = "drawing_saved-OldVersion_artist";
  const other = "drawing_room_other";
  drawings.set(legacyEdit, { image: editedImage });
  drawings.set(other, { image });
  random.mockReturnValueOnce(0.01);
  expect(await chooseComics([original, "drawing_missing"], [original, legacyEdit, other]))
    .toEqual([legacyEdit, other]);
});

test.each([[0.49, "First"], [0.5, "Second"]])(
  "gives each eligible edit an equal chance with a tie breaker of %s",
  async (tieBreaker, winner) => {
    const first = "drawing_saved-First_artist";
    const second = "drawing_saved-Second_artist";
    drawings.set(first, { image: editedImage, comicId: "artist", isEdited: true });
    drawings.set(second, { image: editedImage });
    random.mockReturnValueOnce(0.01).mockReturnValueOnce(tieBreaker);
    expect(await chooseComics([first, original], [first], [second])).toEqual([`drawing_saved-${winner}_artist`]);
  },
);
