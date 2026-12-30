/**
 * Unified Pointer Events drag-and-drop controller.
 * Works identically on Chromebook mouse/trackpad and Android touchscreens.
 * Quick taps (< 8px movement) are delegated back to normal tap callbacks.
 *
 * Strictly guarantees at most one floating `.drag-ghost` at any time and cleans
 * up on pointerup, pointercancel, lostpointercapture, blur, visibilitychange,
 * contextmenu, or a new pointerdown.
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

  function findDropSlot(clientX, clientY) {
    const el = document.elementFromPoint(clientX, clientY);
    if (!el) return null;
    return el.closest('[data-drop-slot]') || null;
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
    const current = state;
    state = null;
    if (current?.sourceEl && current.captured) {
      try {
        if (current.sourceEl.hasPointerCapture?.(current.pointerId)) {
          current.sourceEl.releasePointerCapture(current.pointerId);
        }
      } catch {
        // ignore if element was detached
      }
    }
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

    let captured = false;
    if (dragAllowed) {
      try {
        source.setPointerCapture(e.pointerId);
        captured = true;
      } catch {
        captured = false;
      }
    }

    state = {
      pointerId: e.pointerId,
      kind,
      colourId,
      slotIndex,
      scope,
      startX: e.clientX,
      startY: e.clientY,
      dragging: false,
      dragAllowed,
      captured,
      sourceEl: source
    };
  }

  function handlePointerMove(e) {
    if (!state || e.pointerId !== state.pointerId) return;
    if (!state.dragAllowed || !isDragEnabled()) {
      if (activeGhost) cleanupGhost();
      state.dragging = false;
      return;
    }

    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    const dist = Math.hypot(dx, dy);

    if (!state.dragging) {
      if (dist < 8) return;
      state.dragging = true;

      // Ensure strictly one ghost exists before adding a new one
      cleanupGhost();
      const ghost = document.createElement('div');
      ghost.className = 'drag-ghost';
      ghost.appendChild(buildPegEl(state.colourId));
      document.body.appendChild(ghost);
      activeGhost = ghost;
    }

    if (activeGhost) {
      activeGhost.style.left = `${e.clientX}px`;
      activeGhost.style.top = `${e.clientY}px`;
    }

    const slot = findDropSlot(e.clientX, e.clientY);
    if (slot !== lastHoverSlot) {
      clearHover();
      if (slot && (slot.dataset.dropScope || 'board') === state.scope) {
        slot.classList.add('drag-over');
        lastHoverSlot = slot;
      }
    }
  }

  function handlePointerUp(e) {
    if (!state || e.pointerId !== state.pointerId) return;
    const current = state;
    const dist = Math.hypot(e.clientX - current.startX, e.clientY - current.startY);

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

    const slot = findDropSlot(e.clientX, e.clientY);
    if (!slot || (slot.dataset.dropScope || 'board') !== current.scope) {
      return;
    }

    const targetIndex = Number(slot.dataset.dropSlot);
    if (Number.isNaN(targetIndex)) return;

    if (current.kind === 'palette') {
      onDropColour?.(current.colourId, targetIndex, current.scope);
    } else if (current.kind === 'slot' && current.slotIndex !== targetIndex) {
      onSwapSlots?.(current.slotIndex, targetIndex, current.scope);
    }
  }

  function handlePointerCancel(e) {
    if (!state || (e && e.pointerId !== undefined && e.pointerId !== state.pointerId)) return;
    abortDrag();
  }

  function handleVisibilityChange() {
    if (document.hidden) abortDrag();
  }

  rootEl.addEventListener('pointerdown', handlePointerDown);
  rootEl.addEventListener('lostpointercapture', handlePointerCancel, true);
  window.addEventListener('pointermove', handlePointerMove);
  window.addEventListener('pointerup', handlePointerUp);
  window.addEventListener('pointercancel', handlePointerCancel);
  window.addEventListener('blur', abortDrag);
  window.addEventListener('contextmenu', abortDrag);
  document.addEventListener('visibilitychange', handleVisibilityChange);

  return {
    abort: abortDrag,
    destroy: () => {
      abortDrag();
      rootEl.removeEventListener('pointerdown', handlePointerDown);
      rootEl.removeEventListener('lostpointercapture', handlePointerCancel, true);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
      window.removeEventListener('blur', abortDrag);
      window.removeEventListener('contextmenu', abortDrag);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    }
  };
}
