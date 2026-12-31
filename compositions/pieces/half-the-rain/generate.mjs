// Writes project.json. Run with `node generate.mjs`.
// Bars are 1-based, and positions inside a section are in beats from its start.
import { writeFileSync } from "node:fs";

const TEMPO = 172;
const BARS = 136;

let seed = 20261231;
function random() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
}
const spread = (amount) => (random() * 2 - 1) * amount;
const beatOf = (bar) => (bar - 1) * 4;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

// ---------------------------------------------------------------- harmony

// [bass root, voicing from low to high]. Voicings are rootless and move by
// step into the next chord of their own section.
const CHORDS = {
  // Home, A flat major
  Dbmaj9: [37, [53, 56, 60, 63, 68]],
  Cm9: [36, [51, 55, 58, 62, 67]],
  "B13#11": [35, [51, 57, 61, 65, 68]],
  Bbm11: [34, [49, 56, 60, 63, 65]],
  Eb13sus: [39, [49, 56, 60, 65, 68]],
  "Eb7#5b9": [39, [49, 55, 59, 64, 67]],
  Abmaj9: [44, [48, 55, 58, 63, 67]],
  Abm9: [44, [47, 54, 58, 63, 66]],
  Db13: [37, [47, 53, 58, 63, 65]],
  Gbmaj9: [42, [46, 53, 56, 61, 65]],
  Ebm9: [39, [49, 54, 58, 61, 65]],
  "D9#11": [38, [48, 54, 57, 64, 68]],
  // The hook's second harmony
  "Gbmaj13#11": [42, [53, 58, 60, 63, 68]],
  Fm13: [41, [51, 56, 60, 62, 67]],
  Emaj13: [40, [51, 56, 59, 61, 66]],
  Ebm13: [39, [49, 54, 58, 60, 65]],
  Ab13: [44, [54, 58, 60, 65]],
  "Dbmaj9 low": [37, [53, 56, 60, 63]],
  A9: [45, [55, 59, 61, 64]],
  "Abmaj9 high": [44, [55, 58, 60, 63, 67]],
  Bmaj9: [47, [54, 58, 61, 63, 66]],
  "Bbm11 high": [46, [53, 56, 61, 63, 68]],
  "Gbmaj9 high": [42, [53, 56, 58, 61, 65]],
  "D9#11 high": [38, [54, 57, 60, 64, 68]],
  // F Dorian vamp
  Fm9: [41, [51, 56, 60, 67]],
  Bb13: [34, [50, 56, 60, 67]],
  "C7#5#9": [36, [52, 58, 63, 68]],
  "C#m9": [37, [52, 59, 63, 68]],
  B13sus: [35, [57, 61, 64, 68]],
  // Away, E major
  Emaj9: [40, [56, 59, 63, 66]],
  "Emaj9/G#": [44, [56, 59, 63, 66]],
  "Gmaj9#11": [43, [59, 61, 66, 69]],
  "F#m11": [42, [57, 59, 64, 68]],
  "Am6/9": [45, [60, 64, 66, 71]],
  "G#m9": [44, [59, 63, 66, 70]],
  // Build over an A flat pedal
  Ab13sus: [44, [58, 61, 65, 68]],
  "Ebm9/Ab": [44, [61, 66, 70, 77]],
  Ab7alt: [44, [60, 66, 71, 76]],
};

const HOOK_HARMONY = [
  ["Dbmaj9", 2], ["Cm9", 1], ["B13#11", 1], ["Bbm11", 2], ["Eb13sus", 1], ["Eb7#5b9", 1],
  ["Abmaj9", 2], ["Abm9", 1], ["Db13", 1], ["Gbmaj9", 2], ["Ebm9", 1], ["D9#11", 1],
]; // prettier-ignore
const AWAY = [["Emaj9", 2], ["Gmaj9#11", 2], ["F#m11", 2]];

const SECTIONS = {
  intro: [1, 16, [
    ["Dbmaj9", 2], ["Cm9", 1], ["B13#11", 1], ["Bbm11", 2], ["Eb13sus", 2],
    ["Dbmaj9", 2], ["Cm9", 1], ["B13#11", 1], ["Bbm11", 2], ["Ebm9", 1], ["D9#11", 1],
  ]],
  hook1: [17, 16, HOOK_HARMONY],
  vamp1: [33, 16, [
    ["Fm9", 2], ["Bb13", 2], ["Dbmaj9 low", 2], ["C7#5#9", 2],
    ["Fm9", 2], ["Bb13", 2], ["Dbmaj9 low", 2], ["C#m9", 1], ["B13sus", 1],
  ]],
  bare: [49, 8, [...AWAY, ["Am6/9", 1], ["B13sus", 1]]],
  away1: [57, 8, [["Emaj9/G#", 2], ["Gmaj9#11", 2], ["F#m11", 2], ["Am6/9", 2]]],
  build: [65, 8, [["G#m9", 2], ["Ab13sus", 2], ["Ebm9/Ab", 2], ["Ab7alt", 2]]],
  hook2: [73, 16, [
    ["Gbmaj13#11", 2], ["Fm13", 1], ["Emaj13", 1], ["Ebm13", 1], ["Ab13", 1], ["Dbmaj9 low", 1], ["A9", 1],
    ["Abmaj9 high", 2], ["Bmaj9", 1], ["Bbm11 high", 1], ["Gbmaj9 high", 2], ["Ebm9", 1], ["D9#11 high", 1],
  ]],
  vamp2: [89, 8, [["Fm9", 2], ["Bb13", 2], ["Dbmaj9 low", 2], ["C#m9", 1], ["B13sus", 1]]],
  away2: [97, 8, [...AWAY, ["G#m9", 1], ["D9#11", 1]]],
  hook3: [105, 16, HOOK_HARMONY],
  outro: [121, 16, [
    ["Dbmaj9", 2], ["Cm9", 1], ["B13#11", 1], ["Bbm11", 2], ["Eb13sus", 1], ["Eb7#5b9", 1],
    ["Dbmaj9", 2], ["Cm9", 1], ["B13#11", 1], ["Bbm11", 1], ["Eb13sus", 1], ["Abmaj9", 2],
  ]],
}; // prettier-ignore

/** One entry per bar, 1-based. */
const barChords = [];
/** One entry per chord, for parts that hold through. */
const spans = [];
for (const [section, [startBar, length, progression]] of Object.entries(SECTIONS)) {
  let bar = startBar;
  for (const [name, bars] of progression) {
    const [root, voicing] = CHORDS[name];
    const chord = { name, root, voicing, section, bar, bars };
    spans.push(chord);
    for (let i = 0; i < bars; i++) barChords[bar + i] = { ...chord, first: i === 0 };
    bar += bars;
  }
  if (bar !== startBar + length) throw new Error(`${section} harmony covers the wrong length`);
}
const chordAt = (beat) => barChords[clamp(Math.floor(beat / 4) + 1, 1, BARS)];

// ---------------------------------------------------------------- tracks

const tracks = {};
function track(id, settings) {
  tracks[id] = { settings, notes: [] };
}

/** Delays the off sixteenths by about 10 ms. */
function swing(start) {
  const step = start * 4;
  const nearest = Math.round(step);
  return Math.abs(step - nearest) < 1e-6 && nearest % 2 !== 0 ? start + 0.03 : start;
}

function add(id, start, duration, pitch, velocity, { late = 0, loose = 0.008 } = {}) {
  tracks[id].notes.push({
    pitch,
    start: Math.max(0, swing(start) + late + spread(loose)),
    duration,
    velocity: Math.round(clamp(velocity + spread(4), 1, 127)),
  });
}

const HOLD = { attack: 0.005, decay: 0.2, sustain: 0.8, release: 0.12 };
const still = { attack: 0.001, decay: 0.1, sustain: 0, release: 0.1, amount: 0, velocity: 0 };
const eq = (...bands) => ({
  bypass: false,
  bands: bands.map(([type, frequency, gain = 1, q = 0.7]) => ({ type, frequency, gain, q, bypass: false })),
});
const synth = (layers, extra = {}) => ({
  ...extra,
  layers: layers.map(({ waveform, octave = 0, detune = 0, gain, pan = 0, filter, amp }) => ({
    oscillator: { waveform, octave, detune },
    gain,
    pan,
    filter: { keytrack: 0, ...filter, envelope: { ...still, ...filter.envelope } },
    amp: { envelope: amp },
  })),
});

const KIT = { bank: 128 };
track("break", { name: "Break: kick, snare, ghosts", program: 0, ...KIT, gain: 1.6, reverbSend: 0.07 });
track("layer", { name: "Break layer: electronic", program: 24, ...KIT, gain: 1.25, reverbSend: 0.05 });
track("hats", { name: "Hats and ride", program: 0, ...KIT, gain: 4.2, pan: 0.15, reverbSend: 0.05, eq: eq(["high-pass", 350]) });
track("perc", { name: "Shaker, tambourine, congas", program: 0, ...KIT, gain: 1.4, pan: -0.3, reverbSend: 0.12 });
track("bass", {
  name: "Bass: finger", program: 33, gain: 1.3, reverbSend: 0.02,
  eq: eq(["high-pass", 45], ["peaking", 900, 1.5, 0.9]),
});
track("sub", {
  name: "Bass: synth", program: 38, gain: 0.95, reverbSend: 0,
  synth: synth([
    { waveform: "sine", gain: 0.8, filter: { cutoff: 2000, resonance: 0.7 }, amp: HOLD },
    { waveform: "sawtooth", gain: 0.3, filter: { cutoff: 260, resonance: 1.4, keytrack: 0.6, envelope: { attack: 0.002, decay: 0.22, sustain: 0.25, release: 0.1, amount: 2.4, velocity: 0.8 } }, amp: HOLD },
  ], { voice: "mono", glide: 0.05 }),
});
track("rhodes", { name: "Rhodes", program: 4, gain: 1.1, pan: -0.12, reverbSend: 0.12 });
track("shimmer", { name: "FM electric piano answers", program: 5, gain: 1.15, pan: 0.4, reverbSend: 0.22 });
track("piano", { name: "Piano", program: 0, gain: 1.5, pan: 0.05, reverbSend: 0.22 });
track("pad", {
  name: "Pad: synth", program: 89, gain: 0.5, reverbSend: 0.35,
  synth: synth([-9, 8].map((detune) => ({
    waveform: "sawtooth", detune, gain: 0.35, pan: detune / 12,
    filter: { cutoff: 850, resonance: 0.7, keytrack: 0.4, envelope: { attack: 1.2, decay: 1.5, sustain: 0.6, release: 0.8, amount: 0.9, velocity: 1 } },
    amp: { attack: 0.35, decay: 0.5, sustain: 0.9, release: 0.7 },
  }))),
});
track("choir", { name: "Voices", program: 53, gain: 1.2, reverbSend: 0.3 });
track("strings", { name: "Strings: chords", program: 49, gain: 0.85, pan: -0.2, reverbSend: 0.25 });
track("highStrings", { name: "Strings: high line", program: 48, gain: 1.25, pan: 0.2, reverbSend: 0.28 });
track("lead", {
  name: "Lead", program: 80, gain: 1.15, reverbSend: 0.28,
  synth: synth([
    { waveform: "triangle", gain: 0.75, filter: { cutoff: 3200, resonance: 0.7, keytrack: 0.5 }, amp: { attack: 0.02, decay: 0.3, sustain: 0.8, release: 0.18 } },
    { waveform: "square", detune: 6, gain: 0.2, filter: { cutoff: 1100, resonance: 1, keytrack: 0.6, envelope: { attack: 0.04, decay: 0.5, sustain: 0.4, release: 0.2, amount: 1.4, velocity: 0.8 } }, amp: { attack: 0.02, decay: 0.3, sustain: 0.8, release: 0.18 } },
  ], { voice: "mono", glide: 0.055 }),
});
track("harmony", {
  name: "Lead: lower voices", program: 80, gain: 0.6, pan: -0.15, reverbSend: 0.28,
  synth: synth([
    { waveform: "triangle", gain: 0.6, filter: { cutoff: 2400, resonance: 0.7, keytrack: 0.5 }, amp: { attack: 0.025, decay: 0.3, sustain: 0.8, release: 0.18 } },
    { waveform: "sawtooth", detune: -7, gain: 0.15, filter: { cutoff: 1000, resonance: 0.8, keytrack: 0.6 }, amp: { attack: 0.03, decay: 0.3, sustain: 0.8, release: 0.18 } },
  ]),
});
track("vibes", { name: "Vibraphone", program: 11, gain: 1.05, pan: 0.25, reverbSend: 0.25 });
track("brass", { name: "Brass section", program: 61, gain: 0.9, pan: -0.25, reverbSend: 0.18 });
track("synthBrass", { name: "Synth brass, doubling", program: 62, gain: 0.6, pan: 0.3, reverbSend: 0.2 });
track("muted", { name: "Guitar: muted line", program: 1, soundfont: "flamestudios-telecaster-neck", gain: 1.2, pan: 0.5, reverbSend: 0.1 });
track("guitar", { name: "Guitar: chords", program: 0, soundfont: "flamestudios-telecaster-neck", gain: 0.75, pan: 0.45, reverbSend: 0.14 });
track("pluck", {
  name: "Pluck arpeggio", program: 88, gain: 0.95, pan: -0.45, reverbSend: 0.3,
  synth: synth([{
    waveform: "sawtooth", gain: 0.5,
    filter: { cutoff: 500, resonance: 2, keytrack: 0.5, envelope: { attack: 0.002, decay: 0.14, sustain: 0, release: 0.1, amount: 3.5, velocity: 1 } },
    amp: { attack: 0.002, decay: 0.2, sustain: 0.05, release: 0.15 },
  }]),
});
const noise = (attack, decay, sustain, release, filter) => synth([{ waveform: "noise", gain: 0.5, filter, amp: { attack, decay, sustain, release } }]);
track("riser", {
  name: "Noise riser", program: 122, gain: 1.0, reverbSend: 0.25,
  synth: noise(5, 0.1, 1, 0.08, { cutoff: 350, resonance: 1.5, envelope: { attack: 5.4, decay: 0.1, sustain: 1, release: 0.1, amount: 4.5 } }),
});
track("fall", {
  name: "Noise fall", program: 122, gain: 2.5, reverbSend: 0.4,
  synth: noise(0.005, 3, 0, 0.5, { cutoff: 300, resonance: 1, envelope: { attack: 0.005, decay: 2.6, sustain: 0, release: 0.4, amount: 4.5 } }),
}); // prettier-ignore

// ---------------------------------------------------------------- melody

// Every cell of the hook is one leap, from the chord's third up to its ninth.
// Those ninths fall E flat, D, D flat, C over a bass that falls D flat, C, B,
// B flat. [start, duration, pitch]
const HOOK = [
  [0.5, 1, 65], [1.5, 2, 75], [3.5, 0.5, 72], [4, 1.5, 70], [5.5, 0.5, 68], [6, 1.25, 72],
  [8.5, 1, 63], [9.5, 2, 74], [11.5, 0.5, 70],
  [12.5, 1, 63], [13.5, 1.5, 73], [15, 0.5, 71], [15.5, 0.5, 68],
  [16.5, 1, 61], [17.5, 2.5, 72],
  [20.5, 0.5, 68], [21, 0.5, 70], [21.5, 1, 73], [22.5, 0.5, 72], [23, 0.5, 75], [23.5, 2, 77],
  [25.5, 0.5, 75], [26, 1, 77], [27, 0.5, 75], [27.5, 0.5, 72],
  [28, 1.5, 71], [29.5, 0.5, 73], [30, 1.5, 76],
  [32.5, 1, 72], [33.5, 2, 82], [35.5, 0.5, 79], [36, 1.5, 77], [37.5, 0.5, 75], [38, 1.25, 79],
  [40.5, 1, 71], [41.5, 2, 82], [43.5, 0.5, 78], [44, 1.5, 80], [45.5, 0.5, 77], [46, 0.5, 75], [46.5, 1, 77],
  [48.5, 1, 70], [49.5, 2.5, 80], [52.5, 0.5, 77], [53, 0.5, 75], [53.5, 1, 73], [54.5, 0.5, 70], [55, 1, 73],
  [56.5, 1, 66], [57.5, 2, 77], [59.5, 0.5, 73],
  [60.5, 1, 66], [61.5, 1.5, 76], [63, 1, 68],
]; // prettier-ignore

const bends = [];
/** Overlaps each leap so that the mono lead slides, and shakes long notes. */
function sing(bar, line, velocity = 92) {
  line.forEach(([start, duration, pitch], index) => {
    const next = line[index + 1];
    const leaps = next && next[0] === start + duration && next[2] - pitch >= 8;
    const beat = beatOf(bar) + start;
    add("lead", beat, duration + (leaps ? 0.06 : -0.04), pitch, velocity + (duration >= 1.5 ? 8 : 0), { late: 0.03 });
    if (duration >= 1.5) {
      const end = beat + duration - 0.1;
      let phase = 0;
      for (let at = beat + 0.7; at < end; at += 0.0625, phase++) {
        const depth = 0.22 * Math.min(1, (at - beat - 0.7) / 0.7);
        bends.push({ beat: at, semitones: Number((depth * Math.sin((phase * Math.PI) / 4)).toFixed(3)) });
      }
      bends.push({ beat: end, semitones: 0 });
    }
  });
}
const play = (id, bar, line, velocity, shift = 0, options = { late: 0.02 }) => {
  for (const [start, duration, pitch] of line) add(id, beatOf(bar) + start, duration * 0.96, pitch + shift, velocity + (duration >= 1 ? 6 : 0), options);
};
const within = (line, from, to) => line.filter(([start]) => start >= from && start < to);

/** Harmonizes a line with the two nearest chord tones at least a third apart. */
function lowerVoices(line, bar) {
  return line.flatMap(([start, duration, pitch]) => {
    const { voicing, root } = chordAt(beatOf(bar) + start + (duration > 1 && start % 4 === 3.5 ? 0.5 : 0));
    const tones = [...voicing, root].map((p) => p % 12);
    // Leave out a tone a minor ninth above another, such as a major seventh chord's root.
    const classes = new Set(tones.filter((tone) => !tones.includes((tone + 11) % 12)));
    const below = (top) => {
      let p = top - 3;
      while (!classes.has(p % 12)) p--;
      return p;
    };
    const second = below(pitch);
    return [[start, duration, second], [start, duration, below(second)]];
  });
}

const AWAY_LINE = [
  [0.5, 1, 68], [1.5, 3, 78], [4.5, 0.5, 75], [5, 0.5, 73], [5.5, 2, 71],
  [8.5, 1, 71], [9.5, 3, 81], [12.5, 0.5, 78], [13, 0.5, 76], [13.5, 2, 73],
  [16.5, 1, 69], [17.5, 3, 80], [20.5, 0.5, 76], [21, 0.5, 73], [21.5, 2, 71],
  [24.5, 1, 71], [25.5, 2, 82], [27.5, 0.5, 78],
  [28.5, 1, 66], [29.5, 1.5, 76], [31, 1, 68],
]; // prettier-ignore

// Intro: only the leaps, before the hook is heard whole.
for (const [cell, ninth] of [[0.5, 1.5], [8.5, 9.5], [12.5, 13.5], [16.5, 17.5]])
  play("vibes", 9, HOOK.filter(([start]) => start === cell || start === ninth), 66, 12);

sing(17, HOOK);
play("vibes", 25, within(HOOK, 32, 64).map(([s, d, p]) => [s - 32, d, p]), 66, 12);

// Vamp 1: answers in the first half, then the hook's leap on each chord.
play("vibes", 33, [
  [5, 0.5, 75], [5.5, 0.5, 79], [6, 1.5, 80], [12.5, 0.5, 79], [13, 0.5, 77], [13.5, 2, 74],
  [21.5, 0.5, 80], [22, 0.5, 84], [22.5, 1.25, 87], [28.5, 0.5, 84], [29, 0.5, 80], [29.5, 0.5, 76], [30, 1.5, 75],
  [36.5, 1, 68], [37.5, 2, 79], [44.5, 1, 74], [45.5, 2, 84], [52.5, 1, 77], [53.5, 2, 87], [56.5, 1, 76], [57.5, 2, 87],
], 80); // prettier-ignore

// Breakdown: the leap at half speed, in E major.
const SLOW_LINE = [
  [1, 2, 68], [3, 3.5, 78], [7, 1, 75], [9, 2, 71], [11, 3.5, 81], [15, 1, 78],
  [17, 2, 69], [19, 3.5, 80], [23, 1, 76], [25, 2, 72], [27, 3.5, 83], [31, 1, 78],
]; // prettier-ignore
play("piano", 57, SLOW_LINE, 72);
play("vibes", 57, SLOW_LINE, 48, 12);
// Build: the leaps close up until the last two beats are empty.
sing(65, [
  [1, 1, 71], [2, 3, 82], [9, 1, 70], [10, 3, 80],
  [16.5, 1, 66], [17.5, 2, 77], [20.5, 1, 66], [21.5, 2, 77],
  [24.5, 0.5, 72], [25, 1, 82], [26, 0.5, 72], [26.5, 1, 82], [27.5, 0.5, 72], [28, 0.5, 82], [28.5, 0.5, 72], [29, 0.75, 84],
], 84); // prettier-ignore

sing(73, HOOK, 96);
play("harmony", 73, lowerVoices(HOOK, 73), 84);
play("vibes", 73, HOOK, 62, 12);

// Vamp 2: the vibraphone trades two bars at a time with the bass.
play("vibes", 89, [
  [8.5, 0.5, 74], [9, 0.5, 77], [9.5, 0.5, 80], [10, 0.5, 84], [10.5, 0.75, 82], [11.25, 0.25, 80], [11.5, 0.5, 79],
  [12, 0.5, 77], [12.5, 0.25, 74], [12.75, 0.25, 76], [13, 0.5, 77], [13.5, 0.5, 79], [14, 0.5, 82], [14.5, 1.25, 86],
  [24.5, 0.5, 76], [25, 0.5, 80], [25.5, 0.5, 83], [26, 0.5, 87], [26.5, 0.5, 85], [27, 0.5, 83], [27.5, 0.5, 80],
  [28, 0.5, 81], [28.5, 0.5, 85], [29, 0.5, 88], [29.5, 0.5, 85], [30, 0.5, 83], [30.5, 0.5, 80], [31, 1, 78],
], 92); // prettier-ignore

sing(97, AWAY_LINE, 94);
play("harmony", 97, lowerVoices(AWAY_LINE, 97), 78);
sing(105, HOOK, 100);
play("harmony", 105, lowerVoices(HOOK, 105), 80);
play("vibes", 105, HOOK, 68, 12);

sing(121, within(HOOK, 0, 32), 80);
for (const [cell, ninth] of [[0.5, 1.5], [8.5, 9.5], [12.5, 13.5], [16.5, 17.5]])
  play("vibes", 129, HOOK.filter(([start]) => start === cell || start === ninth), 60, 12);
play("vibes", 129, [[24.5, 1, 72], [25.5, 6, 82]], 62);

// High strings climb while the hook and bass fall, then come down.
const CLIMB = [
  [0, 4, 77], [4, 3, 80], [7, 1, 79], [8, 4, 82], [12, 4, 83], [16, 4, 84], [20, 2, 85], [22, 2, 87], [24, 4, 89], [28, 4, 88],
  [32, 4, 87], [36, 2, 84], [38, 2, 82], [40, 4, 83], [44, 4, 82], [48, 4, 80], [52, 2, 77], [54, 2, 75], [56, 4, 77], [60, 4, 80],
]; // prettier-ignore
for (const shift of [0, -12]) {
  play("highStrings", 105, CLIMB, shift ? 74 : 88, shift);
  play("highStrings", 97, [[0, 7, 83], [8, 7, 85], [16, 7, 88], [24, 4, 87], [28, 4, 84]], shift ? 60 : 74, shift);
}
play("highStrings", 81, [[0, 4, 75], [4, 4, 79], [8, 4, 78], [12, 4, 77], [16, 8, 77], [24, 4, 73], [28, 4, 76]], 66);
// A low inner line for the breakdown, a tenth and more under the piano.
play("strings", 57, [[0, 8, 52], [8, 8, 54], [16, 4, 52], [20, 4, 49], [24, 4, 52], [28, 4, 54]], 72);

// ---------------------------------------------------------------- bass

const BASS_HOOK = [
  [0, 1.75, 37], [2, 0.5, 44], [2.5, 0.5, 48], [3, 1.5, 49], [4.5, 0.5, 48], [5, 0.5, 44], [5.5, 0.75, 41], [6.5, 0.5, 44], [7, 0.5, 41], [7.5, 0.5, 39],
  [8, 1.5, 36], [9.5, 0.5, 43], [10, 1, 46], [11, 0.5, 50], [11.5, 0.5, 48],
  [12, 1.25, 35], [13.5, 0.5, 47], [14, 0.5, 45], [14.5, 0.5, 42], [15, 0.5, 41], [15.5, 0.5, 35],
  [16, 2, 34], [18.5, 0.5, 41], [19, 0.5, 44], [19.5, 1.5, 49], [21, 0.5, 48], [21.5, 0.5, 46], [22, 0.5, 44], [22.5, 1, 41], [23.5, 0.5, 37],
  [24, 1.5, 39], [25.5, 0.5, 46], [26, 0.5, 49], [26.5, 1.25, 51],
  [28, 1, 39], [29, 0.5, 43], [29.5, 0.5, 47], [30, 0.5, 49], [30.5, 1, 52], [31.5, 0.5, 43],
  [32, 1.75, 44], [34, 0.5, 51], [34.5, 0.5, 55], [35, 1.25, 56], [36.5, 0.5, 55], [37, 0.5, 51], [37.5, 1, 48], [38.5, 0.5, 46], [39, 0.5, 44], [39.5, 0.5, 43],
  [40, 1.5, 44], [41.5, 0.5, 51], [42, 0.5, 54], [42.5, 0.5, 51], [43, 0.5, 47], [43.5, 0.5, 44],
  [44, 1.5, 37], [45.5, 0.5, 44], [46, 0.5, 47], [46.5, 0.5, 51], [47, 0.5, 53], [47.5, 0.5, 41],
  [48, 2, 42], [50, 0.5, 49], [50.5, 0.5, 53], [51, 1.5, 56], [52.5, 0.5, 54], [53, 0.5, 53], [53.5, 0.5, 49], [54, 1, 46], [55, 0.5, 42], [55.5, 0.5, 41],
  [56, 1.5, 39], [57.5, 0.5, 46], [58, 0.5, 49], [58.5, 0.5, 53], [59, 0.75, 54],
  [60, 1, 38], [61, 0.5, 45], [61.5, 0.5, 48], [62, 1, 52], [63, 0.5, 50], [63.5, 0.5, 44],
]; // prettier-ignore

const BASS_VAMP = [
  [0, 0.7, 29], [1, 0.25, 41], [1.5, 0.5, 44], [2, 0.5, 46], [2.5, 1, 48], [3.5, 0.5, 51],
  [4, 1.5, 53], [5.5, 0.5, 51], [6, 0.5, 48], [6.5, 0.5, 50], [7, 0.5, 48], [7.5, 0.5, 44],
  [8, 1.5, 34], [9.5, 0.5, 41], [10, 0.5, 46], [10.5, 1, 50], [11.5, 0.5, 53],
  [12, 1.25, 58], [13.5, 0.5, 53], [14, 0.5, 50], [14.5, 0.5, 46], [15, 0.5, 44], [15.5, 0.5, 36],
  [16, 1.5, 37], [17.5, 0.5, 44], [18, 0.5, 48], [18.5, 1.5, 53],
  [20, 0.5, 51], [20.5, 0.5, 53], [21, 1, 56], [22, 0.5, 53], [22.5, 0.5, 51], [23, 0.5, 48], [23.5, 0.5, 44],
  [24, 1.5, 36], [25.5, 0.5, 40], [26, 0.5, 46], [26.5, 1, 51], [27.5, 0.5, 49],
  [28, 0.5, 48], [28.5, 0.5, 46], [29, 0.5, 44], [29.5, 0.5, 42], [30, 0.5, 40], [30.5, 0.5, 39], [31, 0.5, 37], [31.5, 0.5, 36],
  [32, 0.7, 29], [33, 0.25, 41], [33.5, 0.5, 44], [34, 0.5, 48], [34.5, 1, 53], [35.5, 0.5, 56],
  [36, 1.5, 60], [37.5, 0.5, 58], [38, 0.5, 56], [38.5, 0.5, 53], [39, 0.5, 51], [39.5, 0.5, 48],
  [40, 1.5, 34], [41.5, 0.5, 44], [42, 0.5, 50], [42.5, 1, 58], [43.5, 0.5, 53],
  [44, 0.5, 50], [44.5, 0.5, 53], [45, 1, 56], [46, 0.5, 55], [46.5, 0.5, 50], [47, 0.5, 46], [47.5, 0.5, 38],
  [48, 2, 37], [50, 0.5, 44], [50.5, 0.5, 51], [51, 1, 53], [52, 0.5, 56], [52.5, 0.5, 53], [53, 0.5, 51], [53.5, 0.5, 48], [54, 1, 44], [55, 0.5, 41], [55.5, 0.5, 39],
  [56, 1.5, 37], [57.5, 0.5, 44], [58, 0.5, 47], [58.5, 1.5, 52], [60, 3.5, 35],
]; // prettier-ignore

// Under the hook's second harmony. The bass falls G flat, F, E, E flat in
// the low octave, which drop 1 saves for the vamp.
const BASS_HOOK_2 = [
  [0, 1.25, 30], [1.5, 0.25, 42], [2, 0.5, 49], [2.5, 0.5, 53], [3, 1.25, 54], [4.5, 0.5, 53], [5, 0.5, 51], [5.5, 0.5, 49], [6, 0.5, 48], [6.5, 0.5, 49], [7, 0.5, 46], [7.5, 0.5, 42],
  [8, 1.25, 29], [9.5, 0.5, 48], [10, 0.5, 51], [10.5, 1, 50], [11.5, 0.5, 48],
  [12, 1.25, 28], [13.5, 0.5, 47], [14, 0.5, 51], [14.5, 0.5, 52], [15, 0.5, 49], [15.5, 0.5, 47],
  [16, 1.5, 27], [17.5, 0.5, 46], [18, 0.5, 49], [18.5, 0.5, 48], [19, 1, 46],
  [20, 1, 44], [21, 0.5, 48], [21.5, 0.5, 51], [22, 0.5, 54], [22.5, 0.5, 53], [23, 0.5, 48], [23.5, 0.5, 44],
  [24, 1.5, 37], [25.5, 0.5, 44], [26, 0.5, 48], [26.5, 0.5, 51], [27, 0.5, 53], [27.5, 0.5, 49],
  [28, 1.25, 45], [29.5, 0.5, 49], [30, 0.5, 52], [30.5, 0.5, 55], [31, 0.5, 52], [31.5, 0.5, 45],
  [32, 1.5, 44], [33.5, 0.5, 51], [34, 0.5, 55], [34.5, 1.5, 60], [36, 0.5, 58], [36.5, 0.5, 55], [37, 0.5, 51], [37.5, 0.5, 48], [38, 1, 46], [39, 0.5, 43], [39.5, 0.5, 48],
  [40, 1.5, 47], [41.5, 0.5, 42], [42, 0.5, 46], [42.5, 0.5, 49], [43, 1, 51],
  [44, 1.25, 46], [45.5, 0.5, 41], [46, 0.5, 44], [46.5, 0.5, 48], [47, 0.5, 49], [47.5, 0.5, 44],
  [48, 1.5, 42], [49.5, 0.5, 49], [50, 0.5, 53], [50.5, 1.5, 58], [52, 0.5, 56], [52.5, 0.5, 53], [53, 0.5, 49], [53.5, 0.5, 46], [54, 0.5, 42], [54.5, 0.5, 41], [55, 0.5, 42], [55.5, 0.5, 38],
  [56, 1.25, 39], [57.5, 0.5, 46], [58, 0.5, 54], [58.5, 0.5, 53], [59, 0.5, 49], [59.5, 0.5, 46],
  [60, 1, 38], [61, 0.5, 42], [61.5, 0.5, 48], [62, 0.5, 50], [62.5, 0.5, 52], [63, 0.5, 56], [63.5, 0.5, 40],
]; // prettier-ignore

const BASS_TRADE = [
  [0, 0.5, 41], [0.75, 0.25, 41], [1, 0.5, 44], [1.5, 0.25, 46], [1.75, 0.25, 47], [2, 0.5, 48], [2.5, 0.5, 51], [3, 0.5, 53], [3.5, 0.25, 56], [3.75, 0.25, 55],
  [4, 0.75, 53], [5, 0.5, 50], [5.5, 0.25, 51], [5.75, 0.25, 50], [6, 0.5, 48], [6.5, 0.5, 44], [7, 0.25, 46], [7.25, 0.25, 44], [7.5, 0.5, 41],
  [8, 1.5, 34], [9.5, 0.5, 46], [10.5, 1, 44], [11.5, 0.5, 41], [12, 1.5, 34], [13.5, 0.5, 41], [14.5, 0.5, 44], [15, 0.5, 38], [15.5, 0.5, 36],
  [16, 0.5, 37], [16.75, 0.25, 37], [17, 0.5, 44], [17.5, 0.5, 48], [18, 0.5, 51], [18.5, 0.5, 53], [19, 0.25, 55], [19.25, 0.25, 56], [19.5, 0.5, 60],
  [20, 1, 61], [21, 0.5, 60], [21.5, 0.5, 56], [22, 0.25, 53], [22.25, 0.25, 51], [22.5, 0.5, 48], [23, 0.5, 44], [23.5, 0.5, 41],
  [24, 1.5, 37], [25.5, 0.5, 44], [26.5, 1, 47], [27.5, 0.5, 40], [28, 2, 35], [30.5, 0.5, 42], [31, 0.5, 45], [31.5, 0.5, 47],
]; // prettier-ignore

const BASS_AWAY = [
  [0, 2.5, 28], [3, 0.5, 47], [3.5, 0.5, 51], [4, 2, 52], [6, 0.5, 51], [6.5, 0.5, 47], [7, 1, 44],
  [8, 2.5, 31], [11, 0.5, 50], [11.5, 0.5, 54], [12, 2, 55], [14, 0.5, 54], [14.5, 0.5, 50], [15, 0.5, 47], [15.5, 0.5, 43],
  [16, 2.5, 30], [19, 0.5, 49], [19.5, 0.5, 52], [20, 2, 57], [22, 0.5, 52], [22.5, 0.5, 49], [23, 0.5, 47], [23.5, 0.5, 45],
  [24, 1.5, 44], [25.5, 0.5, 51], [26, 1, 54], [27, 1, 47], [28, 1.5, 38], [29.5, 0.5, 45], [30, 0.5, 48], [30.5, 0.5, 52], [31, 0.5, 50], [31.5, 0.5, 44],
]; // prettier-ignore

/** Replaces whole bars of a line. `bars` maps a bar index in the line to notes from that bar's start. */
function revise(line, bars) {
  const kept = line.filter(([start]) => !(Math.floor(start / 4) in bars));
  const written = Object.entries(bars).flatMap(([bar, notes]) => notes.map(([s, d, p]) => [bar * 4 + s, d, p]));
  return [...kept, ...written].sort((a, b) => a[0] - b[0]);
}
const BASS_HOOK_3 = revise(BASS_HOOK, {
  1: [[0.5, 0.5, 48], [1, 0.25, 44], [1.25, 0.25, 48], [1.5, 0.5, 51], [2, 0.5, 53], [2.5, 0.5, 51], [3, 0.5, 44], [3.5, 0.5, 39]],
  5: [[1, 0.5, 48], [1.5, 0.25, 49], [1.75, 0.25, 51], [2, 0.5, 53], [2.5, 0.5, 49], [3, 0.5, 44], [3.5, 0.5, 37]],
  7: [[0, 0.75, 39], [1, 0.5, 43], [1.5, 0.5, 47], [2, 0.5, 52], [2.5, 0.5, 55], [3, 0.5, 52], [3.5, 0.5, 43]],
  9: [[0.5, 0.5, 60], [1, 0.5, 58], [1.5, 0.25, 55], [1.75, 0.25, 58], [2, 0.5, 55], [2.5, 0.5, 51], [3, 0.5, 48], [3.5, 0.5, 43]],
  13: [[0.5, 0.5, 58], [1, 0.5, 56], [1.5, 0.5, 53], [2, 0.25, 49], [2.25, 0.25, 53], [2.5, 0.5, 49], [3, 0.5, 46], [3.5, 0.5, 41]],
}); // prettier-ignore

function bassLine(bar, line, { velocity = 96, ghosts = 0 } = {}) {
  line.forEach(([start, duration, pitch], index) => {
    const next = line[index + 1];
    const touches = next && Math.abs(next[0] - start - duration) < 1e-6;
    const step = touches ? Math.abs(next[2] - pitch) : 99;
    const beat = beatOf(bar) + start;
    const accent = start % 4 === 0 ? 8 : start % 1 === 0.5 && duration >= 1 ? 6 : 0;
    const options = { late: 0.025, loose: 0.005 };
    // Steps overlap a little, so the mono synth slides through them.
    add("sub", beat, duration + (step > 0 && step <= 2 ? 0.05 : -0.05), pitch, velocity + accent, options);
    add("bass", beat, duration * 0.94, pitch, velocity + accent - 4, options);
    if (ghosts && next && next[0] - start - duration >= 0.24 && random() < ghosts)
      add("bass", next[0] - 0.25 + beatOf(bar), 0.12, next[2], 42, options);
  });
}

bassLine(9, [
  [0, 6, 37], [6.5, 1, 44], [8, 3.5, 36], [12, 3.5, 35], [16, 5, 34], [21.5, 0.5, 41], [22, 1.5, 44],
  [24, 3, 39], [27, 0.5, 46], [27.5, 0.5, 42], [28, 1, 38], [29.5, 0.5, 45], [30, 0.5, 48], [30.5, 0.5, 52], [31, 0.5, 50], [31.5, 0.5, 44],
], { velocity: 82 }); // prettier-ignore
bassLine(17, BASS_HOOK, { ghosts: 0.8 });
bassLine(33, BASS_VAMP, { velocity: 104, ghosts: 0.8 });
bassLine(57, [[0, 7, 44], [8, 7, 43], [16, 7, 42], [24, 3.5, 45], [28, 3.5, 45]], { velocity: 72 });
for (let beat = 0; beat < 30; beat += beat < 16 ? 2 : beat < 24 ? 1 : 0.5)
  bassLine(65, [[beat, beat < 16 ? 1.6 : beat < 24 ? 0.75 : 0.35, 44]], { velocity: 62 + beat });
bassLine(73, BASS_HOOK_2, { velocity: 100, ghosts: 1 });
bassLine(89, BASS_TRADE, { velocity: 106 });
bassLine(97, BASS_AWAY, { velocity: 98 });
bassLine(105, BASS_HOOK_3, { velocity: 104, ghosts: 1 });
bassLine(121, within(BASS_HOOK, 0, 32), { velocity: 92, ghosts: 0.6 });
bassLine(129, [[0, 6, 37], [6.5, 1, 44], [8, 3.5, 36], [12, 3.5, 35], [16, 3.5, 34], [20, 3.5, 39], [24, 1.5, 44], [25.5, 0.5, 51], [26, 0.5, 55], [26.5, 5, 56]], { velocity: 78 });

// ---------------------------------------------------------------- chords

// Each hit is [start, duration, part, velocity]. A negative start pushes the
// chord into the bar before.
const COMP = {
  onDown: [[0, 1.4, "all", 78], [2.5, 0.35, "top", 58], [3, 0.8, "low", 50]],
  answer: [[0, 0.9, "all", 76], [1.5, 0.3, "top", 52], [2.5, 1.3, "all", 72]],
  pushed: [[-0.5, 2.2, "all", 80], [2.5, 0.35, "top", 60], [3.25, 0.25, "top", 48]],
  late: [[0.5, 1.6, "all", 74], [2.75, 0.25, "top", 50], [3, 0.6, "low", 54]],
  held: [[0, 3.9, "all", 74]],
  stay: [[1.5, 0.4, "top", 52], [2.5, 1.2, "all", 64]],
}; // prettier-ignore
const COMP_CYCLES = {
  first: ["onDown", "answer", "pushed", "late", "onDown", "answer", "pushed", "answer"],
  stay: ["stay", "answer", "stay", "late"],
};
function comp(id, fromBar, toBar, { lift = 0, only } = {}) {
  let firsts = 0;
  let stays = 0;
  for (let bar = fromBar; bar <= toBar; bar++) {
    const chord = barChords[bar];
    let name = only ?? (chord.first ? COMP_CYCLES.first[firsts++ % 8] : COMP_CYCLES.stay[stays++ % 4]);
    if (bar === fromBar && name === "pushed") name = "onDown";
    for (const [start, duration, part, velocity] of COMP[name]) {
      const { voicing } = chord;
      const notes = part === "all" ? voicing : part === "low" ? voicing.slice(0, 2) : voicing.slice(2);
      const roll = spread(0.004);
      notes.forEach((pitch, index) => add(id, beatOf(bar) + start, duration, pitch, velocity + lift + (index === notes.length - 1 ? 6 : 0), { late: 0.035 + index * 0.012 + roll, loose: 0.002 }));
    }
  }
}
comp("rhodes", 1, 4, { only: "held", lift: -8 });
comp("rhodes", 5, 16, { lift: -6 });
comp("rhodes", 17, 48);
comp("rhodes", 73, 128, { lift: 4 });
comp("rhodes", 129, 134, { lift: -6 });

// Breakdown: the chords alone, rolled, with the top voices struck again.
for (const { voicing, root, bar, bars, section } of spans.filter(({ bar }) => bar >= 49 && bar < 65)) {
  const length = bars * 4;
  const start = beatOf(bar);
  if (section === "bare") add("rhodes", start, length - 0.2, root, 70);
  voicing.forEach((pitch, index) => add("rhodes", start + 0.09 * (index + 1), length - 0.5, pitch, 66 + index * 3));
  const inner = [[2.5, 3], [3, 2], [3.5, 1], [4.5, 2], [5.5, 3], [6.5, 1], [7, 2]];
  for (const [at, voice] of inner) if (at < length - 0.4 && section === "bare") add("rhodes", start + at, 0.6, voicing[voice] + (voice === 3 ? 0 : 12), 44 + at * 2, { late: 0.03 });
}
// The closing chord and the build.
CHORDS.Abmaj9[1].concat(70, 75).forEach((pitch, index) => add("rhodes", beatOf(135) + index * 0.14, 7.5, pitch, 66));
for (const { voicing, bar } of spans.filter(({ section }) => section === "build"))
  for (let at = 0; at < 8; at += 1.5) {
    const beat = beatOf(bar) + at;
    if (beat < beatOf(72) + 2) for (const pitch of voicing) add("rhodes", beat, 0.7, pitch, 50 + (bar - 65) * 4 + (at === 0 ? 10 : 0));
  }

/** Holds chords, tying any voice that the next chord keeps. */
function hold(id, fromBar, toBar, velocity, voices = (voicing) => voicing) {
  const sounding = new Map();
  for (const { voicing, bar, bars } of spans.filter(({ bar }) => bar >= fromBar && bar <= toBar)) {
    const pitches = voices(voicing);
    for (const [pitch, note] of sounding)
      if (!pitches.includes(pitch)) sounding.delete(pitch);
      else note.duration += bars * 4;
    for (const pitch of pitches) {
      if (sounding.has(pitch)) continue;
      const note = { pitch, start: beatOf(bar), duration: bars * 4, velocity };
      tracks[id].notes.push(note);
      sounding.set(pitch, note);
    }
  }
}
hold("pad", 1, 16, 50);
hold("pad", 17, 48, 70);
hold("pad", 57, 72, 58);
hold("pad", 73, 136, 86);
const upper = (voicing) => voicing.slice(-3);
hold("strings", 25, 32, 56, upper);
hold("strings", 41, 48, 66, upper);
hold("strings", 65, 72, 74);
hold("strings", 73, 128, 70, upper);
const octaveUp = (voicing) => voicing.slice(-3).map((pitch) => pitch + (pitch < 63 ? 12 : 0));
hold("choir", 33, 48, 56, octaveUp);
hold("choir", 65, 136, 64, octaveUp);

// A second keyboard answers in the gaps, an octave above the Rhodes.
const ANSWERS = [[[2.75, 0.5], [3.5, 0.4]], [[1.5, 0.5], [2, 0.75]], [[3, 0.75]], [[0.75, 0.4], [1.5, 0.9]]];
for (const [from, to, velocity] of [[9, 16, 48], [17, 48, 58], [73, 128, 66]])
  for (let bar = from; bar <= to; bar++)
    for (const [start, duration] of ANSWERS[(bar - from) % 4])
      barChords[bar].voicing.slice(-2).forEach((pitch, index) => add("shimmer", beatOf(bar) + start + index * 0.03, duration, pitch + 12, velocity, { late: 0.03 }));

// ---------------------------------------------------------------- guitar, pluck, brass

const MUTED_RHYTHMS = ["x..x..x...x.x...", "..x..x.x..x...x.", "x..x..x.x...x.x.", "..x.x..x..x.xx.."];
for (const [from, to] of [[17, 32], [73, 88], [105, 128]])
  for (let bar = from; bar <= to; bar++) {
    const notes = barChords[bar].voicing.filter((pitch) => pitch >= 53 && pitch <= 65);
    let turn = bar;
    [...MUTED_RHYTHMS[(bar - from) % 4]].forEach((mark, step) => {
      if (mark === "x") add("muted", beatOf(bar) + step / 4, 0.2, notes[turn++ % notes.length], step % 4 ? 70 : 84, { late: 0.01 });
    });
  }
// Three-note grips on the D, G, and B strings, between frets 4 and 9.
const STABS = [[[1.5, 0.3], [3.5, 0.45]], [[0.5, 0.2], [1.5, 0.2], [2.75, 0.5]]];
for (const [from, to] of [[33, 47], [89, 95]])
  for (let bar = from; bar <= to; bar++)
    for (const [start, duration] of STABS[(bar - from) % 2]) {
      const { voicing, name } = barChords[bar];
      const grip = name === "B13sus" ? voicing.slice(0, 3) : voicing.slice(1);
      grip.forEach((pitch, string) => add("guitar", beatOf(bar) + start + string * 0.018, duration, pitch, 82, { loose: 0.002 }));
      if (start === 1.5) for (const pitch of grip) add("muted", beatOf(bar) + start + 0.5, 0.1, pitch, 48);
    }

const PLUCK_ORDER = [0, 2, 1, 3, 2, 4, 1, 3];
const swell = (from, to, low, high) => (bar) => low + ((bar - from) / (to - from)) * (high - low);
for (const [from, to, level, density] of [
  [5, 16, swell(5, 16, 22, 70), 1], [17, 32, () => 58, 0.6], [65, 71, swell(65, 71, 24, 104), 1],
  [73, 88, () => 72, 0.8], [97, 104, () => 78, 1], [105, 128, () => 74, 0.8], [129, 134, swell(129, 134, 60, 20), 1],
]) // prettier-ignore
  for (let bar = from; bar <= to; bar++)
    for (let step = 0; step < 16; step++) {
      const accent = step % 3 === 0;
      if (!accent && random() > density) continue;
      const { voicing } = barChords[bar];
      add("pluck", beatOf(bar) + step / 4, 0.18, voicing[PLUCK_ORDER[(step + bar * 3) % 8] % voicing.length] + 12, level(bar) + (accent ? 14 : -8));
    }

/** Brass voicing: upper chord tones brought into one octave from F4. */
const brassVoicing = (voicing) => [...new Set(voicing.map((pitch) => 65 + ((pitch - 65 + 120) % 12)))].sort((a, b) => a - b).slice(0, 4);
function stab(beat, duration, velocity) {
  for (const pitch of brassVoicing(chordAt(beat + 0.5).voicing)) {
    add("brass", beat, duration, pitch, velocity, { late: 0.015 });
    add("synthBrass", beat, duration, pitch, velocity - 8, { late: 0.015 });
  }
}
// The hits sit in the hook's rests, at the end of its phrases.
for (const [from, bars] of [[73, 16], [105, 16]])
  for (let bar = 1; bar < bars; bar += 2) {
    const start = beatOf(from + bar);
    if (bar === 5) { stab(start, 0.25, 84); continue; } // prettier-ignore
    if (bar % 4 === 1) stab(start + 3, 0.22, 88);
    stab(start + 3.5, bar === 15 ? 0.3 : 0.8, 100);
  }
for (const bar of [89, 93]) for (const [at, length] of [[5.5, 0.25], [6.5, 0.25], [7.5, 0.7]]) stab(beatOf(bar) + at, length, 94);
for (const [bar, length] of [[97, 7], [99, 7], [101, 7], [103, 3.8], [104, 3]]) stab(beatOf(bar), length, 66);
// Brass joins the harmonized hook only in its second eight bars.
play("brass", 81, lowerVoices(HOOK, 73).filter(([start]) => start >= 32).map(([s, d, p]) => [s - 32, d, p]), 76);

// ---------------------------------------------------------------- drums

const KICK = 36, SNARE = 38, SIDE = 37, CLOSED = 42, PEDAL = 44, OPEN = 46, CRASH = 49, RIDE = 51, BELL = 53, SPLASH = 55; // prettier-ignore
// Sixteen steps a bar. K kick, S snare, g ghost snare, G louder ghost, r side stick, and digits for toms.
const BREAKS = {
  two: ["K.........K.....", "....S..g.g..S..g"],
  twoB: ["K.K.......K.....", ".g..S..g.g..S.g."],
  twoC: ["K..K......K..K..", "....S..g.G..S..."],
  roll: ["K.........KK....", "..g.S..G.g..S.gg"],
  amen: ["K.K.......KK....", "....S..G.G..S..G"],
  amenTurn: ["K.K.......K.....", "....S..G.G....S."],
  amenLate: ["..KK......K.....", ".G..S..G.G....S."],
  shuffle: ["K.....K...K.....", "..g.S..g..g.S.g."],
  push: ["K..K..K...K.....", "....S.g..g..S..G"],
  half: ["K.....K.........", "..g..g..S..g..g."],
  halfB: ["K..K......K..K..", ".g....g.S..g.g.g"],
  halfC: ["K......K..K.....", "..g.g...S.g..gG."],
  light: ["K.........K.....", "....r..g....r..."],
};
const FILLS = {
  small: ["K.........K.....", "....S..g.gG.S.GS"],
  smallB: ["K.K.......K..K..", "....S..G.S.G.GS."],
  toms: ["K.....K.........", "....S..gS.443322"],
  snare: ["K...............", "..g.S.GGS.GSGSSS"],
  chop: ["K.K...K...K...K.", ".GS..G.S.GS.4321"],
  stop: ["K.......K.......", "....S.......GGSS"],
  burst: ["K.K.K...K.......", "S.GS.GSGS4S3S2S1"],
};
const TOMS = { 4: 48, 3: 47, 2: 45, 1: 41 };
const LEVELS = { S: 108, g: 30, G: 50, r: 74 };
function breakBar(bar, name, { level = 1, layered = true } = {}) {
  const [kick, snare] = BREAKS[name] ?? FILLS[name];
  const fill = name in FILLS;
  const beat = beatOf(bar);
  [...kick].forEach((mark, step) => {
    if (mark !== "K") return;
    add("break", beat + step / 4, 0.3, KICK, (step === 0 ? 108 : 94) * level, { loose: 0.005 });
    if (layered) add("layer", beat + step / 4, 0.3, KICK, (step === 0 ? 100 : 86) * level, { loose: 0.003 });
  });
  [...snare].forEach((mark, step) => {
    if (mark === ".") return;
    const rise = fill && step >= 8 ? (step - 8) * 2 : 0;
    const at = beat + step / 4;
    if (TOMS[mark]) add("break", at, 0.3, TOMS[mark], (86 + rise) * level);
    else if (mark === "r") add("break", at, 0.3, SIDE, LEVELS.r * level);
    else {
      const backbeat = mark === "S" && (step === 4 || step === 12 || (name.startsWith("half") && step === 8));
      add("break", at, 0.25, SNARE, (LEVELS[mark] - (mark === "S" && !backbeat ? 12 : 0) + rise) * level, { late: mark === "S" ? 0.012 : 0.02 });
      if (layered && backbeat) add("layer", at, 0.25, 40, 92 * level, { late: 0.012 });
    }
  });
}
const breaks = (bar, names, options) => names.split(" ").forEach((name, index) => name !== "-" && breakBar(bar + index, name, options));
breaks(9, "light light light twoB half half", { level: 0.72, layered: false });
breaks(15, "half snare", { level: 0.9 });
breaks(17, "two twoB two amenTurn shuffle twoB two small twoC amen two amenLate roll twoB amen toms");
breaks(33, "half halfB half halfC two push twoC smallB push amen shuffle roll amen amenLate amen");
breakBar(48, "stop", { level: 0.8 });
breaks(73, "amen roll amen amenLate push amen twoC smallB amen amenTurn roll amen push amenLate amen chop", { level: 1.05 });
breaks(89, "push roll twoC small push amen roll chop", { level: 1.05 });
breaks(97, "half halfB half halfC halfB half halfC burst", { level: 1.05 });
breaks(105, "amen push amen amenLate roll amen amenTurn chop push amen roll amenLate amen push amenTurn burst", { level: 1.08 });
breaks(121, "two twoB amen amenTurn shuffle twoB two toms", { level: 0.95 });
breaks(129, "light light light halfC light stop", { level: 0.65, layered: false });

// The build: a snare that doubles its rate twice, and stops two beats early.
for (let beat = 0; beat < 30; beat += beat < 16 ? 2 : beat < 24 ? 1 : beat < 28 ? 0.5 : 0.25) {
  const level = 34 + beat * 2.4;
  add("break", beatOf(65) + beat + (beat < 16 ? 1 : 0), 0.2, SNARE, level);
  if (beat >= 16) add("layer", beatOf(65) + beat, 0.2, 40, level - 10);
}

/** Closed hats on eighths, loud between the beats, with changing sixteenths. */
function hats(from, to, { ride = false, level = 1 } = {}) {
  for (let bar = from; bar <= to; bar++) {
    const open = bar % 2 === 0 ? 14 : bar % 8 === 3 ? 6 : -1;
    for (let step = 0; step < 16; step++) {
      const at = beatOf(bar) + step / 4;
      const eighth = step % 2 === 0;
      if (step === open) add("hats", at, 0.4, OPEN, 74 * level);
      else if (eighth) add("hats", at, 0.15, CLOSED, (step % 4 === 2 ? 78 : 56) * level);
      else if (random() < 0.42) add("hats", at, 0.1, CLOSED, 34 * level);
      if (ride && eighth) add("hats", at, 0.5, step === 0 && bar % 2 ? BELL : RIDE, (step % 4 === 0 ? 72 : 50) * level);
    }
  }
}
hats(11, 15, { level: 0.75 });
hats(17, 31);
hats(33, 47, { level: 0.92 });
hats(73, 87, { ride: true });
hats(89, 95);
hats(97, 103, { ride: true, level: 0.9 });
hats(105, 119, { ride: true, level: 1.05 });
hats(121, 127, { level: 0.9 });
hats(129, 133, { level: 0.6 });
for (let beat = 0; beat < 32; beat += 4) add("hats", beatOf(57) + beat + 2, 0.2, PEDAL, 40);
for (const bar of [17, 33, 73, 81, 89, 97, 105, 113, 121]) add("break", beatOf(bar), 2, CRASH, bar === 73 || bar === 105 ? 104 : 86);
for (const bar of [25, 41, 129]) add("hats", beatOf(bar), 1, SPLASH, 76);

const CONGAS = ["..o...h.o...h.oo", "o..h..o...h.o.h."];
for (const [from, to, level] of [[5, 16, 0.75], [17, 47, 1], [65, 71, 0.8], [73, 103, 1], [105, 128, 1.05], [129, 134, 0.7]])
  for (let bar = from; bar <= to; bar++) {
    for (let step = 0; step < 16; step++) add("perc", beatOf(bar) + step / 4, 0.1, 82, [52, 26, 40, 30][step % 4] * level);
    if (bar >= 25) for (const step of [4, 12]) add("perc", beatOf(bar) + step / 4, 0.2, 54, 58 * level);
    if (bar < 9 || (bar >= 65 && bar < 73)) continue;
    [...CONGAS[bar % 2]].forEach((mark, step) => mark !== "." && add("perc", beatOf(bar) + step / 4, 0.2, mark === "o" ? 63 : 62, (mark === "o" ? 62 : 48) * level));
  }

// ---------------------------------------------------------------- transitions

for (const bar of [13, 69, 101]) add("riser", beatOf(bar), bar === 69 ? 14 : 16, 60, 100, { loose: 0 });
for (const bar of [17, 49, 73, 89, 105, 121]) add("fall", beatOf(bar), 8, 60, 100, { loose: 0 });

// ---------------------------------------------------------------- expression

/** Straight ramps for controller 11 between [beat, value] points. */
function expression(points) {
  const out = [];
  points.forEach(([beat, value], index) => {
    const next = points[index + 1];
    out.push({ beat, value });
    if (!next || next[1] === value) return;
    for (let at = beat + 0.5; at < next[0]; at += 0.5)
      out.push({ beat: at, value: Math.round(value + ((next[1] - value) * (at - beat)) / (next[0] - beat)) });
  });
  return [{ type: "controller", controller: 11, points: out }];
}
const at = beatOf;
const automation = {
  lead: [{ type: "pitch-bend", points: [{ beat: 0, semitones: 0 }, ...bends] }],
  highStrings: expression([[0, 90], [at(97), 70], [at(101), 100], [at(105), 88], [at(112), 118], [at(117), 96], [at(121), 90]]),
  strings: expression([[0, 80], [at(25), 60], [at(32), 100], [at(33), 80], [at(57), 70], [at(63), 95], [at(65), 60], [at(72), 122], [at(73), 90], [at(121), 90], [at(129), 40]]),
  choir: expression([[0, 80], [at(65), 50], [at(72), 115], [at(73), 90], [at(129), 90], [at(136), 45], [at(137), 0]]),
};

// ---------------------------------------------------------------- output

const midiTracks = Object.entries(tracks).map(([id, { settings, notes }]) => {
  notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
  // A pitch struck again ends the note before it, so no note-off cuts a new note.
  const last = new Map();
  for (const note of notes) {
    const previous = last.get(note.pitch);
    if (previous) previous.duration = Math.min(previous.duration, Math.max(0.03, note.start - previous.start - 0.01));
    last.set(note.pitch, note);
  }
  const round = (value) => Number(value.toFixed(4));
  return {
    pan: 0,
    muted: false,
    soloed: false,
    keySignature: { fifths: -4, mode: "major" },
    ...settings,
    notes: notes.map((note) => ({ ...note, start: round(note.start), duration: round(note.duration) })),
    ...(automation[id] && { automation: automation[id] }),
  };
});

const locators = [
  [1, "Intro"], [17, "Drop 1: hook"], [33, "Vamp: bass leads"], [49, "Breakdown: chords alone, E major"],
  [57, "Breakdown: slow hook"], [65, "Build over A flat"], [73, "Drop 2: hook, new chords, brass"],
  [89, "Trades: bass and vibes"], [97, "E major at half time"], [105, "Last hook, high strings"], [121, "Outro"],
].map(([bar, label]) => ({ beat: beatOf(bar), label })); // prettier-ignore

const project = {
  title: "Half the Rain",
  comment: "Liquid drum and bass with neo-soul harmony in A flat major. Each cell of the hook leaps from a chord's third to its ninth, and the ninths fall in step with the bass. The breakdown moves to E major, reached and left through chords that both keys share.",
  tempo: TEMPO,
  timeSignature: { numerator: 4, denominator: 4 },
  masterGain: 0.85,
  locators,
  midiTracks,
};
writeFileSync(new URL("project.json", import.meta.url), JSON.stringify(project) + "\n");
console.log(midiTracks.map(({ name, notes }) => `${String(notes.length).padStart(5)}  ${name}`).join("\n"));
