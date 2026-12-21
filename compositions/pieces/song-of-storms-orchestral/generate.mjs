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
const TOTAL_BARS = 104;
const TOTAL_BEATS = TOTAL_BARS * BEATS_PER_BAR; // 312
function b(bar, beatInBar = 0) {
  return (bar - 1) * BEATS_PER_BAR + beatInBar;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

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
// Orchestral tracks (18 tracks, including Acoustic Grand Piano)
// ---------------------------------------------------------------------------
const flute = makeTrack({
  name: "Flute",
  program: 73,
  gain: 0.72,
  pan: -0.22,
  reverbSend: 0.24,
  eq: {
    bypass: false,
    bands: [{ type: "high-pass", frequency: 240, gain: 1, q: 0.7, bypass: false }],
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
    bands: [{ type: "high-pass", frequency: 200, gain: 1, q: 0.7, bypass: false }],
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
    bands: [{ type: "high-pass", frequency: 110, gain: 1, q: 0.7, bypass: false }],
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
    bands: [{ type: "high-pass", frequency: 80, gain: 1, q: 0.7, bypass: false }],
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

const piano = makeTrack({
  name: "Grand Piano",
  program: 0,
  gain: 0.86,
  pan: -0.06,
  reverbSend: 0.22,
});

const celesta = makeTrack({
  name: "Celesta",
  program: 8,
  gain: 0.82,
  pan: -0.30,
  reverbSend: 0.24,
  eq: {
    bypass: false,
    bands: [{ type: "high-pass", frequency: 220, gain: 1, q: 0.7, bypass: false }],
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
    bands: [{ type: "high-pass", frequency: 200, gain: 1, q: 0.7, bypass: false }],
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
    bands: [{ type: "high-pass", frequency: 240, gain: 1, q: 0.7, bypass: false }],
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
    bands: [{ type: "low-pass", frequency: 900, gain: 1, q: 0.7, bypass: false }],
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

const BD = 36;
const SD = 38;
const CRASH = 57;
const TAMB = 54;
const TRI = 81;

// ---------------------------------------------------------------------------
// Melodic variants (not literal copy-paste!)
// Entry: [barOffset, beatInBar, duration, pitchName, velOffset]
// ---------------------------------------------------------------------------

// 1. Faithful D minor theme (for Theme I, establishing the tune cleanly)
const THEME_FAITHFUL = [
  [0, 0.0, 0.45, "D4", -4], [0, 0.5, 0.45, "F4", 0], [0, 1.0, 1.9, "D5", 8],
  [1, 0.0, 0.45, "D4", -4], [1, 0.5, 0.45, "F4", 0], [1, 1.0, 1.9, "D5", 10],
  [2, 0.0, 1.4, "E5", 10], [2, 1.5, 0.45, "F5", 6], [2, 2.0, 0.45, "E5", 4], [2, 2.5, 0.45, "F5", 6],
  [3, 0.0, 0.45, "E5", 4], [3, 0.5, 0.45, "C5", 0], [3, 1.0, 1.9, "A4", -2],
  [4, 0.0, 0.9, "A4", 0], [4, 1.0, 0.9, "D4", -4], [4, 2.0, 0.45, "F4", 0], [4, 2.5, 0.45, "G4", 2],
  [5, 0.0, 2.85, "A4", 6],
  [6, 0.0, 0.9, "A4", 0], [6, 1.0, 0.9, "D4", -4], [6, 2.0, 0.45, "F4", 0], [6, 2.5, 0.45, "G4", 2],
  [7, 0.0, 2.85, "E4", 2],
  // Second half
  [8, 0.0, 0.45, "D4", -2], [8, 0.5, 0.45, "F4", 2], [8, 1.0, 1.9, "D5", 10],
  [9, 0.0, 0.45, "D4", -2], [9, 0.5, 0.45, "F4", 2], [9, 1.0, 1.9, "D5", 12],
  [10, 0.0, 1.4, "E5", 12], [10, 1.5, 0.45, "F5", 8], [10, 2.0, 0.45, "E5", 6], [10, 2.5, 0.45, "F5", 8],
  [11, 0.0, 0.45, "E5", 6], [11, 0.5, 0.45, "C5", 2], [11, 1.0, 1.9, "A4", 0],
  [12, 0.0, 0.9, "A4", 2], [12, 1.0, 0.9, "D4", -2], [12, 2.0, 0.45, "F4", 2], [12, 2.5, 0.45, "G4", 4],
  [13, 0.0, 2.85, "A4", 8],
  [14, 0.0, 0.9, "A4", 4], [14, 1.0, 1.95, "D4", 6],
  [15, 0.0, 2.7, "D4", 2],
];

// 2. Arranged Theme II (ornamental turns, melodic lift to G5 on bar 10, soaring fills)
const THEME_ARRANGED_D = [
  // Phrase 1: ornamented held notes & passing lifts
  [0, 0.0, 0.45, "D4", 0], [0, 0.5, 0.45, "F4", 4], [0, 1.0, 1.4, "D5", 10], [0, 2.5, 0.45, "C5", 4],
  [1, 0.0, 0.45, "D4", 0], [1, 0.5, 0.45, "F4", 4], [1, 1.0, 1.4, "D5", 12], [1, 2.5, 0.45, "F5", 8],
  [2, 0.0, 1.4, "E5", 12], [2, 1.5, 0.45, "F5", 8], [2, 2.0, 0.45, "G5", 12], [2, 2.5, 0.45, "F5", 8],
  [3, 0.0, 0.45, "E5", 8], [3, 0.5, 0.45, "C5", 4], [3, 1.0, 1.4, "A4", 2], [3, 2.5, 0.45, "C5", 4],
  [4, 0.0, 0.9, "A4", 4], [4, 1.0, 0.45, "D4", 0], [4, 1.5, 0.45, "E4", 2], [4, 2.0, 0.45, "F4", 4], [4, 2.5, 0.45, "G4", 6],
  [5, 0.0, 1.9, "A4", 10], [5, 2.0, 0.45, "C5", 8], [5, 2.5, 0.45, "Bb4", 6],
  [6, 0.0, 0.9, "A4", 6], [6, 1.0, 0.9, "D4", 2], [6, 2.0, 0.45, "F4", 4], [6, 2.5, 0.45, "G4", 6],
  [7, 0.0, 1.9, "E4", 6], [7, 2.0, 0.45, "A4", 8], [7, 2.5, 0.45, "C#5", 10],
  // Phrase 2: soaring climax contour (reaching A5 -> G5 -> F5 -> E5!)
  [8, 0.0, 0.45, "D5", 6], [8, 0.5, 0.45, "F5", 10], [8, 1.0, 1.9, "D5", 12],
  [9, 0.0, 0.45, "D4", 4], [9, 0.5, 0.45, "F4", 6], [9, 1.0, 1.4, "D5", 12], [9, 2.5, 0.45, "F5", 10],
  [10, 0.0, 0.95, "G5", 14], [10, 1.0, 0.95, "F5", 12], [10, 2.0, 0.45, "E5", 10], [10, 2.5, 0.45, "F5", 12],
  [11, 0.0, 0.45, "E5", 10], [11, 0.5, 0.45, "C5", 6], [11, 1.0, 1.9, "A4", 4],
  [12, 0.0, 0.9, "A4", 6], [12, 1.0, 0.9, "D4", 2], [12, 2.0, 0.45, "F4", 6], [12, 2.5, 0.45, "G4", 8],
  [13, 0.0, 1.9, "A4", 12], [13, 2.0, 0.9, "G4", 8],
  [14, 0.0, 0.9, "F4", 6], [14, 1.0, 1.9, "D4", 8],
  // Bar 15 (bar 52): floor drops out cleanly on beat 1!
  [15, 0.0, 1.2, "D4", -4],
];

// 3. Arranged Climax Theme in F minor (bars 0..13 in F minor, pushing peak to Bb5!)
// Written directly in F minor pitches (around F4–Bb5, so +12 for Flute/Strings sits F5–Bb6? Wait: keep Strings/Flute comfortable <= G6!)
const THEME_CLIMAX_FM = [
  [0, 0.0, 0.45, "F4", 6], [0, 0.5, 0.45, "Ab4", 8], [0, 1.0, 1.4, "F5", 14], [0, 2.5, 0.45, "Eb5", 8],
  [1, 0.0, 0.45, "F4", 6], [1, 0.5, 0.45, "Ab4", 8], [1, 1.0, 1.4, "F5", 16], [1, 2.5, 0.45, "Ab5", 12],
  [2, 0.0, 1.4, "G5", 14], [2, 1.5, 0.45, "Ab5", 12], [2, 2.0, 0.45, "G5", 10], [2, 2.5, 0.45, "Ab5", 12],
  [3, 0.0, 0.45, "G5", 10], [3, 0.5, 0.45, "Eb5", 8], [3, 1.0, 1.9, "C5", 6],
  [4, 0.0, 0.9, "C5", 8], [4, 1.0, 0.9, "F4", 4], [4, 2.0, 0.45, "Ab4", 8], [4, 2.5, 0.45, "Bb4", 10],
  [5, 0.0, 1.9, "C5", 14], [5, 2.0, 0.45, "Eb5", 12], [5, 2.5, 0.45, "Db5", 10],
  [6, 0.0, 0.9, "C5", 10], [6, 1.0, 0.9, "F4", 6], [6, 2.0, 0.45, "Ab4", 8], [6, 2.5, 0.45, "Bb4", 10],
  [7, 0.0, 1.9, "G4", 10], [7, 2.0, 0.45, "C5", 12], [7, 2.5, 0.45, "E5", 14],
  // Second half: heroic apex pushing to Bb5 -> Ab5 -> G5!
  [8, 0.0, 0.45, "F4", 10], [8, 0.5, 0.45, "Ab4", 12], [8, 1.0, 1.9, "F5", 16],
  [9, 0.0, 0.45, "F4", 10], [9, 0.5, 0.45, "Ab4", 12], [9, 1.0, 1.4, "F5", 16], [9, 2.5, 0.45, "Ab5", 14],
  [10, 0.0, 0.95, "Bb5", 18], [10, 1.0, 0.95, "Ab5", 16], [10, 2.0, 0.45, "G5", 14], [10, 2.5, 0.45, "Ab5", 16],
  [11, 0.0, 0.45, "G5", 14], [11, 0.5, 0.45, "Eb5", 10], [11, 1.0, 1.9, "C5", 10],
  [12, 0.0, 0.9, "C5", 12], [12, 1.0, 0.9, "F4", 8], [12, 2.0, 0.45, "Ab4", 12], [12, 2.5, 0.45, "Bb4", 14],
  [13, 0.0, 2.85, "C5", 16],
];

function emitMelody(track, startBar, melody, { transpose = 0, baseVel = 92, legato = 1.0, startBarIdx = 0, endBarIdx = 16 } = {}) {
  for (const [barOff, beatOff, dur, noteName, vOff] of melody) {
    if (barOff < startBarIdx || barOff >= endBarIdx) continue;
    const p = midi(noteName) + transpose;
    track.addNote(p, b(startBar + barOff, beatOff), dur * legato, vel(baseVel, vOff));
  }
}

// ---------------------------------------------------------------------------
// Chord table
// ---------------------------------------------------------------------------
const CHORDS = {
  Dm:      { bass: "D2",  low: ["D3", "A3"],          mid: ["D4", "F4", "A4"],          arp: ["D3", "A3", "D4", "F4", "A4", "D5"] },
  Dm9:     { bass: "D2",  low: ["D3", "A3"],          mid: ["E4", "F4", "A4"],          arp: ["D3", "A3", "E4", "F4", "A4", "D5"] },
  Em:      { bass: "E2",  low: ["E3", "B3"],          mid: ["E4", "G4", "B4"],          arp: ["E3", "B3", "E4", "G4", "B4", "E5"] },
  Em7b5:   { bass: "E2",  low: ["E3", "Bb3"],         mid: ["D4", "G4", "Bb4"],         arp: ["E3", "Bb3", "D4", "G4", "Bb4", "E5"] },
  F:       { bass: "F2",  low: ["F3", "C4"],          mid: ["C4", "F4", "A4"],          arp: ["F3", "C4", "F4", "A4", "C5", "F5"] },
  Fmaj7:   { bass: "F2",  low: ["F3", "C4"],          mid: ["E4", "F4", "A4"],          arp: ["F3", "C4", "E4", "F4", "A4", "C5"] },
  "F/A":   { bass: "A2",  low: ["A2", "F3"],          mid: ["C4", "F4", "A4"],          arp: ["A2", "F3", "C4", "F4", "A4", "C5"] },
  Bb:      { bass: "Bb1", low: ["Bb2", "F3"],         mid: ["D4", "F4", "Bb4"],         arp: ["Bb2", "F3", "Bb3", "D4", "F4", "Bb4"] },
  Bbmaj7:  { bass: "Bb1", low: ["Bb2", "F3"],         mid: ["D4", "F4", "A4"],          arp: ["Bb2", "F3", "A3", "D4", "F4", "A4"] },
  C:       { bass: "C2",  low: ["C3", "G3"],          mid: ["C4", "E4", "G4"],          arp: ["C3", "G3", "C4", "E4", "G4", "C5"] },
  C6:      { bass: "C2",  low: ["C3", "G3"],          mid: ["E4", "G4", "A4"],          arp: ["C3", "G3", "C4", "E4", "A4", "C5"] },
  C7:      { bass: "C2",  low: ["C3", "Bb3"],         mid: ["C4", "E4", "G4", "Bb4"],   arp: ["C3", "G3", "Bb3", "C4", "E4", "G4"] },
  C7b9:    { bass: "C2",  low: ["C3", "Bb3"],         mid: ["Db4", "E4", "G4", "Bb4"],  arp: ["C3", "G3", "Bb3", "Db4", "E4", "G4"] },
  Am:      { bass: "A1",  low: ["A2", "E3"],          mid: ["C4", "E4", "A4"],          arp: ["A2", "E3", "A3", "C4", "E4", "A4"] },
  Am7:     { bass: "A1",  low: ["A2", "G3"],          mid: ["C4", "E4", "G4", "A4"],    arp: ["A2", "E3", "G3", "C4", "E4", "A4"] },
  Gm:      { bass: "G1",  low: ["G2", "D3"],          mid: ["D4", "G4", "Bb4"],         arp: ["G2", "D3", "G3", "Bb3", "D4", "G4"] },
  Gm7:     { bass: "G1",  low: ["G2", "F3"],          mid: ["D4", "F4", "G4", "Bb4"],   arp: ["G2", "D3", "F3", "G3", "Bb3", "D4"] },
  Gm9:     { bass: "G1",  low: ["G2", "F3"],          mid: ["D4", "G4", "A4", "Bb4"],   arp: ["G2", "D3", "F3", "A3", "Bb3", "D4"] },
  Edim7:   { bass: "E2",  low: ["E3", "Bb3"],         mid: ["Db4", "E4", "G4", "Bb4"],  arp: ["E3", "G3", "Bb3", "Db4", "E4", "G4"] },
  A7:      { bass: "A1",  low: ["A2", "G3"],          mid: ["C#4", "E4", "G4", "A4"],   arp: ["A2", "E3", "G3", "A3", "C#4", "E4"] },
  A7b9:    { bass: "A1",  low: ["A2", "G3"],          mid: ["C#4", "E4", "G4", "Bb4"],  arp: ["A2", "E3", "G3", "Bb3", "C#4", "E4"] },
  A7sus4:  { bass: "A1",  low: ["A2", "G3"],          mid: ["D4", "E4", "G4", "A4"],    arp: ["A2", "E3", "G3", "A3", "D4", "E4"] },
  // F minor chords
  Fm:      { bass: "F2",  low: ["F3", "C4"],          mid: ["F4", "Ab4", "C5"],         arp: ["F3", "C4", "F4", "Ab4", "C5", "F5"] },
  "Fm/C":  { bass: "C2",  low: ["C3", "Ab3"],         mid: ["F4", "Ab4", "C5"],         arp: ["C3", "Ab3", "C4", "F4", "Ab4", "C5"] },
  Db:      { bass: "Db2", low: ["Db3", "Ab3"],        mid: ["F4", "Ab4", "Db5"],        arp: ["Db3", "Ab3", "Db4", "F4", "Ab4", "Db5"] },
  Eb:      { bass: "Eb2", low: ["Eb3", "Bb3"],        mid: ["Eb4", "G4", "Bb4"],        arp: ["Eb3", "Bb3", "Eb4", "G4", "Bb4", "Eb5"] },
  Cm:      { bass: "C2",  low: ["C3", "G3"],          mid: ["Eb4", "G4", "C5"],         arp: ["C3", "G3", "C4", "Eb4", "G4", "C5"] },
  Ab:      { bass: "Ab1", low: ["Ab2", "Eb3"],        mid: ["Eb4", "Ab4", "C5"],        arp: ["Ab2", "Eb3", "Ab3", "C4", "Eb4", "Ab4"] },
  Bbm7:    { bass: "Bb1", low: ["Bb2", "Ab3"],        mid: ["F4", "Ab4", "Bb4", "Db5"], arp: ["Bb2", "F3", "Ab3", "Bb3", "Db4", "F4"] },
};

function safeTromboneBass(bassName) {
  const m = midi(bassName);
  return m < 40 ? m + 12 : m;
}

function addWaltzPizz(bar, chordName, v = 76) {
  const c = CHORDS[chordName];
  pizz.addNote(midi(c.bass) + 12, b(bar, 0), 0.45, vel(v, 8));
  pizz.addChord(c.mid.slice(0, 3), b(bar, 1), 0.4, vel(v, -6));
  pizz.addChord(c.mid.slice(0, 3), b(bar, 2), 0.4, vel(v, -10));
}

function addHarpWaltz(bar, chordName, v = 70, pattern = "rising", maxBeat = TOTAL_BEATS) {
  const arp = CHORDS[chordName].arp;
  const emit = (pitch, start, dur, velocity) => {
    const clampedDur = Math.min(dur, maxBeat - start - 0.02);
    if (clampedDur > 0.05) harp.addNote(pitch, start, clampedDur, velocity);
  };
  if (pattern === "rising") {
    for (let i = 0; i < 6; i++) {
      emit(arp[i % arp.length], b(bar, i * 0.5), 0.75, vel(v, i === 0 ? 8 : -4 + i));
    }
  } else if (pattern === "swirl") {
    const idx = [0, 1, 2, 4, 3, 2];
    for (let i = 0; i < 6; i++) {
      emit(arp[idx[i]], b(bar, i * 0.5), 0.65, vel(v, i === 0 ? 10 : -2));
    }
  } else if (pattern === "storm") {
    for (let i = 0; i < 6; i++) {
      const p = midi(arp[i % arp.length]) + (i >= 4 ? 12 : 0);
      emit(p, b(bar, i * 0.5), 0.8, vel(v, i === 0 ? 12 : 2));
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
// Initialize CC 11 (Expression) at beat 0 on all expressive tracks
// ---------------------------------------------------------------------------
const START_CC11 = new Map([
  [flute, 72],
  [oboe, 72],
  [bassoon, 62],
  [trumpet, 72],
  [horns, 60],
  [trombone, 60],
  [choir, 45],
  [violin, 72],
  [strings, 52],
  [tremolo, 26],
  [cello, 64],
  [contrabass, 72],
]);
for (const [t, v] of START_CC11.entries()) {
  t.setCC(11, 0, v);
}
// Piano sustain pedal starts off at beat 0
piano.setCC(64, 0, 0);

// ===========================================================================
// SECTION A: Intro — The Eerie Windmill (Bars 1–8, Beats 0–24, p -> mp)
// ===========================================================================
const INTRO_CHORDS = ["Dm", "Em", "F", "Em", "Dm", "Em", "F", "Em"];

tremolo.addChord(["A5", "D6"], b(1, 0), 23.8, 56);
tremolo.rampCC(11, b(1, 0), b(5, 0), 26, 46, 1.0);
tremolo.rampCC(11, b(5, 0), b(9, 0), 46, 60, 1.0);

for (let i = 0; i < 8; i++) {
  const bar = 1 + i;
  const ch = INTRO_CHORDS[i];
  const c = CHORDS[ch];
  const baseV = 56 + i * 3;

  celesta.addNote(midi(c.mid[0]) + 12, b(bar, 0), 0.9, vel(baseV, 6));
  celesta.addNote(midi(c.mid[1]) + 12, b(bar, 1.0), 0.9, vel(baseV, -2));
  celesta.addNote(midi(c.mid[2]) + 12, b(bar, 2.0), 0.9, vel(baseV, 2));
  if (i >= 4) {
    celesta.addNote(midi(c.mid[2]) + 24, b(bar, 2.5), 0.45, vel(baseV, -8));
  }

  addHarpWaltz(bar, ch, 52 + i * 2, "swirl");
  addWaltzPizz(bar, ch, 54 + i * 2);

  if (i >= 4) {
    bassoon.addNote(midi(c.bass) + 12, b(bar, 0), 2.8, vel(62 + (i - 4) * 4));
    cello.addNote(c.low[1], b(bar, 0), 1.9, vel(58 + (i - 4) * 4));
    cello.addNote(c.mid[0], b(bar, 2.0), 0.9, vel(56 + (i - 4) * 4));
    contrabass.addNote(c.bass, b(bar, 0), 2.7, vel(56 + (i - 4) * 4));
  }
}
bassoon.rampCC(11, b(5, 0), b(9, 0), 56, 76, 1.0);
cello.rampCC(11, b(5, 0), b(9, 0), 58, 80, 1.0);

// ===========================================================================
// SECTION B: Theme I — The Gathering Clouds (Bars 9–24, Beats 24–72, mp -> mf)
// Faithful statement so the iconic melody is established cleanly
// ===========================================================================
const THEME1_CHORDS = [
  "Dm", "Bb", "C", "Am",
  "Dm", "F", "Gm7", "A7",
  "Dm", "Bb", "C", "Am",
  "Bb", "A7", "Dm", "Dm",
];

oboe.rampCC(11, b(9, 0), b(17, 0), 76, 92, 1.0);
emitMelody(oboe, 9, THEME_FAITHFUL, { transpose: 0, baseVel: 88, legato: 1.0, startBarIdx: 0, endBarIdx: 8 });

flute.rampCC(11, b(17, 0), b(25, 0), 80, 94, 1.0);
violin.rampCC(11, b(17, 0), b(25, 0), 78, 92, 1.0);
emitMelody(flute, 9, THEME_FAITHFUL, { transpose: 12, baseVel: 84, legato: 1.0, startBarIdx: 8, endBarIdx: 16 });
emitMelody(violin, 9, THEME_FAITHFUL, { transpose: 0, baseVel: 86, legato: 1.02, startBarIdx: 8, endBarIdx: 16 });

const CELLO_COUNTER_B = [
  [9, 0.0, 1.9, "D3", 74], [9, 2.0, 0.9, "F3", 72],
  [10, 0.0, 1.4, "Bb3", 78], [10, 1.5, 0.45, "A3", 74], [10, 2.0, 0.9, "F3", 72],
  [11, 0.0, 1.9, "G3", 76], [11, 2.0, 0.9, "E3", 72],
  [12, 0.0, 0.9, "E3", 72], [12, 1.0, 0.9, "C4", 80], [12, 2.0, 0.9, "B3", 76],
  [13, 0.0, 1.9, "A3", 78], [13, 2.0, 0.9, "F3", 74],
  [14, 0.0, 0.9, "F3", 74], [14, 1.0, 0.9, "C4", 82], [14, 2.0, 0.9, "Bb3", 78],
  [15, 0.0, 1.9, "G3", 78], [15, 2.0, 0.9, "Bb3", 80],
  [16, 0.0, 0.9, "A3", 82], [16, 1.0, 0.9, "G3", 78], [16, 2.0, 0.9, "C#3", 76],
  [17, 0.0, 1.9, "D3", 80], [17, 2.0, 0.9, "A3", 82],
  [18, 0.0, 1.4, "Bb3", 84], [18, 1.5, 0.45, "A3", 80], [18, 2.0, 0.9, "F3", 78],
  [19, 0.0, 1.9, "G3", 82], [19, 2.0, 0.9, "C4", 84],
  [20, 0.0, 0.9, "C4", 82], [20, 1.0, 0.9, "B3", 80], [20, 2.0, 0.9, "A3", 78],
  [21, 0.0, 1.9, "Bb3", 82], [21, 2.0, 0.9, "F3", 78],
  [22, 0.0, 0.9, "E3", 80], [22, 1.0, 0.9, "G3", 82], [22, 2.0, 0.9, "C#3", 80],
  [23, 0.0, 2.8, "D3", 82],
  [24, 0.0, 0.9, "D3", 80], [24, 1.0, 0.9, "E3", 82], [24, 2.0, 0.9, "F3", 84],
];
for (const [bar, beatOff, dur, noteName, v] of CELLO_COUNTER_B) {
  cello.addNote(noteName, b(bar, beatOff), dur, v);
}

strings.rampCC(11, b(9, 0), b(17, 0), 54, 74, 1.0);
strings.rampCC(11, b(17, 0), b(25, 0), 74, 88, 1.0);
horns.rampCC(11, b(17, 0), b(25, 0), 62, 82, 1.0);
tremolo.rampCC(11, b(9, 0), b(25, 0), 42, 64, 1.0);

for (let i = 0; i < 16; i++) {
  const bar = 9 + i;
  const ch = THEME1_CHORDS[i];
  const c = CHORDS[ch];
  const second = i >= 8;

  addWaltzPizz(bar, ch, second ? 80 : 70);
  addHarpWaltz(bar, ch, second ? 74 : 64, second ? "rising" : "swirl");
  contrabass.addNote(c.bass, b(bar, 0), 2.7, second ? 80 : 68);
  bassoon.addNote(c.low[0], b(bar, 0), 1.9, second ? 74 : 64);
  bassoon.addNote(c.low[1], b(bar, 2.0), 0.9, second ? 72 : 62);
  strings.addChord(c.mid.slice(0, 3), b(bar, 0), 2.9, second ? 74 : 64);
  tremolo.addNote(midi(c.mid[2]) + 12, b(bar, 0), 2.9, second ? 62 : 50);

  if (second) {
    horns.addChord([c.low[1], c.mid[0]], b(bar, 0), 2.8, 72);
    const timpNote = ch.startsWith("A") ? "A2" : ch.startsWith("Bb") ? "Bb2" : ch.startsWith("C") ? "C3" : ch.startsWith("G") ? "G2" : "D3";
    addTimpaniWaltz(bar, timpNote, 66 + (i - 8) * 2, false);
    if (i === 8 || i === 12) perc.addNote(TRI, b(bar, 0), 1.5, 60);
  }
}

// ===========================================================================
// SECTION C: Pre-Chorus / Development (Bars 25–36, Beats 72–108, mf -> f)
// 12 bars of NEW thematic development spun from the leap + neighbor turn
// Circle-of-fifths sequence: Dm | Gm | C | F | Bb | Gm7 | Edim7 | A7 | Dm | Bb | Gm7 | A7b9
// ===========================================================================
const PRECHORUS_CHORDS = [
  "Dm", "Gm", "C", "F",
  "Bb", "Gm7", "Edim7", "A7",
  "Dm", "Bb", "Gm7", "A7b9",
];

// New Pre-Chorus melody (Violin + Oboe call, Flute/Horns response!)
const PRECHORUS_LEAD = [
  // Rising circle-of-fifths sequence from the D-F-D5 leap
  [25, 0.0, 0.45, "D5", 88], [25, 0.5, 0.45, "F5", 92], [25, 1.0, 1.9, "A5", 98],
  [26, 0.0, 0.95, "G5", 94], [26, 1.0, 0.95, "F5", 90], [26, 2.0, 0.95, "D5", 88],
  [27, 0.0, 0.45, "C5", 90], [27, 0.5, 0.45, "E5", 94], [27, 1.0, 1.9, "G5", 100],
  [28, 0.0, 0.95, "F5", 96], [28, 1.0, 0.95, "E5", 92], [28, 2.0, 0.95, "C5", 90],
  // Soaring sequence peak & chromatic descent
  [29, 0.0, 0.45, "D5", 94], [29, 0.5, 0.45, "F5", 98], [29, 1.0, 1.4, "Bb5", 104], [29, 2.5, 0.45, "A5", 98],
  [30, 0.0, 0.95, "G5", 98], [30, 1.0, 0.95, "F5", 94], [30, 2.0, 0.95, "D5", 92],
  [31, 0.0, 0.95, "E5", 96], [31, 1.0, 0.45, "G5", 100], [31, 1.5, 0.45, "Bb5", 104], [31, 2.0, 0.95, "G5", 100],
  [32, 0.0, 1.9, "A5", 106], [32, 2.0, 0.95, "E5", 100],
  // Driving buildup into Theme II
  [33, 0.0, 0.45, "F5", 102], [33, 0.5, 0.45, "E5", 100], [33, 1.0, 0.95, "D5", 104], [33, 2.0, 0.95, "A5", 108],
  [34, 0.0, 1.4, "Bb5", 110], [34, 1.5, 0.45, "A5", 106], [34, 2.0, 0.95, "F5", 104],
  [35, 0.0, 0.95, "G5", 108], [35, 1.0, 0.95, "Bb5", 112], [35, 2.0, 0.95, "G5", 108],
  [36, 0.0, 1.4, "A5", 114], [36, 1.5, 1.4, "C#6", 118],
];
for (const [bar, beatOff, dur, noteName, v] of PRECHORUS_LEAD) {
  violin.addNote(noteName, b(bar, beatOff), dur, v);
  if (bar >= 29) {
    flute.addNote(noteName, b(bar, beatOff), dur, vel(v, -4));
  }
}
// Oboe echoes in bars 25-28 a 3rd/6th below
oboe.rampCC(11, b(25, 0), b(29, 0), 86, 98, 1.0);
oboe.addNote("F4", b(25, 1.0), 1.9, 86);
oboe.addNote("Bb4", b(26, 0.0), 1.9, 88);
oboe.addNote("E4", b(27, 1.0), 1.9, 88);
oboe.addNote("A4", b(28, 0.0), 1.9, 90);

// French Horn counter-calls & hemiola launch (bars 25-36)
horns.rampCC(11, b(25, 0), b(37, 0), 82, 114, 0.5);
horns.addNote("A4", b(25, 2.0), 0.9, 88);
horns.addNote("Bb4", b(26, 0.0), 1.9, 92);
horns.addNote("G4", b(27, 2.0), 0.9, 90);
horns.addNote("A4", b(28, 0.0), 1.9, 94);
horns.addNote("F4", b(29, 1.0), 1.9, 96);
horns.addNote("G4", b(30, 1.0), 1.9, 98);
horns.addNote("Bb4", b(31, 0.0), 2.8, 102);
horns.addNote("A4", b(32, 0.0), 2.8, 106);
// Hemiola punches across bars 33-36 (2-beat chords against 3/4)
horns.addChord(["D4", "A4"], b(33, 0.0), 1.8, 106);
horns.addChord(["F4", "D5"], b(33, 2.0), 1.8, 108);
horns.addChord(["D4", "Bb4"], b(34, 1.0), 1.8, 110);
horns.addChord(["G4", "D5"], b(35, 0.0), 1.8, 112);
horns.addChord(["E4", "C#5"], b(35, 2.0), 1.8, 116);
horns.addChord(["G4", "E5"], b(36, 1.0), 1.9, 120);

// Trumpet enters at bars 35-36 to herald Theme II
trumpet.rampCC(11, b(35, 0), b(37, 0), 86, 112, 0.5);
trumpet.addNote("G4", b(35, 0.0), 1.4, 98);
trumpet.addNote("Bb4", b(35, 1.5), 1.4, 104);
trumpet.addNote("A4", b(36, 0.0), 1.4, 108);
trumpet.addNote("C#5", b(36, 1.5), 1.4, 114);

violin.rampCC(11, b(25, 0), b(37, 0), 90, 114, 0.5);
flute.rampCC(11, b(25, 0), b(37, 0), 86, 112, 0.5);
strings.rampCC(11, b(25, 0), b(37, 0), 86, 114, 0.5);
tremolo.rampCC(11, b(25, 0), b(37, 0), 64, 108, 0.5);
trombone.rampCC(11, b(29, 0), b(37, 0), 76, 108, 0.5);
cello.rampCC(11, b(25, 0), b(37, 0), 84, 110, 0.5);

for (let i = 0; i < 12; i++) {
  const bar = 25 + i;
  const ch = PRECHORUS_CHORDS[i];
  const c = CHORDS[ch];
  const v = 82 + i * 3;

  // Driving 8th-note inner string ostinato
  const ost = [c.mid[0], c.mid[1], c.mid[2], c.mid[1], c.mid[2], c.mid[0]];
  for (let k = 0; k < 6; k++) {
    strings.addNote(ost[k], b(bar, k * 0.5), 0.42, vel(v, k === 0 ? 10 : -4));
  }
  tremolo.addChord(c.mid.map((n) => midi(n) + 12), b(bar, 0), 2.9, vel(v - 10));
  addHarpWaltz(bar, ch, v - 4, i >= 8 ? "storm" : "rising");
  addWaltzPizz(bar, ch, v - 4);

  contrabass.addNote(c.bass, b(bar, 0), 2.7, vel(v + 2));
  cello.addNote(c.low[0], b(bar, 0), 1.4, vel(v));
  cello.addNote(c.low[1], b(bar, 1.5), 1.4, vel(v + 2));
  bassoon.addNote(c.low[0], b(bar, 0), 2.8, vel(v - 6));

  if (i >= 4) {
    trombone.addChord([safeTromboneBass(c.bass), c.low[1]], b(bar, 0), 2.8, vel(v - 6));
  }

  const timpPitch = c.bass.replace("1", "2");
  addTimpaniWaltz(bar, timpPitch, v - 2, i >= 10);
  if (i >= 4) {
    perc.addNote(BD, b(bar, 0), 0.5, vel(v));
  }
  if (i >= 8) {
    perc.addNote(SD, b(bar, 1.0), 0.3, vel(v - 14));
    perc.addNote(SD, b(bar, 2.0), 0.3, vel(v - 10));
  }
  if (i === 11) {
    for (let k = 0; k < 6; k++) {
      perc.addNote(SD, b(bar, k * 0.5), 0.25, vel(80 + k * 7));
    }
  }
}

// ===========================================================================
// SECTION D: Theme II — First Surge (Bars 37–52, Beats 108–156, f -> drop!)
// Arranged D minor melody with soaring contour, then sudden drop at bar 52
// ===========================================================================
const THEME2_CHORDS = [
  "Dm", "Bbmaj7", "C", "Am7",
  "Gm7", "F/A", "Bb", "A7",
  "Dm", "Bb", "C", "Am",
  "Gm7", "A7", "Dm", "Dm",
];

perc.addNote(CRASH, b(37, 0), 2.5, 112);
perc.addNote(CRASH, b(45, 0), 2.5, 114);

flute.rampCC(11, b(37, 0), b(51, 0), 104, 114, 1.0);
flute.rampCC(11, b(51, 0), b(53, 0), 114, 62, 0.5);
violin.rampCC(11, b(37, 0), b(51, 0), 106, 116, 1.0);
violin.rampCC(11, b(51, 0), b(53, 0), 116, 54, 0.5);
trumpet.rampCC(11, b(37, 0), b(51, 0), 100, 110, 1.0);
strings.rampCC(11, b(37, 0), b(51, 0), 104, 114, 1.0);
strings.rampCC(11, b(51, 0), b(53, 0), 114, 48, 0.5);
horns.rampCC(11, b(37, 0), b(51, 0), 102, 112, 1.0);
trombone.rampCC(11, b(37, 0), b(51, 0), 98, 108, 1.0);
tremolo.rampCC(11, b(37, 0), b(51, 0), 92, 104, 1.0);
tremolo.rampCC(11, b(51, 0), b(53, 0), 104, 34, 0.5);
cello.rampCC(11, b(37, 0), b(51, 0), 102, 112, 1.0);
cello.rampCC(11, b(51, 0), b(53, 0), 112, 62, 0.5);

// Arranged melody on Violin + Flute + String Ensemble + Trumpet
emitMelody(violin, 37, THEME_ARRANGED_D, { transpose: 12, baseVel: 104, legato: 1.02 });
emitMelody(flute, 37, THEME_ARRANGED_D, { transpose: 12, baseVel: 100, legato: 1.0 });
emitMelody(strings, 37, THEME_ARRANGED_D, { transpose: 12, baseVel: 94, legato: 1.02, startBarIdx: 0, endBarIdx: 15 });
emitMelody(trumpet, 37, THEME_ARRANGED_D, { transpose: 0, baseVel: 98, legato: 0.96, startBarIdx: 0, endBarIdx: 15 });

// Horn counter-melody across bars 37-51 (cuts at bar 52!)
const HORN_COUNTER_D = [
  [37, 1.0, 1.9, "A4", 100],
  [38, 0.0, 0.9, "A4", 98], [38, 1.0, 1.9, "Bb4", 104],
  [39, 0.0, 1.9, "G4", 102], [39, 2.0, 0.9, "A4", 100],
  [40, 0.0, 0.9, "G4", 98], [40, 1.0, 1.9, "E4", 96],
  [41, 0.0, 1.9, "G4", 100], [41, 2.0, 0.9, "A4", 102],
  [42, 0.0, 1.9, "C5", 106], [42, 2.0, 0.9, "A4", 102],
  [43, 0.0, 1.9, "Bb4", 106], [43, 2.0, 0.9, "G4", 102],
  [44, 0.0, 1.9, "A4", 108], [44, 2.0, 0.9, "G4", 104],
  [45, 1.0, 1.9, "A4", 106],
  [46, 0.0, 0.9, "A4", 104], [46, 1.0, 1.9, "Bb4", 108],
  [47, 0.0, 1.9, "C5", 110], [47, 2.0, 0.9, "G4", 104],
  [48, 0.0, 1.9, "E4", 102], [48, 2.0, 0.9, "A4", 104],
  [49, 0.0, 1.9, "G4", 104], [49, 2.0, 0.9, "Bb4", 106],
  [50, 0.0, 1.9, "A4", 108], [50, 2.0, 0.9, "G4", 102],
  [51, 0.0, 2.6, "F4", 96],
];
for (const [bar, beatOff, dur, noteName, v] of HORN_COUNTER_D) {
  horns.addNote(noteName, b(bar, beatOff), dur, v);
}

for (let i = 0; i < 16; i++) {
  const bar = 37 + i;
  const ch = THEME2_CHORDS[i];
  const c = CHORDS[ch];
  const isDrop = i === 15; // Bar 52: sudden hush into Eye of the Storm!
  const v = isDrop ? 56 : 96 + Math.floor(i / 4) * 3;

  if (!isDrop) {
    strings.addChord(c.mid.slice(0, 3), b(bar, 0), 1.9, vel(v));
    strings.addChord(c.mid.slice(0, 3), b(bar, 2.0), 0.95, vel(v - 6));
    tremolo.addChord([c.mid[1], c.mid[2]], b(bar, 0), 2.9, vel(v - 10));
    addWaltzPizz(bar, ch, v - 2);
    addHarpWaltz(bar, ch, v - 4, "storm");
    contrabass.addNote(c.bass, b(bar, 0), 2.7, vel(v + 4));
    cello.addNote(c.low[0], b(bar, 0), 0.95, vel(v));
    cello.addNote(c.low[1], b(bar, 1.0), 0.95, vel(v - 2));
    cello.addNote(c.mid[0], b(bar, 2.0), 0.95, vel(v));
    bassoon.addNote(c.low[0], b(bar, 0), 2.8, vel(v - 4));
    trombone.addChord([safeTromboneBass(c.bass), c.low[1]], b(bar, 0), 1.9, vel(v - 4));
    trombone.addChord([c.low[0], c.low[1]], b(bar, 2.0), 0.9, vel(v - 8));
    const timpPitch = c.bass.replace("1", "2");
    addTimpaniWaltz(bar, timpPitch, v - 2, i === 7);
    perc.addNote(BD, b(bar, 0), 0.5, vel(v + 2));
    perc.addNote(SD, b(bar, 1.0), 0.3, vel(v - 16));
    perc.addNote(SD, b(bar, 2.0), 0.3, vel(v - 12));
  } else {
    // Bar 52: abrupt hushed landing, letting strings & harp ring into solo piano
    strings.addChord(["D4", "F4", "A4"], b(bar, 0), 2.8, 54);
    contrabass.addNote("D2", b(bar, 0), 2.5, 58);
    harp.addChord(["D3", "A3", "D4", "F4", "A4"], b(bar, 0), 2.8, 62, 0.06);
    timpani.addNote("D2", b(bar, 0), 1.5, 68);
  }
}

// ===========================================================================
// SECTION E: Eye of the Storm — 24-Bar Chamber-to-Symphonic Arc (Bars 53–76)
//   Stage 1 (53–60): Piano & Cello Duet (pp -> mp)
//   Stage 2 (61–68): String Ensemble Blooms (mp -> mf, no brass/percussion)
//   Stage 3 (69–76): Symphonic Surge into F Minor (mf -> ff)
// ===========================================================================
const PIANO_CALM_CHORDS = [
  "Dm9", "Bbmaj7", "C6", "Am7",
  "Gm9", "Fmaj7", "Em7b5", "A7sus4",
];
const STRING_BLOOM_CHORDS = [
  "Dm", "Bbmaj7", "C", "Am7",
  "Bb", "F/A", "Gm7", "A7",
];
const PIANO_BUILD_CHORDS = [
  "Dm", "Bb", "Gm7", "C7",
  "Fm/C", "Db", "Bbm7", "C7b9",
];

// --- Stage 1 (Bars 53–60): Piano & Cello Duet ---
const PIANO_MELODY_CALM = [
  [53, 0.0, 0.95, "D4", 66], [53, 1.0, 0.95, "F4", 70], [53, 2.0, 0.95, "A4", 72],
  [54, 0.0, 1.9, "D5", 78], [54, 2.0, 0.95, "C5", 70],
  [55, 0.0, 1.4, "E5", 76], [55, 1.5, 0.45, "F5", 72], [55, 2.0, 0.95, "E5", 70],
  [56, 0.0, 0.95, "C5", 68], [56, 1.0, 1.9, "A4", 66],
  [57, 0.0, 0.95, "A4", 70], [57, 1.0, 0.95, "Bb4", 74], [57, 2.0, 0.95, "D5", 78],
  [58, 0.0, 1.9, "C5", 76], [58, 2.0, 0.95, "A4", 70],
  [59, 0.0, 0.95, "G4", 70], [59, 1.0, 0.95, "F4", 68], [59, 2.0, 0.95, "G4", 72],
  [60, 0.0, 1.9, "E4", 68], [60, 2.0, 0.95, "A4", 72],
];
for (const [bar, beatOff, dur, noteName, v] of PIANO_MELODY_CALM) {
  piano.addNote(noteName, b(bar, beatOff), dur * 1.05, v);
}

for (let i = 0; i < 8; i++) {
  const bar = 53 + i;
  const ch = PIANO_CALM_CHORDS[i];
  const c = CHORDS[ch];
  const v = 54 + i * 2;
  piano.setCC(64, b(bar, 0.05), 110);
  piano.setCC(64, b(bar, 2.85), 0);

  piano.addNote(c.bass, b(bar, 0.0), 2.7, vel(v, 4));
  piano.addNote(c.low[1], b(bar, 0.5), 2.2, vel(v, -4));
  piano.addNote(c.mid[0], b(bar, 1.0), 1.8, vel(v, -2));
  piano.addNote(c.mid[1], b(bar, 1.5), 1.3, vel(v, -6));
  piano.addNote(c.mid[2], b(bar, 2.0), 0.9, vel(v, -4));
}

// Expressive continuous Cello tenor counter-melody in dialogue with Piano (Bars 53–60)
cello.rampCC(11, b(53, 0), b(61, 0), 62, 86, 0.5);
const CELLO_DUET_E1 = [
  [53, 2.0, 0.48, "A3", 66], [53, 2.5, 0.48, "G3", 68],
  [54, 0.0, 0.95, "F3", 72], [54, 1.0, 0.48, "G3", 74], [54, 1.5, 0.48, "A3", 76], [54, 2.0, 0.95, "Bb3", 78],
  [55, 0.0, 0.95, "A3", 76], [55, 1.0, 0.95, "G3", 74], [55, 2.0, 0.95, "E3", 70],
  [56, 0.0, 0.48, "E3", 70], [56, 0.5, 0.48, "G3", 74], [56, 1.0, 0.95, "A3", 78], [56, 2.0, 0.95, "C4", 82],
  [57, 0.0, 1.45, "D4", 84], [57, 1.5, 0.48, "C4", 80], [57, 2.0, 0.95, "Bb3", 78],
  [58, 0.0, 0.95, "A3", 78], [58, 1.0, 0.48, "G3", 74], [58, 1.5, 0.48, "F3", 72], [58, 2.0, 0.95, "E3", 70],
  [59, 0.0, 0.95, "D3", 72], [59, 1.0, 0.95, "G3", 76], [59, 2.0, 0.95, "Bb3", 80],
  [60, 0.0, 1.45, "A3", 82], [60, 1.5, 0.48, "G3", 78], [60, 2.0, 0.95, "E3", 76],
];
for (const [bar, beatOff, dur, noteName, v] of CELLO_DUET_E1) {
  cello.addNote(noteName, b(bar, beatOff), dur * 1.02, v);
}

// Distant Flute breath echoes on phrase ends
flute.rampCC(11, b(53, 0), b(61, 0), 52, 68, 1.0);
flute.addNote("E5", b(56, 1.0), 1.8, 60);
flute.addNote("E5", b(60, 1.0), 1.8, 64);

// --- Stage 2 (Bars 61–68): String Ensemble Blooms (legato strings + flowing piano, no brass/perc) ---
strings.rampCC(11, b(61, 0), b(69, 0), 54, 94, 0.5);
violin.rampCC(11, b(61, 0), b(69, 0), 66, 98, 0.5);
cello.rampCC(11, b(61, 0), b(69, 0), 82, 100, 0.5);
tremolo.rampCC(11, b(61, 0), b(69, 0), 32, 68, 0.5);
flute.rampCC(11, b(65, 0), b(69, 0), 68, 86, 0.5);
oboe.rampCC(11, b(65, 0), b(69, 0), 68, 86, 0.5);

// Violin soaring, bittersweet lyrical variation (Bars 61–68)
const VIOLIN_BLOOM_E2 = [
  [61, 0.0, 0.95, "D5", 78], [61, 1.0, 0.95, "F5", 82], [61, 2.0, 0.95, "A5", 86],
  [62, 0.0, 1.45, "F5", 86], [62, 1.5, 0.48, "D5", 82], [62, 2.0, 0.95, "C5", 80],
  [63, 0.0, 0.95, "E5", 86], [63, 1.0, 0.95, "G5", 90], [63, 2.0, 0.48, "F5", 86], [63, 2.5, 0.48, "E5", 84],
  [64, 0.0, 0.95, "C5", 84], [64, 1.0, 1.9, "A4", 82],
  [65, 0.0, 0.95, "D5", 88], [65, 1.0, 0.95, "F5", 92], [65, 2.0, 0.95, "Bb5", 96],
  [66, 0.0, 1.45, "A5", 96], [66, 1.5, 0.48, "F5", 90], [66, 2.0, 0.95, "C5", 88],
  [67, 0.0, 0.95, "D5", 92], [67, 1.0, 0.95, "Bb4", 88], [67, 2.0, 0.95, "G4", 86],
  [68, 0.0, 0.95, "A4", 90], [68, 1.0, 0.95, "C#5", 94], [68, 2.0, 0.95, "E5", 98],
];
for (const [bar, beatOff, dur, noteName, v] of VIOLIN_BLOOM_E2) {
  violin.addNote(noteName, b(bar, beatOff), dur * 1.03, v);
  if (bar >= 65) {
    flute.addNote(noteName, b(bar, beatOff), dur, vel(v, -12));
  }
}

// Cello continues rich legato counter-line across Stage 2 (Bars 61–68)
const CELLO_BLOOM_E2 = [
  [61, 0.0, 1.45, "A3", 80], [61, 1.5, 0.48, "F3", 78], [61, 2.0, 0.95, "D3", 76],
  [62, 0.0, 0.95, "F3", 80], [62, 1.0, 0.95, "A3", 84], [62, 2.0, 0.95, "Bb3", 86],
  [63, 0.0, 0.95, "G3", 84], [63, 1.0, 0.95, "C4", 88], [63, 2.0, 0.95, "B3", 86],
  [64, 0.0, 0.95, "A3", 86], [64, 1.0, 0.95, "G3", 84], [64, 2.0, 0.95, "E3", 82],
  [65, 0.0, 0.95, "F3", 86], [65, 1.0, 0.95, "Bb3", 90], [65, 2.0, 0.95, "D4", 94],
  [66, 0.0, 1.45, "C4", 94], [66, 1.5, 0.48, "A3", 90], [66, 2.0, 0.95, "F3", 88],
  [67, 0.0, 0.95, "G3", 90], [67, 1.0, 0.95, "Bb3", 94], [67, 2.0, 0.95, "D4", 96],
  [68, 0.0, 0.95, "C#4", 96], [68, 1.0, 0.95, "A3", 92], [68, 2.0, 0.95, "G3", 90],
];
for (const [bar, beatOff, dur, noteName, v] of CELLO_BLOOM_E2) {
  cello.addNote(noteName, b(bar, beatOff), dur * 1.02, v);
}

for (let i = 0; i < 8; i++) {
  const bar = 61 + i;
  const ch = STRING_BLOOM_CHORDS[i];
  const c = CHORDS[ch];
  const v = 64 + i * 4;

  // Lush 4-part legato String Ensemble swells + Contrabass foundation + soft Tremolo halo
  strings.addChord([c.low[1], ...c.mid.slice(0, 3)], b(bar, 0), 2.95, vel(v));
  contrabass.addNote(c.bass, b(bar, 0), 2.8, vel(v + 2));
  tremolo.addNote(midi(c.mid[2]) + 12, b(bar, 0), 2.9, vel(v - 14));
  if (i >= 4) {
    oboe.addNote(c.mid[1], b(bar, 0), 2.8, vel(v - 12));
    bassoon.addNote(c.low[0], b(bar, 0), 2.8, vel(v - 10));
  }

  // Grand Piano flowing 8th-note arpeggios underneath the strings + gentle high chime
  piano.setCC(64, b(bar, 0.05), 100);
  piano.setCC(64, b(bar, 2.85), 0);
  for (let k = 0; k < 6; k++) {
    piano.addNote(c.arp[k % c.arp.length], b(bar, k * 0.5), 0.7, vel(v - 4, k === 0 ? 6 : -4));
  }
  piano.addNote(midi(c.mid[2]) + 12, b(bar, 0.0), 1.8, vel(v - 8));
}

// --- Stage 3 (Bars 69–76): Symphonic Surge into F Minor ---
strings.rampCC(11, b(69, 0), b(77, 0), 94, 116, 0.5);
tremolo.rampCC(11, b(69, 0), b(77, 0), 68, 112, 0.5);
horns.rampCC(11, b(69, 0), b(77, 0), 74, 114, 0.5);
trombone.rampCC(11, b(73, 0), b(77, 0), 78, 112, 0.5);
cello.rampCC(11, b(69, 0), b(77, 0), 98, 114, 0.5);
flute.rampCC(11, b(69, 0), b(77, 0), 86, 114, 0.5);
violin.rampCC(11, b(69, 0), b(77, 0), 98, 116, 0.5);
trumpet.rampCC(11, b(75, 0), b(77, 0), 86, 114, 0.5);

for (let i = 0; i < 8; i++) {
  const bar = 69 + i;
  const ch = PIANO_BUILD_CHORDS[i];
  const c = CHORDS[ch];
  const v = 82 + i * 4;

  // Piano driving 8th-note arpeggios + rising melodic octaves
  piano.setCC(64, b(bar, 0.05), 90);
  piano.setCC(64, b(bar, 2.85), 0);
  piano.addNote(c.bass, b(bar, 0.0), 1.4, vel(v, 8));
  for (let k = 0; k < 6; k++) {
    piano.addNote(c.arp[k % c.arp.length], b(bar, k * 0.5), 0.5, vel(v, k === 0 ? 6 : -4));
  }
  const topNote = ["D5", "F5", "G5", "Bb5", "Ab5", "Db5", "F5", "G5"][i];
  piano.addChord([topNote, midi(topNote) + 12], b(bar, 0.0), 1.4, vel(v, 10));
  piano.addChord([topNote, midi(topNote) + 12], b(bar, 1.5), 1.3, vel(v, 6));

  // String Ensemble shifts from legato into driving 8th-note storm ostinatos
  const ost = [c.mid[0], c.mid[1], c.mid[2], c.mid[1], c.mid[2], c.mid[0]];
  for (let k = 0; k < 6; k++) {
    strings.addNote(ost[k], b(bar, k * 0.5), 0.42, vel(v - 4, k === 0 ? 10 : -4));
    if (i >= 4) {
      violin.addNote(midi(ost[k]) + 12, b(bar, k * 0.5), 0.42, vel(v, k === 0 ? 10 : -2));
    }
  }
  tremolo.addChord(c.mid.map((n) => midi(n) + 12), b(bar, 0), 2.9, vel(v - 8));
  addWaltzPizz(bar, ch, v - 4);
  addHarpWaltz(bar, ch, v - 4, "storm");

  contrabass.addNote(c.bass, b(bar, 0), 2.7, vel(v + 2));
  cello.addNote(c.low[0], b(bar, 0), 1.4, vel(v));
  cello.addNote(c.low[1], b(bar, 1.5), 1.4, vel(v + 2));
  bassoon.addNote(c.low[0], b(bar, 0), 2.8, vel(v - 6));
  horns.addChord([c.low[1], c.mid[0]], b(bar, 0), 2.8, vel(v - 2));

  if (i >= 4) {
    trombone.addChord([safeTromboneBass(c.bass), c.low[1]], b(bar, 0), 2.8, vel(v - 4));
    perc.addNote(BD, b(bar, 0), 0.5, vel(v));
    perc.addNote(SD, b(bar, 1.0), 0.3, vel(v - 14));
    perc.addNote(SD, b(bar, 2.0), 0.3, vel(v - 10));
  }
  const timpPitch = c.bass.replace("1", "2");
  addTimpaniWaltz(bar, timpPitch, v, i >= 6);
  if (i === 7) {
    for (let k = 0; k < 6; k++) {
      perc.addNote(SD, b(bar, k * 0.5), 0.25, vel(88 + k * 6));
    }
    trumpet.addNote("E4", b(76, 0.0), 1.4, 108);
    trumpet.addNote("G4", b(76, 1.5), 1.4, 116);
    flute.addNote("E5", b(76, 0.0), 1.4, 108);
    flute.addNote("G5", b(76, 1.5), 1.4, 116);
  }
}
piano.setCC(64, b(77, 0.0), 0);

// ===========================================================================
// SECTION F: Storm Climax — The Tempest in F Minor (Bars 77–92, Beats 228–276, ff -> fff)
// ===========================================================================
const CLIMAX_CHORDS = [
  "Fm", "Db", "Eb", "Cm",
  "Fm", "Ab", "Bbm7", "C7",
  "Fm", "Db", "Eb", "Cm",
  "Db", "Bbm7", "Edim7", "A7b9",
];

perc.addNote(CRASH, b(77, 0), 2.8, 122);
perc.addNote(CRASH, b(85, 0), 2.8, 124);
perc.addNote(CRASH, b(91, 0), 2.8, 120);

flute.rampCC(11, b(77, 0), b(93, 0), 116, 125, 1.0);
violin.rampCC(11, b(77, 0), b(93, 0), 118, 127, 1.0);
trumpet.rampCC(11, b(77, 0), b(93, 0), 116, 125, 1.0);
strings.rampCC(11, b(77, 0), b(93, 0), 116, 124, 1.0);
horns.rampCC(11, b(77, 0), b(93, 0), 116, 126, 1.0);
trombone.rampCC(11, b(77, 0), b(93, 0), 114, 124, 1.0);
tremolo.rampCC(11, b(77, 0), b(93, 0), 112, 122, 1.0);
choir.rampCC(11, b(77, 0), b(85, 0), 86, 114, 0.5);
choir.rampCC(11, b(85, 0), b(93, 0), 114, 124, 0.5);
cello.rampCC(11, b(77, 0), b(93, 0), 114, 124, 1.0);
oboe.rampCC(11, b(77, 0), b(93, 0), 104, 116, 1.0);

emitMelody(violin, 77, THEME_CLIMAX_FM, { transpose: 0, baseVel: 114, legato: 1.02 });
emitMelody(trumpet, 77, THEME_CLIMAX_FM, { transpose: 0, baseVel: 112, legato: 0.96 });
emitMelody(oboe, 77, THEME_CLIMAX_FM, { transpose: 0, baseVel: 102, legato: 1.0 });
emitMelody(strings, 77, THEME_CLIMAX_FM, { transpose: 12, baseVel: 106, legato: 1.02 });
emitMelody(flute, 77, THEME_CLIMAX_FM, { transpose: 12, baseVel: 106, legato: 1.0 });

// Bars 91–92: Dramatic cliffhanger return pivot (Edim7 -> A7b9 -> Dm!)
violin.addNote("Bb5", b(91, 0), 1.4, 118);
violin.addNote("Db6", b(91, 1.5), 1.4, 122);
violin.addNote("E6", b(92, 0), 2.8, 126);

flute.addNote("Bb5", b(91, 0), 1.4, 114);
flute.addNote("Db6", b(91, 1.5), 1.4, 118);
flute.addNote("E6", b(92, 0), 2.8, 122);

strings.addNote("Bb5", b(91, 0), 1.4, 112);
strings.addNote("Db6", b(91, 1.5), 1.4, 116);
strings.addNote("E6", b(92, 0), 2.8, 120);

trumpet.addNote("Bb4", b(91, 0), 1.4, 114);
trumpet.addNote("Db5", b(91, 1.5), 1.4, 118);
trumpet.addNote("E5", b(92, 0), 2.8, 124);

for (const bar of [77, 81, 85, 89, 91, 92]) {
  const c = CHORDS[CLIMAX_CHORDS[bar - 77]];
  celesta.addChord(c.mid.map((n) => midi(n) + 12), b(bar, 0), 1.5, 96);
}

for (let i = 0; i < 16; i++) {
  const bar = 77 + i;
  const ch = CLIMAX_CHORDS[i];
  const c = CHORDS[ch];
  const v = 110 + (i >= 8 ? 6 : 0);

  choir.addChord(c.mid.slice(0, 3), b(bar, 0), 2.95, vel(v - 6));

  for (let k = 0; k < 6; k++) {
    strings.addNote(c.mid[k % c.mid.length], b(bar, k * 0.5), 0.44, vel(v - 4, k === 0 ? 10 : -4));
  }
  tremolo.addChord(c.mid.map((n) => midi(n) + 12), b(bar, 0), 2.95, vel(v - 6));

  horns.addChord([c.low[1], c.mid[0]], b(bar, 0), 1.4, vel(v));
  horns.addChord([c.mid[0], c.mid[2]], b(bar, 1.5), 1.4, vel(v + 2));

  trombone.addChord([safeTromboneBass(c.bass), c.low[1]], b(bar, 0), 2.8, vel(v));
  contrabass.addNote(c.bass, b(bar, 0), 2.8, vel(v + 6));
  cello.addNote(c.low[0], b(bar, 0), 0.95, vel(v + 2));
  cello.addNote(c.low[1], b(bar, 1.0), 0.95, vel(v));
  cello.addNote(c.mid[0], b(bar, 2.0), 0.95, vel(v + 2));
  bassoon.addNote(c.low[0], b(bar, 0), 2.8, vel(v - 4));

  addHarpWaltz(bar, ch, v - 4, "storm");
  addWaltzPizz(bar, ch, v - 4);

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
// SECTION G: Compact Resolution & Continuous Windmill Loop (Bars 93–104, Beats 276–312)
// Bars 93–96: Cathartic D minor release peeling quickly to Piano & Oboe
// Bars 97–104: Two seamless Dm–Em–F–Em windmill cycles settling into Bar 1's exact texture
// ===========================================================================
const RESOLVE_CHORDS = ["Dm", "Bb", "Gm7", "A7sus4"];
perc.addNote(CRASH, b(93, 0), 2.8, 120);

violin.rampCC(11, b(93, 0), b(97, 0), 118, 60, 0.5);
flute.rampCC(11, b(93, 0), b(97, 0), 114, 62, 0.5);
trumpet.rampCC(11, b(93, 0), b(95, 0), 114, 72, 0.5);
horns.rampCC(11, b(93, 0), b(97, 0), 114, 60, 0.5);
trombone.rampCC(11, b(93, 0), b(95, 0), 112, 60, 0.5);
choir.rampCC(11, b(93, 0), b(97, 0), 114, 45, 0.5);
strings.rampCC(11, b(93, 0), b(101, 0), 112, 52, 1.0);
tremolo.rampCC(11, b(93, 0), b(101, 0), 104, 26, 1.0);
cello.rampCC(11, b(93, 0), b(101, 0), 108, 64, 1.0);
oboe.rampCC(11, b(95, 0), b(99, 0), 82, 60, 0.5);

violin.addNote("D6", b(93, 0), 2.8, 114);
violin.addNote("F5", b(94, 0), 1.9, 98);
violin.addNote("D5", b(94, 2.0), 0.9, 90);
flute.addNote("D6", b(93, 0), 2.8, 110);
flute.addNote("F5", b(94, 0), 2.8, 92);
trumpet.addNote("D5", b(93, 0), 2.6, 112);

oboe.addNote("G4", b(95, 0), 0.95, 80);
oboe.addNote("F4", b(95, 1.0), 0.95, 76);
oboe.addNote("G4", b(95, 2.0), 0.95, 74);
oboe.addNote("A4", b(96, 0), 1.9, 76);
oboe.addNote("E4", b(96, 2.0), 0.9, 70);
oboe.addNote("D4", b(97, 0), 2.6, 66);

piano.setCC(64, b(95, 0.05), 100);
piano.setCC(64, b(96, 2.85), 0);
piano.setCC(64, b(97, 0.05), 100);
piano.setCC(64, b(98, 2.85), 0);
piano.addChord(["G2", "D3", "Bb3", "F4", "G4"], b(95, 0), 2.8, 72, 0.05);
piano.addChord(["A2", "E3", "G3", "D4", "A4"], b(96, 0), 1.8, 70, 0.05);
piano.addChord(["A2", "E3", "G3", "C#4", "E4"], b(96, 2.0), 0.9, 64, 0.04);
piano.addChord(["D2", "A2", "D3", "F4", "A4"], b(97, 0), 2.8, 62, 0.06);

for (let i = 0; i < 4; i++) {
  const bar = 93 + i;
  const ch = RESOLVE_CHORDS[i];
  const c = CHORDS[ch];
  const v = 108 - i * 10;

  strings.addChord(c.mid.slice(0, 3), b(bar, 0), 2.9, vel(v - 8));
  addHarpWaltz(bar, ch, vel(v - 10), i < 2 ? "rising" : "swirl");
  addWaltzPizz(bar, ch, vel(v - 8));
  contrabass.addNote(c.bass, b(bar, 0), 2.7, vel(v - 6));
  cello.addNote(c.low[0], b(bar, 0), 2.7, vel(v - 8));
  choir.addChord(c.mid.slice(0, 3), b(bar, 0), 2.8, vel(v - 12));
  horns.addChord([c.low[1], c.mid[0]], b(bar, 0), 2.8, vel(v - 6));

  if (i < 2) {
    trombone.addChord([safeTromboneBass(c.bass), c.low[1]], b(bar, 0), 2.7, vel(v - 8));
    perc.addNote(BD, b(bar, 0), 0.5, vel(v));
    const timpPitch = c.bass.replace("1", "2");
    addTimpaniWaltz(bar, timpPitch, vel(v - 6), false);
  }
}

// Bars 97–104: Two continuous Dm–Em–F–Em windmill cycles wrapping seamlessly into Bar 1 (Dm)
const CODA_CHORDS = ["Dm", "Em", "F", "Em", "Dm", "Em", "F", "Em"];
tremolo.addChord(["A5", "D6"], b(97, 0), 23.8, 52);

for (let i = 0; i < 8; i++) {
  const bar = 97 + i;
  const ch = CODA_CHORDS[i];
  const c = CHORDS[ch];
  const baseV = Math.round(70 - i * 2);

  celesta.addNote(midi(c.mid[0]) + 12, b(bar, 0), 0.9, vel(baseV, 6));
  celesta.addNote(midi(c.mid[1]) + 12, b(bar, 1.0), 0.9, vel(baseV, -2));
  celesta.addNote(midi(c.mid[2]) + 12, b(bar, 2.0), 0.9, vel(baseV, 2));
  addHarpWaltz(bar, ch, Math.round(64 - i * 1.7), "swirl");
  addWaltzPizz(bar, ch, Math.round(66 - i * 1.7));

  if (i < 4) {
    strings.addChord(c.mid.slice(0, 3), b(bar, 0), 2.8, vel(64 - i * 6));
    contrabass.addNote(c.bass, b(bar, 0), 2.6, vel(66 - i * 5));
    cello.addNote(c.low[1], b(bar, 0), 2.6, vel(64 - i * 5));
  }
}

// Match loop-out CC values at Beat 312 to Beat 0 so looping wraps cleanly
for (const [t, v] of START_CC11.entries()) {
  t.setCC(11, TOTAL_BEATS, v);
}
piano.setCC(64, TOTAL_BEATS, 0);

// ---------------------------------------------------------------------------
// Assemble SharedProject
// ---------------------------------------------------------------------------
const project = {
  title: "Song of Storms (Orchestral)",
  comment: [
    "Dramatic orchestral arrangement of Koji Kondo's *Song of Storms* (Ocarina of Time), 3/4 waltz at 168 BPM.",
    "",
    "### Form (104 bars)",
    "- **Intro (1–8):** Eerie D Dorian windmill vamp (`Dm–Em–F–Em`) on celesta, harp, pizzicato, and distant tremolo wind.",
    "- **Theme I (9–24):** Faithful statement on oboe with cello counter-melody; flute, violin, horns, and timpani lift the repeat.",
    "- **Pre-Chorus / Development (25–36):** New melodic sequence spun from the motif (`Dm–Gm–C–F–Bb–Gm7–Edim7–A7`) with hemiola horn punches.",
    "- **Theme II (37–52):** Arranged D minor melody with ornamental turns and a soaring `G5` peak, then an abrupt hushed drop at bar 52.",
    "- **Eye of the Storm (53–76):** 24-bar chamber-to-symphonic arc — Grand Piano & Cello duet (53–60), lush String Ensemble bloom (61–68), and symphonic surge pivoting through `C7b9` into F minor (69–76).",
    "- **Storm Climax (77–92):** Arranged F minor tutti with choir, full brass, and percussion peaking at `Bb5`, returning via `Edim7 -> A7b9`.",
    "- **Resolution & Loop Turnaround (93–104):** Compact D minor release settling into two continuous `Dm–Em–F–Em` windmill cycles that wrap straight back into bar 1.",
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
    { beat: b(25), label: "Pre-Chorus (Development)" },
    { beat: b(37), label: "Theme II (First Surge)" },
    { beat: b(53), label: "Eye of the Storm (Piano & Cello)" },
    { beat: b(61), label: "Eye of the Storm (Strings Bloom)" },
    { beat: b(69), label: "Eye of the Storm (Surge)" },
    { beat: b(77), label: "Climax (F Minor Tempest)" },
    { beat: b(93), label: "Resolution & Loop" },
  ],
  midiTracks: [
    flute, oboe, bassoon,
    trumpet, horns, trombone,
    choir, piano, celesta, harp,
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
