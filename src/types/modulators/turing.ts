import { createRandom, seedFor } from '../../engine/random.ts'
import * as z from 'zod'

import { Unit } from '../../schema/primitives.ts'
import { defineModulator, type ModulatorContext, type ModulatorFields, type ModulatorInstance } from '../define.ts'

const fields = {
  // Длина регистра в битах
  length: z.number().int().min(2).max(32),
  stepsPerBar: z.number().int().positive(),
  chance: Unit.optional()
}

// Turing machine: сдвиговый регистр из `length` бит, который двигается
// на каждом шаге. Выпадающий бит возвращается в начало, но с вероятностью
// `chance` переворачивается. chance = 0 — петля застыла, чем больше —
// тем быстрее мутирует рисунок.
//
// spec: { length (бит), stepsPerBar, chance (0…1) }
// Выход: значение регистра 0…1, gate — текущий бит.

function createTuring(spec: ModulatorFields<typeof fields>, { seed }: ModulatorContext): ModulatorInstance {
  const length = spec.length
  const stepsPerBar = spec.stepsPerBar
  const ownSeed = seedFor(seed, spec.id)

  let random = createRandom(ownSeed)
  let bits: number[] = []
  let lastStep: number | null = null

  function reset() {
    random = createRandom(ownSeed)
    bits = Array.from({ length }, () => (random() < 0.5 ? 1 : 0))
    lastStep = null
  }

  reset()

  function registerValue() {
    let value = 0
    let weight = 0.5

    for (let i = 0; i < length; i++) {
      value += bits[i] * weight
      weight /= 2
    }

    return value / (1 - Math.pow(0.5, length))
  }

  return {
    compute(bars, params) {
      const step = Math.floor(bars * stepsPerBar)

      if (lastStep === null) {
        lastStep = step
      }

      const advanced = lastStep < step

      // Догоняем пропущенные шаги, чтобы регистр не зависел от частоты тиков
      while (lastStep < step) {
        let bit = bits[length - 1]
        if (random() < params.chance) bit = 1 - bit
        bits.pop()
        bits.unshift(bit)
        lastStep++
      }

      return {
        value: registerValue(),
        phase: (step % length) / length,
        gate: bits[0],
        trigger: advanced && bits[0] === 1,
        bits
      }
    },

    reset
  }
}

export { createTuring }

export default defineModulator({
  type: 'turing',
  view: 'bits',
  describe: 'Turing machine: кольцевой регистр из length бит, сдвигается каждый шаг; выпадающий бит с вероятностью chance переворачивается — петля медленно мутирует.',
  fields,
  params: { chance: { field: 'chance', default: 0.05, describe: 'Вероятность перевернуть выпадающий бит' } },
  create: createTuring
})
