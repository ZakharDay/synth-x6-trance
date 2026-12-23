import * as Tone from 'tone'

import { percussive, createHitLog } from './envelope.ts'
import { defineVoice, type ApplyParam, type VoiceContext, type VoiceEvent, type VoiceInstance, type VoiceState } from '../define.ts'

// Малый барабан для дробей в нарастаниях и сбивках:
// короткий тон (тело) + шум через полосовой фильтр (пружины).

function createSnare({ channel }: VoiceContext): VoiceInstance {
  const state: VoiceState = {}

  const noise = new Tone.Noise('white').start()
  const band = new Tone.Filter({ type: 'bandpass', frequency: 3500, Q: 0.8 })
  const high = new Tone.Filter({ type: 'highpass', frequency: 900 })
  const noiseGain = new Tone.Gain(0)

  const body = new Tone.Oscillator({ type: 'triangle', frequency: 190 }).start()
  const bodyGain = new Tone.Gain(0)

  noise.chain(band, high, noiseGain, channel)
  body.chain(bodyGain, channel)

  const hits = createHitLog()

  // Как значения параметров попадают в звук (диапазоны — в описании типа)
  const apply: Record<string, ApplyParam> = {
    tone: (v, time) => body.frequency.setValueAtTime(v, time),
    snappy: (v) => (state.snappy = v),
    decay: (v) => (state.decay = v)
  }

  function trigger(time: number, { velocity = 0.8 }: VoiceEvent) {
    percussive(noiseGain.gain, time, { peak: velocity * state.snappy, decay: state.decay })
    percussive(bodyGain.gain, time, { peak: velocity * (1 - state.snappy) * 1.4, decay: state.decay * 0.5 })
    hits.add(time)
  }

  return { apply, trigger, hits }
}

export default defineVoice({
  type: 'snare',
  describe: 'Малый барабан для дробей в нарастаниях и сбивках: короткий тон (тело) + шум через полосовой фильтр (пружины).',
  capabilities: { unpitched: true },
  params: {
    tone: { min: 120, max: 400, curve: 'exp', default: 190, describe: 'Высота тела, Гц' },
    snappy: { min: 0, max: 1, default: 0.7, describe: 'Доля шума (пружин)' },
    decay: { min: 0.03, max: 0.4, curve: 'exp', default: 0.11, describe: 'Затухание, с' }
  },
  create: createSnare
})
