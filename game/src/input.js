// Keyboard and mouse input controller for Solaris Drift.

export function createInputController() {
  const keys = new Set();
  const pressedOnce = new Set();

  function onKeyDown(ev) {
    const code = ev.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      ev.preventDefault();
    }
    if (!keys.has(code)) {
      pressedOnce.add(code);
    }
    keys.add(code);
  }

  function onKeyUp(ev) {
    keys.delete(ev.code);
  }

  function onBlur() {
    keys.clear();
    pressedOnce.clear();
  }

  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  return {
    getControls() {
      const accel = keys.has('ArrowUp') || keys.has('KeyW');
      const brake = keys.has('ArrowDown') || keys.has('KeyS');
      const left = keys.has('ArrowLeft') || keys.has('KeyA');
      const right = keys.has('ArrowRight') || keys.has('KeyD');
      const drift = keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight');
      const useItem =
        pressedOnce.has('KeyE') ||
        pressedOnce.has('KeyX') ||
        pressedOnce.has('KeyF') ||
        pressedOnce.has('Enter');
      const toggleMute = pressedOnce.has('KeyM');
      const quickRestart = pressedOnce.has('KeyR');
      const steer = (right ? 1 : 0) - (left ? 1 : 0);
      return { accel, brake, steer, drift, useItem, toggleMute, quickRestart };
    },
    consumePresses() {
      pressedOnce.clear();
    },
    triggerItemUse() {
      pressedOnce.add('KeyE');
    },
  };
}
