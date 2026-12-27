import { GRID } from '../core/01-config.js';
import { pixelToSq } from './11-board-render.js';

/**
 * Converts viewport PointerEvent coordinates (clientX, clientY) into integer
 * virtual canvas coordinates (0..239, 0..287) and board tile index (0..63, or -1).
 * Accounts accurately for CSS borders on the canvas element.
 */
export function clientToVirtual(canvasEl, clientX, clientY) {
  const rect = canvasEl.getBoundingClientRect();
  const cs = window.getComputedStyle(canvasEl);
  const borderL = parseFloat(cs.borderLeftWidth) || 0;
  const borderR = parseFloat(cs.borderRightWidth) || 0;
  const borderT = parseFloat(cs.borderTopWidth) || 0;
  const borderB = parseFloat(cs.borderBottomWidth) || 0;

  const contentW = rect.width - borderL - borderR;
  const contentH = rect.height - borderT - borderB;
  if (contentW <= 0 || contentH <= 0) {
    return { vx: -1, vy: -1, sq: -1 };
  }

  const relX = (clientX - (rect.left + borderL)) / contentW;
  const relY = (clientY - (rect.top + borderT)) / contentH;

  const vx = Math.floor(relX * GRID.VIRTUAL_W);
  const vy = Math.floor(relY * GRID.VIRTUAL_H);
  const sq = pixelToSq(vx, vy);

  return { vx, vy, sq };
}

/**
 * Binds PointerEvent listeners to the game canvas for mobile touch & mouse input.
 * Accepts either a handler object `{ onTileDown, onTileMove, onTileUp, onCancel }`
 * or a plain function (treated as `onTileDown`).
 * Returns a cleanup function that removes all listeners.
 */
export function initTouchInput(canvasEl, handlers = {}) {
  if (!canvasEl) return () => {};

  const cb = typeof handlers === 'function' ? { onTileDown: handlers } : handlers;
  let activePointerId = null;

  function handlePointerDown(e) {
    if (e.isPrimary === false) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    e.preventDefault();
    activePointerId = e.pointerId;
    if (canvasEl.setPointerCapture) {
      try {
        canvasEl.setPointerCapture(e.pointerId);
      } catch (_) {
        // Ignore if capture is unavailable on synthetic events
      }
    }

    const pt = clientToVirtual(canvasEl, e.clientX, e.clientY);
    if (cb.onTileDown) cb.onTileDown(pt.sq, pt.vx, pt.vy, e);
  }

  function handlePointerMove(e) {
    if (activePointerId === null || e.pointerId !== activePointerId) return;
    e.preventDefault();
    const pt = clientToVirtual(canvasEl, e.clientX, e.clientY);
    if (cb.onTileMove) cb.onTileMove(pt.sq, pt.vx, pt.vy, e);
  }

  function handlePointerUp(e) {
    if (activePointerId === null || e.pointerId !== activePointerId) return;
    e.preventDefault();
    activePointerId = null;
    if (canvasEl.releasePointerCapture && canvasEl.hasPointerCapture?.(e.pointerId)) {
      try {
        canvasEl.releasePointerCapture(e.pointerId);
      } catch (_) {
        // Ignore
      }
    }
    const pt = clientToVirtual(canvasEl, e.clientX, e.clientY);
    if (cb.onTileUp) cb.onTileUp(pt.sq, pt.vx, pt.vy, e);
  }

  function handlePointerCancel(e) {
    if (activePointerId === null || e.pointerId !== activePointerId) return;
    activePointerId = null;
    if (cb.onCancel) cb.onCancel(e);
  }

  canvasEl.addEventListener('pointerdown', handlePointerDown, { passive: false });
  canvasEl.addEventListener('pointermove', handlePointerMove, { passive: false });
  canvasEl.addEventListener('pointerup', handlePointerUp, { passive: false });
  canvasEl.addEventListener('pointercancel', handlePointerCancel, { passive: false });

  return () => {
    canvasEl.removeEventListener('pointerdown', handlePointerDown);
    canvasEl.removeEventListener('pointermove', handlePointerMove);
    canvasEl.removeEventListener('pointerup', handlePointerUp);
    canvasEl.removeEventListener('pointercancel', handlePointerCancel);
  };
}
