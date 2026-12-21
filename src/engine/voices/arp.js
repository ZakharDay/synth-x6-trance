import * as Tone from 'tone'

import { percussive, createHitLog } from './envelope.js'

// Арпеджио: короткий щипок — квадрат + расстроенная пила через ФНЧ
// с быстрой огибающей. Яркость (arp.cutoff) двигает «LFO 13 тактов» (wave),
// пространство даёт задержка 3/16.

function createArp({ channel }) {
  const state = {}

  const square = new Tone.Oscillator({ type: 'square', frequency: 440 }).start()
  const saw = new Tone.Oscillator({ type: 'sawtooth', frequency: 440, detune: 9 }).start()
  const mix = new Tone.Gain(0.35)
  const filter = new Tone.Filter({ type: 'lowpass', rolloff: -24, frequency: 1500, Q: 3 })

  const filterEnv = new Tone.Signal(0)
  const filterEnvDepth = new Tone.Gain(2500)
  filterEnv.chain(filterEnvDepth, filter.frequency)

  const amp = new Tone.Gain(0)

  square.connect(mix)
  saw.connect(mix)
  mix.chain(filter, amp, channel)

  const hits = createHitLog()

  const params = {
    cutoff: {
      min: 200,
      max: 8000,
      curve: 'exp',
      value: 1500,
      apply: (v, time) => filter.frequency.linearRampToValueAtTime(v, time)
    },
    resonance: {
      min: 0.5,
      max: 12,
      curve: 'exp',
      value: 3,
      apply: (v, time) => filter.Q.linearRampToValueAtTime(v, time)
    },
    envAmount: {
      min: 0,
      max: 6000,
      value: 2500,
      apply: (v, time) => filterEnvDepth.gain.linearRampToValueAtTime(v, time)
    },
    decay: { min: 0.03, max: 0.5, curve: 'exp', value: 0.12, apply: (v) => (state.decay = v) }
  }

  function trigger(time, { velocity = 0.75, note }) {
    const frequency = Tone.Frequency(note, 'midi').toFrequency()

    square.frequency.setValueAtTime(frequency, time)
    saw.frequency.setValueAtTime(frequency, time)

    filterEnv.cancelAndHoldAtTime(time)
    filterEnv.setValueAtTime(1, time)
    filterEnv.exponentialRampToValueAtTime(0.001, time + state.decay * 0.8)

    percussive(amp.gain, time, { peak: velocity, attack: 0.002, decay: state.decay })

    hits.add(time)
  }

  return { params, trigger, hits }
}

export { createArp }
