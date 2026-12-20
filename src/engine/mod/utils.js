// Модульные утилиты для голосов и conductor.

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  phrygianDominant: [0, 1, 4, 5, 7, 8, 10],
  // Минор с краской фригийского доминантного лада: Db и E как проходящие
  islandMinor: [0, 1, 2, 3, 4, 5, 7, 8, 10]
}

function noteToMidi(name) {
  const match = /^([A-G]#?)(-?\d)$/.exec(name)
  if (!match) throw new Error(`Не нота: ${name}`)
  return NOTE_NAMES.indexOf(match[1]) + (Number(match[2]) + 1) * 12
}

function midiToNote(midi) {
  return `${NOTE_NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`
}

// Квантайзер: значение 0…1 → нота лада в диапазоне [low, high] (MIDI)
function quantize(value, { root, scale, low, high }) {
  const degrees = SCALES[scale]
  const rootClass = NOTE_NAMES.indexOf(root)
  const notes = []

  for (let midi = low; midi <= high; midi++) {
    const pitchClass = (midi - rootClass + 120) % 12
    if (degrees.includes(pitchClass)) notes.push(midi)
  }

  const index = Math.min(notes.length - 1, Math.floor(value * notes.length))
  return notes[Math.max(0, index)]
}

// Компаратор с гистерезисом, чтобы не дребезжал на пороге
function createComparator(threshold, hysteresis = 0.02) {
  let state = 0

  return function compare(value) {
    if (state === 0 && value > threshold + hysteresis) state = 1
    if (state === 1 && value < threshold - hysteresis) state = 0
    return state
  }
}

// Slew: плавное приближение к цели, rate — доля пути за вызов
function createSlew(rate, initial = 0) {
  let current = initial

  return function slew(target) {
    current += (target - current) * rate
    return current
  }
}

export {
  NOTE_NAMES,
  SCALES,
  noteToMidi,
  midiToNote,
  quantize,
  createComparator,
  createSlew
}
