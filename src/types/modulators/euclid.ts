import * as z from 'zod'

import { Unit } from '../../schema/primitives.ts'
import { defineModulator, type ModulatorFields, type ModulatorInstance } from '../define.ts'

const fields = {
  steps: z.number().int().min(2).max(64),
  stepsPerBar: z.number().int().positive(),
  pulses: Unit.optional(),
  rotate: z.number().int().optional()
}

// Евклидов ритм: `pulses` ударов как можно равномернее по `steps` шагам.
// Число ударов модулируется: pulses 0…1 растягивается на 0…steps.
//
// spec: { steps, stepsPerBar, pulses (0…1), rotate }
// Выход: плотность 0…1, gate — удар на текущем шаге,
// trigger — только в первый тик шага с ударом (для запуска голосов).

function euclidHit(step: number, pulses: number, steps: number) {
  if (pulses <= 0) return 0
  // Алгоритм Брезенхема даёт тот же рисунок, что и алгоритм Бьорклунда
  return Math.floor((step * pulses) / steps) !==
    Math.floor(((step - 1) * pulses) / steps)
    ? 1
    : 0
}

function createEuclid(spec: ModulatorFields<typeof fields>): ModulatorInstance {
  const steps = spec.steps
  const stepsPerBar = spec.stepsPerBar
  const rotate = spec.rotate ?? 0
  let lastStep: number | null = null

  return {
    compute(bars, params) {
      const pulses = Math.round(params.pulses * steps)
      const step = Math.floor(bars * stepsPerBar)
      const local = (((step + rotate) % steps) + steps) % steps
      const gate = euclidHit(local, pulses, steps)
      const isNewStep = step !== lastStep
      lastStep = step

      return {
        value: pulses / steps,
        phase: local / steps,
        gate,
        trigger: isNewStep && gate === 1,
        pulses
      }
    },

    reset() {
      lastStep = null
    }
  }
}

export { createEuclid, euclidHit }

export default defineModulator({
  type: 'euclid',
  view: 'ring',
  describe: 'Евклидов ритм: pulses ударов как можно равномернее по steps шагам; число ударов модулируется.',
  fields,
  params: { pulses: { field: 'pulses', default: 0.25, describe: 'Доля заполненных шагов' } },
  create: createEuclid
})
