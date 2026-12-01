/** Every sound is synthesised, so the game ships no audio files. */
let ctx: AudioContext | undefined;

/** Browsers only allow sound after the user has touched the page. */
export function unlockAudio() {
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") ctx.resume();
}

type Contact = "paddle" | "court" | "net" | "air";
const samples = new Map<Contact, AudioBuffer[]>();

/** Short noise transients and damped, inharmonic resonances: no pitched beep. */
function contactSample(context: AudioContext, kind: Contact): AudioBuffer {
  let variants = samples.get(kind);
  if (!variants) {
    variants = Array.from({ length: 6 }, () => {
      const duration = kind === "air" ? 0.15 : kind === "net" ? 0.09 : 0.11;
      const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
      const data = buffer.getChannelData(0);
      const tuning = 0.94 + Math.random() * 0.12;
      let low = 0;
      let previous = 0;
      for (let i = 0; i < data.length; i++) {
        const t = i / context.sampleRate;
        const noise = Math.random() * 2 - 1;
        low += (1 - Math.exp(-2 * Math.PI * 1800 / context.sampleRate)) * (noise - low);
        const crisp = (noise - previous) * 0.5;
        previous = noise;
        const attack = 1 - Math.exp(-t / 0.00035);
        const mode = (frequency: number, decay: number) =>
          Math.sin(2 * Math.PI * frequency * tuning * t) * Math.exp(-t / decay);
        let value: number;
        if (kind === "paddle") {
          // Dry face crack, hollow plastic body, and a very short paddle resonance.
          value = 0.65 * crisp * Math.exp(-t / 0.0025)
            + 0.3 * low * Math.exp(-t / 0.012)
            + 0.28 * mode(460, 0.009)
            + 0.22 * mode(1130, 0.006)
            + 0.14 * mode(2370, 0.0035);
        } else if (kind === "court") {
          value = 0.35 * crisp * Math.exp(-t / 0.002)
            + 0.3 * low * Math.exp(-t / 0.008)
            + 0.36 * mode(320, 0.012) + 0.15 * mode(810, 0.006);
        } else if (kind === "net") {
          value = 0.5 * low * Math.exp(-t / 0.014) + 0.15 * mode(170, 0.01);
        } else {
          // A smooth air envelope without an oscillator's electronic buzz.
          value = low * Math.sin(Math.PI * t / duration) ** 2;
        }
        data[i] = value * attack * Math.min(1, (duration - t) / 0.008);
      }
      return buffer;
    });
    samples.set(kind, variants);
  }
  return variants[Math.floor(Math.random() * variants.length)]!;
}

function contact(kind: Contact, power = 0.5) {
  if (!ctx || ctx.state !== "running") return;
  const strength = Number.isFinite(power) ? Math.max(0, Math.min(1, power)) : 0.5;
  const source = ctx.createBufferSource();
  const amp = ctx.createGain();
  source.buffer = contactSample(ctx, kind);
  source.playbackRate.value = 0.96 + Math.random() * 0.08 + strength * 0.06;
  amp.gain.value = kind === "air" ? 0.12 + strength * 0.12
    : kind === "paddle" ? 0.5 + strength * 0.45 : 0.45;
  source.connect(amp).connect(ctx.destination);
  source.onended = () => { source.disconnect(); amp.disconnect(); };
  source.start();
}

function tone(freq: number, ms: number, type: OscillatorType, gain: number, slideTo?: number) {
  if (!ctx || ctx.state !== "running") return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + ms / 1000);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + ms / 1000);
}

export const sounds = {
  swoosh: (power: number) => contact("air", power),
  hit: (power: number) => contact("paddle", power),
  bounce: () => contact("court"),
  net: () => contact("net"),
  point: () => (tone(660, 120, "triangle", 0.15), setTimeout(() => tone(880, 200, "triangle", 0.15), 110)),
  fault: () => tone(220, 300, "sawtooth", 0.08, 110),
  win: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 260, "triangle", 0.16), i * 140)),
};
