import * as Tone from 'tone'

import { createBreath } from './breath.ts'
import { createHitLog } from './envelope.ts'
import { defineVoice, type ApplyParam, type VoiceContext, type VoiceEvent, type VoiceInstance, type VoiceState } from '../define.ts'

// Поворот: тяжёлая рука идёт в одну сторону, выдыхает и возвращается. Мотор и
// шипение те же, что у гидравлики, но без удара.

// Ходы в долях длины ноты. Обратно рука идёт без груза — чуть выше и легче
const STROKES = [
  { from: 0.02, to: 0.47, pitch: 1, force: 1, side: -0.45 },
  { from: 0.56, to: 1, pitch: 1.12, force: 0.85, side: 0.45 }
]

function createSwing({ channel }: VoiceContext): VoiceInstance {
  const state: VoiceState = {}

  // Рука слышна там, куда повернулась
  const place = new Tone.Panner({ pan: 0, channelCount: 2 }).connect(channel)

  const motor = new Tone.Oscillator({ type: 'triangle', frequency: 110 }).start()
  const whine = new Tone.Oscillator({ type: 'sine', frequency: 290 }).start()
  const motorGain = new Tone.Gain(0)
  motor.connect(motorGain)
  whine.chain(new Tone.Gain(0.16), motorGain)
  motorGain.connect(place)

  const pressure = createBreath(place, 1.4)
  const valve = createBreath(place, 1)
  const latch = createBreath(place, 1)
  const hits = createHitLog()

  const apply: Record<string, ApplyParam> = {
    motor: (v) => (state.motor = v),
    sag: (v) => (state.sag = v),
    hiss: (v) => (state.hiss = v),
    valve: (v) => (state.valve = v),
    tone: (v) => (state.tone = v)
  }

  function trigger(time: number, { velocity = 1, note = 45, duration = 3 }: VoiceEvent) {
    const base = Tone.Frequency(note, 'midi').toFrequency()
    const length = Math.max(0.8, duration)

    place.pan.cancelAndHoldAtTime(time)
    motorGain.gain.cancelAndHoldAtTime(time)
    ;[motor, whine].forEach((osc) => osc.frequency.cancelAndHoldAtTime(time))

    STROKES.forEach(({ from, to, pitch, force, side }) => {
      const start = time + from * length
      const end = time + to * length
      const run = end - start
      const peak = velocity * force

      place.pan.linearRampToValueAtTime(-side * 0.8, start)
      place.pan.linearRampToValueAtTime(side, end)

      // Как в гидравлике: под нагрузкой тон оседает, в конце его отпускает
      ;[motor, whine].forEach((osc, i) => {
        const f = base * pitch * (i ? 2.66 : 1)
        osc.frequency.setValueAtTime(f * (1 + state.sag!), start)
        osc.frequency.exponentialRampToValueAtTime(f, start + run * 0.25)
        osc.frequency.setValueAtTime(f, end - run * 0.15)
        osc.frequency.exponentialRampToValueAtTime(f * (1 + state.sag! * 0.4), end)
      })
      motorGain.gain.setValueAtTime(0, start)
      motorGain.gain.linearRampToValueAtTime(peak * state.motor!, start + run * 0.2)
      motorGain.gain.setValueAtTime(peak * state.motor!, end - run * 0.12)
      motorGain.gain.linearRampToValueAtTime(0, end)

      latch(start, { peak: peak * 0.7, from: 1300, to: 1300, attack: 0.001, length: 0.004, release: 0.025 })
      pressure(start, { peak: peak * state.hiss!, from: state.tone! * 0.8, to: state.tone! * 1.1, attack: run * 0.6, length: run * 0.95, release: run * 0.05 })
      // Рука встала — клапан стравил давление
      valve(end, { peak: peak * state.valve!, from: state.tone! * 1.3, to: state.tone! * 0.9, attack: 0.012, length: 0.05, release: 0.22 })
    })
    hits.add(time)
  }

  return { apply, trigger, hits }
}

export default defineVoice({
  type: 'swing',
  describe: 'Поворот: тяжёлая рука на гидравлике идёт в одну сторону, стравливает давление и возвращается. Удара нет. Звук переходит слева направо и обратно. Длина ноты — оба хода вместе, нота — размер руки.',
  params: {
    motor: { min: 0, max: 1, default: 0.3, describe: 'Громкость мотора' },
    sag: { min: 0, max: 1, default: 0.2, describe: 'Насколько тон оседает под нагрузкой, доля частоты' },
    hiss: { min: 0, max: 1, default: 0.3, describe: 'Громкость шипения на ходу' },
    valve: { min: 0, max: 1, default: 0.55, describe: 'Громкость выдоха клапана в конце хода' },
    tone: { min: 800, max: 10000, curve: 'exp', default: 3800, describe: 'Яркость шипения, Гц' }
  },
  create: createSwing
})
