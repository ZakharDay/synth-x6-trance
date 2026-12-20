import * as Tone from 'tone'

import { percussive, createHitLog } from './envelope.js'

// Зип: «лазер» psytrance — синус с FM, высота стремительно падает сверху вниз.
// Осциллятор создаётся на каждый зип, чтобы атака была одинаковой.

function createZap({ channel }) {
  const state = {}

  const amp = new Tone.Gain(0)
  amp.connect(channel)

  const hits = createHitLog()

  const params = {
    from: { min: 800, max: 9000, curve: 'exp', value: 4200, apply: (v) => (state.from = v) },
    to: { min: 30, max: 400, curve: 'exp', value: 70, apply: (v) => (state.to = v) },
    // Длина падения, с
    length: { min: 0.03, max: 0.6, curve: 'exp', value: 0.16, apply: (v) => (state.length = v) },
    // Индекс FM: от чистого свиста до рычания
    growl: { min: 0, max: 4, value: 1.2, apply: (v) => (state.growl = v) }
  }

  function trigger(time, { velocity = 0.8 }) {
    const end = time + state.length

    const carrier = new Tone.Oscillator({ type: 'sine', frequency: state.from })
    const modulator = new Tone.Oscillator({ type: 'sine', frequency: state.from * 1.5 })
    const index = new Tone.Gain(state.from * state.growl)

    modulator.chain(index, carrier.frequency)
    carrier.connect(amp)

    carrier.frequency.setValueAtTime(state.from, time)
    carrier.frequency.exponentialRampToValueAtTime(state.to, end)
    modulator.frequency.setValueAtTime(state.from * 1.5, time)
    modulator.frequency.exponentialRampToValueAtTime(state.to * 1.5, end)
    index.gain.setValueAtTime(state.from * state.growl, time)
    index.gain.exponentialRampToValueAtTime(state.to * state.growl + 1, end)

    carrier.start(time).stop(end + 0.05)
    modulator.start(time).stop(end + 0.05)
    carrier.onstop = () => {
      carrier.dispose()
      modulator.dispose()
      index.dispose()
    }

    percussive(amp.gain, time, { peak: velocity, attack: 0.002, decay: state.length })

    hits.add(time)
  }

  return { params, trigger, hits }
}

export { createZap }
