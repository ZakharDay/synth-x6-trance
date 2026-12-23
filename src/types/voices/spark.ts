import * as Tone from 'tone'

import { hash01 } from '../../engine/random.ts'
import { createHitLog, percussive } from './envelope.ts'
import { createLofi } from './lofi.ts'
import { defineVoice, type ApplyParam, type VoiceContext, type VoiceEvent, type VoiceInstance, type VoiceState } from '../define.ts'

// Электрический разряд: рваная россыпь щелчков и под ней гудение сети.
// Щелчки идут неровно — густо в начале и всё реже к концу.

function createSpark({ channel }: VoiceContext): VoiceInstance {
  const state: VoiceState = {}

  const noise = new Tone.Noise('white').start()
  const band = new Tone.Filter({ type: 'bandpass', frequency: 3500, Q: 0.8 })
  const crackle = new Tone.Gain(0)
  noise.chain(band, crackle)

  const mains = new Tone.Oscillator({ type: 'sawtooth', frequency: 100 }).start()
  const mainsCut = new Tone.Filter({ type: 'highpass', frequency: 700 })
  const buzz = new Tone.Gain(0)
  mains.chain(mainsCut, buzz)

  const lofi = createLofi(6, 3)
  const out = new Tone.Gain(0.6)
  crackle.connect(lofi)
  buzz.connect(lofi)
  lofi.chain(out, channel)

  const hits = createHitLog()
  let count = 0

  // Как значения параметров попадают в звук (диапазоны — в описании типа)
  const apply: Record<string, ApplyParam> = {
    density: (v) => (state.density = v),
    buzz: (v) => (state.buzz = v),
    tone: (v, time) => band.frequency.linearRampToValueAtTime(v, time)
  }

  function trigger(time: number, { velocity = 1, duration = 0.2 }: VoiceEvent) {
    const length = Math.max(0.08, duration)
    // Каждый разряд рвётся по-своему
    const seed = ++count
    out.gain.cancelAndHoldAtTime(time)
    out.gain.linearRampToValueAtTime(velocity ** 1.8 * 0.6, time + 0.001)

    let at = 0
    for (let i = 0; at < length; i++) {
      const size = 0.3 + 0.7 * hash01(seed, i * 3)
      const decay = 0.003 + 0.014 * hash01(seed, i * 3 + 1) ** 2
      percussive(crackle.gain, time + at, { peak: size, attack: 0.0005, decay })
      // Гудение прорывается вместе с крупными щелчками
      if (size > 0.65) percussive(buzz.gain, time + at, { peak: state.buzz * size, attack: 0.001, decay: 0.02 })
      at += decay + 0.026 + ((0.5 + 1.5 * hash01(seed, i * 3 + 2) ** 2) * (0.4 + at / length)) / state.density
    }

    hits.add(time)
  }

  return { apply, trigger, hits }
}

export default defineVoice({
  type: 'spark',
  describe: 'Электрический разряд: рваная россыпь щелчков, густая в начале, и гудение сети под ней. Звук грубо округлён, как в старых играх. Длина ноты — сколько искрит.',
  params: {
    density: { min: 8, max: 120, curve: 'exp', default: 50, describe: 'Густота щелчков, примерно в секунду' },
    buzz: { min: 0, max: 1, default: 0.5, describe: 'Громкость гудения сети' },
    tone: { min: 800, max: 9000, curve: 'exp', default: 3500, describe: 'Яркость щелчков, Гц' }
  },
  create: createSpark
})
