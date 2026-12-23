import * as Tone from 'tone'

import { percussive, disposeAfter, createHitLog } from './envelope.ts'
import { defineVoice, type ApplyParam, type VoiceContext, type VoiceEvent, type VoiceInstance, type VoiceState } from '../define.ts'

// Бочка psytrance: синус со спадом высоты + щелчок из шума + сатурация.
// Короткая: должна затухнуть до второй шестнадцатой, где вступает бас.
// Осциллятор создаётся на каждый удар, чтобы фаза всегда начиналась с нуля
// и атака звучала одинаково.

function tanhCurve(amount: number) {
  const k = 1 + amount * 6
  const norm = Math.tanh(k)
  return (x: number) => Math.tanh(k * x) / norm
}

function createKick({ channel }: VoiceContext): VoiceInstance {
  const state: VoiceState = {}

  const body = new Tone.Gain(0)
  const clickGain = new Tone.Gain(0)
  const shaper = new Tone.WaveShaper(tanhCurve(0.5), 2048)
  const out = new Tone.Gain(1)

  const noise = new Tone.Noise('white').start()
  const clickFilter = new Tone.Filter({ type: 'highpass', frequency: 3000 })

  noise.chain(clickFilter, clickGain, shaper)
  body.connect(shaper)
  shaper.chain(out, channel)

  const hits = createHitLog()

  // Как значения параметров попадают в звук (диапазоны — в описании типа)
  const apply: Record<string, ApplyParam> = {
    pitch: (v) => (state.pitch = v),
    punch: (v) => (state.punch = v),
    pitchDecay: (v) => (state.pitchDecay = v),
    decay: (v) => (state.decay = v),
    click: (v) => (state.click = v),
    clickTone: (v, time) => clickFilter.frequency.setValueAtTime(v, time),
    drive: (v, time) => {
      state.drive = v
      out.gain.setValueAtTime(1 / Math.sqrt(v), time)
    }
  }

  function trigger(time: number, { velocity = 1 }: VoiceEvent) {
    const start = state.pitch * state.punch
    const length = state.decay + 0.05

    const osc = new Tone.Oscillator({ type: 'sine', frequency: start })
    osc.connect(body)
    osc.frequency.setValueAtTime(start, time)
    osc.frequency.exponentialRampToValueAtTime(state.pitch, time + state.pitchDecay)
    osc.start(time).stop(time + length)
    disposeAfter(osc)

    percussive(body.gain, time, { peak: velocity * state.drive, decay: state.decay })
    percussive(clickGain.gain, time, {
      peak: velocity * state.click * state.drive,
      decay: 0.008
    })

    hits.add(time)
  }

  return { apply, trigger, hits }
}

export default defineVoice({
  type: 'kick',
  describe: 'Бочка psytrance: синус со спадом высоты + щелчок из шума + сатурация. Короткая: должна затухнуть до второй шестнадцатой, где вступает бас. Осциллятор создаётся на каждый удар, чтобы фаза всегда начиналась с нуля и атака звучала одинаково.',
  capabilities: { unpitched: true },
  params: {
    pitch: { min: 40, max: 100, curve: 'exp', default: 65.4, describe: 'Конечная высота тела, Гц (по умолчанию C2 — тоника)' },
    punch: { min: 1, max: 5, default: 2.6, describe: 'Во сколько раз выше начинается удар' },
    pitchDecay: { min: 0.005, max: 0.15, curve: 'exp', default: 0.035, describe: 'Время спада высоты, с' },
    decay: { min: 0.05, max: 0.6, curve: 'exp', default: 0.16, describe: 'Затухание тела, с' },
    click: { min: 0, max: 1, default: 0.35, describe: 'Громкость щелчка' },
    clickTone: { min: 1000, max: 12000, curve: 'exp', default: 3500, describe: 'Тон щелчка, Гц' },
    drive: { min: 0.5, max: 3, default: 1.2, describe: 'Сатурация: перегруз на входе шейпера' }
  },
  create: createKick
})
