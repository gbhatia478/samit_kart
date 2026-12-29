import type { DrivingInput } from "./input";
export type DrivingAction = keyof DrivingInput | "throw";

/** Each finger owns its own hold, including multiple fingers on one control. */
export class TouchState {
  private pointers = new Map<number, DrivingAction>();
  hold(pointerId: number, action: DrivingAction) {
    this.pointers.set(pointerId, action);
  }
  release(pointerId: number) {
    this.pointers.delete(pointerId);
  }
  clear() {
    this.pointers.clear();
  }
  holds(action: DrivingAction) {
    return [...this.pointers.values()].includes(action);
  }
  read(): DrivingInput {
    const held = new Set(this.pointers.values());
    return {
      throttle: held.has("throttle"),
      brake: held.has("brake"),
      left: held.has("left"),
      right: held.has("right"),
    };
  }
}
