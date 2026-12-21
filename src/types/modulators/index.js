import lfo from './lfo.js'
import smoothRandom from './smoothRandom.js'
import sampleHold from './sampleHold.js'
import turing from './turing.js'
import euclid from './euclid.js'
import dice from './dice.js'
import audioLfo from './audioLfo.js'

// Библиотека модуляторов. Каждый тип описывает себя (define.ts →
// defineModulator): поля спецификации в патче, модулируемые параметры и
// create — сам расчёт.
//
// Модулятор в движке — объект:
//   params              — модулируемые параметры и их базовые значения (0…1):
//                         из спецификации в патче или по умолчанию из описания
//   sources             — (необязательно) от каких модуляторов он зависит
//   compute(bars, params, values, time) → { value 0…1, phase 0…1, gate?, trigger?, … }
//                         trigger — событие началось в этом тике (запускает голоса)
//   reset()             — вернуть начальное состояние

const descriptors = [lfo, smoothRandom, sampleHold, turing, euclid, dice, audioLfo]

const modulatorTypes = Object.fromEntries(descriptors.map((descriptor) => [descriptor.type, descriptor]))

function createModulator(spec, context) {
  const descriptor = modulatorTypes[spec.type]

  if (!descriptor) {
    throw new Error(`Модулятор ${spec.id}: неизвестный тип ${spec.type}`)
  }

  const params = {}
  Object.entries(descriptor.params).forEach(([name, param]) => {
    params[name] = spec[param.field ?? name] ?? param.default
  })

  return { ...descriptor.create(spec, context), params }
}

export { createModulator, modulatorTypes }
