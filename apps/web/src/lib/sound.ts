/**
 * Small synthesized sound effects (no audio files). Players can turn them off; the choice is kept
 * in localStorage.
 */

const STORAGE_KEY = "mission-complete:sound";

export function isSoundOn(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== "off";
  } catch {
    return false;
  }
}

export function setSoundOn(on: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, on ? "on" : "off");
  } catch {
    // Storage can be unavailable (private browsing). The choice just won't be remembered.
  }
}

let context: AudioContext | null = null;

function audio(): AudioContext {
  context ??= new AudioContext();
  if (context.state === "suspended") void context.resume();
  return context;
}

function tone(
  frequency: number,
  start: number,
  duration: number,
  type: OscillatorType,
  volume: number,
) {
  const ctx = audio();
  const at = ctx.currentTime + start;
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, at);
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(volume, at + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  oscillator.connect(gain).connect(ctx.destination);
  oscillator.start(at);
  oscillator.stop(at + duration + 0.05);
}

function play(sound: () => void) {
  if (!isSoundOn() || typeof AudioContext === "undefined") return;
  try {
    sound();
  } catch {
    // Sound is a nice extra; never let it break anything.
  }
}

export const sfx = {
  tick: () => play(() => tone(880, 0, 0.07, "square", 0.025)),
  award: () =>
    play(() => {
      tone(660, 0, 0.09, "square", 0.03);
      tone(990, 0.07, 0.12, "square", 0.03);
    }),
  levelUp: () =>
    play(() => {
      [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) =>
        tone(frequency, index * 0.09, 0.25, "triangle", 0.07),
      );
    }),
  achievement: () =>
    play(() => {
      [783.99, 987.77, 1174.66, 1567.98].forEach((frequency, index) =>
        tone(frequency, index * 0.07, 0.6, "sine", 0.06),
      );
    }),
};
