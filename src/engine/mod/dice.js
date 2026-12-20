import { createRandom, seedFor } from '../random.js'

// Кубик: на каждом шаге с вероятностью `chance` выпадает событие —
// gate и новое случайное значение (его потом квантуют в ноту).
//
// spec: { stepsPerBar, chance (0…1) }

function createDice(spec, { seed }) {
  const stepsPerBar = spec.stepsPerBar
  const ownSeed = seedFor(seed, spec.id)

  let random
  let lastStep
  let value

  function reset() {
    random = createRandom(ownSeed)
    lastStep = null
    value = random()
  }

  reset()

  return {
    params: { chance: spec.chance ?? 0.1 },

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
