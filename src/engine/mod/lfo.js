// LFO, привязанный к тактам. Чистая функция времени: значение в любой момент
// вычисляется без состояния, поэтому звук и картинка всегда совпадают.
//
// spec: { shape, period (такты), phase (сдвиг 0…1), depth (0…1) }
// Выход: 0…1. depth сжимает размах вокруг середины 0.5.

const shapes = {
  // Начинается с минимума: удобно, чтобы дуги стартовали «из тишины»
  sine: (p) => 0.5 - 0.5 * Math.cos(2 * Math.PI * p),
  triangle: (p) => (p < 0.5 ? 2 * p : 2 - 2 * p),
  saw: (p) => p,
  ramp: (p) => 1 - p,
  square: (p) => (p < 0.5 ? 1 : 0)
}

function createLfo(spec) {
  const shape = shapes[spec.shape]
  if (!shape) throw new Error(`lfo ${spec.id}: неизвестная форма ${spec.shape}`)

  const period = spec.period
  const offset = spec.phase ?? 0

  return {
    params: { depth: spec.depth ?? 1 },

    compute(bars, params) {
      const raw = bars / period + offset
      const phase = raw - Math.floor(raw)
      const value = 0.5 + (shape(phase) - 0.5) * params.depth

      return { value, phase, gate: phase < 0.5 ? 1 : 0 }
    },

    reset() {}
  }
}

export { createLfo, shapes }
