import * as Tone from 'tone'
import { defineVoice, type ApplyParam, type VoiceContext, type VoiceInstance } from '../define.ts'

// Цикады: непрерывный голос. Два хора насекомых (левый и правый) —
// узкие полосы высокого шума с быстрой амплитудной модуляцией 40–80 Гц
// (тот самый LFO на скорости аудио) и медленным «накатом» громкости.

function createCicadas({ channel }: VoiceContext): VoiceInstance {
  const noiseL = new Tone.Noise('white').start()
  const noiseR = new Tone.Noise('white').start()

  const bandL = new Tone.Filter({ type: 'bandpass', frequency: 6000, Q: 9 })
  const bandR = new Tone.Filter({ type: 'bandpass', frequency: 6600, Q: 9 })

  // Гейты, чьей громкостью управляет LFO на скорости аудио
  const amL = new Tone.Gain(0)
  const amR = new Tone.Gain(0)
  const lfoL = new Tone.LFO({ frequency: 60, min: 0, max: 1, type: 'sine' }).start()
  const lfoR = new Tone.LFO({ frequency: 64, min: 0, max: 1, type: 'sine', phase: 90 }).start()
  lfoL.connect(amL.gain)
  lfoR.connect(amR.gain)

  // Медленный накат хора, несинхронный с тактом — как в природе
  const swell = new Tone.Gain(0)
  const swellLfo = new Tone.LFO({ frequency: 0.11, min: 0.35, max: 1 }).start()
  swellLfo.connect(swell.gain)

  const merge = new Tone.Merge()
  const level = new Tone.Gain(0.5)

  noiseL.chain(bandL, amL)
  noiseR.chain(bandR, amR)
  amL.connect(merge, 0, 0)
  amR.connect(merge, 0, 1)
  merge.chain(swell, level, channel)

  // Как значения параметров попадают в звук (диапазоны — в описании типа)
  const apply: Record<string, ApplyParam> = {
    level: (v, time) => level.gain.linearRampToValueAtTime(v, time),
    rate: (v, time) => {
      lfoL.frequency.linearRampToValueAtTime(v, time)
      lfoR.frequency.linearRampToValueAtTime(v * 1.07, time)
    },
    tone: (v, time) => {
      bandL.frequency.linearRampToValueAtTime(v, time)
      bandR.frequency.linearRampToValueAtTime(v * 1.1, time)
    }
  }

  return { apply, trigger() {}, hits: { add() {}, last: () => -Infinity } }
}

export default defineVoice({
  type: 'cicadas',
  describe: 'Цикады: непрерывный голос. Два хора насекомых (левый и правый) — узкие полосы высокого шума с быстрой амплитудной модуляцией 40–80 Гц (тот самый LFO на скорости аудио) и медленным «накатом» громкости.',
  params: {
    level: { min: 0, max: 1, default: 0.5, describe: 'Громкость хора' },
    rate: { min: 40, max: 80, default: 60, describe: 'Скорость стрекота, Гц (правый хор чуть быстрее)' },
    tone: { min: 3500, max: 9000, curve: 'exp', default: 6000, describe: 'Высота хора, Гц' }
  },
  capabilities: { continuous: true },
  create: createCicadas
})
