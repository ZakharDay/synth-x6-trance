import * as Tone from 'tone'

import { percussive, createHitLog } from './envelope.js'

// Хэты из шума. Две дорожки: closed (короткий) и open (длинный, на офбит).
// Закрытый хэт глушит открытый, как на драм-машине.

function createHats({ channel }) {
  const state = {}

  const noise = new Tone.Noise('white').start()

  const closedFilter = new Tone.Filter({ type: 'highpass', frequency: 8000, rolloff: -24 })
  const closedGain = new Tone.Gain(0)

  const openFilter = new Tone.Filter({ type: 'highpass', frequency: 6500, rolloff: -24 })
  const openBand = new Tone.Filter({ type: 'peaking', frequency: 9500, Q: 1.2, gain: 6 })
  const openGain = new Tone.Gain(0)

  noise.chain(closedFilter, closedGain, channel)
  noise.chain(openFilter, openBand, openGain, channel)

  const hits = createHitLog()

  const params = {
    pan: {
      min: -1,
      max: 1,
      value: 0,
      apply: (v, time) => channel.pan.linearRampToValueAtTime(v, time)
    },
    // Яркость: срез ФВЧ закрытого хэта, Гц (открытый — на шаг ниже)
    tone: {
      min: 3000,
      max: 13000,
      curve: 'exp',
      value: 8000,
      apply: (v, time) => {
        closedFilter.frequency.linearRampToValueAtTime(v, time)
        openFilter.frequency.linearRampToValueAtTime(v * 0.8, time)
      }
    },
    closedDecay: { min: 0.01, max: 0.15, curve: 'exp', value: 0.035, apply: (v) => (state.closedDecay = v) },
    openDecay: { min: 0.05, max: 0.8, curve: 'exp', value: 0.22, apply: (v) => (state.openDecay = v) },
    // Баланс дорожек
    closedLevel: { min: 0, max: 1, value: 0.45, apply: (v) => (state.closedLevel = v) },
    openLevel: { min: 0, max: 1, value: 0.8, apply: (v) => (state.openLevel = v) }
  }

  function trigger(time, { velocity = 1, lane }) {
    if (lane === 'open') {
      percussive(openGain.gain, time, {
        peak: velocity * state.openLevel,
        attack: 0.002,
        decay: state.openDecay
      })
    } else {
      // Глушим открытый хэт
      openGain.gain.cancelAndHoldAtTime(time)
      openGain.gain.linearRampToValueAtTime(0, time + 0.004)

      percussive(closedGain.gain, time, {
        peak: velocity * state.closedLevel,
        decay: state.closedDecay
      })
    }

    hits.add(time)
  }

  return { params, trigger, hits, lanes: ['closed', 'open'] }
}

export { createHats }
