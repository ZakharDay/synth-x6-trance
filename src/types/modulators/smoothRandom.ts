import { hash01, seedFor } from '../../engine/random.ts'
import { Bars, Unit } from '../../schema/primitives.ts'
import { defineModulator, type ModulatorContext, type ModulatorFields, type ModulatorInstance } from '../define.ts'

const fields = {
  // Расстояние между случайными узлами, такты
  period: Bars,
  depth: Unit.optional()
}

// Плавный случайный дрейф: случайные значения в узлах через каждые
// `period` тактов, между ними — косинусная интерполяция.
// Тоже чистая функция времени (узлы берутся из хэша, не из состояния).
//
// spec: { period (такты), depth (0…1) }

function createSmoothRandom(spec: ModulatorFields<typeof fields>, { seed }: ModulatorContext): ModulatorInstance {
  const ownSeed = seedFor(seed, spec.id)
  const period = spec.period

  return {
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

export default defineModulator({
  type: 'smoothRandom',
  view: 'phasor',
  glyph: 'random',
  describe: 'Плавный случайный дрейф: случайные узлы через каждые period тактов, между ними — косинусная интерполяция.',
  fields,
  params: { depth: { field: 'depth', default: 1, describe: 'Размах вокруг середины 0.5' } },
  create: createSmoothRandom
})
