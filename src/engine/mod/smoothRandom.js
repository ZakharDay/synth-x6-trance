import { hash01, seedFor } from '../random.js'

// Плавный случайный дрейф: случайные значения в узлах через каждые
// `period` тактов, между ними — косинусная интерполяция.
// Тоже чистая функция времени (узлы берутся из хэша, не из состояния).
//
// spec: { period (такты), depth (0…1) }

function createSmoothRandom(spec, { seed }) {
  const ownSeed = seedFor(seed, spec.id)
  const period = spec.period

  return {
    params: { depth: spec.depth ?? 1 },

    compute(bars, params) {
      const position = bars / period
      const knot = Math.floor(position)
      const phase = position - knot

      const a = hash01(ownSeed, knot)
      const b = hash01(ownSeed, knot + 1)
      const t = 0.5 - 0.5 * Math.cos(Math.PI * phase)
      const raw = a + (b - a) * t

      return { value: 0.5 + (raw - 0.5) * params.depth, phase }
    },

    reset() {}
  }
}

export { createSmoothRandom }
