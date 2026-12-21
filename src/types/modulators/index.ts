import lfo from './lfo.ts'
import smoothRandom from './smoothRandom.ts'
import sampleHold from './sampleHold.ts'
import turing from './turing.ts'
import euclid from './euclid.ts'
import dice from './dice.ts'
import audioLfo from './audioLfo.ts'
import type { ModulatorContext, ModulatorDescriptor, ModulatorInstance } from '../define.ts'
import type { ModulatorSpec } from '../../schema/modulators.ts'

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

export type Modulator = ModulatorInstance & { params: Record<string, number> }

const descriptors = [lfo, smoothRandom, sampleHold, turing, euclid, dice, audioLfo]

// Точные описания модуляторов — из них схема строит подсказки для редактора
export type ModulatorTypes = (typeof descriptors)[number]

const modulatorTypes: Record<string, ModulatorDescriptor> = Object.fromEntries(descriptors.map((descriptor: ModulatorDescriptor) => [descriptor.type, descriptor]))

function createModulator(spec: ModulatorSpec, context: ModulatorContext): Modulator {
  const descriptor = modulatorTypes[spec.type]

  if (!descriptor) {
    throw new Error(`Модулятор ${spec.id}: неизвестный тип ${spec.type}`)
  }

  const params: Record<string, number> = {}
  Object.entries(descriptor.params).forEach(([name, param]) => {
    params[name] = (spec[param.field ?? name] as number | undefined) ?? param.default
  })

  return { ...descriptor.create(spec, context), params }
}

export { createModulator, modulatorTypes }
