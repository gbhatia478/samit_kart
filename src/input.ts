import { TouchState, type DrivingAction } from "./touch-state";
export type DrivingInput = {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
};
export class Input {
  keys = new Set<string>();
  touch = new TouchState();
  private autoAccelerate = false;
  private throwPressed = false;
  private touchButtons: HTMLButtonElement[] = [];
  constructor(
    onAction: (action: string) => void,
    private canThrow: () => boolean,
  ) {
    const drivingKeys = [
      "KeyW",
      "KeyA",
      "KeyS",
      "KeyD",
      "ArrowUp",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight",
    ];
    const controls = [
      ...drivingKeys,
      "Space",
      "KeyR",
      "KeyF",
      "KeyP",
      "Escape",
    ];
    addEventListener("keydown", (e) => {
      if (!controls.includes(e.code)) return;
      if (
        e.code === "Space" &&
        e.target instanceof Element &&
        e.target.closest("button")
      )
        return;
      e.preventDefault();
      if (drivingKeys.includes(e.code)) this.autoAccelerate = false;
      if (e.code === "Space") {
        if (e.repeat || !this.canThrow()) return;
        this.throwPressed = true;
      }
      this.keys.add(e.code);
      if (!e.repeat) onAction(e.code);
    });
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    addEventListener("blur", () => this.clear());
  }
  useTouchDriving(enabled: boolean) {
    this.autoAccelerate = enabled;
  }
  bindTouchControls(root: HTMLElement) {
    this.touchButtons = Array.from(
      root.querySelectorAll<HTMLButtonElement>("[data-drive]"),
    );
    for (const button of this.touchButtons) {
      const action = button.dataset.drive as DrivingAction;
      button.addEventListener("pointerdown", (event) => {
        if (event.button !== 0 || button.disabled || root.hidden) return;
        if (action === "throw" && !this.canThrow()) return;
        event.preventDefault();
        this.useTouchDriving(true);
        this.touch.hold(event.pointerId, action);
        if (action === "throw") this.throwPressed = true;
        button.setPointerCapture(event.pointerId);
        this.syncTouchButtons();
      });
      const release = (event: PointerEvent) => {
        this.touch.release(event.pointerId);
        this.syncTouchButtons();
      };
      button.addEventListener("pointerup", release);
      button.addEventListener("pointercancel", release);
      button.addEventListener("lostpointercapture", release);
      button.addEventListener("contextmenu", (event) => event.preventDefault());
      if (action === "throw") {
        button.addEventListener("click", (event) => {
          // Pointer presses already fire through pointerdown and can be held.
          if (
            event.detail === 0 &&
            !button.disabled &&
            !root.hidden &&
            this.canThrow()
          )
            this.throwPressed = true;
        });
      }
    }
  }
  private syncTouchButtons() {
    for (const button of this.touchButtons) {
      const active = this.touch.holds(button.dataset.drive as DrivingAction);
      button.classList.toggle("pressed", active);
      button.setAttribute("aria-pressed", String(active));
    }
  }
  clear() {
    this.keys.clear();
    this.throwPressed = false;
    this.touch.clear();
    this.syncTouchButtons();
  }
  /** A quick tap counts once, even if it is released before the next step. */
  takeThrow() {
    const pressed = this.throwPressed;
    this.throwPressed = false;
    return {
      pressed,
      held: this.keys.has("Space") || this.touch.holds("throw"),
    };
  }
  read(): DrivingInput {
    const touch = this.touch.read();
    const brake =
      touch.brake || this.keys.has("KeyS") || this.keys.has("ArrowDown");
    return {
      throttle:
        (this.autoAccelerate && !brake) ||
        this.keys.has("KeyW") ||
        this.keys.has("ArrowUp"),
      brake,
      left: touch.left || this.keys.has("KeyA") || this.keys.has("ArrowLeft"),
      right:
        touch.right || this.keys.has("KeyD") || this.keys.has("ArrowRight"),
    };
  }
}
