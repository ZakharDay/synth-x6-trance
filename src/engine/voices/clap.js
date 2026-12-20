import * as Tone from 'tone'

import { createHitLog } from './envelope.js'

// Клэп: шум через полосовой фильтр, огибающая из нескольких коротких
// всплесков (как несколько ладоней) и хвост.

const FLOOR = 0.0001

function createClap({ channel }) {
  const state = {}

  const noise = new Tone.Noise('white').start()
  const band = new Tone.Filter({ type: 'bandpass', frequency: 1300, Q: 1.4 })
  const high = new Tone.Filter({ type: 'highpass', frequency: 500 })
  const amp = new Tone.Gain(0)

  noise.chain(band, high, amp, channel)

  const hits = createHitLog()

  const params = {
    tone: {
      min: 600,
      max: 4000,
      curve: 'exp',
      value: 1300,
      apply: (v, time) => band.frequency.linearRampToValueAtTime(v, time)
    },
    decay: { min: 0.04, max: 0.5, curve: 'exp', value: 0.14, apply: (v) => (state.decay = v) },
    // Расстояние между всплесками, с
    spread: { min: 0.004, max: 0.02, value: 0.009, apply: (v) => (state.spread = v) }
  }

  function trigger(time, { velocity = 1 }) {
    const gain = amp.gain
    const bursts = 3

    gain.cancelAndHoldAtTime(time)

    for (let i = 0; i < bursts; i++) {
      const t = time + i * state.spread
      gain.linearRampToValueAtTime(velocity, t + 0.001)
      gain.exponentialRampToValueAtTime(velocity * 0.15, t + state.spread * 0.9)
    }

    const tail = time + bursts * state.spread
    gain.linearRampToValueAtTime(velocity * 0.8, tail + 0.001)
    gain.exponentialRampToValueAtTime(FLOOR, tail + state.decay)
    gain.linearRampToValueAtTime(0, tail + state.decay + 0.005)

    hits.add(time)
  }

  return { params, trigger, hits }
}

export { createClap }
