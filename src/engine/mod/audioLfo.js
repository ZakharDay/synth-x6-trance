// LFO на скорости аудио (десятки Гц). Сам осциллятор живёт внутри голоса
// (Tone.LFO), а здесь вычисляется только его управляемая скорость.
//
// spec: { hz: [мин, макс], rate (0…1) }
// Выход: нормированная скорость 0…1, hz — скорость в герцах.

function createAudioLfo(spec) {
  const [minHz, maxHz] = spec.hz

  return {
    params: { rate: spec.rate ?? 0.5 },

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
