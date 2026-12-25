export class HUD {
  private healthFill = document.getElementById("health-fill") as HTMLDivElement;
  private ammoCount = document.getElementById("ammo-count") as HTMLSpanElement;
  private ammoReserve = document.getElementById("ammo-reserve") as HTMLSpanElement;
  private interactPrompt = document.getElementById("interact-prompt") as HTMLDivElement;
  private objective = document.getElementById("objective") as HTMLDivElement;
  private vignette = document.getElementById("vignette") as HTMLDivElement;
  private hitmarker = document.getElementById("hitmarker") as HTMLDivElement;
  private startScreen = document.getElementById("start-screen") as HTMLDivElement;
  private endScreen = document.getElementById("end-screen") as HTMLDivElement;
  private endTitle = document.getElementById("end-title") as HTMLHeadingElement;
  private endMessage = document.getElementById("end-message") as HTMLParagraphElement;
  private cineBars = document.getElementById("cine-bars") as HTMLDivElement;
  private caption = document.getElementById("caption") as HTMLDivElement;
  private deathFilter = document.getElementById("death-filter") as HTMLDivElement;
  private hurtTimeout: number | null = null;
  private captionTimeout: number | null = null;

  setHealth(pct: number): void {
    this.healthFill.style.width = `${Math.max(0, pct)}%`;
    this.healthFill.style.background =
      pct > 50
        ? "linear-gradient(90deg, #5a8f4a, #8fbf5a)"
        : pct > 25
          ? "linear-gradient(90deg, #8f7a3a, #d4b84a)"
          : "linear-gradient(90deg, #7a2a2a, #c23a3a)";
  }

  setAmmo(ammo: number, reserve: number): void {
    this.ammoCount.textContent = String(ammo);
    this.ammoReserve.textContent = `/${reserve}`;
  }

  showInteract(label: string | null): void {
    if (!label) {
      this.interactPrompt.classList.remove("show");
      return;
    }
    this.interactPrompt.textContent = `[E] ${label}`;
    this.interactPrompt.classList.add("show");
  }

  setObjective(text: string): void {
    this.objective.textContent = text;
  }

  flashHit(): void {
    this.hitmarker.classList.remove("show");
    void this.hitmarker.offsetWidth;
    this.hitmarker.classList.add("show");
  }

  flashHurt(): void {
    this.vignette.classList.add("hurt");
    if (this.hurtTimeout) window.clearTimeout(this.hurtTimeout);
    this.hurtTimeout = window.setTimeout(() => this.vignette.classList.remove("hurt"), 350);
  }

  hideStartScreen(): void {
    this.startScreen.classList.add("hidden");
  }

  showEnd(win: boolean, message: string): void {
    this.endScreen.classList.remove("hidden");
    this.endTitle.textContent = win ? "MISSÃO CUMPRIDA" : "VOCÊ CAIU EM COMBATE";
    this.endTitle.className = win ? "win" : "lose";
    this.endMessage.textContent = message;
  }

  hideEnd(): void {
    this.endScreen.classList.add("hidden");
  }

  setCinematicBars(visible: boolean): void {
    this.cineBars.classList.toggle("hidden", !visible);
    document.body.classList.toggle("in-cutscene", visible);
  }

  showCaption(text: string, durationMs = 3200): void {
    this.caption.textContent = text;
    this.caption.classList.add("show");
    if (this.captionTimeout) window.clearTimeout(this.captionTimeout);
    this.captionTimeout = window.setTimeout(() => this.caption.classList.remove("show"), durationMs);
  }

  setDeathFilter(active: boolean): void {
    this.deathFilter.classList.toggle("active", active);
  }

  onStart(cb: () => void): void {
    document.getElementById("start-btn")!.addEventListener("click", cb);
  }

  onRestart(cb: () => void): void {
    document.getElementById("restart-btn")!.addEventListener("click", cb);
  }
}
