import * as Tone from 'tone'

import { createHitLog } from './envelope.js'

// Хук: певучий лид для главной мелодии. Расстроенный «толстый» пилообразный
// осциллятор, ФНЧ, вибрато, мягкий глайд между нотами.

function createHook({ channel }) {
  const state = {}

  const osc = new Tone.FatOscillator({ type: 'sawtooth', count: 3, spread: 22, frequency: 523 }).start()
  const filter = new Tone.Filter({ type: 'lowpass', rolloff: -12, frequency: 3200, Q: 1 })
  const amp = new Tone.Gain(0)

  const vibrato = new Tone.LFO({ frequency: 5.4, min: -12, max: 12 }).start()
  vibrato.connect(osc.detune)

  osc.chain(filter, amp, channel)

  const hits = createHitLog()

  const params = {
    cutoff: {
      min: 400,
      max: 9000,
      curve: 'exp',
      value: 3200,
      apply: (v, time) => filter.frequency.linearRampToValueAtTime(v, time)
    },
    // Глубина вибрато, центы
    vibrato: {
      min: 0,
      max: 40,
      value: 12,
      apply: (v, time) => {
        vibrato.min = -v
        vibrato.max = v
      }
    },
    attack: { min: 0.003, max: 0.4, curve: 'exp', value: 0.02, apply: (v) => (state.attack = v) },
    release: { min: 0.02, max: 1.5, curve: 'exp', value: 0.25, apply: (v) => (state.release = v) },
    glide: { min: 0.005, max: 0.2, curve: 'exp', value: 0.04, apply: (v) => (state.glide = v) }
  }

  function trigger(time, { velocity = 0.8, note, duration }) {
    const frequency = Tone.Frequency(note, 'midi').toFrequency()

    // Лёгкий глайд к каждой ноте — мелодия поёт, а не щёлкает
    osc.frequency.cancelAndHoldAtTime(time)
    osc.frequency.exponentialRampToValueAtTime(frequency, time + state.glide)

    const gain = amp.gain
    gain.cancelAndHoldAtTime(time)
    gain.linearRampToValueAtTime(velocity, time + state.attack)
    gain.setValueAtTime(velocity * 0.85, time + Math.max(state.attack, duration * 0.95))
    gain.linearRampToValueAtTime(0, time + duration * 0.95 + state.release)

    hits.add(time)
  }

  return { params, trigger, hits }
}

export { createHook }
