import type { PlayerController } from "./PlayerController";

const DEADZONE = 0.15;
const LOOK_SENSITIVITY = 0.045;

function applyDeadzone(v: number): number {
  return Math.abs(v) < DEADZONE ? 0 : v;
}

/**
 * Polls the standard Gamepad API mapping each frame and drives the same
 * PlayerController API that keyboard/mouse and touch use. No events are
 * fired by the browser for stick movement, so this has to be polled from
 * the main loop rather than wired up with addEventListener.
 */
export class GamepadInput {
  private player: PlayerController;
  private wasReloadDown = false;
  private wasInteractDown = false;
  private wasFlashlightDown = false;

  constructor(player: PlayerController) {
    this.player = player;
  }

  update(): void {
    const pads = navigator.getGamepads();
    const pad = pads[0] ?? Array.from(pads).find((p) => p !== null) ?? null;
    if (!pad) return;

    const moveX = applyDeadzone(pad.axes[0] ?? 0);
    const moveY = applyDeadzone(pad.axes[1] ?? 0);
    this.player.setAnalogMove(moveX, -moveY);

    const lookX = applyDeadzone(pad.axes[2] ?? 0);
    const lookY = applyDeadzone(pad.axes[3] ?? 0);
    if (lookX !== 0 || lookY !== 0) {
      this.player.addLookDelta(lookX * LOOK_SENSITIVITY, lookY * LOOK_SENSITIVITY);
    }

    const fireDown = (pad.buttons[7]?.pressed || pad.buttons[5]?.pressed) ?? false;
    this.player.fireHeld = fireDown;

    const reloadDown = pad.buttons[2]?.pressed ?? false;
    if (reloadDown && !this.wasReloadDown) this.player.onReload?.();
    this.wasReloadDown = reloadDown;

    const interactDown = pad.buttons[0]?.pressed ?? false;
    if (interactDown && !this.wasInteractDown) this.player.onInteract?.();
    this.wasInteractDown = interactDown;

    const flashlightDown = pad.buttons[3]?.pressed ?? false;
    if (flashlightDown && !this.wasFlashlightDown) this.player.toggleFlashlight();
    this.wasFlashlightDown = flashlightDown;

    this.player.setAnalogRunHeld(pad.buttons[10]?.pressed ?? false);
  }
}
