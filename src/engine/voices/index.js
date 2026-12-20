import { createKick } from './kick.js'
import { createBass } from './bass.js'
import { createHats } from './hats.js'
import { createTick } from './tick.js'
import { createClap } from './clap.js'

// Голос — объект:
//   params                  — модулируемые параметры со значениями по умолчанию
//   trigger(time, event)    — сыграть событие в момент time
//                             event: { velocity, note?, lane?, step }
//   hits                    — журнал ударов для интерфейса
//   lanes?                  — дорожки внутри голоса (hats: closed / open)

const voiceTypes = {
  kick: createKick,
  bass: createBass,
  hats: createHats,
  tick: createTick,
  clap: createClap
}

function createVoice(id, spec, context) {
  const factory = voiceTypes[spec.type]

  if (!factory) {
    throw new Error(`Голос ${id}: неизвестный тип ${spec.type}`)
  }

  return factory(context)
}

export { createVoice, voiceTypes }
