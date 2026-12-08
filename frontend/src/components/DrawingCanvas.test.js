import { fireEvent, render, screen } from "@testing-library/react";
import DrawingCanvas from "./DrawingCanvas";

afterEach(() => jest.restoreAllMocks());

test("keeps the selected swatch and uses it for strokes when switching drawing tools", () => {
  const strokeColors = [];
  jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function () {
    return {
      canvas: this,
      clearRect: jest.fn(),
      getImageData: jest.fn(),
      putImageData: jest.fn(),
      drawImage: jest.fn(),
      save: jest.fn(),
      restore: jest.fn(),
      beginPath: jest.fn(),
      arc: jest.fn(),
      fill() { strokeColors.push(this.fillStyle); },
    };
  });

  render(<DrawingCanvas />);
  const canvas = screen.getByLabelText("Comic drawing canvas");
  canvas.setPointerCapture = jest.fn();
  jest.spyOn(canvas, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 720, height: 480 });
  const drawDot = () => {
    fireEvent(canvas, new MouseEvent("pointerdown", { bubbles: true, clientX: 20, clientY: 20 }));
    fireEvent(canvas, new MouseEvent("pointerup", { bubbles: true }));
  };

  fireEvent.click(screen.getByRole("button", { name: "Blue" }));
  fireEvent.click(screen.getByRole("radio", { name: "Highlighter" }));
  expect(screen.getByRole("button", { name: "Blue", pressed: true })).toBeTruthy();
  drawDot();

  fireEvent.click(screen.getByRole("button", { name: "Yellow" }));
  drawDot();
  fireEvent.click(screen.getByRole("radio", { name: "Pencil" }));
  expect(screen.getByRole("button", { name: "Yellow", pressed: true })).toBeTruthy();
  drawDot();

  expect(strokeColors).toEqual(["#2863ca", "#ffec8b", "#e7b91b"]);
});
