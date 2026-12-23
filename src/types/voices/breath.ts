import * as Tone from 'tone'

// Выдох давления: шум в узкой полосе, полоса плавно едет от from к to.
export type BreathShape = { peak: number; from: number; to: number; attack: number; length: number; release: number }

export function createBreath(output: Tone.InputNode, Q = 1.2) {
  const noise = new Tone.Noise('white').start()
  const band = new Tone.Filter({ type: 'bandpass', frequency: 4000, Q })
  const gain = new Tone.Gain(0)
  noise.chain(band, gain, output)

  return function breathe(time: number, { peak, from, to, attack, length, release }: BreathShape) {
    band.frequency.cancelAndHoldAtTime(time)
    band.frequency.setValueAtTime(from, time)
    band.frequency.linearRampToValueAtTime(to, time + length + release)
    gain.gain.cancelAndHoldAtTime(time)
    gain.gain.linearRampToValueAtTime(peak, time + attack)
    gain.gain.setValueAtTime(peak, time + Math.max(attack, length))
    gain.gain.linearRampToValueAtTime(0, time + Math.max(attack, length) + release)
  }
}
