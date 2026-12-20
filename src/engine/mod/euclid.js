// Евклидов ритм: `pulses` ударов как можно равномернее по `steps` шагам.
// Число ударов модулируется: pulses 0…1 растягивается на 0…steps.
//
// spec: { steps, stepsPerBar, pulses (0…1), rotate }
// Выход: плотность 0…1, gate — удар на текущем шаге,
// trigger — только в первый тик шага с ударом (для запуска голосов).

function euclidHit(step, pulses, steps) {
  if (pulses <= 0) return 0
  // Алгоритм Брезенхема даёт тот же рисунок, что и алгоритм Бьорклунда
  return Math.floor((step * pulses) / steps) !==
    Math.floor(((step - 1) * pulses) / steps)
    ? 1
    : 0
}

function createEuclid(spec) {
  const steps = spec.steps
  const stepsPerBar = spec.stepsPerBar
  const rotate = spec.rotate ?? 0
  let lastStep = null

  return {
    params: { pulses: spec.pulses ?? 0.25 },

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
