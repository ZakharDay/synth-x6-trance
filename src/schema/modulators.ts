import * as z from 'zod'

import { Id, Bars, Unit, Range, ParamPath } from './primitives.ts'

// Модуляторы: каждый тип — свой набор полей. Выход любого модулятора 0…1.

const Base = {
  id: Id,
  // Подпись на стене
  name: z.string().optional(),
  // Что он делает или куда подключён — мелкая подпись на плитке
  label: z.string().optional()
}

export const LfoShape = z.enum(['sine', 'triangle', 'saw', 'ramp', 'square'])

const Lfo = z.strictObject({
  ...Base,
  type: z.literal('lfo'),
  shape: LfoShape,
  // Период в тактах
  period: Bars,
  // Сдвиг фазы в долях периода
  phase: z.number().min(-1).max(1).optional(),
  // Размах вокруг середины 0.5
  depth: Unit.optional()
})

const SmoothRandom = z.strictObject({
  ...Base,
  type: z.literal('smoothRandom'),
  period: Bars,
  depth: Unit.optional()
})

const SampleHold = z.strictObject({
  ...Base,
  type: z.literal('sampleHold'),
  // У каких модуляторов берёт значение (среднее)
  sources: z.array(Id).min(1),
  // Раз в сколько тактов берёт новое значение
  interval: Bars
})

const Turing = z.strictObject({
  ...Base,
  type: z.literal('turing'),
  // Длина регистра в битах
  length: z.number().int().min(2).max(32),
  stepsPerBar: z.number().int().positive(),
  // Вероятность перевернуть выпадающий бит
  chance: Unit.optional()
})

const Euclid = z.strictObject({
  ...Base,
  type: z.literal('euclid'),
  steps: z.number().int().min(2).max(64),
  stepsPerBar: z.number().int().positive(),
  // Доля заполненных шагов
  pulses: Unit.optional(),
  rotate: z.number().int().optional()
})

const Dice = z.strictObject({
  ...Base,
  type: z.literal('dice'),
  stepsPerBar: z.number().int().positive(),
  chance: Unit.optional()
})

const AudioLfo = z.strictObject({
  ...Base,
  type: z.literal('audioLfo'),
  // Диапазон частоты, Гц
  hz: Range,
  rate: Unit.optional()
})

export const Modulator = z.discriminatedUnion('type', [Lfo, SmoothRandom, SampleHold, Turing, Euclid, Dice, AudioLfo])

// Модулируемые параметры каждого типа (0…1) — на них можно подать связь
export const MODULATOR_PARAMS: Record<z.infer<typeof Modulator>['type'], string[]> = {
  lfo: ['depth'],
  smoothRandom: ['depth'],
  sampleHold: [],
  turing: ['chance'],
  euclid: ['pulses'],
  dice: ['chance'],
  audioLfo: ['rate']
}

// Связь: модулятор → параметр модулятора или голоса.
// bi (по умолчанию): ±amount; uni: 0…amount
export const Route = z.strictObject({
  from: Id,
  to: ParamPath,
  amount: z.number().min(-1).max(1),
  mode: z.enum(['bi', 'uni']).optional()
})
