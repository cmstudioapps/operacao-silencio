let ctx: AudioContext | null = null;

function getCtx(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  return ctx;
}

function noiseBurst(duration: number, filterFreq: number, gainAmount: number, type: BiquadFilterType) {
  const ac = getCtx();
  const bufferSize = Math.floor(ac.sampleRate * duration);
  const buffer = ac.createBuffer(1, bufferSize, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

  const src = ac.createBufferSource();
  src.buffer = buffer;

  const filter = ac.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = filterFreq;

  const gain = ac.createGain();
  gain.gain.setValueAtTime(gainAmount, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ac.destination);
  src.start();
  src.stop(ac.currentTime + duration);
}

export function resumeAudio() {
  getCtx().resume();
}

export function playGunshot() {
  noiseBurst(0.18, 1800, 0.9, "lowpass");
  noiseBurst(0.05, 4500, 0.4, "highpass");
}

export function playReload() {
  noiseBurst(0.05, 2500, 0.25, "bandpass");
}

export function playHitMarker() {
  const ac = getCtx();
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(1400, ac.currentTime);
  gain.gain.setValueAtTime(0.18, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.08);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + 0.08);
}

export function playDoorBreach() {
  noiseBurst(0.35, 400, 1, "lowpass");
}

export function playGrowl() {
  noiseBurst(0.6, 220, 0.5, "lowpass");
}

export function playPlayerHurt() {
  noiseBurst(0.25, 600, 0.6, "bandpass");
}

export function playEnemyShot() {
  noiseBurst(0.12, 1200, 0.5, "bandpass");
}
