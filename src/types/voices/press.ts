import * as Tone from 'tone'

import { hash01 } from '../../engine/random.ts'
import { createHitLog, percussive } from './envelope.ts'
import { createLofi } from './lofi.ts'
import { defineVoice, type ApplyParam, type VoiceContext, type VoiceEvent, type VoiceInstance, type VoiceState } from '../define.ts'

// Пресс: механизм бьёт и защёлкивается. Толчок поршня, короткий лязг из
// нестройных прямоугольных волн, а следом — тихая защёлка: «ка-чанк».

// Отношения частот лязга: ни одно не кратно другому
const CLANG = [1, 1.34, 1.73, 2.41, 3.17]

function createPress({ channel }: VoiceContext): VoiceInstance {
  const state: VoiceState = {}

  const mix = new Tone.Gain(1)
  const lowCut = new Tone.Filter({ type: 'highpass', frequency: 90 })
  // Сила удара — после округления: тихий удар хрустит так же, но слабее
  const force = new Tone.Gain(1)
  mix.chain(createLofi(14, 2.2), lowCut, force, channel)

  const piston = new Tone.Oscillator({ type: 'sine', frequency: 60 }).start()
  const pistonGain = new Tone.Gain(0)
  piston.chain(pistonGain, mix)

  const clangBand = new Tone.Filter({ type: 'bandpass', frequency: 1600, Q: 0.9 })
  const clangGain = new Tone.Gain(0)
  const clang = CLANG.map((ratio) => {
    const osc = new Tone.Oscillator({ type: 'square', frequency: 300 * ratio }).start()
    osc.connect(clangBand)
    return osc
  })
  clangBand.chain(clangGain, mix)

  const noise = new Tone.Noise('white').start()
  const snap = new Tone.Filter({ type: 'highpass', frequency: 1800 })
  const snapGain = new Tone.Gain(0)
  noise.chain(snap, snapGain, mix)

  const hits = createHitLog()

  // Как значения параметров попадают в звук (диапазоны — в описании типа)
  const apply: Record<string, ApplyParam> = {
    punch: (v) => (state.punch = v),
    metal: (v) => (state.metal = v),
    decay: (v) => (state.decay = v),
    latch: (v) => (state.latch = v),
    tone: (v, time) => clangBand.frequency.linearRampToValueAtTime(v, time)
  }

  function trigger(time: number, { velocity = 1, note = 45 }: VoiceEvent) {
    const base = Tone.Frequency(note, 'midi').toFrequency()

    force.gain.cancelAndHoldAtTime(time)
    force.gain.linearRampToValueAtTime(velocity ** 1.8, time + 0.002)

    piston.frequency.cancelAndHoldAtTime(time)
    piston.frequency.setValueAtTime(320, time)
    piston.frequency.exponentialRampToValueAtTime(55, time + 0.05)
    percussive(pistonGain.gain, time, { peak: state.punch, decay: 0.16 })

    clang.forEach((osc, i) => osc.frequency.setValueAtTime(base * 2.6 * CLANG[i]! * (0.96 + 0.08 * hash01(note, i)), time))

    // Удар, потом защёлка: у каждого размера своя пауза между ними
    const latch = time + 0.075 + 0.05 * hash01(note, 9)
    percussive(clangGain.gain, time, { peak: state.metal * 0.5, decay: Math.min(state.decay, latch - time - 0.01) })
    percussive(snapGain.gain, time, { peak: 0.8, decay: 0.018 })

    clang.forEach((osc, i) => osc.frequency.setValueAtTime(base * 4.1 * CLANG[i]!, latch))
    percussive(clangGain.gain, latch, { peak: state.metal * 0.5 * state.latch, decay: state.decay })
    percussive(snapGain.gain, latch, { peak: 0.7 * state.latch, decay: 0.012 })

    hits.add(time)
  }

  return { apply, trigger, hits }
}

export default defineVoice({
  type: 'press',
  describe: 'Пресс: механизм бьёт и защёлкивается — «ка-чанк». Толчок поршня, лязг из нестройных прямоугольных волн и тихая защёлка следом, всё с грубым округлением старых игр. Нота — размер механизма.',
  params: {
    punch: { min: 0, max: 1, default: 0.8, describe: 'Громкость толчка поршня' },
    metal: { min: 0, max: 1, default: 0.7, describe: 'Громкость лязга' },
    decay: { min: 0.03, max: 0.8, curve: 'exp', default: 0.18, describe: 'Длина лязга, с' },
    latch: { min: 0, max: 1, default: 0.6, describe: 'Громкость защёлки относительно удара' },
    tone: { min: 400, max: 6000, curve: 'exp', default: 1600, describe: 'Яркость лязга, Гц' }
  },
  create: createPress
})
