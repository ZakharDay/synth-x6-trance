import * as Tone from 'tone'

import { createHitLog } from './envelope.ts'
import { defineVoice, type ApplyParam, type VoiceContext, type VoiceEvent, type VoiceInstance, type VoiceState } from '../define.ts'

// Нарастание: белый шум через полосовой фильтр, который за `bars` тактов
// поднимается снизу вверх, громкость растёт, в конце — резкий срез.
// Запускается conductor-ом перед дропом (этап 5) или вручную из отладки.

function createRiser({ channel, clock }: VoiceContext): VoiceInstance {
  const state: VoiceState = {}

  const noise = new Tone.Noise('white').start()
  const band = new Tone.Filter({ type: 'bandpass', frequency: 300, Q: 2.5 })
  const amp = new Tone.Gain(0)

  noise.chain(band, amp, channel)

  const hits = createHitLog()

  // Как значения параметров попадают в звук (диапазоны — в описании типа)
  const apply: Record<string, ApplyParam> = {
    bars: (v) => (state.bars = v),
    from: (v) => (state.from = v),
    to: (v) => (state.to = v)
  }

  function trigger(time: number, { velocity = 0.8, bars }: VoiceEvent) {
    const length = clock.barsToSeconds(bars ?? state.bars)

    band.frequency.cancelAndHoldAtTime(time)
    band.frequency.setValueAtTime(state.from, time)
    band.frequency.exponentialRampToValueAtTime(state.to, time + length)

    amp.gain.cancelAndHoldAtTime(time)
    amp.gain.setValueAtTime(0.001, time)
    amp.gain.exponentialRampToValueAtTime(velocity, time + length)
    amp.gain.linearRampToValueAtTime(0, time + length + 0.02)

    hits.add(time)
  }

  return { apply, trigger, hits }
}

export default defineVoice({
  type: 'riser',
  describe: 'Нарастание: белый шум через полосовой фильтр, который за `bars` тактов поднимается снизу вверх, громкость растёт, в конце — резкий срез. Запускается conductor-ом перед дропом (этап 5) или вручную из отладки.',
  capabilities: { unpitched: true },
  params: {
    bars: { min: 1, max: 16, default: 4, describe: 'Длина по умолчанию, такты' },
    from: { min: 100, max: 2000, curve: 'exp', default: 300, describe: 'Полоса шума в начале подъёма, Гц' },
    to: { min: 2000, max: 16000, curve: 'exp', default: 9000, describe: 'Полоса шума в конце, Гц' }
  },
  create: createRiser
})
