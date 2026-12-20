import { createKick } from './kick.js'
import { createBass } from './bass.js'
import { createHats } from './hats.js'
import { createTick } from './tick.js'
import { createClap } from './clap.js'
import { createOcean } from './ocean.js'
import { createCicadas } from './cicadas.js'
import { createBirds } from './birds.js'
import { createWood } from './wood.js'

// Голос — объект:
//   params                  — модулируемые параметры со значениями по умолчанию
//   trigger(time, event)    — сыграть событие в момент time
//                             event: { velocity, note?, lane?, step }
//   hits                    — журнал ударов для интерфейса
//   lanes?                  — дорожки внутри голоса (hats: closed / open)
//   continuous?             — звучит постоянно, без ударов (океан, цикады)

const voiceTypes = {
  kick: createKick,
  bass: createBass,
  hats: createHats,
  tick: createTick,
  clap: createClap,
  ocean: createOcean,
  cicadas: createCicadas,
  birds: createBirds,
  wood: createWood
}

function createVoice(id, spec, context) {
  const factory = voiceTypes[spec.type]

  if (!factory) {
    throw new Error(`Голос ${id}: неизвестный тип ${spec.type}`)
  }

  return factory(context)
}

export { createVoice, voiceTypes }
