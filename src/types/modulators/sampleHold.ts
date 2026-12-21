import * as z from 'zod'

import { Bars, Id } from '../../schema/primitives.ts'
import { defineModulator, type ModulatorFields, type ModulatorInstance } from '../define.ts'

const fields = {
  // У каких модуляторов берёт значение (среднее)
  sources: z.array(Id).min(1),
  // Раз в сколько тактов берёт новое значение
  interval: Bars
}

// Sample & Hold: на каждой границе интервала снимает значение источника
// (или среднее нескольких источников) и держит его до следующей границы.
//
// spec: { sources: ['wave', 'drift'], interval (такты) }

function createSampleHold(spec: ModulatorFields<typeof fields>): ModulatorInstance {
  const interval = spec.interval
  const sources = spec.sources

  let heldSlot: number | null = null
  let held = 0

  return {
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

export default defineModulator({
  type: 'sampleHold',
  view: 'hold',
  glyph: 'steps',
  describe: 'Sample & Hold: раз в interval тактов берёт значение источников и держит его до следующего раза.',
  fields,
  params: {},
  create: createSampleHold
})
