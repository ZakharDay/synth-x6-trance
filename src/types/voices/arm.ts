import * as Tone from 'tone'

import { createBreath } from './breath.ts'
import { createBody } from './collision.ts'
import { createHitLog } from './envelope.ts'
import { defineVoice, type ApplyParam, type VoiceContext, type VoiceEvent, type VoiceInstance, type VoiceState } from '../define.ts'

// Рука робота: мотор дугой набирает обороты и сбавляет, вместе с ним растёт
// шелест редуктора, в конце — мягкая посадка.

function createArm({ channel }: VoiceContext): VoiceInstance {
  const state: VoiceState = {}

  // Тон и его октава: в октаве слышно, как едет мотор
  const low = new Tone.Oscillator({ type: 'triangle', frequency: 200 }).start()
  const high = new Tone.Oscillator({ type: 'sine', frequency: 400 }).start()
  const motor = new Tone.Gain(0)
  low.connect(motor)
  high.chain(new Tone.Gain(1.2), motor)
  motor.connect(channel)

  const gears = createBreath(channel, 0.7)
  const strike = createBody(channel)
  const hits = createHitLog()

  const apply: Record<string, ApplyParam> = {
    motor: (v) => (state.motor = v),
    arc: (v) => (state.arc = v),
    gears: (v) => (state.gears = v),
    tone: (v) => (state.tone = v),
    landing: (v) => (state.landing = v)
  }

  function trigger(time: number, { velocity = 1, note = 57, duration = 0.8 }: VoiceEvent) {
    const base = Tone.Frequency(note, 'midi').toFrequency()
    const length = Math.max(0.2, duration)
    const end = time + length

    ;[low, high].forEach((osc, i) => {
      const f = base * (i + 1)
      osc.frequency.cancelAndHoldAtTime(time)
      osc.frequency.setValueAtTime(f, time)
      osc.frequency.linearRampToValueAtTime(f * (1 + state.arc! * 0.8), time + length * 0.4)
      osc.frequency.linearRampToValueAtTime(f * (1 + state.arc!), time + length * 0.7)
      osc.frequency.linearRampToValueAtTime(f * (1 + state.arc! * 0.7), end)
    })
    motor.gain.cancelAndHoldAtTime(time)
    motor.gain.linearRampToValueAtTime(velocity * state.motor!, time + length * 0.5)
    motor.gain.setValueAtTime(velocity * state.motor!, end - 0.05)
    motor.gain.linearRampToValueAtTime(0, end + 0.02)

    gears(time, { peak: velocity * state.gears!, from: state.tone! * 0.6, to: state.tone!, attack: length * 0.7, length, release: 0.15 })
    strike(end, { peak: velocity * state.landing!, base: base * 1.25, ring: 0.3, bright: 0.15, low: 0.3, rumble: 0.6 })
    hits.add(time)
  }

  return { apply, trigger, hits }
}

export default defineVoice({
  type: 'arm',
  describe: 'Рука робота: мотор дугой набирает обороты и сбавляет, шелестит редуктор, в конце мягкая посадка. Длина ноты — время хода, нота — размер руки.',
  params: {
    motor: { min: 0, max: 1, default: 0.08, describe: 'Громкость мотора' },
    arc: { min: 0, max: 1, default: 0.34, describe: 'Насколько поднимаются обороты, доля частоты' },
    gears: { min: 0, max: 1, default: 0.75, describe: 'Громкость шелеста редуктора' },
    tone: { min: 800, max: 10000, curve: 'exp', default: 3800, describe: 'Яркость шелеста, Гц' },
    landing: { min: 0, max: 1, default: 0.6, describe: 'Громкость посадки' }
  },
  create: createArm
})
