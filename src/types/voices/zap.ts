import * as Tone from 'tone'

import { percussive, disposeAfter, createHitLog } from './envelope.ts'
import { defineVoice, type ApplyParam, type VoiceContext, type VoiceEvent, type VoiceInstance, type VoiceState } from '../define.ts'

// Зип: «лазер» psytrance — синус с FM, высота стремительно падает сверху вниз.
// Осциллятор создаётся на каждый зип, чтобы атака была одинаковой.

function createZap({ channel }: VoiceContext): VoiceInstance {
  const state: VoiceState = {}

  const amp = new Tone.Gain(0)
  amp.connect(channel)

  const hits = createHitLog()

  // Как значения параметров попадают в звук (диапазоны — в описании типа)
  const apply: Record<string, ApplyParam> = {
    from: (v) => (state.from = v),
    to: (v) => (state.to = v),
    length: (v) => (state.length = v),
    growl: (v) => (state.growl = v)
  }

  function trigger(time: number, { velocity = 0.8 }: VoiceEvent) {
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
    disposeAfter(carrier, modulator, index)

    percussive(amp.gain, time, { peak: velocity, attack: 0.002, decay: state.length })

    hits.add(time)
  }

  return { apply, trigger, hits }
}

export default defineVoice({
  type: 'zap',
  describe: 'Зип: «лазер» psytrance — синус с FM, высота стремительно падает сверху вниз. Осциллятор создаётся на каждый зип, чтобы атака была одинаковой.',
  capabilities: { unpitched: true },
  params: {
    from: { min: 800, max: 9000, curve: 'exp', default: 4200, describe: 'Высота начала, Гц' },
    to: { min: 30, max: 400, curve: 'exp', default: 70, describe: 'Высота конца, Гц' },
    length: { min: 0.03, max: 0.6, curve: 'exp', default: 0.16, describe: 'Длина падения, с' },
    growl: { min: 0, max: 4, default: 1.2, describe: 'Индекс FM: от чистого свиста до рычания' }
  },
  create: createZap
})
