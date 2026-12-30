/**
 * Unified Pointer Events drag-and-drop controller.
 * Works identically on Chromebook mouse/trackpad and Android touchscreens.
 * Quick taps (< 6px movement) are delegated back to normal tap callbacks.
 *
 * Design notes:
 * - No setPointerCapture / lostpointercapture traps (Android Chrome fires
 *   lostpointercapture prematurely on implicit touch capture). Window listeners
 *   receive the full gesture cleanly.
 * - Caches drop target rects once when drag starts and uses magnetic distance
 *   matching against both pointer and visual ghost centers (zero layout thrash
 *   during pointermove, forgiving alignment on touchscreens).
 * - Uses GPU translate3d() for the floating ghost and strictly guarantees at
 *   most one `.drag-ghost` exists at any time.
 */

export function cleanupAllGhosts() {
  document.querySelectorAll('.drag-ghost').forEach((el) => el.remove());
}

export function attachDragController({
  rootEl,
  isDragEnabled = () => true,
  onDropColour,
  onSwapSlots,
  onTapPalette,
  onTapSlot,
  buildPegEl
}) {
  let state = null;
  let activeGhost = null;
  let lastHoverSlot = null;

  function clearHover() {
    if (lastHoverSlot) {
      lastHoverSlot.classList.remove('drag-over');
      lastHoverSlot = null;
    }
  }

  function cacheDropTargets(scope) {
    const targets = [];
    rootEl.querySelectorAll('[data-drop-slot]').forEach((el) => {
      if ((el.dataset.dropScope || 'board') !== scope) return;
      const index = Number(el.dataset.dropSlot);
      if (Number.isNaN(index)) return;
      const r = el.getBoundingClientRect();
      targets.push({
        el,
        index,
        cx: r.left + r.width / 2,
        cy: r.top + r.height / 2,
        radius: Math.max(r.width, r.height) * 0.5 + 22
      });
    });
    return targets;
  }

  function findBestSlot(targets, clientX, clientY, ghostY) {
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      const dPointer = Math.hypot(clientX - t.cx, clientY - t.cy);
      const dGhost = ghostY !== clientY ? Math.hypot(clientX - t.cx, ghostY - t.cy) : dPointer;
      const d = dGhost < dPointer ? dGhost : dPointer;
      if (d <= t.radius && d < bestDist) {
        bestDist = d;
        best = t;
      }
    }
    return best;
  }

  function positionGhost(x, y) {
    if (activeGhost) {
      activeGhost.style.transform = `translate3d(${x}px, ${y}px, 0) scale(1.12)`;
    }
  }

  function cleanupGhost() {
    if (activeGhost) {
      activeGhost.remove();
      activeGhost = null;
    }
    cleanupAllGhosts();
    clearHover();
  }

  function abortDrag() {
    state = null;
    cleanupGhost();
  }

  function handlePointerDown(e) {
    // Always abort any previous drag/ghost first (prevents multi-touch stacking)
    if (state || activeGhost) {
      abortDrag();
    }

    if (e.button !== undefined && e.button !== 0) return;
    const source = e.target.closest('[data-drag-source]');
    if (!source || source.disabled) return;

    const kind = source.dataset.dragSource; // 'palette' | 'slot'
    const colourId = Number(source.dataset.colourId);
    if (Number.isNaN(colourId)) return;

    const slotIndex = kind === 'slot' ? Number(source.dataset.slotIndex) : -1;
    const scope = source.dataset.dragScope || 'board';
    const dragAllowed = Boolean(isDragEnabled());
    const offsetY = e.pointerType === 'touch' ? -26 : 0;

    state = {
      pointerId: e.pointerId,
      pointerType: e.pointerType || 'mouse',
      kind,
      colourId,
      slotIndex,
      scope,
      startX: e.clientX,
      startY: e.clientY,
      offsetY,
      dragging: false,
      dragAllowed,
      targets: []
    };
  }

  function handlePointerMove(e) {
    if (!state || e.pointerId !== state.pointerId) return;

    // Catch mouse releases that occurred outside the browser window
    if (e.pointerType === 'mouse' && e.buttons === 0) {
      abortDrag();
      return;
    }

    if (!state.dragAllowed || !isDragEnabled()) {
      if (activeGhost) cleanupGhost();
      state.dragging = false;
      return;
    }

    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    const dist = Math.hypot(dx, dy);

    if (!state.dragging) {
      if (dist < 6) return;
      state.dragging = true;
      state.targets = cacheDropTargets(state.scope);

      // Ensure strictly one ghost exists before adding a new one
      cleanupGhost();
      const ghost = document.createElement('div');
      ghost.className = 'drag-ghost';
      ghost.appendChild(buildPegEl(state.colourId));
      document.body.appendChild(ghost);
      activeGhost = ghost;
    }

    const ghostY = e.clientY + state.offsetY;
    positionGhost(e.clientX, ghostY);

    const best = findBestSlot(state.targets, e.clientX, e.clientY, ghostY);
    const bestEl = best ? best.el : null;
    if (bestEl !== lastHoverSlot) {
      clearHover();
      if (bestEl) {
        bestEl.classList.add('drag-over');
        lastHoverSlot = bestEl;
      }
    }
  }

  function handlePointerUp(e) {
    if (!state || e.pointerId !== state.pointerId) return;
    const current = state;
    const dist = Math.hypot(e.clientX - current.startX, e.clientY - current.startY);
    const ghostY = e.clientY + current.offsetY;

    // Clean up ghost and state FIRST so nothing can ever remain floating
    abortDrag();

    if (!current.dragging) {
      // When drag is off, ignore long scroll-drags (> 24px) so scrolling never places a peg
      if (!current.dragAllowed && dist > 24) return;
      if (current.kind === 'palette') {
        onTapPalette?.(current.colourId, current.scope);
      } else if (current.kind === 'slot') {
        onTapSlot?.(current.slotIndex, current.scope);
      }
      return;
    }

    const best = findBestSlot(current.targets, e.clientX, e.clientY, ghostY);
    if (!best) return;

    if (current.kind === 'palette') {
      onDropColour?.(current.colourId, best.index, current.scope);
    } else if (current.kind === 'slot' && current.slotIndex !== best.index) {
      onSwapSlots?.(current.slotIndex, best.index, current.scope);
    }
  }

  function handlePointerCancel(e) {
    if (!state || (e && e.pointerId !== undefined && e.pointerId !== state.pointerId)) return;
    abortDrag();
  }

  function handleContextMenu(e) {
    // Prevent Android long-press menu from cancelling an active peg drag
    if (state && (state.dragging || state.dragAllowed)) {
      e.preventDefault();
    }
  }

  function handleVisibilityChange() {
    if (document.hidden) abortDrag();
  }

  rootEl.addEventListener('pointerdown', handlePointerDown);
  rootEl.addEventListener('contextmenu', handleContextMenu);
  window.addEventListener('pointermove', handlePointerMove, { passive: true });
  window.addEventListener('pointerup', handlePointerUp);
  window.addEventListener('pointercancel', handlePointerCancel);
  window.addEventListener('blur', abortDrag);
  document.addEventListener('visibilitychange', handleVisibilityChange);

  return {
    abort: abortDrag,
    destroy: () => {
      abortDrag();
      rootEl.removeEventListener('pointerdown', handlePointerDown);
      rootEl.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
      window.removeEventListener('blur', abortDrag);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    }
  };
}
