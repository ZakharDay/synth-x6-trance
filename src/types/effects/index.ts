import filter from './filter.ts'
import pingPongDelay from './pingPongDelay.ts'
import freeverb from './freeverb.ts'
import hall from './hall.ts'
import compressor from './compressor.ts'
import limiter from './limiter.ts'
import type { EffectDescriptor, EffectInstance, EffectValues, ParamSpec } from '../define.ts'
import type { EffectSpec } from '../../schema/effects.ts'

// Библиотека эффектов. Каждый тип описывает себя (define.ts → defineEffect):
// модулируемые параметры с диапазонами, немодулируемые настройки, сводку для
// плитки и create — обёртку над узлом Tone.js.
//
// В патче эффект — звено цепочки: { type, id?, …настройки и параметры }.
// Цепочки есть у возвратов (mix.returns.*.chain), шин и мастера.

const descriptors = [filter, pingPongDelay, freeverb, hall, compressor, limiter]

// Точные описания эффектов — из них схема строит подсказки для редактора
export type EffectTypes = (typeof descriptors)[number]

const effectTypes: Record<string, EffectDescriptor> = Object.fromEntries(descriptors.map((descriptor: EffectDescriptor) => [descriptor.type, descriptor]))

// Значения звена: параметры из патча или по умолчанию + настройки
function effectValues(entry: EffectSpec): EffectValues {
  const descriptor = effectTypes[entry.type]
  const values: EffectValues = { ...entry }
  Object.entries(descriptor.params).forEach(([name, param]) => {
    if (values[name] === undefined) values[name] = param.default
  })
  return values
}

// Имя параметра звена снаружи цепочки: у звена с id — idParam (lpFrequency),
// без id — просто param (feedback)
function exposedName(entry: EffectSpec, param: string): string {
  return entry.id ? `${entry.id}${param.charAt(0).toUpperCase()}${param.slice(1)}` : param
}

// Параметры возврата снаружи цепочки: { lpFrequency: { …описание, label } }.
// label — подпись ручки: id звена (lp) или короткая подпись параметра (fb)
function returnParams(spec: { chain?: EffectSpec[] }) {
  const params: Record<string, ParamSpec & { label: string }> = {
    level: { min: 0, max: 1, default: 0.5, describe: 'Уровень возврата (0.5 — громкость из патча)', label: 'lvl' }
  }
  ;(spec.chain ?? []).forEach((entry) => {
    const descriptor = effectTypes[entry.type]
    const values = effectValues(entry)
    Object.entries(descriptor.params).forEach(([param, def]) => {
      params[exposedName(entry, param)] = { ...def, default: values[param], label: entry.id ?? def.short ?? param }
    })
  })
  return params
}

function createEffect(entry: EffectSpec): EffectInstance {
  const descriptor = effectTypes[entry.type]
  if (!descriptor) throw new Error(`Эффект: неизвестный тип ${entry.type}`)
  return descriptor.create(effectValues(entry))
}

export { effectTypes, effectValues, exposedName, returnParams, createEffect }
