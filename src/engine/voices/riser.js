import * as Tone from 'tone'

import { createHitLog } from './envelope.js'

// Нарастание: белый шум через полосовой фильтр, который за `bars` тактов
// поднимается снизу вверх, громкость растёт, в конце — резкий срез.
// Запускается conductor-ом перед дропом (этап 5) или вручную из отладки.

function createRiser({ channel, clock }) {
  const state = {}

  const noise = new Tone.Noise('white').start()
  const band = new Tone.Filter({ type: 'bandpass', frequency: 300, Q: 2.5 })
  const amp = new Tone.Gain(0)

  noise.chain(band, amp, channel)

  const hits = createHitLog()

  const params = {
    // Длина по умолчанию, такты
    bars: { min: 1, max: 16, value: 4, apply: (v) => (state.bars = v) },
    from: { min: 100, max: 2000, curve: 'exp', value: 300, apply: (v) => (state.from = v) },
    to: { min: 2000, max: 16000, curve: 'exp', value: 9000, apply: (v) => (state.to = v) }
  }

  function trigger(time, { velocity = 0.8, bars }) {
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

  return { params, trigger, hits }
}

export { createRiser }
