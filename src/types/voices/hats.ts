import * as Tone from 'tone'

import { percussive, createHitLog } from './envelope.ts'
import { defineVoice, type ApplyParam, type VoiceContext, type VoiceEvent, type VoiceInstance, type VoiceState } from '../define.ts'

// Хэты из шума. Две дорожки: closed (короткий) и open (длинный, на офбит).
// Закрытый хэт глушит хвост открытого, как на драм-машине. На общем шаге
// звучат оба, в каком бы порядке дорожки ни стояли в патче: закрытый глушит
// только то, что началось раньше.

function createHats({ channel }: VoiceContext): VoiceInstance {
  const state: VoiceState = {}

  const noise = new Tone.Noise('white').start()

  const closedFilter = new Tone.Filter({ type: 'highpass', frequency: 8000, rolloff: -24 })
  const closedGain = new Tone.Gain(0)

  const openFilter = new Tone.Filter({ type: 'highpass', frequency: 6500, rolloff: -24 })
  const openBand = new Tone.Filter({ type: 'peaking', frequency: 9500, Q: 1.2, gain: 6 })
  const openGain = new Tone.Gain(0)

  noise.chain(closedFilter, closedGain, channel)
  noise.chain(openFilter, openBand, openGain, channel)

  const hits = createHitLog()
  let openedAt = -Infinity

  // Как значения параметров попадают в звук (диапазоны — в описании типа)
  const apply: Record<string, ApplyParam> = {
    pan: (v, time) => channel.pan.linearRampToValueAtTime(v, time),
    tone: (v, time) => {
      closedFilter.frequency.linearRampToValueAtTime(v, time)
      openFilter.frequency.linearRampToValueAtTime(v * 0.8, time)
    },
    closedDecay: (v) => (state.closedDecay = v),
    openDecay: (v) => (state.openDecay = v),
    closedLevel: (v) => (state.closedLevel = v),
    openLevel: (v) => (state.openLevel = v)
  }

  function trigger(time: number, { velocity = 1, lane }: VoiceEvent) {
    if (lane === 'open') {
      openedAt = time
      percussive(openGain.gain, time, {
        peak: velocity * state.openLevel,
        attack: 0.002,
        decay: state.openDecay
      })
    } else {
      // Глушим открытый хэт, если он не начался на этом же шаге
      if (openedAt !== time) {
        openGain.gain.cancelAndHoldAtTime(time)
        openGain.gain.linearRampToValueAtTime(0, time + 0.004)
      }

      percussive(closedGain.gain, time, {
        peak: velocity * state.closedLevel,
        decay: state.closedDecay
      })
    }

    hits.add(time)
  }

  return { apply, trigger, hits }
}

export default defineVoice({
  type: 'hats',
  describe: 'Хэты из шума. Две дорожки: closed (короткий) и open (длинный, на офбит). Закрытый хэт глушит хвост открытого, как на драм-машине; на общем шаге звучат оба.',
  params: {
    pan: { min: -1, max: 1, default: 0, describe: 'Панорама: −1 слева, 1 справа' },
    tone: { min: 3000, max: 13000, curve: 'exp', default: 8000, describe: 'Яркость: срез ФВЧ закрытого хэта, Гц (открытый — на шаг ниже)' },
    closedDecay: { min: 0.01, max: 0.15, curve: 'exp', default: 0.035, describe: 'Длина закрытого хэта, с' },
    openDecay: { min: 0.05, max: 0.8, curve: 'exp', default: 0.22, describe: 'Длина открытого хэта, с' },
    closedLevel: { min: 0, max: 1, default: 0.45, describe: 'Баланс дорожек' },
    openLevel: { min: 0, max: 1, default: 0.8, describe: 'Громкость открытого хэта' }
  },
  capabilities: { unpitched: true, lanes: ['closed', 'open'] },
  create: createHats
})
