# Half the Rain

Liquid drum and bass with neo-soul harmony in A flat major, at 172 BPM, 136 bars, about 3:10. Claude Opus 5.6 composed it on 2026-12-31 from the brief below and Toy MIDI's agent docs. It is the first piece here by that model.

- [`project.json`](project.json): the piece
- [`generate.mjs`](generate.mjs): the script that writes it

## Brief

> Compose a liquid drum and bass piece with neo-soul harmony for Toy MIDI, around 172 BPM, that feels half as fast as it is.
>
> - **Harmony:** rich extended chords with smooth voice leading, including one real departure from the home key.
> - **Bass:** a second melody, not just roots.
> - **Drums:** a breakbeat that keeps changing, with ghost notes and fills that lead into sections.
> - **Form:** a hook that returns changed, a breakdown that strips down to the chords, and a second drop with something the first didn't have.
> - **Density:** denser than a live band would play, with extra layers where a General MIDI render would sound thin.
>
> Instrumentation is your choice.

## Form

| Bars | Section | What happens |
|---|---|---|
| 1–16 | Intro | Rhodes and pad, then bass and a light break. From bar 9 the vibraphone plays only the hook's leaps. |
| 17–32 | Drop 1, hook | The whole hook on the lead. The vibraphone doubles it an octave up from bar 25. |
| 33–48 | Vamp | F Dorian. The bass has the melody. The drums start at half time and turn into a break. |
| 49–56 | Breakdown | E major, Rhodes alone, after a noise sweep. |
| 57–64 | Breakdown, slow hook | The hook's leap at half speed on piano and vibraphone. |
| 65–72 | Build | Over an A flat pedal. The leaps get closer together, and the last two beats are nearly empty. |
| 73–88 | Drop 2, hook | The same melody over new chords, with harmony voices, brass, and a low-octave bass. |
| 89–96 | Trades | Bass and vibraphone take two bars each. |
| 97–104 | E major | The breakdown's key returns with the full band and half-time drums. |
| 105–120 | Last hook | The first harmony returns, under a high string line that climbs while the hook falls. |
| 121–136 | Outro | The layers leave, and the piece ends on A flat. |

## How it is built

The hook, the harmony, and the bass come from one idea, and the form varies it.

- **The hook is a leap from a chord's third to its ninth.** In bars 17–24 those ninths fall E flat, D, D flat, C while the bass falls D flat, C, B, B flat, so the tune and the bass move in parallel.
- **The hook returns over other chords.** In bars 73–80 the notes of the melody stay the same, but the bass falls G flat, F, E, E flat. The leap's top note becomes the thirteenth of each chord instead of the ninth.
- **The key change uses shared chords.** D flat minor 9 at bar 47 is also C sharp minor 9, the sixth chord of E major. G sharp minor 9 at bar 65 is also A flat minor 9, which leads back. The second visit leaves the same way at bar 103.
- **The half-time feel comes from the slow parts.** Most chords last one or two bars, the melody moves mainly in eighths and longer notes, and bars 33–36 and 97–103 put the snare on beat 3 under fast hats.
- **The low octave of the bass is kept back.** In drop 1 the bass goes below B flat 1 only on two downbeats of the vamp. Drop 2 opens with it on every step of the falling line.
- **Extra layers fill the render.** These are a second electric piano that answers the Rhodes, a pad, voices, strings, a muted guitar line, a pluck arpeggio, an electronic kit under the main kit, and a finger bass doubled by a synth bass.

## Checks

These came from a headless render through the app's `renderMix`, because the model cannot hear the piece.

- **Levels:** the first render had the hats and percussion buried, so each track's gain was set from its measured loudness per section. The brief did not ask for this level check. The lead is the loudest pitched part above 250 Hz in the three hook sections, which matters on a phone speaker.
- **Clashes:** a script listed long notes a semitone or a minor ninth above a chord tone. It led to changes in the harmony voices, the high strings, and two bass notes. The third against the ninth in the hook's first notes was left in, because it is part of the idea.

## Toy MIDI doc gaps

- **Loudness of presets and kits:** the docs give starting reverb sends but no starting gains. The hi-hats of the Standard kit needed a much higher gain than its kick and snare.
- **Controllers on Toy MIDI's own synth:** the docs do not say which ones it follows. A test render showed that it follows pitch bend and CC 11. CC 1 was not tested.
- **Drum maps:** the docs list the kits but not which note plays which sound, or whether a kit has the extra Roland notes, such as the shaker on 82.
- **Pitch bend during a glide:** the docs do not say how the two combine on a mono synth. The vibrato here starts after each glide has ended.
