import * as Tone from 'tone'

import { createBody, createCollision } from './collision.ts'
import { createHitLog, percussive } from './envelope.ts'
import { defineVoice, type ApplyParam, type VoiceContext, type VoiceEvent, type VoiceInstance, type VoiceState } from '../define.ts'

// Гидравлика: защёлка открылась, мотор осел под нагрузкой и тянет, поршень
// шипит, нагрузка ушла — и тяжёлая часть с отскоками встаёт в упор.

function createHydraulic({ channel }: VoiceContext): VoiceInstance {
  const state: VoiceState = {}

  // Почти чистый тон и тихий нестройный призвук редуктора
  const motor = new Tone.Oscillator({ type: 'triangle', frequency: 110 }).start()
  const whine = new Tone.Oscillator({ type: 'sine', frequency: 290 }).start()
  const motorGain = new Tone.Gain(0)
  motor.connect(motorGain)
  whine.chain(new Tone.Gain(0.12), motorGain)
  motorGain.connect(channel)

  const noise = new Tone.Noise('white').start()
  const hissBand = new Tone.Filter({ type: 'bandpass', frequency: 3500, Q: 1.4 })
  const hissGain = new Tone.Gain(0)
  noise.chain(hissBand, hissGain, channel)

  const latchBand = new Tone.Filter({ type: 'bandpass', frequency: 1300, Q: 1 })
  const latchGain = new Tone.Gain(0)
  noise.chain(latchBand, latchGain, channel)

  const collide = createCollision(channel)
  // Вторая, более крупная часть: добавляет размер, а не ещё одну бочку
  const strikeHeft = createBody(channel)
  const hits = createHitLog()

  const apply: Record<string, ApplyParam> = {
    motor: (v) => (state.motor = v),
    sag: (v) => (state.sag = v),
    hiss: (v) => (state.hiss = v),
    tone: (v) => (state.tone = v),
    slam: (v) => (state.slam = v),
    spread: (v) => (state.spread = v),
    ring: (v) => (state.ring = v),
    weight: (v) => (state.weight = v),
    heft: (v) => (state.heft = v)
  }

  function trigger(time: number, { velocity = 1, note = 45, duration = 0.8 }: VoiceEvent) {
    const { motor: loud, sag, hiss, tone, slam, spread, ring, weight, heft } = state as Record<string, number>
    const base = Tone.Frequency(note, 'midi').toFrequency()
    const length = Math.max(0.12, duration)
    const end = time + length
    const start = time + Math.min(0.12, length * 0.2)

    percussive(latchGain.gain, time, { peak: velocity * 1.2, decay: 0.03 })

    // Берёт нагрузку — тон оседает; нагрузка ушла — подскакивает
    ;[motor, whine].forEach((osc, i) => {
      const f = base * (i ? 2.66 : 1)
      osc.frequency.cancelAndHoldAtTime(time)
      osc.frequency.setValueAtTime(f * (1 + sag!), start)
      osc.frequency.exponentialRampToValueAtTime(f, start + length * 0.18)
      osc.frequency.setValueAtTime(f, end - length * 0.08)
      osc.frequency.exponentialRampToValueAtTime(f * (1 + sag! * 0.4), end)
    })
    motorGain.gain.cancelAndHoldAtTime(time)
    motorGain.gain.setValueAtTime(0, start)
    motorGain.gain.linearRampToValueAtTime(velocity * loud!, start + length * 0.15)
    motorGain.gain.setValueAtTime(velocity * loud!, end - 0.03)
    motorGain.gain.linearRampToValueAtTime(0, end)

    // Давление растёт: шип громче и выше
    hissBand.frequency.cancelAndHoldAtTime(time)
    hissBand.frequency.setValueAtTime(tone! * 0.8, start)
    hissBand.frequency.linearRampToValueAtTime(tone! * 1.1, end)
    hissGain.gain.cancelAndHoldAtTime(time)
    hissGain.gain.setValueAtTime(0, start)
    hissGain.gain.linearRampToValueAtTime(velocity * hiss! * 0.5, start + 0.05)
    hissGain.gain.linearRampToValueAtTime(velocity * hiss!, end - 0.02)
    hissGain.gain.linearRampToValueAtTime(0, end + 0.04)

    collide(end, { velocity: velocity * slam!, base: base * 1.5, spread: spread!, bounce: 1, ring: ring!, weight: weight! })
    if (heft! > 0) strikeHeft(end + 0.008, { peak: velocity * slam! * heft!, base: base * 0.9, ring: ring! * 1.5, bright: 0, low: 0 })
    hits.add(time)
  }

  return { apply, trigger, hits }
}

export default defineVoice({
  type: 'hydraulic',
  describe: 'Гидравлика: щёлкает защёлка, мотор оседает под нагрузкой и тянет, поршень шипит, в конце тяжёлая часть с отскоками встаёт в упор. Длина ноты — время хода, нота — размер механизма.',
  params: {
    motor: { min: 0, max: 1, default: 0.3, describe: 'Громкость мотора' },
    sag: { min: 0, max: 1, default: 0.2, describe: 'Насколько тон оседает под нагрузкой, доля частоты' },
    hiss: { min: 0, max: 1, default: 0.2, describe: 'Громкость шипения поршня' },
    tone: { min: 800, max: 10000, curve: 'exp', default: 3800, describe: 'Яркость шипения, Гц' },
    slam: { min: 0, max: 1, default: 1, describe: 'Громкость удара в упор' },
    spread: { min: 0.06, max: 1, curve: 'exp', default: 0.39, describe: 'Время от удара до последнего отскока, с' },
    ring: { min: 0.03, max: 1.5, curve: 'exp', default: 0.42, describe: 'Сколько звенит корпус после удара, с' },
    weight: { min: 0, max: 1, default: 0.6, describe: 'Масса: громкость низкого гула' },
    heft: { min: 0, max: 1, default: 0, describe: 'Вторая, более крупная часть бьёт вместе с первой: удар массивнее' }
  },
  create: createHydraulic
})
