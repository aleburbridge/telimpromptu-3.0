import { PencilIcon, TrashIcon, UndoIcon } from "@primer/octicons-react";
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
  Small: { dot: 6, width: 3, eraser: 12 },
  Medium: { dot: 12, width: 8, eraser: 30 },
  Large: { dot: 20, width: 20, eraser: 60 },
};
const DRAWING_TOOLS = [
  { id: "pen", label: "Pencil" },
  { id: "highlighter", label: "Highlighter", path: "m9 11 8-8 4 4-8 8M9 11l4 4-4 4H5v-4l4-4ZM5 19l-2 2m12 0h6" },
  { id: "eraser", label: "Eraser", path: "m7 21-4.3-4.3a2.4 2.4 0 0 1 0-3.4l9.6-9.6a2.4 2.4 0 0 1 3.4 0l5.6 5.6a2.4 2.4 0 0 1 0 3.4L13 21M22 21H7M5 11l9 9" },
  { id: "fill", label: "Paint bucket", path: "m3 3 7 7M12 3l8 8-8 8a2.83 2.83 0 0 1-4 0l-4-4a2.83 2.83 0 0 1 0-4l8-8ZM3 13h15m3 2c0 1.5-2 2.5-2 4a2 2 0 0 0 4 0c0-1.5-2-2.5-2-4Z" },
];
const FILL_TOLERANCE = 24;
const UNDO_LIMIT = 12;
const MAX_IMAGE_LENGTH = 1_000_000;

function canvasPoint(canvas, event) {
  const bounds = canvas.getBoundingClientRect();
  return [
    (event.clientX - bounds.left) * canvas.width / bounds.width,
    (event.clientY - bounds.top) * canvas.height / bounds.height,
  ];
}

function fillRegion({ data, width, height }, x, y, color) {
  if (x < 0 || x >= width || y < 0 || y >= height) return false;

  const start = y * width + x;
  const [red, green, blue, alpha] = data.subarray(start * 4, start * 4 + 4);
  const fill = [1, 3, 5].map((index) => parseInt(color.slice(index, index + 2), 16));
  if (alpha === 255 && red === fill[0] && green === fill[1] && blue === fill[2]) return false;
  fill.push(255);

  const pixelCount = width * height;
  const visited = new Uint8Array(pixelCount);
  const pending = [];

  function visit(index) {
    if (visited[index]) return;
    visited[index] = 1;
    const offset = index * 4;
    if (Math.abs(data[offset + 3] - alpha) > FILL_TOLERANCE) return;
    if (alpha > FILL_TOLERANCE && (
      Math.abs(data[offset] - red) > FILL_TOLERANCE ||
      Math.abs(data[offset + 1] - green) > FILL_TOLERANCE ||
      Math.abs(data[offset + 2] - blue) > FILL_TOLERANCE
    )) return;

    data.set(fill, offset);
    pending.push(index);
  }

  visit(start);
  while (pending.length) {
    const index = pending.pop();
    const column = index % width;
    if (column > 0) visit(index - 1);
    if (column < width - 1) visit(index + 1);
    if (index >= width) visit(index - width);
    if (index < pixelCount - width) visit(index + width);
  }

  return true;
}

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

const DrawingCanvas = forwardRef(function DrawingCanvas({ initialImage, disabled, onChange, onImageLoad }, ref) {
  const canvasRef = useRef(null);
  const history = useRef([]);
  const stroke = useRef(null);
  const highlighterLayer = useRef(null);
  const [ready, setReady] = useState(false);
  const [hasInk, setHasInk] = useState(Boolean(initialImage));
  const [canUndo, setCanUndo] = useState(false);
  const [tool, setTool] = useState("pen");
  const [brushSize, setBrushSize] = useState("Medium");
  const [eraserSize, setEraserSize] = useState("Medium");
  const [brushColor, setBrushColor] = useState(COLORS[0].value);
  const [highlighterColor, setHighlighterColor] = useState(HIGHLIGHTER_YELLOW);
  const sizeGroup = useId();
  const toolGroup = useId();
  const locked = disabled || !ready;
  const highlighting = tool === "highlighter";
  const erasing = tool === "eraser";
  const filling = tool === "fill";
  const size = erasing ? eraserSize : brushSize;
  const setSize = erasing ? setEraserSize : setBrushSize;
  const color = highlighting ? highlighterColor : brushColor;
  const setColor = highlighting ? setHighlighterColor : setBrushColor;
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
      onImageLoad?.(true);
    };
    image.onerror = () => {
      setHasInk(false);
      setReady(true);
      onChange(false);
      onImageLoad?.(false);
    };
    image.src = initialImage;
    return () => { image.onload = image.onerror = null; };
  }, [initialImage, onChange, onImageLoad]);

  useImperativeHandle(ref, () => ({
    getImage() {
      if (!ready) return undefined;
      if (!hasInk) return null;
      const canvas = canvasRef.current;
      if (stroke.current?.compositeOperation === "destination-out" && !canvasHasInk(canvas.getContext("2d"))) return null;
      return encodeDrawing(canvas);
    },
  }), [hasInk, ready]);

  function rememberCanvas(context) {
    const pixels = context.getImageData(0, 0, context.canvas.width, context.canvas.height);
    history.current.push({ pixels, hasInk });
    if (history.current.length > UNDO_LIMIT) history.current.shift();
    setCanUndo(true);
    return pixels;
  }

  function draw(event) {
    const canvas = canvasRef.current;
    const [x, y] = canvasPoint(canvas, event);
    const context = canvas.getContext("2d");
    const activeStroke = stroke.current;
    const strokeContext = activeStroke.layer ?? context;

    strokeContext.save();
    strokeContext.globalCompositeOperation = activeStroke.compositeOperation;
    strokeContext.beginPath();
    if (activeStroke.point) {
      strokeContext.strokeStyle = activeStroke.color;
      strokeContext.lineWidth = activeStroke.width;
      strokeContext.lineCap = "round";
      strokeContext.moveTo(...activeStroke.point);
      strokeContext.lineTo(x, y);
      strokeContext.stroke();
    } else {
      strokeContext.fillStyle = activeStroke.color;
      strokeContext.arc(x, y, activeStroke.width / 2, 0, 2 * Math.PI);
      strokeContext.fill();
    }
    strokeContext.restore();

    if (activeStroke.layer) {
      // Blend each stroke once so overlaps darken without leaving seams at pointer events.
      context.putImageData(activeStroke.before, 0, 0);
      context.save();
      context.globalCompositeOperation = "multiply";
      context.drawImage(activeStroke.layer.canvas, 0, 0);
      context.restore();
    }
    activeStroke.point = [x, y];
    onChange(true);
  }

  function fillAtPointer(event, context) {
    const [x, y] = canvasPoint(context.canvas, event).map(Math.floor);
    const pixels = context.getImageData(0, 0, context.canvas.width, context.canvas.height);
    if (!fillRegion(pixels, x, y, color)) return;
    rememberCanvas(context);
    context.putImageData(pixels, 0, 0);
    setHasInk(true);
    onChange(true);
  }

  function startStroke(event) {
    if (locked || stroke.current || event.button !== 0 || (erasing && !hasInk)) return;
    const canvas = canvasRef.current;
    const context = canvas.getContext("2d");
    if (filling) {
      fillAtPointer(event, context);
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    const before = rememberCanvas(context);
    let layer;
    if (highlighting) {
      if (!highlighterLayer.current) {
        const layerCanvas = document.createElement("canvas");
        layerCanvas.width = canvas.width;
        layerCanvas.height = canvas.height;
        highlighterLayer.current = layerCanvas.getContext("2d");
      }
      layer = highlighterLayer.current;
      layer.clearRect(0, 0, canvas.width, canvas.height);
    }

    stroke.current = {
      pointerId: event.pointerId,
      color,
      width: BRUSH_SIZES[size][erasing ? "eraser" : "width"],
      compositeOperation: erasing ? "destination-out" : "source-over",
      before,
      layer,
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
                className={`funnies-color-button${name === "Black" ? " funnies-color-button--black" : ""}`}
                style={{ "--brush-color": swatch }}
                aria-label={name}
                title={name}
                aria-pressed={!erasing && color === swatch}
                disabled={locked || erasing}
                onClick={() => setColor(swatch)}
              />
            );
          })}
        </div>
        <div className="funnies-selector" role="radiogroup" aria-label={erasing ? "Eraser size" : "Brush size"}>
          {Object.entries(BRUSH_SIZES).map(([label, { dot }]) => (
            <label key={label} title={label}>
              <input
                type="radio"
                className="sr-only"
                name={sizeGroup}
                aria-label={label}
                checked={size === label}
                disabled={locked || filling}
                onChange={() => setSize(label)}
              />
              <span className="funnies-size-dot" style={{ "--brush-dot-size": `${dot}px` }} aria-hidden="true" />
            </label>
          ))}
        </div>
        <div className="funnies-selector" role="radiogroup" aria-label="Drawing tool">
          {DRAWING_TOOLS.map(({ id, label, path }) => (
            <label key={id} title={label}>
              <input
                type="radio"
                className="sr-only"
                name={toolGroup}
                aria-label={label}
                checked={tool === id}
                disabled={locked}
                onChange={() => setTool(id)}
              />
              <span aria-hidden="true">
                {path ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d={path} />
                  </svg>
                ) : <PencilIcon size={18} />}
              </span>
            </label>
          ))}
        </div>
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
