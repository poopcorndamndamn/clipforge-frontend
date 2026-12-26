/**
 * Keeps the editor preview's close-up (the "focus" panel of the stack and pip layouts) drawn from the playing video.
 * The canvas copies the page's one <video>, so there is no second player to keep in step.
 */
import { type FocusTrack, focusAt } from "./framing";
import { cropFractions } from "./reframe";

export interface CloseUpView {
  /** Camera path when the crop follows the speaker; null keeps the fixed focus. */
  track: FocusTrack | null;
  focusX: number;
  focusY: number;
  zoom: number;
  /** Width / height of the panel in the finished clip. */
  aspect: number;
  /** White border over the picture's edge, as a fraction of the panel's width (0 for none). */
  border: number;
}

/** Runs `draw` before each screen refresh while asked to. Defaults to the browser's own; tests pass a manual clock. */
export interface FrameClock {
  request(cb: () => void): number;
  cancel(id: number): void;
}

const screenClock: FrameClock = {
  request: (cb) => requestAnimationFrame(cb),
  cancel: (id) => cancelAnimationFrame(id),
};

/** Copies the part of the current video frame the close-up shows. Does nothing until the video has a frame to give. */
export function drawCloseUp(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, w: number, h: number, view: CloseUpView): boolean {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (video.readyState < 2 || !vw || !vh) return false;
  const at = view.track ? focusAt(view.track, video.currentTime) : { x: view.focusX, y: view.focusY };
  const f = cropFractions(vw, vh, view.aspect, at.x, at.y, view.zoom);
  ctx.drawImage(video, f.x * vw, f.y * vh, f.w * vw, f.h * vh, 0, 0, w, h);
  if (view.border > 0) {
    const b = Math.max(1, Math.round(view.border * w));
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, b);
    ctx.fillRect(0, h - b, w, b);
    ctx.fillRect(0, 0, b, h);
    ctx.fillRect(w - b, 0, b, h);
  }
  return true;
}

/**
 * Draws now, on every screen refresh while the video plays, and once per seek or newly loaded frame while it is paused, so an
 * idle editor leaves the GPU alone. Returns the clean-up: it stops the loop and removes every listener.
 */
export function runCloseUp(video: HTMLVideoElement, canvas: HTMLCanvasElement, view: CloseUpView, clock: FrameClock = screenClock): () => void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => undefined;
  let pending: number | null = null;
  const draw = () => void drawCloseUp(ctx, video, canvas.width, canvas.height, view);
  const halt = () => {
    if (pending !== null) clock.cancel(pending);
    pending = null;
  };
  const tick = () => {
    draw();
    pending = clock.request(tick);
  };
  const play = () => {
    halt();
    tick();
  };
  const pause = () => {
    halt();
    draw();
  };
  if (video.paused) draw();
  else play();
  video.addEventListener("play", play);
  video.addEventListener("pause", pause);
  video.addEventListener("seeked", draw);
  video.addEventListener("loadeddata", draw);
  return () => {
    halt();
    video.removeEventListener("play", play);
    video.removeEventListener("pause", pause);
    video.removeEventListener("seeked", draw);
    video.removeEventListener("loadeddata", draw);
  };
}
