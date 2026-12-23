import * as Tone from 'tone'

import { createHitLog } from './envelope.ts'
import { defineVoice, type ApplyParam, type VoiceContext, type VoiceEvent, type VoiceInstance, type VoiceState } from '../define.ts'

// Клэп: шум через полосовой фильтр, огибающая из нескольких коротких
// всплесков (как несколько ладоней) и хвост.

const FLOOR = 0.0001

function createClap({ channel }: VoiceContext): VoiceInstance {
  const state: VoiceState = {}

  const noise = new Tone.Noise('white').start()
  const band = new Tone.Filter({ type: 'bandpass', frequency: 1300, Q: 1.4 })
  const high = new Tone.Filter({ type: 'highpass', frequency: 500 })
  const amp = new Tone.Gain(0)

  noise.chain(band, high, amp, channel)

  const hits = createHitLog()

  // Как значения параметров попадают в звук (диапазоны — в описании типа)
  const apply: Record<string, ApplyParam> = {
    tone: (v, time) => band.frequency.linearRampToValueAtTime(v, time),
    decay: (v) => (state.decay = v),
    spread: (v) => (state.spread = v)
  }

  function trigger(time: number, { velocity = 1 }: VoiceEvent) {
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

  return { apply, trigger, hits }
}

export default defineVoice({
  type: 'clap',
  describe: 'Клэп: шум через полосовой фильтр, огибающая из нескольких коротких всплесков (как несколько ладоней) и хвост.',
  capabilities: { unpitched: true },
  params: {
    tone: { min: 600, max: 4000, curve: 'exp', default: 1300, describe: 'Тон хлопка, Гц' },
    decay: { min: 0.04, max: 0.5, curve: 'exp', default: 0.14, describe: 'Длина хвоста, с' },
    spread: { min: 0.004, max: 0.02, default: 0.009, describe: 'Расстояние между всплесками, с' }
  },
  create: createClap
})
