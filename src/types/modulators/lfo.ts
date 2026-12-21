import * as z from 'zod'

import { Bars, Unit } from '../../schema/primitives.ts'
import { defineModulator, type ModulatorFields, type ModulatorInstance } from '../define.ts'

// Формы LFO — те же, что в shapes
const LfoShape = z.enum(['sine', 'triangle', 'saw', 'ramp', 'square'])

const fields = {
  shape: LfoShape,
  // Период в тактах
  period: Bars,
  // Сдвиг фазы в долях периода
  phase: z.number().min(-1).max(1).optional(),
  depth: Unit.optional()
}

// LFO, привязанный к тактам. Чистая функция времени: значение в любой момент
// вычисляется без состояния, поэтому звук и картинка всегда совпадают.
//
// spec: { shape, period (такты), phase (сдвиг 0…1), depth (0…1) }
// Выход: 0…1. depth сжимает размах вокруг середины 0.5.

const shapes: Record<string, (p: number) => number> = {
  // Начинается с минимума: удобно, чтобы дуги стартовали «из тишины»
  sine: (p) => 0.5 - 0.5 * Math.cos(2 * Math.PI * p),
  triangle: (p) => (p < 0.5 ? 2 * p : 2 - 2 * p),
  saw: (p) => p,
  ramp: (p) => 1 - p,
  square: (p) => (p < 0.5 ? 1 : 0)
}

function createLfo(spec: ModulatorFields<typeof fields>): ModulatorInstance {
  const shape = shapes[spec.shape]
  if (!shape) throw new Error(`lfo ${spec.id}: неизвестная форма ${spec.shape}`)

  const period = spec.period
  const offset = spec.phase ?? 0

  return {
    compute(bars, params) {
      const raw = bars / period + offset
      const phase = raw - Math.floor(raw)
      const value = 0.5 + (shape(phase) - 0.5) * params.depth

      return { value, phase, gate: phase < 0.5 ? 1 : 0 }
    },

    reset() {}
  }
}

export { createLfo, shapes }

export default defineModulator({
  type: 'lfo',
  view: 'phasor',
  glyph: 'spec.shape',
  describe: 'LFO, привязанный к тактам: синус, треугольник, пила, обратная пила или меандр с периодом в тактах. Чистая функция времени.',
  fields,
  params: { depth: { field: 'depth', default: 1, describe: 'Размах вокруг середины 0.5' } },
  create: createLfo
})
