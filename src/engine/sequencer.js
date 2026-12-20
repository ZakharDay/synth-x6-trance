import { noteToMidi } from './mod/utils.js'
import { createHistory } from './history.js'

// Секвенсер: шаг — шестнадцатая. На каждом шаге выбирает грув (A/B),
// аккорд из дорожки гармонии и играет паттерны голосов.
//
// patch.grooves: {
//   A: {
//     harmony: { chords: ['C2'], barsPerChord: 1 },
//     patterns: {
//       kick: 'x... x... x... x...',
//       bass: { steps: '.xxx …', notes: { 61: -1 } },   // сдвиг в полутонах
//       'hats.open': '..x. ..x. ..x. ..x.'               // голос.дорожка
//     }
//   }
// }
//
// Символы шага: X — акцент (1), x — обычный (0.75), o — тихий (0.45),
// . — пауза. Пробелы для читаемости игнорируются. Паттерн зацикливается
// по своей длине, поэтому может быть длиннее такта (сбивки в конце фраз).

const STEPS_PER_BAR = 16
const VELOCITY = { X: 1, x: 0.75, o: 0.45 }

function parsePattern(source) {
  const spec = typeof source === 'string' ? { steps: source } : source
  const steps = spec.steps.replace(/\s+/g, '')

  for (const char of steps) {
    if (char !== '.' && !(char in VELOCITY)) {
      throw new Error(`Паттерн: неизвестный символ «${char}» в «${spec.steps}»`)
    }
  }

  return {
    length: steps.length,
    velocities: [...steps].map((char) => VELOCITY[char] ?? 0),
    notes: spec.notes ?? {}
  }
}

function parseGrooves(grooves) {
  const parsed = {}

  Object.entries(grooves).forEach(([id, groove]) => {
    const lanes = Object.entries(groove.patterns ?? {}).map(([key, source]) => {
      const [voice, lane] = key.split('.')
      return { key, voice, lane, pattern: parsePattern(source) }
    })

    parsed[id] = {
      id,
      chords: (groove.harmony?.chords ?? ['C2']).map(noteToMidi),
      chordNames: groove.harmony?.chords ?? ['C2'],
      barsPerChord: groove.harmony?.barsPerChord ?? 1,
      lanes
    }
  })

  return parsed
}

function createSequencer({ clock, structure, voices, grooves, phases }) {
  const parsed = parseGrooves(grooves)
  const grooveIds = Object.keys(parsed)
  const history = createHistory(256)

  lanesCheck()

  let override = null

  function lanesCheck() {
    Object.values(parsed).forEach((groove) => {
      groove.lanes.forEach(({ key, voice, lane }) => {
        if (!voices[voice]) {
          throw new Error(`Грув ${groove.id}: нет голоса ${voice} (${key})`)
        }
        if (lane && !(voices[voice].lanes ?? []).includes(lane)) {
          throw new Error(`Грув ${groove.id}: у голоса ${voice} нет дорожки ${lane}`)
        }
      })
    })
  }

  function grooveFor(position) {
    if (override) return override
    return phases[position.phaseIndex]?.groove ?? grooveIds[0]
  }

  function step(time) {
    const bars = clock.barsAt(time)
    const index = Math.round(bars * STEPS_PER_BAR)
    const bar = Math.floor(index / STEPS_PER_BAR)
    const position = structure.at(index / STEPS_PER_BAR)
    const groove = parsed[grooveFor(position)]

    const chordIndex = Math.floor(bar / groove.barsPerChord) % groove.chords.length
    const root = groove.chords[chordIndex]
    const stepSeconds = clock.barsToSeconds(1 / STEPS_PER_BAR)

    groove.lanes.forEach(({ voice, lane, pattern }) => {
      const local = index % pattern.length
      const velocity = pattern.velocities[local]
      if (!velocity) return

      voices[voice].trigger(time, {
        velocity,
        lane,
        note: root + (pattern.notes[local] ?? 0),
        step: stepSeconds
      })
    })

    history.push({
      time,
      groove: groove.id,
      chord: groove.chordNames[chordIndex],
      step: index
    })
  }

  return {
    grooveIds,
    step,
    setOverride: (id) => (override = id),
    getOverride: () => override,
    stateAt: history.at,
    reset: history.clear
  }
}

export { createSequencer, parsePattern, STEPS_PER_BAR }
