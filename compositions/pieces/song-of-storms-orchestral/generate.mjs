import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------------------
// Pitch & timing helpers
// ---------------------------------------------------------------------------
const NOTE_MAP = {
  C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5,
  "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11,
};

function midi(name) {
  const m = /^([A-G][#b]?)(-?\d+)$/.exec(name);
  if (!m) throw new Error(`Invalid note name: ${name}`);
  return (Number(m[2]) + 1) * 12 + NOTE_MAP[m[1]];
}

// 1-based bar, 0-based beat within bar (3/4 -> beats 0, 1, 2)
const BEATS_PER_BAR = 3;
function b(bar, beatInBar = 0) {
  return (bar - 1) * BEATS_PER_BAR + beatInBar;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

// Deterministic slight velocity humanization so phrases breathe without randomness drift
function vel(base, offset = 0) {
  return clamp(base + offset, 1, 127);
}

// ---------------------------------------------------------------------------
// Track builder
// ---------------------------------------------------------------------------
function makeTrack(spec) {
  const notes = [];
  const ccMap = new Map(); // controller -> Map<beat, value>

  function addNote(pitchOrName, start, duration, velocity) {
    const pitch = typeof pitchOrName === "string" ? midi(pitchOrName) : pitchOrName;
    if (duration <= 0) return;
    notes.push({
      pitch: clamp(pitch, 0, 127),
      start: Number(start.toFixed(4)),
      duration: Number(duration.toFixed(4)),
      velocity: clamp(velocity, 1, 127),
    });
  }

  function addChord(pitches, start, duration, velocity, spread = 0) {
    pitches.forEach((p, idx) => {
      const s = start + idx * spread;
      const d = Math.max(0.05, duration - idx * spread);
      addNote(p, s, d, velocity);
    });
  }

  function setCC(controller, beat, value) {
    if (!ccMap.has(controller)) ccMap.set(controller, new Map());
    ccMap.get(controller).set(Number(beat.toFixed(4)), clamp(value, 0, 127));
  }

  function rampCC(controller, startBeat, endBeat, startVal, endVal, step = 0.5) {
    const steps = Math.max(1, Math.round((endBeat - startBeat) / step));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const beat = startBeat + (endBeat - startBeat) * t;
      const val = startVal + (endVal - startVal) * t;
      setCC(controller, beat, val);
    }
  }

  function build() {
    notes.sort((x, y) => x.start - y.start || x.pitch - y.pitch);
    const automation = [];
    for (const [controller, ptsMap] of ccMap.entries()) {
      const points = [...ptsMap.entries()]
        .sort((x, y) => x[0] - y[0])
        .map(([beat, value]) => ({ beat, value }));
      // Deduplicate consecutive identical values (keep first and last)
      const compact = [];
      for (let i = 0; i < points.length; i++) {
        if (i === 0 || i === points.length - 1 || points[i].value !== points[i - 1].value) {
          compact.push(points[i]);
        }
      }
      automation.push({ type: "controller", controller, points: compact });
    }
    const out = {
      name: spec.name,
      program: spec.program,
      gain: spec.gain,
      pan: spec.pan,
      reverbSend: spec.reverbSend,
      muted: false,
      soloed: false,
      keySignature: { fifths: -1, mode: "minor" },
      notes,
    };
    if (spec.bank !== undefined) out.bank = spec.bank;
    if (spec.eq) out.eq = spec.eq;
    if (automation.length > 0) out.automation = automation;
    return out;
  }

  return { addNote, addChord, setCC, rampCC, build };
}

// ---------------------------------------------------------------------------
// Create orchestral tracks
// ---------------------------------------------------------------------------
const flute = makeTrack({
  name: "Flute",
  program: 73,
  gain: 0.72,
  pan: -0.22,
  reverbSend: 0.24,
  eq: {
    bypass: false,
    bands: [
      { type: "high-pass", frequency: 240, gain: 1, q: 0.7, bypass: false },
    ],
  },
});

const oboe = makeTrack({
  name: "Oboe",
  program: 68,
  gain: 0.78,
  pan: 0.20,
  reverbSend: 0.22,
  eq: {
    bypass: false,
    bands: [
      { type: "high-pass", frequency: 200, gain: 1, q: 0.7, bypass: false },
    ],
  },
});

const bassoon = makeTrack({
  name: "Bassoon",
  program: 70,
  gain: 0.78,
  pan: 0.28,
  reverbSend: 0.18,
});

const trumpet = makeTrack({
  name: "Trumpet",
  program: 56,
  gain: 0.66,
  pan: 0.30,
  reverbSend: 0.24,
  eq: {
    bypass: false,
    bands: [
      { type: "high-pass", frequency: 220, gain: 1, q: 0.7, bypass: false },
      { type: "peaking", frequency: 3200, gain: 0.85, q: 1.2, bypass: false },
    ],
  },
});

const horns = makeTrack({
  name: "French Horns",
  program: 60,
  gain: 0.74,
  pan: -0.35,
  reverbSend: 0.24,
  eq: {
    bypass: false,
    bands: [
      { type: "high-pass", frequency: 110, gain: 1, q: 0.7, bypass: false },
    ],
  },
});

const trombone = makeTrack({
  name: "Trombone",
  program: 57,
  gain: 0.66,
  pan: 0.42,
  reverbSend: 0.20,
  eq: {
    bypass: false,
    bands: [
      { type: "high-pass", frequency: 80, gain: 1, q: 0.7, bypass: false },
    ],
  },
});

const choir = makeTrack({
  name: "Choir Aahs",
  program: 52,
  gain: 0.54,
  pan: 0.0,
  reverbSend: 0.30,
  eq: {
    bypass: false,
    bands: [
      { type: "high-pass", frequency: 180, gain: 1, q: 0.7, bypass: false },
      { type: "peaking", frequency: 600, gain: 0.82, q: 1.0, bypass: false },
    ],
  },
});

const celesta = makeTrack({
  name: "Celesta",
  program: 8,
  gain: 0.82,
  pan: -0.30,
  reverbSend: 0.24,
  eq: {
    bypass: false,
    bands: [
      { type: "high-pass", frequency: 220, gain: 1, q: 0.7, bypass: false },
    ],
  },
});

const harp = makeTrack({
  name: "Orchestral Harp",
  program: 46,
  gain: 0.74,
  pan: -0.45,
  reverbSend: 0.22,
});

const violin = makeTrack({
  name: "Violin",
  program: 40,
  gain: 0.80,
  pan: -0.40,
  reverbSend: 0.22,
  eq: {
    bypass: false,
    bands: [
      { type: "high-pass", frequency: 200, gain: 1, q: 0.7, bypass: false },
    ],
  },
});

const strings = makeTrack({
  name: "String Ensemble",
  program: 48,
  gain: 0.72,
  pan: -0.08,
  reverbSend: 0.24,
  eq: {
    bypass: false,
    bands: [
      { type: "high-pass", frequency: 120, gain: 1, q: 0.7, bypass: false },
      { type: "peaking", frequency: 450, gain: 0.86, q: 1.0, bypass: false },
    ],
  },
});

const tremolo = makeTrack({
  name: "Tremolo Strings",
  program: 44,
  gain: 0.56,
  pan: 0.35,
  reverbSend: 0.26,
  eq: {
    bypass: false,
    bands: [
      { type: "high-pass", frequency: 240, gain: 1, q: 0.7, bypass: false },
    ],
  },
});

const pizz = makeTrack({
  name: "Pizzicato Strings",
  program: 45,
  gain: 0.84,
  pan: 0.15,
  reverbSend: 0.14,
});

const cello = makeTrack({
  name: "Cello",
  program: 42,
  gain: 0.80,
  pan: 0.32,
  reverbSend: 0.20,
});

const contrabass = makeTrack({
  name: "Contrabass",
  program: 43,
  gain: 0.78,
  pan: 0.45,
  reverbSend: 0.08,
  eq: {
    bypass: false,
    bands: [
      { type: "low-pass", frequency: 900, gain: 1, q: 0.7, bypass: false },
    ],
  },
});

const timpani = makeTrack({
  name: "Timpani",
  program: 47,
  gain: 0.78,
  pan: -0.18,
  reverbSend: 0.16,
});

const perc = makeTrack({
  name: "Orchestra Percussion",
  bank: 128,
  program: 48,
  gain: 0.70,
  pan: 0.0,
  reverbSend: 0.18,
});

// Safe percussion notes for Orchestra Kit
const BD = 36;
const SD = 38;
const CRASH = 57;
const TAMB = 54;
const TRI = 81;

// ---------------------------------------------------------------------------
// Melody definitions (Koji Kondo's Song of Storms, 16 bars, in D minor)
// Each entry: [barOffset (0..15), beatInBar, duration, pitchName, velOffset]
// ---------------------------------------------------------------------------
const THEME_DM = [
  // Phrase 1 (bars 0..7)
  [0, 0.0, 0.45, "D4", -4], [0, 0.5, 0.45, "F4", 0], [0, 1.0, 1.9, "D5", 8],
  [1, 0.0, 0.45, "D4", -4], [1, 0.5, 0.45, "F4", 0], [1, 1.0, 1.9, "D5", 10],
  [2, 0.0, 1.4, "E5", 10], [2, 1.5, 0.45, "F5", 6], [2, 2.0, 0.45, "E5", 4], [2, 2.5, 0.45, "F5", 6],
  [3, 0.0, 0.45, "E5", 4], [3, 0.5, 0.45, "C5", 0], [3, 1.0, 1.9, "A4", -2],
  [4, 0.0, 0.9, "A4", 0], [4, 1.0, 0.9, "D4", -4], [4, 2.0, 0.45, "F4", 0], [4, 2.5, 0.45, "G4", 2],
  [5, 0.0, 2.85, "A4", 6],
  [6, 0.0, 0.9, "A4", 0], [6, 1.0, 0.9, "D4", -4], [6, 2.0, 0.45, "F4", 0], [6, 2.5, 0.45, "G4", 2],
  [7, 0.0, 2.85, "E4", 2],
  // Phrase 2 (bars 8..15)
  [8, 0.0, 0.45, "D4", -2], [8, 0.5, 0.45, "F4", 2], [8, 1.0, 1.9, "D5", 10],
  [9, 0.0, 0.45, "D4", -2], [9, 0.5, 0.45, "F4", 2], [9, 1.0, 1.9, "D5", 12],
  [10, 0.0, 1.4, "E5", 12], [10, 1.5, 0.45, "F5", 8], [10, 2.0, 0.45, "E5", 6], [10, 2.5, 0.45, "F5", 8],
  [11, 0.0, 0.45, "E5", 6], [11, 0.5, 0.45, "C5", 2], [11, 1.0, 1.9, "A4", 0],
  [12, 0.0, 0.9, "A4", 2], [12, 1.0, 0.9, "D4", -2], [12, 2.0, 0.45, "F4", 2], [12, 2.5, 0.45, "G4", 4],
  [13, 0.0, 2.85, "A4", 8],
  [14, 0.0, 0.9, "A4", 4], [14, 1.0, 1.95, "D4", 6],
  [15, 0.0, 2.7, "D4", 2],
];

// Helper to emit theme with transposition (semitones) and velocity scaling
function emitMelody(track, startBar, melody, { transpose = 0, baseVel = 92, legato = 1.0, startBarIdx = 0, endBarIdx = 16 } = {}) {
  for (const [barOff, beatOff, dur, noteName, vOff] of melody) {
    if (barOff < startBarIdx || barOff >= endBarIdx) continue;
    const p = midi(noteName) + transpose;
    track.addNote(p, b(startBar + barOff, beatOff), dur * legato, vel(baseVel, vOff));
  }
}

// ---------------------------------------------------------------------------
// Chord table helpers
// ---------------------------------------------------------------------------
const CHORDS = {
  Dm:    { bass: "D2",  low: ["D3", "A3"],          mid: ["D4", "F4", "A4"],          arp: ["D3", "A3", "D4", "F4", "A4", "D5"] },
  Em:    { bass: "E2",  low: ["E3", "B3"],          mid: ["E4", "G4", "B4"],          arp: ["E3", "B3", "E4", "G4", "B4", "E5"] },
  F:     { bass: "F2",  low: ["F3", "C4"],          mid: ["C4", "F4", "A4"],          arp: ["F3", "C4", "F4", "A4", "C5", "F5"] },
  "F/A": { bass: "A2",  low: ["A2", "F3"],          mid: ["C4", "F4", "A4"],          arp: ["A2", "F3", "C4", "F4", "A4", "C5"] },
  Bb:    { bass: "Bb1", low: ["Bb2", "F3"],         mid: ["D4", "F4", "Bb4"],         arp: ["Bb2", "F3", "Bb3", "D4", "F4", "Bb4"] },
  Bbmaj7:{ bass: "Bb1", low: ["Bb2", "F3"],         mid: ["D4", "F4", "A4"],          arp: ["Bb2", "F3", "A3", "D4", "F4", "A4"] },
  C:     { bass: "C2",  low: ["C3", "G3"],          mid: ["C4", "E4", "G4"],          arp: ["C3", "G3", "C4", "E4", "G4", "C5"] },
  C7:    { bass: "C2",  low: ["C3", "Bb3"],         mid: ["C4", "E4", "G4", "Bb4"],   arp: ["C3", "G3", "Bb3", "C4", "E4", "G4"] },
  "C7b9":{ bass: "C2",  low: ["C3", "Bb3"],         mid: ["Db4", "E4", "G4", "Bb4"],  arp: ["C3", "G3", "Bb3", "Db4", "E4", "G4"] },
  Am:    { bass: "A1",  low: ["A2", "E3"],          mid: ["C4", "E4", "A4"],          arp: ["A2", "E3", "A3", "C4", "E4", "A4"] },
  Am7:   { bass: "A1",  low: ["A2", "G3"],          mid: ["C4", "E4", "G4", "A4"],    arp: ["A2", "E3", "G3", "C4", "E4", "A4"] },
  Gm7:   { bass: "G1",  low: ["G2", "F3"],          mid: ["D4", "F4", "G4", "Bb4"],   arp: ["G2", "D3", "F3", "G3", "Bb3", "D4"] },
  "Gm/D":{ bass: "D2",  low: ["D3", "G3"],          mid: ["D4", "G4", "Bb4"],         arp: ["D3", "G3", "Bb3", "D4", "G4", "Bb4"] },
  Edim7: { bass: "E2",  low: ["E3", "Bb3"],         mid: ["Db4", "E4", "G4", "Bb4"],  arp: ["E3", "G3", "Bb3", "Db4", "E4", "G4"] },
  "Edim7/D":{ bass:"D2",low: ["D3", "Bb3"],         mid: ["Db4", "E4", "G4", "Bb4"],  arp: ["D3", "G3", "Bb3", "Db4", "E4", "G4"] },
  A7:    { bass: "A1",  low: ["A2", "G3"],          mid: ["C#4", "E4", "G4", "A4"],   arp: ["A2", "E3", "G3", "A3", "C#4", "E4"] },
  "A7/C#":{ bass:"C#2", low: ["C#3", "G3"],         mid: ["C#4", "E4", "G4", "A4"],   arp: ["C#3", "G3", "A3", "C#4", "E4", "G4"] },
  A7b9:  { bass: "A1",  low: ["A2", "G3"],          mid: ["C#4", "E4", "G4", "Bb4"],  arp: ["A2", "E3", "G3", "Bb3", "C#4", "E4"] },
  A7sus4:{ bass: "A1",  low: ["A2", "G3"],          mid: ["D4", "E4", "G4", "A4"],    arp: ["A2", "E3", "G3", "A3", "D4", "E4"] },
  // F minor chords for Section E (Storm Climax)
  Fm:    { bass: "F2",  low: ["F3", "C4"],          mid: ["F4", "Ab4", "C5"],         arp: ["F3", "C4", "F4", "Ab4", "C5", "F5"] },
  Db:    { bass: "Db2", low: ["Db3", "Ab3"],        mid: ["F4", "Ab4", "Db5"],        arp: ["Db3", "Ab3", "Db4", "F4", "Ab4", "Db5"] },
  Eb:    { bass: "Eb2", low: ["Eb3", "Bb3"],        mid: ["Eb4", "G4", "Bb4"],        arp: ["Eb3", "Bb3", "Eb4", "G4", "Bb4", "Eb5"] },
  Cm:    { bass: "C2",  low: ["C3", "G3"],          mid: ["Eb4", "G4", "C5"],         arp: ["C3", "G3", "C4", "Eb4", "G4", "C5"] },
  Ab:    { bass: "Ab1", low: ["Ab2", "Eb3"],        mid: ["Eb4", "Ab4", "C5"],        arp: ["Ab2", "Eb3", "Ab3", "C4", "Eb4", "Ab4"] },
  Bbm7:  { bass: "Bb1", low: ["Bb2", "Ab3"],        mid: ["F4", "Ab4", "Bb4", "Db5"], arp: ["Bb2", "F3", "Ab3", "Bb3", "Db4", "F4"] },
};

// Waltz accompaniment helper: pizzicato oom-pah-pah + harp arpeggios
function addWaltzPizz(bar, chordName, v = 76) {
  const c = CHORDS[chordName];
  pizz.addNote(midi(c.bass) + 12, b(bar, 0), 0.45, vel(v, 8));
  pizz.addChord(c.mid.slice(0, 3), b(bar, 1), 0.4, vel(v, -6));
  pizz.addChord(c.mid.slice(0, 3), b(bar, 2), 0.4, vel(v, -10));
}

function addHarpWaltz(bar, chordName, v = 70, pattern = "rising") {
  const arp = CHORDS[chordName].arp;
  if (pattern === "rising") {
    for (let i = 0; i < 6; i++) {
      harp.addNote(arp[i % arp.length], b(bar, i * 0.5), 0.75, vel(v, i === 0 ? 8 : -4 + i));
    }
  } else if (pattern === "swirl") {
    const idx = [0, 1, 2, 4, 3, 2];
    for (let i = 0; i < 6; i++) {
      harp.addNote(arp[idx[i]], b(bar, i * 0.5), 0.65, vel(v, i === 0 ? 10 : -2));
    }
  } else if (pattern === "storm") {
    // 6-note sweeping 8th-note arpeggio up an octave
    for (let i = 0; i < 6; i++) {
      const p = midi(arp[i % arp.length]) + (i >= 4 ? 12 : 0);
      harp.addNote(p, b(bar, i * 0.5), 0.8, vel(v, i === 0 ? 12 : 2));
    }
  }
}

function addTimpaniWaltz(bar, pitchName, v = 80, roll = false) {
  if (roll) {
    for (let i = 0; i < 6; i++) {
      timpani.addNote(pitchName, b(bar, i * 0.5), 0.45, vel(v, -12 + i * 4));
    }
  } else {
    timpani.addNote(pitchName, b(bar, 0), 0.9, vel(v, 6));
    timpani.addNote(pitchName, b(bar, 2.5), 0.45, vel(v, -14));
  }
}

// ---------------------------------------------------------------------------
// Initialize CC 11 (Expression) at beat 0 on all sustained/expressive tracks
// ---------------------------------------------------------------------------
const allExprTracks = [flute, oboe, bassoon, trumpet, horns, trombone, choir, violin, strings, tremolo, cello, contrabass];
for (const t of allExprTracks) {
  t.setCC(11, 0, 72);
}
// Tremolo starts very quiet for eerie wind shimmer
tremolo.setCC(11, 0, 26);
strings.setCC(11, 0, 52);
choir.setCC(11, 0, 45);
horns.setCC(11, 0, 60);
trombone.setCC(11, 0, 60);
trumpet.setCC(11, 0, 72);
bassoon.setCC(11, 0, 62);
cello.setCC(11, 0, 64);

// ===========================================================================
// SECTION A: Intro — The Eerie Windmill (Bars 1–8, Beats 0–24, p -> mp)
// Harmony: Dm | Em | F | Em (x2)
// ===========================================================================
const INTRO_CHORDS = ["Dm", "Em", "F", "Em", "Dm", "Em", "F", "Em"];

// Eerie high tremolo wind pedal (A5 + D6) swelling gently across intro
tremolo.addChord(["A5", "D6"], b(1, 0), 23.8, 56);
tremolo.rampCC(11, b(1, 0), b(5, 0), 26, 48, 1.0);
tremolo.rampCC(11, b(5, 0), b(9, 0), 48, 62, 1.0);

for (let i = 0; i < 8; i++) {
  const bar = 1 + i;
  const ch = INTRO_CHORDS[i];
  const c = CHORDS[ch];
  const baseV = 56 + i * 3;

  // Celesta eerie music-box waltz motif
  celesta.addNote(midi(c.mid[0]) + 12, b(bar, 0), 0.9, vel(baseV, 6));
  celesta.addNote(midi(c.mid[1]) + 12, b(bar, 1.0), 0.9, vel(baseV, -2));
  celesta.addNote(midi(c.mid[2]) + 12, b(bar, 2.0), 0.9, vel(baseV, 2));
  if (i >= 4) {
    // Upper octave sparkle on offbeat
    celesta.addNote(midi(c.mid[2]) + 24, b(bar, 2.5), 0.45, vel(baseV, -8));
  }

  // Harp gentle rising arpeggio
  addHarpWaltz(bar, ch, 52 + i * 2, "swirl");

  // Pizzicato quiet pulse entering from bar 1
  addWaltzPizz(bar, ch, 54 + i * 2);

  // Bassoon + Cello shadow entry at bar 5
  if (i >= 4) {
    bassoon.addNote(midi(c.bass) + 12, b(bar, 0), 2.8, vel(62 + (i - 4) * 4));
    cello.addNote(c.low[1], b(bar, 0), 1.9, vel(58 + (i - 4) * 4));
    cello.addNote(c.mid[0], b(bar, 2.0), 0.9, vel(56 + (i - 4) * 4));
    // Soft contrabass downbeat
    contrabass.addNote(c.bass, b(bar, 0), 2.7, vel(56 + (i - 4) * 4));
  }
}
bassoon.rampCC(11, b(5, 0), b(9, 0), 56, 78, 1.0);
cello.rampCC(11, b(5, 0), b(9, 0), 58, 82, 1.0);

// ===========================================================================
// SECTION B: Theme I — The Gathering Clouds (Bars 9–24, Beats 24–72, mp -> mf)
// ===========================================================================
const THEME1_CHORDS = [
  "Dm", "Bb", "C", "Am",
  "Dm", "F", "Gm7", "A7",
  "Dm", "Bb", "C", "Am",
  "Bb", "A7", "Dm", "Dm",
];

// Bars 9-16: Oboe solo lead
oboe.rampCC(11, b(9, 0), b(17, 0), 76, 94, 1.0);
emitMelody(oboe, 9, THEME_DM, { transpose: 0, baseVel: 88, legato: 1.0, startBarIdx: 0, endBarIdx: 8 });

// Bars 17-24: Flute (octave up) + Violin (unison/octave) lift the melody
flute.rampCC(11, b(17, 0), b(25, 0), 82, 98, 1.0);
violin.rampCC(11, b(17, 0), b(25, 0), 80, 96, 1.0);
emitMelody(flute, 9, THEME_DM, { transpose: 12, baseVel: 86, legato: 1.0, startBarIdx: 8, endBarIdx: 16 });
emitMelody(violin, 9, THEME_DM, { transpose: 0, baseVel: 88, legato: 1.02, startBarIdx: 8, endBarIdx: 16 });
// Oboe drops to subtle harmony/doubling on bars 17-20 then rests
emitMelody(oboe, 9, THEME_DM, { transpose: 0, baseVel: 70, legato: 1.0, startBarIdx: 8, endBarIdx: 12 });

// Expressive Cello counter-melody across Bars 9-24 (filling held melody notes!)
const CELLO_COUNTER_B = [
  [9, 0.0, 1.9, "D3", 74], [9, 2.0, 0.9, "F3", 72],
  [10, 0.0, 1.4, "Bb3", 78], [10, 1.5, 0.45, "A3", 74], [10, 2.0, 0.9, "F3", 72],
  [11, 0.0, 1.9, "G3", 76], [11, 2.0, 0.9, "E3", 72],
  [12, 0.0, 0.9, "E3", 72], [12, 1.0, 0.9, "C4", 80], [12, 2.0, 0.9, "B3", 76],
  [13, 0.0, 1.9, "A3", 78], [13, 2.0, 0.9, "F3", 74],
  [14, 0.0, 0.9, "F3", 74], [14, 1.0, 0.9, "C4", 82], [14, 2.0, 0.9, "Bb3", 78],
  [15, 0.0, 1.9, "G3", 78], [15, 2.0, 0.9, "Bb3", 80],
  [16, 0.0, 0.9, "A3", 82], [16, 1.0, 0.9, "G3", 78], [16, 2.0, 0.9, "C#3", 76],
  // Second half richer
  [17, 0.0, 1.9, "D3", 82], [17, 2.0, 0.9, "A3", 84],
  [18, 0.0, 1.4, "Bb3", 86], [18, 1.5, 0.45, "A3", 82], [18, 2.0, 0.9, "F3", 80],
  [19, 0.0, 1.9, "G3", 84], [19, 2.0, 0.9, "C4", 86],
  [20, 0.0, 0.9, "C4", 84], [20, 1.0, 0.9, "B3", 82], [20, 2.0, 0.9, "A3", 80],
  [21, 0.0, 1.9, "Bb3", 84], [21, 2.0, 0.9, "F3", 80],
  [22, 0.0, 0.9, "E3", 82], [22, 1.0, 0.9, "G3", 84], [22, 2.0, 0.9, "C#3", 82],
  [23, 0.0, 2.8, "D3", 84],
  [24, 0.0, 0.9, "D3", 82], [24, 1.0, 0.9, "F3", 86], [24, 2.0, 0.9, "A3", 90],
];
for (const [bar, beatOff, dur, noteName, v] of CELLO_COUNTER_B) {
  cello.addNote(noteName, b(bar, beatOff), dur, v);
}

// Accompaniment across Bars 9-24
strings.rampCC(11, b(9, 0), b(17, 0), 56, 78, 1.0);
strings.rampCC(11, b(17, 0), b(25, 0), 78, 94, 1.0);
horns.rampCC(11, b(17, 0), b(25, 0), 66, 88, 1.0);
tremolo.rampCC(11, b(9, 0), b(17, 0), 42, 54, 1.0);
tremolo.rampCC(11, b(17, 0), b(25, 0), 54, 74, 1.0);

for (let i = 0; i < 16; i++) {
  const bar = 9 + i;
  const ch = THEME1_CHORDS[i];
  const c = CHORDS[ch];
  const isSecondHalf = i >= 8;

  addWaltzPizz(bar, ch, isSecondHalf ? 82 : 72);
  addHarpWaltz(bar, ch, isSecondHalf ? 76 : 66, isSecondHalf ? "rising" : "swirl");
  contrabass.addNote(c.bass, b(bar, 0), 2.7, isSecondHalf ? 82 : 70);
  bassoon.addNote(c.low[0], b(bar, 0), 1.9, isSecondHalf ? 76 : 66);
  bassoon.addNote(c.low[1], b(bar, 2.0), 0.9, isSecondHalf ? 74 : 64);

  // Sustained string ensemble chord bed
  strings.addChord(c.mid.slice(0, 3), b(bar, 0), 2.9, isSecondHalf ? 78 : 66);

  // Subtle tremolo upper fifth/octave
  tremolo.addNote(midi(c.mid[2]) + 12, b(bar, 0), 2.9, isSecondHalf ? 66 : 52);

  // French horns enter warmly at bar 17 as second chordal layer
  if (isSecondHalf) {
    horns.addChord([c.low[1], c.mid[0]], b(bar, 0), 2.8, 76);
    // Quiet timpani heartbeat
    const timpNote = ch.startsWith("A") ? "A2" : ch.startsWith("Bb") ? "Bb2" : ch.startsWith("C") ? "C3" : ch.startsWith("G") ? "G2" : "D3";
    addTimpaniWaltz(bar, timpNote, 68 + (i - 8) * 2, i === 15);
    // Triangle sparkle on phrase downbeats
    if (i === 8 || i === 12) {
      perc.addNote(TRI, b(bar, 0), 1.5, 62);
    }
  }
}

// ===========================================================================
// SECTION C: Bridge — Rising Wind (Bars 25–32, Beats 72–96, mf -> ff)
// Driving storm ostinato, horn motif quotes, hemiola climax buildup
// ===========================================================================
const BRIDGE_CHORDS = ["Dm", "Gm/D", "Edim7/D", "A7/C#", "Dm", "Bb", "Gm7", "A7b9"];

strings.rampCC(11, b(25, 0), b(33, 0), 88, 118, 0.5);
tremolo.rampCC(11, b(25, 0), b(33, 0), 74, 114, 0.5);
horns.rampCC(11, b(25, 0), b(33, 0), 84, 116, 0.5);
trombone.rampCC(11, b(25, 0), b(33, 0), 74, 112, 0.5);
flute.rampCC(11, b(25, 0), b(33, 0), 86, 112, 0.5);
cello.rampCC(11, b(25, 0), b(33, 0), 86, 112, 0.5);

for (let i = 0; i < 8; i++) {
  const bar = 25 + i;
  const ch = BRIDGE_CHORDS[i];
  const c = CHORDS[ch];
  const v = 86 + i * 4;

  // Driving 8th-note string ostinato (churning storm figure)
  const ostPitches = [c.mid[0], c.mid[1], c.mid[2], c.mid[1], c.mid[2], c.mid[0]];
  for (let k = 0; k < 6; k++) {
    strings.addNote(ostPitches[k], b(bar, k * 0.5), 0.42, vel(v, k === 0 ? 10 : -4));
    // Violin doubles top of ostinato from bar 29
    if (i >= 4) {
      violin.addNote(midi(ostPitches[k]) + 12, b(bar, k * 0.5), 0.42, vel(v, k === 0 ? 10 : -2));
    }
  }

  // Swirling woodwind 8ths (Flute) climbing in intensity, kept in comfortable >= E4 register
  for (let k = 0; k < 6; k++) {
    let fp = midi(c.arp[k % c.arp.length]) + 12;
    while (fp < 64) fp += 12;
    flute.addNote(fp, b(bar, k * 0.5), 0.44, vel(v - 6, k * 2));
  }

  // Tremolo high tension chords
  tremolo.addChord(c.mid.map((n) => midi(n) + 12), b(bar, 0), 2.9, vel(v - 8));

  // Harp storm sweep
  addHarpWaltz(bar, ch, v - 4, "storm");

  // Heavy low foundation: Contrabass + Cello + Bassoon + Trombone
  contrabass.addNote(c.bass, b(bar, 0), 2.8, vel(v + 4));
  cello.addNote(c.low[0], b(bar, 0), 1.4, vel(v));
  cello.addNote(c.low[1], b(bar, 1.5), 1.4, vel(v + 2));
  bassoon.addNote(c.low[0], b(bar, 0), 2.8, vel(v - 4));
  const tbBass = midi(c.bass) < 40 ? midi(c.bass) + 12 : midi(c.bass);
  trombone.addChord([tbBass, c.low[1]], b(bar, 0), 2.8, vel(v - 4));

  // Timpani thunder
  const timpNote = i < 3 ? "D2" : i === 3 ? "C#3" : i === 4 ? "D2" : i === 5 ? "Bb2" : i === 6 ? "G2" : "A2";
  addTimpaniWaltz(bar, timpNote, v, i >= 6);

  // Percussion: bass drum & snare drive
  perc.addNote(BD, b(bar, 0), 0.5, vel(v));
  if (i >= 4) {
    perc.addNote(SD, b(bar, 1.0), 0.3, vel(v - 14));
    perc.addNote(SD, b(bar, 2.0), 0.3, vel(v - 10));
    perc.addNote(TAMB, b(bar, 1.0), 0.3, vel(v - 20));
    perc.addNote(TAMB, b(bar, 2.0), 0.3, vel(v - 18));
  }
  if (i === 7) {
    // Crescendo snare roll into Theme II
    for (let k = 0; k < 6; k++) {
      perc.addNote(SD, b(bar, k * 0.5), 0.25, vel(76 + k * 8));
    }
  }
}

// Heroic French Horn motif quoting Song of Storms in Bridge (bars 25-32)
horns.addNote("D4", b(25, 0), 0.45, 92);
horns.addNote("F4", b(25, 0.5), 0.45, 96);
horns.addNote("D5", b(25, 1.0), 1.9, 102);
horns.addNote("Bb4", b(26, 0), 2.8, 98);
horns.addNote("A4", b(27, 0), 1.9, 98);
horns.addNote("G4", b(27, 2.0), 0.9, 96);
horns.addNote("A4", b(28, 0), 2.8, 104);
// Hemiola punches across bars 29-32 (2-beat groupings inside 3/4!)
horns.addChord(["D4", "A4"], b(29, 0), 1.8, 106);
horns.addChord(["F4", "D5"], b(29, 2.0), 1.8, 108);
horns.addChord(["D4", "Bb4"], b(30, 1.0), 1.8, 110);
horns.addChord(["G4", "D5"], b(31, 0), 1.8, 112);
horns.addChord(["E4", "C#5"], b(31, 2.0), 1.8, 116);
horns.addChord(["G4", "E5"], b(32, 1.0), 1.9, 120);

// Trumpet enters on bars 31-32 fanfare launch
trumpet.rampCC(11, b(31, 0), b(33, 0), 86, 116, 0.5);
trumpet.addNote("G4", b(31, 0), 1.4, 102);
trumpet.addNote("Bb4", b(31, 1.5), 1.4, 108);
trumpet.addNote("A4", b(32, 0), 1.4, 112);
trumpet.addNote("C#5", b(32, 1.5), 1.4, 118);

// ===========================================================================
// SECTION D: Theme II — The Storm Breaks (Bars 33–48, Beats 96–144, f -> ff)
// Full orchestral D minor statement, modulating via C7b9 (bar 48) -> F minor
// ===========================================================================
const THEME2_CHORDS = [
  "Dm", "Bbmaj7", "C", "Am7",
  "Gm7", "F/A", "Bb", "A7",
  "Dm", "Bb", "C", "Am",
  "Dm", "Bb", "Gm7", "C7b9",
];

// Crash cymbal on Bar 33 downbeat!
perc.addNote(CRASH, b(33, 0), 2.5, 112);
perc.addNote(CRASH, b(41, 0), 2.5, 114);

// Dynamic shaping for Theme II
flute.rampCC(11, b(33, 0), b(49, 0), 106, 118, 1.0);
violin.rampCC(11, b(33, 0), b(49, 0), 108, 120, 1.0);
trumpet.rampCC(11, b(33, 0), b(49, 0), 102, 116, 1.0);
strings.rampCC(11, b(33, 0), b(49, 0), 106, 118, 1.0);
horns.rampCC(11, b(33, 0), b(49, 0), 104, 118, 1.0);
trombone.rampCC(11, b(33, 0), b(49, 0), 100, 116, 1.0);
tremolo.rampCC(11, b(33, 0), b(49, 0), 96, 114, 1.0);
cello.rampCC(11, b(33, 0), b(49, 0), 104, 116, 1.0);

// Lead melody: Violin (8va) + Flute (8va) + String Ensemble (unison) + Trumpet (crisp attack & brass fire)
emitMelody(violin, 33, THEME_DM, { transpose: 12, baseVel: 106, legato: 1.02, startBarIdx: 0, endBarIdx: 15 });
emitMelody(flute, 33, THEME_DM, { transpose: 12, baseVel: 102, legato: 1.0, startBarIdx: 0, endBarIdx: 15 });
emitMelody(strings, 33, THEME_DM, { transpose: 12, baseVel: 96, legato: 1.02, startBarIdx: 0, endBarIdx: 15 });
emitMelody(trumpet, 33, THEME_DM, { transpose: 0, baseVel: 100, legato: 0.96, startBarIdx: 0, endBarIdx: 15 });

// Bar 48 pivot melody (C7b9 -> F minor): dramatic rising pickup to F5!
violin.addNote("E5", b(48, 0), 1.4, 112);
violin.addNote("G5", b(48, 1.5), 0.7, 116);
violin.addNote("E5", b(48, 2.25), 0.7, 118);
flute.addNote("E5", b(48, 0), 1.4, 108);
flute.addNote("G5", b(48, 1.5), 1.4, 116);
trumpet.addNote("E4", b(48, 0), 1.4, 108);
trumpet.addNote("G4", b(48, 1.5), 1.4, 116);

// Soaring French Horn counter-melody in Theme II
const HORN_COUNTER_D = [
  [33, 1.0, 1.9, "A4", 102],
  [34, 0.0, 0.9, "A4", 100], [34, 1.0, 1.9, "Bb4", 106],
  [35, 0.0, 1.9, "G4", 104], [35, 2.0, 0.9, "A4", 102],
  [36, 0.0, 0.9, "G4", 100], [36, 1.0, 1.9, "E4", 98],
  [37, 0.0, 1.9, "G4", 102], [37, 2.0, 0.9, "A4", 104],
  [38, 0.0, 1.9, "C5", 108], [38, 2.0, 0.9, "A4", 104],
  [39, 0.0, 1.9, "Bb4", 108], [39, 2.0, 0.9, "G4", 104],
  [40, 0.0, 1.9, "A4", 110], [40, 2.0, 0.9, "G4", 106],
  // Second half
  [41, 1.0, 1.9, "A4", 108],
  [42, 0.0, 0.9, "A4", 106], [42, 1.0, 1.9, "Bb4", 110],
  [43, 0.0, 1.9, "C5", 112], [43, 2.0, 0.9, "G4", 106],
  [44, 0.0, 1.9, "E4", 104], [44, 2.0, 0.9, "A4", 108],
  [45, 0.0, 1.9, "F4", 106], [45, 2.0, 0.9, "A4", 108],
  [46, 0.0, 1.9, "Bb4", 110], [46, 2.0, 0.9, "F4", 106],
  [47, 0.0, 1.9, "G4", 112], [47, 2.0, 0.9, "Bb4", 114],
  [48, 0.0, 1.4, "C5", 116], [48, 1.5, 1.4, "Db5", 120],
];
for (const [bar, beatOff, dur, noteName, v] of HORN_COUNTER_D) {
  horns.addNote(noteName, b(bar, beatOff), dur, v);
}

// Accompaniment across Bars 33-48
for (let i = 0; i < 16; i++) {
  const bar = 33 + i;
  const ch = THEME2_CHORDS[i];
  const c = CHORDS[ch];
  const v = 98 + Math.floor(i / 4) * 3;

  // String ensemble lush mid chords + rhythmic re-articulation on beat 2
  strings.addChord(c.mid.slice(0, 3), b(bar, 0), 1.9, vel(v));
  strings.addChord(c.mid.slice(0, 3), b(bar, 2.0), 0.95, vel(v - 6));

  // Tremolo churning storm upper harmonics
  tremolo.addChord([c.mid[1], c.mid[2]], b(bar, 0), 2.9, vel(v - 8));

  // Pizzicato + Harp driving 3/4 waltz pulse
  addWaltzPizz(bar, ch, v - 2);
  addHarpWaltz(bar, ch, v - 4, "storm");

  // Low strings & brass foundation
  contrabass.addNote(c.bass, b(bar, 0), 2.7, vel(v + 6));
  cello.addNote(c.low[0], b(bar, 0), 0.95, vel(v + 2));
  cello.addNote(c.low[1], b(bar, 1.0), 0.95, vel(v - 2));
  cello.addNote(c.mid[0], b(bar, 2.0), 0.95, vel(v));
  bassoon.addNote(c.low[0], b(bar, 0), 2.8, vel(v - 4));
  const tbBassD = midi(c.bass) < 40 ? midi(c.bass) + 12 : midi(c.bass);
  trombone.addChord([tbBassD, c.low[1]], b(bar, 0), 1.9, vel(v - 4));
  trombone.addChord([c.low[0], c.low[1]], b(bar, 2.0), 0.9, vel(v - 8));

  // Timpani & Percussion
  const timpPitch = c.bass.replace("1", "2");
  addTimpaniWaltz(bar, timpPitch, v, i === 7 || i === 15);
  perc.addNote(BD, b(bar, 0), 0.5, vel(v + 4));
  perc.addNote(SD, b(bar, 1.0), 0.3, vel(v - 14));
  perc.addNote(SD, b(bar, 2.0), 0.3, vel(v - 10));
  if (i === 15) {
    // Huge pivot roll into F minor climax
    for (let k = 0; k < 6; k++) {
      perc.addNote(SD, b(bar, k * 0.5), 0.25, vel(88 + k * 6));
    }
  }
}

// ===========================================================================
// SECTION E: Storm Climax — The Tempest in F Minor (Bars 49–64, Beats 144–192, ff -> fff)
// Transposed up +3 semitones (F minor!), Choir enters, full brass & percussion!
// ===========================================================================
const CLIMAX_CHORDS = [
  "Fm", "Db", "Eb", "Cm",
  "Fm", "Ab", "Bbm7", "C7",
  "Fm", "Db", "Eb", "Cm",
  "Db", "Bbm7", "Edim7", "A7b9",
];

// Crash cymbals at climax peaks
perc.addNote(CRASH, b(49, 0), 2.8, 122);
perc.addNote(CRASH, b(57, 0), 2.8, 124);
perc.addNote(CRASH, b(63, 0), 2.8, 120);

// Max dynamic swells
flute.rampCC(11, b(49, 0), b(65, 0), 118, 125, 1.0);
violin.rampCC(11, b(49, 0), b(65, 0), 120, 127, 1.0);
trumpet.rampCC(11, b(49, 0), b(65, 0), 116, 125, 1.0);
strings.rampCC(11, b(49, 0), b(65, 0), 116, 124, 1.0);
horns.rampCC(11, b(49, 0), b(65, 0), 116, 126, 1.0);
trombone.rampCC(11, b(49, 0), b(65, 0), 114, 124, 1.0);
tremolo.rampCC(11, b(49, 0), b(65, 0), 112, 122, 1.0);
choir.rampCC(11, b(49, 0), b(57, 0), 86, 114, 0.5);
choir.rampCC(11, b(57, 0), b(65, 0), 114, 122, 0.5);
cello.rampCC(11, b(49, 0), b(65, 0), 114, 124, 1.0);

// Lead melody in F minor (+3 semitones) for bars 49-62 (barIdx 0..13)
// Violin & Trumpet & Oboe in heroic F4–Ab5 register; Flute & String Ensemble soar an octave above (capped cleanly)
emitMelody(violin, 49, THEME_DM, { transpose: 3, baseVel: 114, legato: 1.02, startBarIdx: 0, endBarIdx: 14 });
emitMelody(strings, 49, THEME_DM, { transpose: 15, baseVel: 106, legato: 1.02, startBarIdx: 0, endBarIdx: 14 });
emitMelody(flute, 49, THEME_DM, { transpose: 15, baseVel: 106, legato: 1.0, startBarIdx: 0, endBarIdx: 14 });
emitMelody(trumpet, 49, THEME_DM, { transpose: 3, baseVel: 110, legato: 0.96, startBarIdx: 0, endBarIdx: 14 });
emitMelody(oboe, 49, THEME_DM, { transpose: 3, baseVel: 100, legato: 1.0, startBarIdx: 0, endBarIdx: 14 });

// Bars 63-64: Dramatic cliffhanger return pivot (Edim7 -> A7b9 -> Dm!)
violin.addNote("Bb5", b(63, 0), 1.4, 118);
violin.addNote("Db6", b(63, 1.5), 1.4, 122);
violin.addNote("E6", b(64, 0), 2.8, 125);

flute.addNote("Bb5", b(63, 0), 1.4, 114);
flute.addNote("Db6", b(63, 1.5), 1.4, 118);
flute.addNote("E6", b(64, 0), 2.8, 122);

strings.addNote("Bb5", b(63, 0), 1.4, 112);
strings.addNote("Db6", b(63, 1.5), 1.4, 116);
strings.addNote("E6", b(64, 0), 2.8, 120);

trumpet.addNote("Bb4", b(63, 0), 1.4, 114);
trumpet.addNote("Db5", b(63, 1.5), 1.4, 118);
trumpet.addNote("E5", b(64, 0), 2.8, 124);

// Celesta high bell accents on storm downbeats
for (const bar of [49, 53, 57, 61, 63, 64]) {
  const c = CHORDS[CLIMAX_CHORDS[bar - 49]];
  celesta.addChord(c.mid.map((n) => midi(n) + 12), b(bar, 0), 1.5, 96);
}

// Accompaniment + Choir + Brass across Bars 49-64
for (let i = 0; i < 16; i++) {
  const bar = 49 + i;
  const ch = CLIMAX_CHORDS[i];
  const c = CHORDS[ch];
  const v = 110 + (i >= 8 ? 6 : 0);

  // Choir Aahs epic sustained storm chords
  choir.addChord(c.mid.slice(0, 3), b(bar, 0), 2.95, vel(v - 6));

  // String ensemble driving 8th-note inner storm pulse
  for (let k = 0; k < 6; k++) {
    const p = c.mid[k % c.mid.length];
    strings.addNote(p, b(bar, k * 0.5), 0.44, vel(v - 4, k === 0 ? 10 : -4));
  }

  // Tremolo high storm wall
  tremolo.addChord(c.mid.map((n) => midi(n) + 12), b(bar, 0), 2.95, vel(v - 6));

  // French horns heroic octave/fifth punches + counter-line
  horns.addChord([c.low[1], c.mid[0]], b(bar, 0), 1.4, vel(v));
  horns.addChord([c.mid[0], c.mid[2]], b(bar, 1.5), 1.4, vel(v + 2));

  // Trombone & Low Strings heavy thunder
  const tbBassE = midi(c.bass) < 40 ? midi(c.bass) + 12 : midi(c.bass);
  trombone.addChord([tbBassE, c.low[1]], b(bar, 0), 2.8, vel(v));
  contrabass.addNote(c.bass, b(bar, 0), 2.8, vel(v + 6));
  cello.addNote(c.low[0], b(bar, 0), 0.95, vel(v + 2));
  cello.addNote(c.low[1], b(bar, 1.0), 0.95, vel(v));
  cello.addNote(c.mid[0], b(bar, 2.0), 0.95, vel(v + 2));
  bassoon.addNote(c.low[0], b(bar, 0), 2.8, vel(v - 4));

  // Harp & Pizzicato storm drive
  addHarpWaltz(bar, ch, v - 4, "storm");
  addWaltzPizz(bar, ch, v - 4);

  // Timpani & Percussion
  const timpPitch = c.bass.replace("1", "2");
  addTimpaniWaltz(bar, timpPitch, v + 4, i === 7 || i >= 14);
  perc.addNote(BD, b(bar, 0), 0.5, vel(v + 6));
  perc.addNote(SD, b(bar, 1.0), 0.3, vel(v - 8));
  perc.addNote(SD, b(bar, 2.0), 0.3, vel(v - 4));
  perc.addNote(TAMB, b(bar, 1.0), 0.3, vel(v - 16));
  perc.addNote(TAMB, b(bar, 2.0), 0.3, vel(v - 14));
  if (i === 15) {
    for (let k = 0; k < 6; k++) {
      perc.addNote(SD, b(bar, k * 0.5), 0.25, vel(96 + k * 5));
    }
  }
}

// ===========================================================================
// SECTION F: Aftermath & Resolution — D Minor Reprise (Bars 65–80, Beats 192–240, ff -> p)
// Massive release at Bar 65, then gradually peeling away layers as storm passes
// ===========================================================================
const REPRISE_CHORDS = [
  "Dm", "Bb", "C", "Am",
  "Dm", "F", "Gm7", "A7",
  "Dm", "Bb", "C", "Am",
  "Bb", "A7", "Dm", "Dm",
];

perc.addNote(CRASH, b(65, 0), 2.8, 120);

// Smooth architectural decrescendo across 16 bars!
violin.rampCC(11, b(65, 0), b(73, 0), 120, 88, 1.0);
violin.rampCC(11, b(73, 0), b(81, 0), 88, 56, 1.0);
flute.rampCC(11, b(65, 0), b(73, 0), 116, 86, 1.0);
flute.rampCC(11, b(73, 0), b(81, 0), 86, 60, 1.0);
trumpet.rampCC(11, b(65, 0), b(69, 0), 116, 84, 0.5);
horns.rampCC(11, b(65, 0), b(73, 0), 114, 72, 1.0);
trombone.rampCC(11, b(65, 0), b(69, 0), 112, 74, 0.5);
choir.rampCC(11, b(65, 0), b(73, 0), 114, 48, 0.5);
strings.rampCC(11, b(65, 0), b(81, 0), 114, 54, 1.0);
tremolo.rampCC(11, b(65, 0), b(81, 0), 108, 42, 1.0);
cello.rampCC(11, b(65, 0), b(81, 0), 110, 62, 1.0);
oboe.rampCC(11, b(73, 0), b(81, 0), 82, 62, 1.0);

// Melody handoff:
// Bars 65-68: Full Tutti (Violin + Flute + Trumpet)
emitMelody(violin, 65, THEME_DM, { transpose: 12, baseVel: 112, legato: 1.02, startBarIdx: 0, endBarIdx: 8 });
emitMelody(flute, 65, THEME_DM, { transpose: 12, baseVel: 106, legato: 1.0, startBarIdx: 0, endBarIdx: 8 });
emitMelody(trumpet, 65, THEME_DM, { transpose: 0, baseVel: 102, legato: 0.96, startBarIdx: 0, endBarIdx: 4 });
// Bars 73-80: Intimate Oboe + soft Flute unison return
emitMelody(oboe, 65, THEME_DM, { transpose: 0, baseVel: 82, legato: 1.0, startBarIdx: 8, endBarIdx: 16 });
emitMelody(flute, 65, THEME_DM, { transpose: 12, baseVel: 66, legato: 1.0, startBarIdx: 8, endBarIdx: 16 });

for (let i = 0; i < 16; i++) {
  const bar = 65 + i;
  const ch = REPRISE_CHORDS[i];
  const c = CHORDS[ch];
  const v = Math.round(108 - i * 3.2);

  // Sustained strings throughout, thinning in velocity
  strings.addChord(c.mid.slice(0, 3), b(bar, 0), 2.9, vel(v - 6));
  tremolo.addNote(midi(c.mid[2]) + 12, b(bar, 0), 2.9, vel(v - 14));

  // Choir & Horns fade out after bar 72
  if (i < 8) {
    choir.addChord(c.mid.slice(0, 3), b(bar, 0), 2.9, vel(v - 10));
    horns.addChord([c.low[1], c.mid[0]], b(bar, 0), 2.8, vel(v - 4));
  }
  // Trombone & Percussion pull out after bar 68
  if (i < 4) {
    const tbBassF = midi(c.bass) < 40 ? midi(c.bass) + 12 : midi(c.bass);
    trombone.addChord([tbBassF, c.low[1]], b(bar, 0), 2.8, vel(v - 6));
    perc.addNote(BD, b(bar, 0), 0.5, vel(v));
    perc.addNote(SD, b(bar, 1.0), 0.3, vel(v - 18));
    perc.addNote(SD, b(bar, 2.0), 0.3, vel(v - 14));
  }
  // Timpani gently subsides through bar 72
  if (i < 8) {
    const timpPitch = c.bass.replace("1", "2");
    addTimpaniWaltz(bar, timpPitch, vel(v - 6), false);
  }

  // Harp & Pizzicato soften back to waltz feel
  addHarpWaltz(bar, ch, vel(v - 8), i < 8 ? "rising" : "swirl");
  addWaltzPizz(bar, ch, vel(v - 6));

  // Low strings & bassoon warm resolution
  contrabass.addNote(c.bass, b(bar, 0), 2.7, vel(v - 4));
  cello.addNote(c.low[0], b(bar, 0), 1.9, vel(v - 4));
  cello.addNote(c.low[1], b(bar, 2.0), 0.9, vel(v - 8));
  bassoon.addNote(c.low[0], b(bar, 0), 2.8, vel(v - 10));
}

// ===========================================================================
// SECTION G: Coda — The Windmill Turns Alone (Bars 81–88, Beats 240–264, p -> pp)
// Mirrors Intro: Dm | Em | F | Em | Dm | Em | Dm | (decay tail)
// ===========================================================================
const CODA_CHORDS = ["Dm", "Em", "F", "Em", "Dm", "Em", "Dm"];

// High tremolo wind dies back down to match Beat 0 (CC 11 = 26)
tremolo.addChord(["A5", "D6"], b(81, 0), 20.5, 48);
tremolo.rampCC(11, b(81, 0), b(88, 0), 42, 26, 1.0);

for (let i = 0; i < 7; i++) {
  const bar = 81 + i;
  const ch = CODA_CHORDS[i];
  const c = CHORDS[ch];
  const baseV = 66 - i * 5;

  if (i < 6) {
    celesta.addNote(midi(c.mid[0]) + 12, b(bar, 0), 0.9, vel(baseV, 4));
    celesta.addNote(midi(c.mid[1]) + 12, b(bar, 1.0), 0.9, vel(baseV, -2));
    celesta.addNote(midi(c.mid[2]) + 12, b(bar, 2.0), 0.9, vel(baseV, 0));
    addHarpWaltz(bar, ch, baseV - 4, "swirl");
    addWaltzPizz(bar, ch, baseV - 2);
    if (i < 4) {
      contrabass.addNote(c.bass, b(bar, 0), 2.6, vel(baseV - 6));
      cello.addNote(c.low[1], b(bar, 0), 2.6, vel(baseV - 6));
    }
  } else {
    // Bar 87: final quiet Dm resolution (Bar 88 left as clean decay tail!)
    celesta.addChord(["D5", "F5", "A5", "D6"], b(87, 0), 2.6, 52, 0.08);
    harp.addChord(["D3", "A3", "D4", "F4", "A4"], b(87, 0), 2.6, 48, 0.06);
    pizz.addNote("D3", b(87, 0), 0.8, 50);
    contrabass.addNote("D2", b(87, 0), 2.5, 48);
    strings.addChord(["D4", "F4", "A4"], b(87, 0), 2.5, 46);
  }
}

// Match loop-out CC 11 values at Beat 264 to Beat 0 so looping is seamless
for (const t of allExprTracks) {
  const startVal = t === tremolo ? 26
    : t === strings ? 52
    : t === choir ? 45
    : t === horns ? 60
    : t === trombone ? 60
    : t === bassoon ? 62
    : t === cello ? 64
    : 72;
  t.setCC(11, b(89, 0), startVal);
}

// ---------------------------------------------------------------------------
// Assemble SharedProject
// ---------------------------------------------------------------------------
const TOTAL_BARS = 88;
const TOTAL_BEATS = TOTAL_BARS * BEATS_PER_BAR; // 264

const project = {
  title: "Song of Storms (Orchestral)",
  comment: [
    "Dramatic orchestral arrangement of Koji Kondo's *Song of Storms* (Ocarina of Time), 3/4 waltz at 168 BPM.",
    "",
    "### Form (88 bars)",
    "- **Intro (1–8):** Eerie D Dorian windmill vamp (`Dm–Em–F–Em`) on celesta, harp, pizzicato, and distant tremolo wind.",
    "- **Theme I (9–24):** Oboe states the theme with cello counter-melody; flute, violin, horns, and timpani join on the repeat.",
    "- **Bridge (25–32):** Driving 8th-note storm ostinato, horn motif quotes, hemiola punches, and snare/timpani buildup.",
    "- **Theme II (33–48):** Full orchestral D minor statement with trumpet attack doubling, soaring horn counter-line, and `C7b9` pivot.",
    "- **Storm Climax (49–64):** Modulated up a minor 3rd to F minor with choir, full brass, percussion, and `Edim7 -> A7b9` return.",
    "- **Reprise (65–80):** Cathartic crash back into D minor, peeling layers down to oboe, flute, harp, and soft strings.",
    "- **Coda (81–88):** Return of the lone windmill motif with a 1-bar decay tail for clean looping.",
  ].join("\n"),
  tempo: 168,
  timeSignature: { numerator: 3, denominator: 4 },
  masterGain: 0.9,
  loop: {
    enabled: true,
    range: { startBeat: 0, endBeat: TOTAL_BEATS },
  },
  locators: [
    { beat: b(1), label: "Intro (Windmill)" },
    { beat: b(9), label: "Theme I (Gathering Clouds)" },
    { beat: b(25), label: "Bridge (Rising Wind)" },
    { beat: b(33), label: "Theme II (Storm Breaks)" },
    { beat: b(49), label: "Climax (F Minor Tempest)" },
    { beat: b(65), label: "Reprise (Aftermath)" },
    { beat: b(81), label: "Coda (Windmill Alone)" },
  ],
  midiTracks: [
    flute, oboe, bassoon,
    trumpet, horns, trombone,
    choir, celesta, harp,
    violin, strings, tremolo, pizz, cello, contrabass,
    timpani, perc,
  ].map((t) => t.build()),
};

const outPath = join(__dirname, "project.json");
writeFileSync(outPath, JSON.stringify(project, null, 2) + "\n");

// ---------------------------------------------------------------------------
// Summary & sanity checks
// ---------------------------------------------------------------------------
let totalNotes = 0;
let totalCC = 0;
for (const tr of project.midiTracks) {
  totalNotes += tr.notes.length;
  const ccPts = (tr.automation ?? []).reduce((acc, a) => acc + a.points.length, 0);
  totalCC += ccPts;
  const pitches = tr.notes.map((n) => n.pitch);
  const minP = pitches.length ? Math.min(...pitches) : 0;
  const maxP = pitches.length ? Math.max(...pitches) : 0;
  const maxEnd = tr.notes.reduce((m, n) => Math.max(m, n.start + n.duration), 0);
  if (maxEnd > TOTAL_BEATS) {
    throw new Error(`Track "${tr.name}" exceeds total beats (${maxEnd} > ${TOTAL_BEATS})`);
  }
  console.log(
    `${tr.name.padEnd(22)} prog=${String(tr.program).padStart(3)} bank=${String(tr.bank ?? 0).padStart(3)} notes=${String(tr.notes.length).padStart(4)} cc=${String(ccPts).padStart(3)} range=${minP}-${maxP}`
  );
}
console.log(`\nWrote ${outPath}`);
console.log(`Tracks: ${project.midiTracks.length}, Notes: ${totalNotes}, CC points: ${totalCC}, Bars: ${TOTAL_BARS} (${TOTAL_BEATS} beats, ${(TOTAL_BEATS / project.tempo * 60).toFixed(1)}s)`);
