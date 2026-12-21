import * as z from 'zod'

import { Id, NoteName } from './primitives.ts'

// Грувы: дорожка гармонии + паттерны голосов. Шаг — шестнадцатая.
// Подробно о записи паттернов — комментарий в начале src/engine/sequencer.ts.

const steps = (text: string) => text.replace(/\s+/g, '')
const tokens = (text: string) => text.trim().split(/\s+/)

// Ударный: X акцент, x обычный, o тихий, . пауза
const DrumSteps = z
  .string()
  .refine((s) => /^[Xxo.]+$/.test(steps(s)), 'шаги ударного: X акцент, x обычный, o тихий, . пауза')

// Высота на каждый шаг ударного: сдвиг в полутонах от корня или . (без сдвига)
const Pitches = z
  .string()
  .refine((s) => tokens(s).every((t) => /^(-?\d+|\.)$/.test(t)), "высоты: число полутонов или '.' на каждый шаг")

// Мелодия: ступень (3, 1b, 2#), ^ акцент, ~ глайд, - продлить, . пауза
const MELODIC_TOKEN = /^(-?\d+[#b]?[\^~]*|-|\.)$/
const MelodicTokens = z.string().superRefine((s, ctx) => {
  const bad = tokens(s).find((t) => !MELODIC_TOKEN.test(t))
  if (bad) {
    ctx.addIssue({
      code: 'custom',
      message: `непонятный токен «${bad}»: ступень (3, 1b, 2#), ^ акцент, ~ глайд, - продлить, . пауза`
    })
  }
})

// Аккорд: x взять, - держать, . пауза
const ChordSteps = z.string().refine((s) => /^[x.-]+$/.test(steps(s)), 'шаги аккорда: x взять, - держать, . пауза')

const DrumObject = z.strictObject({
  steps: DrumSteps,
  pitches: Pitches.optional(),
  notes: z.record(z.string(), z.number()).optional()
})

const Melodic = z.strictObject({
  tokens: MelodicTokens.optional(),
  variants: z.array(MelodicTokens).min(1).optional(),
  // Модулятор выбирает вариант
  select: Id.optional(),
  // Варианты по порядку от начала фазы: true или свой порядок (номера с нуля)
  cycle: z.union([z.literal(true), z.array(z.number().int().min(0))]).optional(),
  octave: z.number().int().min(0).max(8).optional(),
  // false — ступени от тоники патча, а не от аккорда
  transpose: z.boolean().optional(),
  // Подписи вариантов в секвенсоре на стене
  labels: z.array(z.string()).optional(),
  // Вариант по умолчанию (номер с нуля) — как выбор в отладке
  defaultVariant: z.number().int().min(0).optional()
})

const Chord = z.strictObject({
  // Ступени аккорда от корня
  chord: z.array(z.number().int()).min(1),
  steps: ChordSteps,
  octave: z.number().int().min(0).max(8).optional(),
  velocity: z.number().min(0).max(1).optional()
})

const Arp = z.strictObject({
  arp: z.strictObject({
    steps: DrumSteps,
    degrees: z.array(z.number().int()).min(1).optional(),
    octave: z.number().int().min(0).max(8).optional(),
    octaves: z.number().int().min(1).max(4).optional(),
    modes: z.array(z.enum(['up', 'down', 'updown', 'converge'])).min(1).optional(),
    select: Id.optional()
  })
})

// Паттерн без деления по фазам
const PlainPattern = z.union([DrumSteps, Arp, Chord, Melodic, DrumObject])

// По фазам: в каждой фазе свой паттерн, в остальных — default
const ByPhase = z.strictObject({
  phases: z.record(Id, PlainPattern),
  default: PlainPattern.optional()
})

export const Pattern = z.union([ByPhase, PlainPattern])

export const Harmony = z.strictObject({
  chords: z.array(NoteName).min(1).optional(),
  variants: z.array(z.array(NoteName).min(1)).min(1).optional(),
  // Модулятор выбирает вариант прогрессии
  select: Id.optional(),
  barsPerChord: z.number().int().positive().optional()
})

export const Groove = z.strictObject({
  harmony: Harmony.optional(),
  // Ключ — голос или голос.дорожка ('hats.closed')
  patterns: z.record(z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)?$/), Pattern)
})

// Разбор для сквозных проверок: длина паттерна в шагах
export function patternLength(pattern: unknown): number | null {
  if (typeof pattern === 'string') return steps(pattern).length
  if (!pattern || typeof pattern !== 'object') return null
  const p = pattern as Record<string, any>
  if (p.arp) return steps(p.arp.steps).length
  if (p.chord) return steps(p.steps).length
  if (typeof p.steps === 'string') return steps(p.steps).length
  return null
}

export { steps as compactSteps, tokens as splitTokens }

export type DrumSpec = z.output<typeof DrumObject>
export type MelodicSpec = z.output<typeof Melodic>
export type ChordSpec = z.output<typeof Chord>
export type ArpSpec = z.output<typeof Arp>['arp']
export type ArpMode = NonNullable<ArpSpec['modes']>[number]
export type PatternSpec = z.output<typeof Pattern>
export type HarmonySpec = z.output<typeof Harmony>
export type GrooveSpec = z.output<typeof Groove>
