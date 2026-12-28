import { GRID, PALETTE } from '../core/01-config.js';

let canvas = null;
let ctx = null;
let shakeTime = 0;
let shakeIntensity = 0;
let punchX = 0;
let punchY = 0;
let hitstopFrames = 0;
let flashColor = null;
let flashFrames = 0;
let flashAlpha = 0.35;
let rafId = null;

export function initPixelCanvas(canvasEl) {
  canvas = canvasEl;
  canvas.width = GRID.VIRTUAL_W;
  canvas.height = GRID.VIRTUAL_H;

  ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;
  return ctx;
}

export function getCtx() {
  return ctx;
}

export function triggerShake(px = 2, duration = 0.18) {
  shakeIntensity = Math.max(shakeIntensity, px);
  shakeTime = Math.max(shakeTime, duration);
}

export function triggerDirectionalPunch(dx = 0, dy = 0) {
  punchX = Math.max(-5, Math.min(5, punchX + dx));
  punchY = Math.max(-5, Math.min(5, punchY + dy));
}

export function triggerHitstop(frames = 4) {
  hitstopFrames = Math.max(hitstopFrames, frames);
}

export function triggerFlash(color = '#ffffff', frames = 2, alpha = 0.38) {
  flashColor = color;
  flashFrames = Math.max(flashFrames, frames);
  flashAlpha = alpha;
}

export function startLoop(onUpdate, onRender) {
  if (rafId) cancelAnimationFrame(rafId);
  let lastTime = performance.now();
  let elapsed = 0;

  function frame(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    if (hitstopFrames > 0) {
      hitstopFrames--;
    } else {
      elapsed += dt;
      if (shakeTime > 0) {
        shakeTime = Math.max(0, shakeTime - dt);
        if (shakeTime === 0) shakeIntensity = 0;
      }
      if (Math.abs(punchX) > 0.15) punchX *= 0.72;
      else punchX = 0;
      if (Math.abs(punchY) > 0.15) punchY *= 0.72;
      else punchY = 0;
      if (onUpdate) onUpdate(dt, elapsed);
    }

    ctx.fillStyle = PALETTE.voidBg;
    ctx.fillRect(0, 0, GRID.VIRTUAL_W, GRID.VIRTUAL_H);

    let ox = Math.round(punchX);
    let oy = Math.round(punchY);
    if (shakeTime > 0) {
      ox += Math.round((Math.random() * 2 - 1) * shakeIntensity);
      oy += Math.round((Math.random() * 2 - 1) * shakeIntensity);
    }

    ctx.save();
    ctx.translate(ox, oy);
    if (onRender) onRender(ctx, elapsed);
    ctx.restore();

    if (flashFrames > 0 && flashColor) {
      ctx.save();
      ctx.globalAlpha = flashAlpha;
      ctx.fillStyle = flashColor;
      ctx.fillRect(0, 0, GRID.VIRTUAL_W, GRID.VIRTUAL_H);
      ctx.restore();
      flashFrames--;
    }

    rafId = requestAnimationFrame(frame);
  }

  rafId = requestAnimationFrame(frame);
}
