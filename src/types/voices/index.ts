import kick from './kick.ts'
import bass from './bass.ts'
import hats from './hats.ts'
import tick from './tick.ts'
import clap from './clap.ts'
import ocean from './ocean.ts'
import cicadas from './cicadas.ts'
import birds from './birds.ts'
import wood from './wood.ts'
import acid from './acid.ts'
import arp from './arp.ts'
import lead from './lead.ts'
import pad from './pad.ts'
import riser from './riser.ts'
import zap from './zap.ts'
import snare from './snare.ts'
import press from './press.ts'
import servo from './servo.ts'
import spark from './spark.ts'
import hydraulic from './hydraulic.ts'
import arm from './arm.ts'
import swing from './swing.ts'
import type { ApplyParam, VoiceContext, VoiceDescriptor, VoiceInstance } from '../define.ts'
import type { VoiceSpec } from '../../schema/sound.ts'

// Библиотека голосов. Каждый тип описывает себя (define.ts → defineVoice):
// параметры с диапазонами и значениями по умолчанию, свойства (дорожки,
// постоянный звук) и create — сам звук.
//
// Голос в движке — объект:
//   params                  — модулируемые параметры: диапазон из описания +
//                             apply из звука (так их ждёт реестр параметров)
//   trigger(time, event)    — сыграть событие в момент time
//                             event: { velocity, note?, notes?, lane?, duration?,
//                                      accent?, slide?, slideIn?, step }
//   hits                    — журнал ударов для интерфейса
//   lanes?                  — дорожки внутри голоса (hats: closed / open)
//   continuous?             — звучит постоянно, без ударов (океан, цикады)

// Параметр голоса или возврата, готовый к регистрации (src/engine/params.ts)
export type ParamDef = {
  min: number
  max: number
  curve?: 'linear' | 'exp'
  value: number
  apply: ApplyParam
}

export type Voice = VoiceInstance & {
  params: Record<string, ParamDef>
  lanes?: string[]
  continuous: boolean
}

const descriptors = [kick, bass, hats, tick, clap, ocean, cicadas, birds, wood, acid, arp, lead, pad, riser, zap, snare, press, servo, spark, hydraulic, arm, swing]

// Точные описания голосов — из них схема строит подсказки для редактора
export type VoiceTypes = (typeof descriptors)[number]

const voiceTypes: Record<string, VoiceDescriptor> = Object.fromEntries(descriptors.map((descriptor: VoiceDescriptor) => [descriptor.type, descriptor]))

function createVoice(id: string, spec: VoiceSpec, context: VoiceContext): Voice {
  const descriptor = voiceTypes[spec.type]

  if (!descriptor) {
    throw new Error(`Голос ${id}: неизвестный тип ${spec.type}`)
  }

  const instance = descriptor.create(context)

  const params: Record<string, ParamDef> = {}
  Object.entries(descriptor.params).forEach(([name, param]) => {
    const apply = instance.apply[name]
    if (!apply) throw new Error(`Тип ${spec.type}: у параметра ${name} нет apply`)
    params[name] = { min: param.min, max: param.max, curve: param.curve ?? 'linear', value: param.default, apply }
  })

  return {
    ...instance,
    params,
    lanes: descriptor.capabilities?.lanes,
    continuous: descriptor.capabilities?.continuous ?? false
  }
}

export { createVoice, voiceTypes }
