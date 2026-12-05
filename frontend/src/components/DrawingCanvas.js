import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";

const COLORS = [
  { name: "Black", value: "#241b24" },
  { name: "Red", value: "#cf3048" },
  { name: "Orange", value: "#e98324" },
  { name: "Yellow", value: "#e7b91b" },
  { name: "Green", value: "#25844d" },
  { name: "Blue", value: "#2863ca" },
  { name: "Purple", value: "#8845ad" },
];
const UNDO_LIMIT = 12;
const HIGHLIGHTER = { color: "#ffec8b", width: 42 };
const MAX_IMAGE_LENGTH = 1_000_000;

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
  const [color, setColor] = useState(COLORS[0].value);
  const [width, setWidth] = useState(8);
  const [highlighting, setHighlighting] = useState(false);
  const locked = disabled || !ready;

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
      return hasInk ? encodeDrawing(canvasRef.current) : null;
    },
  }), [hasInk, ready]);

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
    context.globalCompositeOperation = activeStroke.behind ? "destination-over" : "source-over";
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
    if (locked || stroke.current || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    rememberCanvas(canvasRef.current.getContext("2d"));
    const brush = highlighting ? HIGHLIGHTER : { color, width };
    stroke.current = { pointerId: event.pointerId, ...brush, behind: highlighting };
    draw(event);
    setHasInk(true);
  }

  function endStroke(event) {
    if (stroke.current?.pointerId === event.pointerId) stroke.current = null;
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
        <div className="flex flex-wrap gap-2" role="group" aria-label="Brush color">
          {COLORS.map(({ name, value }) => (
            <button
              key={value}
              type="button"
              className="funnies-color-button"
              style={{ "--brush-color": value }}
              aria-label={name}
              title={name}
              aria-pressed={!highlighting && color === value}
              disabled={locked || highlighting}
              onClick={() => setColor(value)}
            />
          ))}
        </div>
        <select
          className="input funnies-brush-size"
          aria-label="Brush size"
          disabled={locked || highlighting}
          value={width}
          onChange={(event) => setWidth(Number(event.target.value))}
        >
          <option value={3}>Fine</option>
          <option value={8}>Medium</option>
          <option value={20}>Thick</option>
        </select>
        <button
          type="button"
          className="btn btn-secondary funnies-highlighter"
          aria-pressed={highlighting}
          disabled={locked}
          onClick={() => setHighlighting(!highlighting)}
        >
          Highlighter
        </button>
        <button type="button" className="btn btn-secondary" onClick={undo} disabled={locked || !canUndo}>Undo</button>
        <button type="button" className="btn btn-secondary" onClick={clear} disabled={locked || !hasInk}>Clear</button>
      </div>
    </div>
  );
});

export default DrawingCanvas;
