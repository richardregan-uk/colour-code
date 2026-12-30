/**
 * Unified Pointer Events drag-and-drop controller.
 * Works identically on Chromebook mouse/trackpad and Android touchscreens.
 * Quick taps (< 8px movement) are delegated back to normal tap callbacks.
 */

export function attachDragController({ rootEl, onDropColour, onSwapSlots, onTapPalette, onTapSlot, buildPegEl }) {
  let state = null;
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
    const slot = el.closest('[data-drop-slot]');
    return slot || null;
  }

  function cleanupGhost() {
    if (state?.ghost) {
      state.ghost.remove();
      state.ghost = null;
    }
    clearHover();
  }

  function handlePointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    const source = e.target.closest('[data-drag-source]');
    if (!source || source.disabled) return;

    const kind = source.dataset.dragSource; // 'palette' | 'slot'
    const colourId = Number(source.dataset.colourId);
    if (Number.isNaN(colourId)) return;

    const slotIndex = kind === 'slot' ? Number(source.dataset.slotIndex) : -1;
    const scope = source.dataset.dragScope || 'board';

    state = {
      pointerId: e.pointerId,
      kind,
      colourId,
      slotIndex,
      scope,
      startX: e.clientX,
      startY: e.clientY,
      dragging: false,
      ghost: null,
      sourceEl: source
    };

    try {
      source.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture fails
    }
  }

  function handlePointerMove(e) {
    if (!state || e.pointerId !== state.pointerId) return;
    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    const dist = Math.hypot(dx, dy);

    if (!state.dragging) {
      if (dist < 8) return;
      state.dragging = true;

      const ghost = document.createElement('div');
      ghost.className = 'drag-ghost';
      ghost.appendChild(buildPegEl(state.colourId));
      document.body.appendChild(ghost);
      state.ghost = ghost;
    }

    state.ghost.style.left = `${e.clientX}px`;
    state.ghost.style.top = `${e.clientY}px`;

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
    state = null;

    const slot = current.dragging ? findDropSlot(e.clientX, e.clientY) : null;
    cleanupGhost();

    if (!current.dragging) {
      if (current.kind === 'palette') {
        onTapPalette?.(current.colourId, current.scope);
      } else if (current.kind === 'slot') {
        onTapSlot?.(current.slotIndex, current.scope);
      }
      return;
    }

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
    if (!state || e.pointerId !== state.pointerId) return;
    state = null;
    cleanupGhost();
  }

  rootEl.addEventListener('pointerdown', handlePointerDown);
  window.addEventListener('pointermove', handlePointerMove);
  window.addEventListener('pointerup', handlePointerUp);
  window.addEventListener('pointercancel', handlePointerCancel);

  return () => {
    cleanupGhost();
    rootEl.removeEventListener('pointerdown', handlePointerDown);
    window.removeEventListener('pointermove', handlePointerMove);
    window.removeEventListener('pointerup', handlePointerUp);
    window.removeEventListener('pointercancel', handlePointerCancel);
  };
}
