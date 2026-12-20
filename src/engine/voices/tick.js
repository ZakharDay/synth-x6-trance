import * as Tone from 'tone'

import { percussive, createHitLog } from './envelope.js'

// Щелчок в 1–3 кГц на последней шестнадцатой перед долей (как в референсе):
// узкая полоса шума и короткий синус-блип для «деревянного» тела.

function createTick({ channel }) {
  const state = {}

  const noise = new Tone.Noise('pink').start()
  const band = new Tone.Filter({ type: 'bandpass', frequency: 2200, Q: 5 })
  const noiseGain = new Tone.Gain(0)

  const blip = new Tone.Oscillator({ type: 'sine', frequency: 2200 }).start()
  const blipGain = new Tone.Gain(0)

  noise.chain(band, noiseGain, channel)
  blip.chain(blipGain, channel)

  const hits = createHitLog()

  const params = {
    tone: {
      min: 800,
      max: 5000,
      curve: 'exp',
      value: 2200,
      apply: (v, time) => {
        band.frequency.linearRampToValueAtTime(v, time)
        blip.frequency.linearRampToValueAtTime(v, time)
      }
    },
    decay: { min: 0.004, max: 0.08, curve: 'exp', value: 0.018, apply: (v) => (state.decay = v) },
    // Доля синуса в звуке
    body: { min: 0, max: 1, value: 0.3, apply: (v) => (state.body = v) }
  }

  function trigger(time, { velocity = 1 }) {
    percussive(noiseGain.gain, time, {
      peak: velocity * (1 - state.body) * 2,
      decay: state.decay
    })
    percussive(blipGain.gain, time, {
      peak: velocity * state.body * 0.5,
      decay: state.decay * 0.6
    })

    hits.add(time)
  }

  return { params, trigger, hits }
}

export { createTick }
