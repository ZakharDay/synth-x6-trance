import * as z from 'zod'

// Общие кирпичики схемы патча.
//
// Схема описывает форму и допустимые значения. Связи между частями патча
// (существует ли модулятор, на который ссылается связь, и т. п.) проверяет
// отдельный модуль — check.ts.

// Сообщения zod — по-русски
z.config(z.locales.ru())

// Имя сущности в патче: модулятор, голос, шина, фаза, грув.
// Латиница и цифры, начинается с буквы — на нём держатся ссылки и зёрна случайности
export const Id = z
  .string()
  .regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, 'id: латиница и цифры, начинается с буквы (например, acid, shHarmony)')

// Нота с октавой: C2, F#1, A#5
export const NoteName = z.string().regex(/^[A-G]#?-?\d$/, 'нота с октавой: C2, F#1, A#5')

// Название ноты без октавы (тоника патча)
export const PitchClass = z.enum(['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'])
export type PitchClass = z.output<typeof PitchClass>

// Лады, которые знает движок (src/engine/music.ts)
export const ScaleName = z.enum([
  'minor',
  'phrygianDominant',
  'islandMinor',
  'major',
  'dorian',
  'phrygian',
  'lydian',
  'mixolydian',
  'harmonicMinor',
  'minorPentatonic',
  'majorPentatonic'
])
export type ScaleName = z.output<typeof ScaleName>

// Время в тактах: 1 — такт, 1/4 — доля, 1/16 — шестнадцатая
export const Bars = z.number().positive()

// Громкость в дБ
export const Db = z.number().min(-90).max(24)

// Нормированное значение 0…1
export const Unit = z.number().min(0).max(1)

// Панорама −1…1
export const Pan = z.number().min(-1).max(1)

// Путь параметра: 'модуль.параметр' — acid.cutoff, tide.depth, send.delay
export const ParamPath = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]*\.[a-zA-Z][a-zA-Z0-9_]*$/, "путь вида 'модуль.параметр'")

// Слой дирижёра: голос или его дорожка — clap, hats.closed
export const LayerKey = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)?$/, "слой: 'голос' или 'голос.дорожка'")

// Диапазон [от, до]
export const Range = z.tuple([z.number(), z.number()])

// Отрезок тактов цикла [начало, конец)
export const BarSpan = z.tuple([z.number().min(0), z.number().positive()])

// Плитка на стене: [колонка, ряд, ширина, высота] в ячейках сетки
export const Cell = z.tuple([z.number().min(0), z.number().int().min(0), z.number().int().positive(), z.number().int().positive()])

// Сообщение для неизвестного type в объединении по типам (модуляторы, голоса)
export function unknownType(kind: string, known: string[]) {
  return (issue: { input?: unknown }) => {
    const input = issue.input as { type?: unknown } | undefined
    const type = input && typeof input === 'object' ? input.type : input
    return `неизвестный тип ${kind} «${String(type)}». Есть: ${known.join(', ')}.`
  }
}
