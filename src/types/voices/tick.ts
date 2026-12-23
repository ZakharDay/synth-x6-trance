import * as Tone from 'tone'

import { percussive, createHitLog } from './envelope.ts'
import { defineVoice, type ApplyParam, type VoiceContext, type VoiceEvent, type VoiceInstance, type VoiceState } from '../define.ts'

// Щелчок в 1–3 кГц на последней шестнадцатой перед долей (как в референсе):
// узкая полоса шума и короткий синус-блип для «деревянного» тела.

function createTick({ channel }: VoiceContext): VoiceInstance {
  const state: VoiceState = {}

  const noise = new Tone.Noise('pink').start()
  const band = new Tone.Filter({ type: 'bandpass', frequency: 2200, Q: 5 })
  const noiseGain = new Tone.Gain(0)

  const blip = new Tone.Oscillator({ type: 'sine', frequency: 2200 }).start()
  const blipGain = new Tone.Gain(0)

  noise.chain(band, noiseGain, channel)
  blip.chain(blipGain, channel)

  const hits = createHitLog()

  // Как значения параметров попадают в звук (диапазоны — в описании типа)
  const apply: Record<string, ApplyParam> = {
    tone: (v, time) => {
      band.frequency.linearRampToValueAtTime(v, time)
      blip.frequency.linearRampToValueAtTime(v, time)
    },
    decay: (v) => (state.decay = v),
    body: (v) => (state.body = v)
  }

  function trigger(time: number, { velocity = 1 }: VoiceEvent) {
    percussive(noiseGain.gain, time, {
      peak: velocity * (1 - state.body) * 2,
      decay: state.decay
    })
    percussive(blipGain.gain, time, {
      peak: velocity * state.body * 0.5,
      decay: state.decay * 0.6
    })

    hits.add(time)
  }

  return { apply, trigger, hits }
}

export default defineVoice({
  type: 'tick',
  describe: 'Щелчок в 1–3 кГц на последней шестнадцатой перед долей (как в референсе): узкая полоса шума и короткий синус-блип для «деревянного» тела.',
  capabilities: { unpitched: true },
  params: {
    tone: { min: 800, max: 5000, curve: 'exp', default: 2200, describe: 'Тон щелчка, Гц' },
    decay: { min: 0.004, max: 0.08, curve: 'exp', default: 0.018, describe: 'Длина щелчка, с' },
    body: { min: 0, max: 1, default: 0.3, describe: 'Доля синуса в звуке' }
  },
  create: createTick
})
