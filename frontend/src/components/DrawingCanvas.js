import { TrashIcon, UndoIcon } from "@primer/octicons-react";
import { forwardRef, useEffect, useId, useImperativeHandle, useRef, useState } from "react";

const HIGHLIGHTER_YELLOW = "#ffec8b";
const COLORS = [
  { name: "Black", value: "#241b24" },
  { name: "Red", value: "#cf3048" },
  { name: "Orange", value: "#e98324" },
  { name: "Yellow", value: "#e7b91b", highlighterValue: HIGHLIGHTER_YELLOW },
  { name: "Green", value: "#25844d" },
  { name: "Blue", value: "#2863ca" },
  { name: "Purple", value: "#8845ad" },
];
const BRUSH_SIZES = {
  Small: { dot: 6, pen: 3, highlighter: 24, eraser: 12 },
  Medium: { dot: 12, pen: 8, highlighter: 42, eraser: 30 },
  Large: { dot: 20, pen: 20, highlighter: 64, eraser: 60 },
};
const COMPOSITE_OPERATIONS = {
  pen: "source-over",
  highlighter: "destination-over",
  eraser: "destination-out",
};
const UNDO_LIMIT = 12;
const MAX_IMAGE_LENGTH = 1_000_000;

function canvasHasInk(context) {
  const { width, height } = context.canvas;
  const { data } = context.getImageData(0, 0, width, height);
  for (let alpha = 3; alpha < data.length; alpha += 4) {
    if (data[alpha]) return true;
  }
  return false;
}

function removeJpegPaper(context) {
  const { width, height } = context.canvas;
  const pixels = context.getImageData(0, 0, width, height);
  const { data } = pixels;
  // Recover transparency from the white background baked into older drafts.
  for (let offset = 0; offset < data.length; offset += 4) {
    const alpha = 255 - Math.min(data[offset], data[offset + 1], data[offset + 2]);
    data[offset + 3] = alpha;
    if (alpha === 0) continue;
    for (let channel = offset; channel < offset + 3; channel += 1) {
      data[channel] = 255 - (255 - data[channel]) * 255 / alpha;
    }
  }
  context.putImageData(pixels, 0, 0);
}

function encodeDrawing(canvas) {
  const image = canvas.toDataURL("image/png");
  if (image.length <= MAX_IMAGE_LENGTH) return image;

  // Keep dense drawings within the Firestore document size limit.
  const smallerCanvas = document.createElement("canvas");
  smallerCanvas.width = canvas.width / 2;
  smallerCanvas.height = canvas.height / 2;
  smallerCanvas.getContext("2d").drawImage(canvas, 0, 0, smallerCanvas.width, smallerCanvas.height);
  return smallerCanvas.toDataURL("image/png");
}

const DrawingCanvas = forwardRef(function DrawingCanvas({ initialImage, disabled, onChange }, ref) {
  const canvasRef = useRef(null);
  const history = useRef([]);
  const stroke = useRef(null);
  const [ready, setReady] = useState(false);
  const [hasInk, setHasInk] = useState(Boolean(initialImage));
  const [canUndo, setCanUndo] = useState(false);
  const [tool, setTool] = useState("pen");
  const [brushes, setBrushes] = useState({
    pen: { color: COLORS[0].value, size: "Medium" },
    highlighter: { color: HIGHLIGHTER_YELLOW, size: "Medium" },
    eraser: { size: "Medium" },
  });
  const sizeGroup = useId();
  const locked = disabled || !ready;
  const highlighting = tool === "highlighter";
  const erasing = tool === "eraser";
  const { size } = brushes[tool];
  const { color } = brushes[erasing ? "pen" : tool];
  const colorLabel = highlighting ? "Highlighter color" : "Brush color";

  useEffect(() => {
    const context = canvasRef.current.getContext("2d", { willReadFrequently: true });
    context.clearRect(0, 0, context.canvas.width, context.canvas.height);
    if (!initialImage) {
      setReady(true);
      return;
    }

    const image = new Image();
    image.onload = () => {
      context.drawImage(image, 0, 0, context.canvas.width, context.canvas.height);
      if (initialImage.startsWith("data:image/jpeg;")) removeJpegPaper(context);
      setReady(true);
    };
    image.onerror = () => {
      setHasInk(false);
      setReady(true);
      onChange(false);
    };
    image.src = initialImage;
    return () => { image.onload = image.onerror = null; };
  }, [initialImage, onChange]);

  useImperativeHandle(ref, () => ({
    getImage() {
      if (!ready) return undefined;
      if (!hasInk) return null;
      const canvas = canvasRef.current;
      if (stroke.current?.compositeOperation === "destination-out" && !canvasHasInk(canvas.getContext("2d"))) return null;
      return encodeDrawing(canvas);
    },
  }), [hasInk, ready]);

  function updateBrush(settings) {
    setBrushes((previous) => ({
      ...previous,
      [tool]: { ...previous[tool], ...settings },
    }));
  }

  function rememberCanvas(context) {
    history.current.push({
      pixels: context.getImageData(0, 0, context.canvas.width, context.canvas.height),
      hasInk,
    });
    if (history.current.length > UNDO_LIMIT) history.current.shift();
    setCanUndo(true);
  }

  function draw(event) {
    const canvas = canvasRef.current;
    const bounds = canvas.getBoundingClientRect();
    const x = (event.clientX - bounds.left) * canvas.width / bounds.width;
    const y = (event.clientY - bounds.top) * canvas.height / bounds.height;
    const context = canvas.getContext("2d");
    const activeStroke = stroke.current;

    context.save();
    context.globalCompositeOperation = activeStroke.compositeOperation;
    context.beginPath();
    if (activeStroke.point) {
      context.strokeStyle = activeStroke.color;
      context.lineWidth = activeStroke.width;
      context.lineCap = "round";
      context.moveTo(...activeStroke.point);
      context.lineTo(x, y);
      context.stroke();
    } else {
      context.fillStyle = activeStroke.color;
      context.arc(x, y, activeStroke.width / 2, 0, 2 * Math.PI);
      context.fill();
    }
    context.restore();
    activeStroke.point = [x, y];
    onChange(true);
  }

  function startStroke(event) {
    if (locked || stroke.current || event.button !== 0 || (erasing && !hasInk)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    rememberCanvas(canvasRef.current.getContext("2d"));
    stroke.current = {
      pointerId: event.pointerId,
      color,
      width: BRUSH_SIZES[size][tool],
      compositeOperation: COMPOSITE_OPERATIONS[tool],
    };
    draw(event);
    setHasInk(true);
  }

  function endStroke(event) {
    const activeStroke = stroke.current;
    if (activeStroke?.pointerId !== event.pointerId) return;
    stroke.current = null;
    if (activeStroke.compositeOperation === "destination-out") {
      const remainingInk = canvasHasInk(canvasRef.current.getContext("2d"));
      setHasInk(remainingInk);
      onChange(remainingInk);
    }
  }

  function undo() {
    const previous = history.current.pop();
    if (!previous) return;
    stroke.current = null;
    canvasRef.current.getContext("2d").putImageData(previous.pixels, 0, 0);
    setHasInk(previous.hasInk);
    setCanUndo(history.current.length > 0);
    onChange(previous.hasInk);
  }

  function clear() {
    const context = canvasRef.current.getContext("2d");
    stroke.current = null;
    rememberCanvas(context);
    context.clearRect(0, 0, context.canvas.width, context.canvas.height);
    setHasInk(false);
    onChange(false);
  }

  return (
    <div className="space-y-3">
      <div className="funnies-image-frame">
        <canvas
          ref={canvasRef}
          className="funnies-drawing-canvas"
          width={720}
          height={480}
          aria-label="Comic drawing canvas"
          onPointerDown={startStroke}
          onPointerMove={(event) => {
            if (!locked && stroke.current?.pointerId === event.pointerId) draw(event);
          }}
          onPointerUp={endStroke}
          onPointerCancel={endStroke}
          onLostPointerCapture={endStroke}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="funnies-colors" role="group" aria-label={colorLabel}>
          {COLORS.map(({ name, value, highlighterValue }) => {
            const swatch = highlighting ? highlighterValue ?? value : value;
            return (
              <button
                key={name}
                type="button"
                className="funnies-color-button"
                style={{ "--brush-color": swatch }}
                aria-label={name}
                title={name}
                aria-pressed={!erasing && color === swatch}
                disabled={locked || erasing}
                onClick={() => updateBrush({ color: swatch })}
              />
            );
          })}
          <input
            type="color"
            className="funnies-custom-color"
            aria-label={`Custom ${colorLabel.toLowerCase()}`}
            title="Custom color"
            disabled={locked || erasing}
            value={color}
            onChange={(event) => updateBrush({ color: event.target.value })}
          />
        </div>
        <div className="funnies-brush-sizes" role="radiogroup" aria-label={erasing ? "Eraser size" : "Brush size"}>
          {Object.entries(BRUSH_SIZES).map(([label, { dot }]) => (
            <label key={label} title={label}>
              <input
                type="radio"
                className="sr-only"
                name={sizeGroup}
                aria-label={label}
                checked={size === label}
                disabled={locked}
                onChange={() => updateBrush({ size: label })}
              />
              <span style={{ "--brush-dot-size": `${dot}px` }} aria-hidden="true" />
            </label>
          ))}
        </div>
        <button
          type="button"
          className="btn btn-secondary funnies-tool"
          aria-pressed={highlighting}
          disabled={locked}
          onClick={() => setTool(highlighting ? "pen" : "highlighter")}
        >
          Highlighter
        </button>
        <button
          type="button"
          className="btn btn-secondary funnies-icon-button funnies-tool"
          aria-label="Eraser"
          aria-pressed={erasing}
          title="Eraser"
          disabled={locked}
          onClick={() => setTool(erasing ? "pen" : "eraser")}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m7 21-4.3-4.3a2.4 2.4 0 0 1 0-3.4l9.6-9.6a2.4 2.4 0 0 1 3.4 0l5.6 5.6a2.4 2.4 0 0 1 0 3.4L13 21M22 21H7M5 11l9 9" />
          </svg>
        </button>
        <button
          type="button"
          className="btn btn-secondary funnies-icon-button"
          aria-label="Undo"
          title="Undo"
          onClick={undo}
          disabled={locked || !canUndo}
        >
          <UndoIcon />
        </button>
        <button
          type="button"
          className="btn btn-secondary funnies-icon-button"
          aria-label="Clear drawing"
          title="Clear drawing"
          onClick={clear}
          disabled={locked || !hasInk}
        >
          <TrashIcon />
        </button>
      </div>
    </div>
  );
});

export default DrawingCanvas;
