// Keyboard and mouse input. Movement keys are tracked as a held set with
// "most recently pressed wins" so cornering feels responsive; one-shot
// actions (pause, restart, mute, confirm) go through a callback. Mouse
// clicks are reported in canvas pixels — the shell converts them to tiles
// because only the renderer knows the camera.

const KEY_DIRECTIONS = {
  ArrowUp: { dx: 0, dy: -1 }, KeyW: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 }, KeyS: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 }, KeyA: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 }, KeyD: { dx: 1, dy: 0 },
};

export class Input {
  constructor(canvas, onAction, onClick) {
    this.heldOrder = []; // direction codes, most recent last
    this.dashHeld = false;
    this.onAction = onAction;
    this.onClick = onClick;

    window.addEventListener('keydown', (event) => {
      if (KEY_DIRECTIONS[event.code]) {
        event.preventDefault();
        if (!this.heldOrder.includes(event.code)) this.heldOrder.push(event.code);
      } else if (event.code === 'ShiftLeft' || event.code === 'ShiftRight' || event.code === 'Space') {
        event.preventDefault();
        this.dashHeld = true;
      } else if (!event.repeat) {
        const actions = {
          KeyP: 'pause', Escape: 'pause', KeyR: 'restart',
          KeyM: 'mute', Enter: 'confirm', NumpadEnter: 'confirm',
        };
        if (actions[event.code]) this.onAction(actions[event.code]);
      }
    });

    window.addEventListener('keyup', (event) => {
      this.heldOrder = this.heldOrder.filter((code) => code !== event.code);
      if (event.code === 'ShiftLeft' || event.code === 'ShiftRight' || event.code === 'Space') {
        this.dashHeld = false;
      }
    });

    window.addEventListener('blur', () => {
      this.heldOrder = [];
      this.dashHeld = false;
    });

    canvas.addEventListener('pointerdown', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.onClick(event.clientX - rect.left, event.clientY - rect.top);
    });
  }

  // Current movement intent for this frame: { dx, dy, dash }.
  state() {
    const code = this.heldOrder[this.heldOrder.length - 1];
    const dir = code ? KEY_DIRECTIONS[code] : { dx: 0, dy: 0 };
    return { dx: dir.dx, dy: dir.dy, dash: this.dashHeld };
  }
}
