// Sample & Hold: на каждой границе интервала снимает значение источника
// (или среднее нескольких источников) и держит его до следующей границы.
//
// spec: { sources: ['wave', 'drift'], interval (такты) }

function createSampleHold(spec) {
  const interval = spec.interval
  const sources = spec.sources

  let heldSlot = null
  let held = 0

  return {
    params: {},
    sources,

    compute(bars, params, values) {
      const slot = Math.floor(bars / interval)
      let gate = 0

      if (slot !== heldSlot) {
        let sum = 0
        sources.forEach((id) => {
          sum += values[id]
        })
        held = sum / sources.length
        heldSlot = slot
        gate = 1
      }

      return { value: held, phase: bars / interval - slot, gate, trigger: gate === 1 }
    },

    reset() {
      heldSlot = null
      held = 0
    }
  }
}

export { createSampleHold }
