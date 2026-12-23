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
  depth: Unit.optional(),
  speed: Unit.optional()
}

// LFO, привязанный к тактам. Чистая функция времени: значение в любой момент
// вычисляется без состояния, поэтому звук и картинка всегда совпадают.
//
// spec: { shape, period (такты), phase (сдвиг 0…1), depth (0…1), speed (0…1) }
// Выход: 0…1. depth сжимает размах вокруг середины 0.5.

const shapes: Record<string, (p: number) => number> = {
  // Начинается с минимума: удобно, чтобы дуги стартовали «из тишины»
  sine: (p) => 0.5 - 0.5 * Math.cos(2 * Math.PI * p),
  triangle: (p) => (p < 0.5 ? 2 * p : 2 - 2 * p),
  saw: (p) => p,
  ramp: (p) => 1 - p,
  square: (p) => (p < 0.5 ? 1 : 0)
}

// Скорость 0…1 → множитель 1/4, 1/2, 1, 2, 4. Ступени кратны двум, поэтому
// на любой скорости волна остаётся на сетке тактов, а расчёт — чистой
// функцией времени: историю переключений помнить не нужно
function speedFactor(speed: number): number {
  return 2 ** Math.round((speed - 0.5) * 4)
}

function createLfo(spec: ModulatorFields<typeof fields>): ModulatorInstance {
  const shape = shapes[spec.shape]
  if (!shape) throw new Error(`lfo ${spec.id}: неизвестная форма ${spec.shape}`)

  const period = spec.period
  const offset = spec.phase ?? 0

  return {
    compute(bars, params) {
      const speed = speedFactor(params.speed)
      const raw = (bars * speed) / period + offset
      const phase = raw - Math.floor(raw)
      const value = 0.5 + (shape(phase) - 0.5) * params.depth

      return { value, phase, gate: phase < 0.5 ? 1 : 0, speed }
    },

    reset() {}
  }
}

export { createLfo, shapes }

export default defineModulator({
  type: 'lfo',
  view: 'phasor',
  glyph: 'spec.shape',
  describe: [
    'LFO, привязанный к тактам: волна с периодом `period` тактов. Чистая функция времени.',
    'Откуда стартует форма при `phase: 0`: `sine` и `triangle` — с минимума, вершина в половине периода; `saw` растёт от 0 до 1; `ramp` падает от 1 до 0; `square` — половину периода 1, потом 0.',
    '`phase` — сдвиг в долях периода: 0.25 начинает волну с четверти, то есть всё происходит на четверть периода раньше, отрицательный — позже. Чтобы вершина синуса или треугольника пришлась на такт T (счёт с нуля): `phase = 0.5 − T / period`; если вышло меньше −1, прибавить 1. Пример: период 128, вершина на такте 80 — `phase: -0.125`.',
    '`speed` переключает скорость ступенями вдвое, чтобы волна не сходила с сетки: 0 — вчетверо медленнее, 0.25 — вдвое медленнее, 0.5 — как в `period`, 0.75 — вдвое быстрее, 1 — вчетверо быстрее. Чтобы скорость менялась сама, ведите в неё другой модулятор.'
  ].join('\n\n'),
  fields,
  params: {
    depth: { field: 'depth', default: 1, describe: 'Размах вокруг середины 0.5' },
    speed: { field: 'speed', default: 0.5, describe: 'Скорость ступенями вдвое: 0.5 — как в period' }
  },
  create: createLfo
})
