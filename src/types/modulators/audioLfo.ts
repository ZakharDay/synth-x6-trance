import { Unit, Range } from '../../schema/primitives.ts'
import { defineModulator, type ModulatorFields, type ModulatorInstance } from '../define.ts'

const fields = {
  // Диапазон частоты, Гц
  hz: Range,
  rate: Unit.optional()
}

// LFO на скорости аудио (десятки Гц). Сам осциллятор живёт внутри голоса
// (Tone.LFO), а здесь вычисляется только его управляемая скорость.
//
// spec: { hz: [мин, макс], rate (0…1) }
// Выход: нормированная скорость 0…1, hz — скорость в герцах.

function createAudioLfo(spec: ModulatorFields<typeof fields>): ModulatorInstance {
  const [minHz, maxHz] = spec.hz

  return {
    compute(bars, params, values, time) {
      const hz = minHz + (maxHz - minHz) * params.rate
      // Фаза — только для отрисовки, по реальному времени
      const phase = (time * hz) % 1

      return { value: params.rate, phase, hz }
    },

    reset() {}
  }
}

export { createAudioLfo }

export default defineModulator({
  type: 'audioLfo',
  view: 'phasor',
  describe: 'LFO на скорости звука (десятки Гц); сам осциллятор живёт в голосе, здесь — управляемая скорость.',
  fields,
  params: { rate: { field: 'rate', default: 0.5, describe: 'Скорость внутри диапазона hz' } },
  create: createAudioLfo
})
