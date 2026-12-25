import type { PlayerController } from "./PlayerController";

const LOOK_TOUCH_SENSITIVITY = 0.0045;
const JOYSTICK_RADIUS = 46;

export function isTouchDevice(): boolean {
  return "ontouchstart" in window || navigator.maxTouchPoints > 0;
}

/**
 * Virtual joysticks (move + look) and action buttons for touch screens.
 * Only attach this when isTouchDevice() is true — it builds its own DOM
 * overlay and wires straight into the same PlayerController API that
 * keyboard/mouse and gamepad input use.
 */
export class TouchControls {
  private root: HTMLDivElement;
  private moveZone: HTMLDivElement;
  private moveStick: HTMLDivElement;
  private lookZone: HTMLDivElement;
  private moveTouchId: number | null = null;
  private lookTouchId: number | null = null;
  private lookLastX = 0;
  private lookLastY = 0;
  private player: PlayerController;

  constructor(player: PlayerController) {
    this.player = player;
    this.root = document.createElement("div");
    this.root.id = "touch-controls";

    this.moveZone = document.createElement("div");
    this.moveZone.id = "touch-move-zone";
    this.moveStick = document.createElement("div");
    this.moveStick.id = "touch-move-stick";
    this.moveZone.appendChild(this.moveStick);

    this.lookZone = document.createElement("div");
    this.lookZone.id = "touch-look-zone";

    const buttons = document.createElement("div");
    buttons.id = "touch-buttons";
    buttons.innerHTML = `
      <div id="touch-buttons-small">
        <button id="touch-run" class="touch-btn touch-btn-small">CORRER</button>
        <button id="touch-reload" class="touch-btn touch-btn-small">RECARREGAR</button>
        <button id="touch-interact" class="touch-btn touch-btn-small">AÇÃO</button>
        <button id="touch-flashlight" class="touch-btn touch-btn-small">LANTERNA</button>
      </div>
      <button id="touch-fire" class="touch-btn touch-btn-fire">FOGO</button>
    `;

    this.root.appendChild(this.moveZone);
    this.root.appendChild(this.lookZone);
    this.root.appendChild(buttons);
    document.getElementById("app")!.appendChild(this.root);

    this.wireMoveZone();
    this.wireLookZone();
    this.wireButtons();
  }

  private wireMoveZone() {
    const onStart = (e: TouchEvent) => {
      e.preventDefault();
      if (this.moveTouchId !== null) return;
      const t = e.changedTouches[0];
      this.moveTouchId = t.identifier;
      this.updateStick(t.clientX, t.clientY, t.clientX, t.clientY);
    };
    const onMove = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier !== this.moveTouchId) continue;
        e.preventDefault();
        const rect = this.moveZone.getBoundingClientRect();
        const originX = rect.left + 70;
        const originY = rect.top + rect.height - 70;
        this.updateStick(originX, originY, t.clientX, t.clientY);
      }
    };
    const onEnd = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier !== this.moveTouchId) continue;
        this.moveTouchId = null;
        this.moveStick.style.transform = "translate(0px, 0px)";
        this.player.setAnalogMove(0, 0);
      }
    };
    this.moveZone.addEventListener("touchstart", onStart, { passive: false });
    this.moveZone.addEventListener("touchmove", onMove, { passive: false });
    this.moveZone.addEventListener("touchend", onEnd);
    this.moveZone.addEventListener("touchcancel", onEnd);
  }

  private updateStick(originX: number, originY: number, x: number, y: number) {
    let dx = x - originX;
    let dy = y - originY;
    const dist = Math.hypot(dx, dy);
    if (dist > JOYSTICK_RADIUS) {
      dx = (dx / dist) * JOYSTICK_RADIUS;
      dy = (dy / dist) * JOYSTICK_RADIUS;
    }
    this.moveStick.style.transform = `translate(${dx}px, ${dy}px)`;
    this.player.setAnalogMove(dx / JOYSTICK_RADIUS, -dy / JOYSTICK_RADIUS);
  }

  private wireLookZone() {
    const onStart = (e: TouchEvent) => {
      e.preventDefault();
      if (this.lookTouchId !== null) return;
      const t = e.changedTouches[0];
      this.lookTouchId = t.identifier;
      this.lookLastX = t.clientX;
      this.lookLastY = t.clientY;
    };
    const onMove = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier !== this.lookTouchId) continue;
        e.preventDefault();
        const dx = t.clientX - this.lookLastX;
        const dy = t.clientY - this.lookLastY;
        this.lookLastX = t.clientX;
        this.lookLastY = t.clientY;
        this.player.addLookDelta(dx * LOOK_TOUCH_SENSITIVITY, dy * LOOK_TOUCH_SENSITIVITY);
      }
    };
    const onEnd = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.lookTouchId) this.lookTouchId = null;
      }
    };
    this.lookZone.addEventListener("touchstart", onStart, { passive: false });
    this.lookZone.addEventListener("touchmove", onMove, { passive: false });
    this.lookZone.addEventListener("touchend", onEnd);
    this.lookZone.addEventListener("touchcancel", onEnd);
  }

  private wireButtons() {
    const fire = document.getElementById("touch-fire")!;
    fire.addEventListener("touchstart", (e) => {
      e.preventDefault();
      this.player.fireHeld = true;
    });
    fire.addEventListener("touchend", () => (this.player.fireHeld = false));
    fire.addEventListener("touchcancel", () => (this.player.fireHeld = false));

    document.getElementById("touch-reload")!.addEventListener("touchstart", (e) => {
      e.preventDefault();
      this.player.onReload?.();
    });
    document.getElementById("touch-interact")!.addEventListener("touchstart", (e) => {
      e.preventDefault();
      this.player.onInteract?.();
    });
    document.getElementById("touch-flashlight")!.addEventListener("touchstart", (e) => {
      e.preventDefault();
      this.player.toggleFlashlight();
    });

    const runBtn = document.getElementById("touch-run")!;
    runBtn.addEventListener("touchstart", (e) => {
      e.preventDefault();
      this.player.setAnalogRunHeld(true);
      runBtn.classList.add("active");
    });
    runBtn.addEventListener("touchend", () => {
      this.player.setAnalogRunHeld(false);
      runBtn.classList.remove("active");
    });
  }

  setVisible(visible: boolean): void {
    this.root.style.display = visible ? "block" : "none";
  }
}
