import * as Tone from 'tone'
import { defineVoice, type ApplyParam, type VoiceContext, type VoiceInstance } from '../define.ts'

// Океан: непрерывный голос без ударов. Два канала розового шума через ФНЧ
// с чуть разными срезами (ширина стерео) и шипение пены сверху.
// Волны делает модуляция: прибой двигает громкость и срез.

function createOcean({ channel }: VoiceContext): VoiceInstance {
  const left = new Tone.Noise('pink').start()
  const right = new Tone.Noise('pink').start()
  const foam = new Tone.Noise('white').start()

  const filterL = new Tone.Filter({ type: 'lowpass', rolloff: -24, frequency: 800 })
  const filterR = new Tone.Filter({ type: 'lowpass', rolloff: -24, frequency: 900 })
  const rumbleCut = new Tone.Filter({ type: 'highpass', frequency: 90 })
  const merge = new Tone.Merge()

  const foamFilter = new Tone.Filter({ type: 'highpass', frequency: 5000 })
  const foamGain = new Tone.Gain(0)

  const level = new Tone.Gain(0)

  left.connect(filterL)
  right.connect(filterR)
  filterL.connect(merge, 0, 0)
  filterR.connect(merge, 0, 1)
  merge.connect(rumbleCut)
  rumbleCut.connect(level)

  foam.chain(foamFilter, foamGain, level)
  level.connect(channel)

  // Как значения параметров попадают в звук (диапазоны — в описании типа)
  const apply: Record<string, ApplyParam> = {
    level: (v, time) => {
      level.gain.linearRampToValueAtTime(v, time)
      foamGain.gain.linearRampToValueAtTime(v * v * 0.35, time)
    },
    cutoff: (v, time) => {
      filterL.frequency.linearRampToValueAtTime(v, time)
      filterR.frequency.linearRampToValueAtTime(v * 1.15, time)
    },
    foam: (v, time) => foamFilter.frequency.linearRampToValueAtTime(v, time)
  }

  return { apply, trigger() {}, hits: { add() {}, last: () => -Infinity } }
}

export default defineVoice({
  type: 'ocean',
  describe: 'Океан: непрерывный голос без ударов. Два канала розового шума через ФНЧ с чуть разными срезами (ширина стерео) и шипение пены сверху. Волны делает модуляция: прибой двигает громкость и срез.',
  params: {
    level: { min: 0, max: 1, default: 0.5, describe: 'Громкость волны 0…1 (пена растёт быстрее тела)' },
    cutoff: { min: 150, max: 5000, curve: 'exp', default: 800, describe: 'Срез тела волны, Гц' },
    foam: { min: 2000, max: 12000, curve: 'exp', default: 5000, describe: 'Яркость пены, Гц' }
  },
  capabilities: { continuous: true },
  create: createOcean
})
