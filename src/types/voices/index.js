import kick from './kick.js'
import bass from './bass.js'
import hats from './hats.js'
import tick from './tick.js'
import clap from './clap.js'
import ocean from './ocean.js'
import cicadas from './cicadas.js'
import birds from './birds.js'
import wood from './wood.js'
import acid from './acid.js'
import arp from './arp.js'
import lead from './lead.js'
import pad from './pad.js'
import riser from './riser.js'
import zap from './zap.js'
import snare from './snare.js'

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

const descriptors = [kick, bass, hats, tick, clap, ocean, cicadas, birds, wood, acid, arp, lead, pad, riser, zap, snare]

const voiceTypes = Object.fromEntries(descriptors.map((descriptor) => [descriptor.type, descriptor]))

function createVoice(id, spec, context) {
  const descriptor = voiceTypes[spec.type]

  if (!descriptor) {
    throw new Error(`Голос ${id}: неизвестный тип ${spec.type}`)
  }

  const instance = descriptor.create(context)

  const params = {}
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
