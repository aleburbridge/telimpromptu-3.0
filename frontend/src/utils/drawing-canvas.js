export const DRAWING_WIDTH = 720;
export const DRAWING_HEIGHT = 480;

const FILL_TOLERANCE = 24;
const MAX_IMAGE_LENGTH = 1_000_000;

export function fillRegion({ data, width, height }, x, y, color) {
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

export function canvasHasInk(context) {
  const { width, height } = context.canvas;
  const { data } = context.getImageData(0, 0, width, height);
  for (let alpha = 3; alpha < data.length; alpha += 4) {
    if (data[alpha]) return true;
  }
  return false;
}

export function encodeDrawing(canvas, maxLength = MAX_IMAGE_LENGTH) {
  const image = canvas.toDataURL("image/png");
  if (image.length <= maxLength) return image;

  // Leave room for other data in the Firestore document.
  const smallerCanvas = document.createElement("canvas");
  smallerCanvas.width = canvas.width / 2;
  smallerCanvas.height = canvas.height / 2;
  smallerCanvas.getContext("2d").drawImage(canvas, 0, 0, smallerCanvas.width, smallerCanvas.height);
  return smallerCanvas.toDataURL("image/png");
}

export function drawStrokePoint(context, stroke, x, y) {
  context.save();
  context.globalCompositeOperation = stroke.tool === "eraser" ? "destination-out" : "source-over";
  context.beginPath();
  if (stroke.point) {
    context.strokeStyle = stroke.color;
    context.lineWidth = stroke.width;
    context.lineCap = "round";
    context.moveTo(...stroke.point);
    context.lineTo(x, y);
    context.stroke();
  } else {
    context.fillStyle = stroke.color;
    context.arc(x, y, stroke.width / 2, 0, 2 * Math.PI);
    context.fill();
  }
  context.restore();
  stroke.point = [x, y];
}

export function createDrawingContext() {
  const canvas = document.createElement("canvas");
  canvas.width = DRAWING_WIDTH;
  canvas.height = DRAWING_HEIGHT;
  return canvas.getContext("2d", { willReadFrequently: true });
}

export function blendHighlighter(context, layer) {
  context.save();
  context.globalCompositeOperation = "multiply";
  context.drawImage(layer.canvas, 0, 0);
  context.restore();
}

export function loadDrawingImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not load shared canvas image"));
    image.src = source;
  });
}

export function paintDrawingActions(context, actions) {
  const { width, height } = context.canvas;
  let highlighter;

  for (const action of actions) {
    if (action.tool === "clear") {
      context.clearRect(0, 0, width, height);
    } else if (action.tool === "fill") {
      const pixels = context.getImageData(0, 0, width, height);
      if (fillRegion(pixels, ...action.points, action.color)) context.putImageData(pixels, 0, 0);
    } else {
      const stroke = { tool: action.tool, color: action.color, width: action.width };
      const highlights = action.tool === "highlighter";
      if (highlights) {
        highlighter ??= createDrawingContext();
        highlighter.clearRect(0, 0, width, height);
      }
      for (let index = 0; index < action.points.length; index += 2) {
        drawStrokePoint(highlights ? highlighter : context, stroke, action.points[index], action.points[index + 1]);
      }
      if (highlights) blendHighlighter(context, highlighter);
    }
  }
}
