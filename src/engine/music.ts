import type { PitchClass, ScaleName } from '../schema/primitives.ts'

// Модульные утилиты для голосов и conductor.

// Тональность: тоника и лад
export type Key = { root: PitchClass; scale: ScaleName }
// Лад в диапазоне нот [low, high] (MIDI) — для квантайзера
export type NoteRange = Key & { low: number; high: number }

const NOTE_NAMES: PitchClass[] = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

const SCALES: Record<ScaleName, number[]> = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  phrygianDominant: [0, 1, 4, 5, 7, 8, 10],
  // Минор с краской фригийского доминантного лада: Db и E как проходящие
  islandMinor: [0, 1, 2, 3, 4, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  // Пентатоники — для случайных нот (meta.scale): в них нет полутонов
  minorPentatonic: [0, 3, 5, 7, 10],
  majorPentatonic: [0, 2, 4, 7, 9]
}

function noteToMidi(name: string): number {
  const match = /^([A-G]#?)(-?\d)$/.exec(name)
  if (!match) throw new Error(`Не нота: ${name}`)
  return NOTE_NAMES.indexOf(match[1] as PitchClass) + (Number(match[2]) + 1) * 12
}

function midiToNote(midi: number): string {
  return `${NOTE_NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`
}

// Квантайзер: значение 0…1 → нота лада в диапазоне [low, high] (MIDI)
function quantize(value: number, { root, scale, low, high }: NoteRange): number {
  const degrees = SCALES[scale]
  const rootClass = NOTE_NAMES.indexOf(root)
  const notes: number[] = []

  for (let midi = low; midi <= high; midi++) {
    const pitchClass = (midi - rootClass + 120) % 12
    if (degrees.includes(pitchClass)) notes.push(midi)
  }

  const index = Math.min(notes.length - 1, Math.floor(value * notes.length))
  return notes[Math.max(0, index)]!
}

// Диатоническая ступень: от ноты base (MIDI, обязана лежать в ладу)
// пройти degree ступеней лада вверх или вниз. Для 7-ступенного лада
// degree 2 — терция, 4 — квинта, 7 — октава.
function degreeToMidi(base: number, degree: number, { root, scale }: Key): number {
  const degrees = SCALES[scale]
  const rootClass = NOTE_NAMES.indexOf(root)
  const relative = (((base - rootClass) % 12) + 12) % 12
  const index = degrees.indexOf(relative)

  // Нота вне лада: двигаемся по полутонам, чтобы не упасть
  if (index < 0) return base + degree

  const total = index + degree
  const octave = Math.floor(total / degrees.length)
  const position = ((total % degrees.length) + degrees.length) % degrees.length

  return base - relative + degrees[position] + 12 * octave
}

// Компаратор с гистерезисом, чтобы не дребезжал на пороге
function createComparator(threshold: number, hysteresis = 0.02) {
  let state = 0

  return function compare(value: number) {
    if (state === 0 && value > threshold + hysteresis) state = 1
    if (state === 1 && value < threshold - hysteresis) state = 0
    return state
  }
}

// Slew: плавное приближение к цели, rate — доля пути за вызов
function createSlew(rate: number, initial = 0) {
  let current = initial

  return function slew(target: number) {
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
  degreeToMidi,
  createComparator,
  createSlew
}
