import { createLfo } from './lfo.js'
import { createSmoothRandom } from './smoothRandom.js'
import { createSampleHold } from './sampleHold.js'
import { createTuring } from './turing.js'
import { createEuclid } from './euclid.js'
import { createDice } from './dice.js'
import { createAudioLfo } from './audioLfo.js'

// Каждый модулятор — объект:
//   params              — модулируемые параметры и их базовые значения (0…1)
//   sources             — (необязательно) от каких модуляторов он зависит
//   compute(bars, params, values, time) → { value 0…1, phase 0…1, gate?, trigger?, … }
//                         trigger — событие началось в этом тике (запускает голоса)
//   reset()             — вернуть начальное состояние

const factories = {
  lfo: createLfo,
  smoothRandom: createSmoothRandom,
  sampleHold: createSampleHold,
  turing: createTuring,
  euclid: createEuclid,
  dice: createDice,
  audioLfo: createAudioLfo
}

function createModulator(spec, context) {
  const factory = factories[spec.type]

  if (!factory) {
    throw new Error(`Модулятор ${spec.id}: неизвестный тип ${spec.type}`)
  }

  return factory(spec, context)
}

export { createModulator, factories as modulatorTypes }
