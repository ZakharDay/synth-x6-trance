import * as Tone from 'tone'

import { percussive } from './envelope.ts'

// Столкновение тяжёлых частей: удар в упор и два неровных отскока. Все три
// возбуждают один и тот же корпус, поэтому звенят на одних частотах.

// Резонансы корпуса относительно нижнего: частота, громкость, добротность
const BODY: [ratio: number, gain: number, q: number][] = [
  [1, 19, 7],
  [2.35, 9, 7],
  [3.9, 5.5, 7],
  [12.5, 1.1, 2]
]

// Удары: когда (доля размаха), сила, сколько в ударе верха и низа
const HITS = [
  { at: 0, force: 1, bright: 0.9, low: 0.2 },
  { at: 0.41, force: 0.9, bright: 0.2, low: 0.8 },
  { at: 1, force: 0.62, bright: 0.17, low: 0.75 }
]

export type CollisionShape = { velocity: number; base: number; spread: number; bounce: number; ring: number; weight: number }

export function createCollision(output: Tone.InputNode) {
  const noise = new Tone.Noise('white').start()

  const strike = new Tone.Gain(0)
  noise.connect(strike)
  const body = BODY.map(([, gain, Q]) => {
    const filter = new Tone.Filter({ type: 'bandpass', frequency: 400, Q })
    strike.chain(filter, new Tone.Gain(gain), output)
    return filter
  })

  // Сам контакт: короткий сухой шум
  const contact = new Tone.Gain(0)
  const contactBand = new Tone.Filter({ type: 'bandpass', frequency: 1900, Q: 0.5 })
  noise.chain(contact, contactBand, output)

  // Масса: низкий гул, который отзывается на каждый удар
  const mass = new Tone.Oscillator({ type: 'sine', frequency: 45 }).start()
  const massGain = new Tone.Gain(0)
  mass.chain(massGain, output)

  // Возвращает время последнего удара
  return function collide(time: number, { velocity, base, spread, bounce, ring, weight }: CollisionShape): number {
    body.forEach((filter, i) => filter.frequency.setValueAtTime(base * BODY[i]![0], time))

    HITS.forEach(({ at, force, bright, low }, i) => {
      const hit = time + at * spread
      const peak = velocity * force * (i ? bounce : 1)
      if (peak <= 0) return
      percussive(strike.gain, hit, { peak, attack: 0.002, decay: ring })
      percussive(contact.gain, hit, { peak: peak * bright, decay: 0.2 })
      mass.frequency.cancelAndHoldAtTime(hit)
      mass.frequency.setValueAtTime(base * 0.45, hit)
      mass.frequency.exponentialRampToValueAtTime(base * 0.27, hit + 0.03)
      percussive(massGain.gain, hit, { peak: Math.max(0.0002, peak * low * weight), attack: 0.006, decay: 0.75 })
    })
    return time + spread
  }
}
