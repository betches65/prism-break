// Procedural sound only: every effect is a small Web Audio patch, no audio files.
// The context is created lazily on the first user gesture (unlock), so a screenshot run
// or a page that never hears a gesture stays silent and never throws.

let context = null;
let master = null;

export function unlockAudio() {
  try {
    if (context === null) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.16;
      master.connect(context.destination);
    }
    if (context.state === 'suspended') void context.resume();
  } catch {
    // Audio is decoration: a failure here never stops the game.
  }
}

function tone(freq, seconds, type, gainValue, slideTo) {
  if (context === null || master === null) return;
  try {
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), now + seconds);
    gain.gain.setValueAtTime(gainValue, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  } catch {
    // Ignore: sound never blocks play.
  }
}

function noise(seconds, gainValue, lowpass) {
  if (context === null || master === null) return;
  try {
    const now = context.currentTime;
    const length = Math.max(1, Math.floor(context.sampleRate * seconds));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = context.createGain();
    gain.gain.setValueAtTime(gainValue, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(now);
  } catch {
    // Ignore: sound never blocks play.
  }
}

/** Paddle bounce: a short low blip. */
export function soundBounce() {
  tone(220, 0.07, 'square', 0.5, 180);
}

/** Brick hit: pitch climbs with the brick's tier. */
export function soundBrick(tier) {
  tone(320 + tier * 90, 0.09, 'triangle', 0.7, 180);
  noise(0.08, 0.25, 3200);
}

/** Shard caught: a ping that rises with the combo. */
export function soundShard(combo) {
  tone(660 + Math.min(combo, 12) * 40, 0.12, 'sine', 0.6, 990 + Math.min(combo, 12) * 40);
}

/** Capsule caught: two-note pickup. */
export function soundCapsule() {
  tone(520, 0.08, 'sine', 0.55);
  setTimeout(() => tone(780, 0.1, 'sine', 0.55), 70);
}

/** Prism Blast: a falling sweep plus a crash. */
export function soundBlast() {
  tone(880, 0.4, 'sawtooth', 0.4, 90);
  noise(0.35, 0.5, 1800);
}

/** Ball lost: a descending sigh. */
export function soundLost() {
  tone(330, 0.35, 'triangle', 0.6, 110);
}

/** Level cleared: a rising fanfare. */
export function soundLevel() {
  [523, 659, 784, 1046].forEach((freq, index) => {
    setTimeout(() => tone(freq, 0.14, 'triangle', 0.55), index * 90);
  });
}

/** Ball launched: a soft pop. */
export function soundLaunch() {
  tone(440, 0.06, 'sine', 0.4, 660);
}
