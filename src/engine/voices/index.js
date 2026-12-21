import { createKick } from './kick.js'
import { createBass } from './bass.js'
import { createHats } from './hats.js'
import { createTick } from './tick.js'
import { createClap } from './clap.js'
import { createOcean } from './ocean.js'
import { createCicadas } from './cicadas.js'
import { createBirds } from './birds.js'
import { createWood } from './wood.js'
import { createAcid } from './acid.js'
import { createArp } from './arp.js'
import { createChant } from './chant.js'
import { createPad } from './pad.js'
import { createRiser } from './riser.js'
import { createZap } from './zap.js'
import { createSnare } from './snare.js'

// Голос — объект:
//   params                  — модулируемые параметры со значениями по умолчанию
//   trigger(time, event)    — сыграть событие в момент time
//                             event: { velocity, note?, notes?, lane?, duration?,
//                                      accent?, slide?, slideIn?, step }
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
  wood: createWood,
  acid: createAcid,
  arp: createArp,
  chant: createChant,
  pad: createPad,
  riser: createRiser,
  zap: createZap,
  snare: createSnare
}

function createVoice(id, spec, context) {
  const factory = voiceTypes[spec.type]

  if (!factory) {
    throw new Error(`Голос ${id}: неизвестный тип ${spec.type}`)
  }

  return factory(context)
}

export { createVoice, voiceTypes }
