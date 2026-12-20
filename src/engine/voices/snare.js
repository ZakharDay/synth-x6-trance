import * as Tone from 'tone'

import { percussive, createHitLog } from './envelope.js'

// Малый барабан для дробей в нарастаниях и сбивках:
// короткий тон (тело) + шум через полосовой фильтр (пружины).

function createSnare({ channel }) {
  const state = {}

  const noise = new Tone.Noise('white').start()
  const band = new Tone.Filter({ type: 'bandpass', frequency: 3500, Q: 0.8 })
  const high = new Tone.Filter({ type: 'highpass', frequency: 900 })
  const noiseGain = new Tone.Gain(0)

  const body = new Tone.Oscillator({ type: 'triangle', frequency: 190 }).start()
  const bodyGain = new Tone.Gain(0)

  noise.chain(band, high, noiseGain, channel)
  body.chain(bodyGain, channel)

  const hits = createHitLog()

  const params = {
    // Высота тела, Гц
    tone: {
      min: 120,
      max: 400,
      curve: 'exp',
      value: 190,
      apply: (v, time) => body.frequency.setValueAtTime(v, time)
    },
    // Доля шума (пружин)
    snappy: { min: 0, max: 1, value: 0.7, apply: (v) => (state.snappy = v) },
    decay: { min: 0.03, max: 0.4, curve: 'exp', value: 0.11, apply: (v) => (state.decay = v) }
  }

  function trigger(time, { velocity = 0.8 }) {
    percussive(noiseGain.gain, time, { peak: velocity * state.snappy, decay: state.decay })
    percussive(bodyGain.gain, time, { peak: velocity * (1 - state.snappy) * 1.4, decay: state.decay * 0.5 })
    hits.add(time)
  }

  return { params, trigger, hits }
}

export { createSnare }
