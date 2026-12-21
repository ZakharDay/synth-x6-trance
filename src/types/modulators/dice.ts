import { createRandom, seedFor } from '../../engine/random.ts'
import * as z from 'zod'

import { Unit } from '../../schema/primitives.ts'
import { defineModulator, type ModulatorContext, type ModulatorFields, type ModulatorInstance } from '../define.ts'

const fields = {
  stepsPerBar: z.number().int().positive(),
  chance: Unit.optional()
}

// Кубик: на каждом шаге с вероятностью `chance` выпадает событие —
// gate и новое случайное значение (его потом квантуют в ноту).
//
// spec: { stepsPerBar, chance (0…1) }

function createDice(spec: ModulatorFields<typeof fields>, { seed }: ModulatorContext): ModulatorInstance {
  const stepsPerBar = spec.stepsPerBar
  const ownSeed = seedFor(seed, spec.id)

  let random = createRandom(ownSeed)
  let lastStep: number | null = null
  let value = 0

  function reset() {
    random = createRandom(ownSeed)
    lastStep = null
    value = random()
  }

  reset()

  return {
    compute(bars, params) {
      const step = Math.floor(bars * stepsPerBar)
      let gate = 0

      if (step !== lastStep) {
        // Бросаем кубик ровно один раз на шаг
        const roll = random()
        const next = random()

        if (roll < params.chance) {
          value = next
          gate = 1
        }

        lastStep = step
      }

      return { value, phase: bars * stepsPerBar - step, gate, trigger: gate === 1 }
    },

    reset
  }
}

export { createDice }

export default defineModulator({
  type: 'dice',
  view: 'dice',
  describe: 'Кубик: на каждом шаге с вероятностью chance выпадает событие и новое случайное значение.',
  fields,
  params: { chance: { field: 'chance', default: 0.1, describe: 'Вероятность события на шаге' } },
  create: createDice
})
