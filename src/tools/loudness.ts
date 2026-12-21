// Громкость звука в LUFS (ITU-R BS.1770): фильтр, похожий на слух, и среднее
// по блокам 400 мс без тишины. Чистая математика, без Web Audio.

type Biquad = { b0: number; b1: number; b2: number; a1: number; a2: number }

const BLOCK = 0.4
const HOP = 0.1
const ABSOLUTE_GATE = -70
const RELATIVE_GATE = -10

// K-взвешивание: подъём верхов и срез низов
function kWeighting(rate: number): [Biquad, Biquad] {
  const k1 = Math.tan((Math.PI * 1681.974450955533) / rate)
  const q1 = 0.7071752369554196
  const high = 10 ** (3.999843853973347 / 20)
  const mid = high ** 0.4996667741545416
  const n1 = 1 + k1 / q1 + k1 * k1
  const shelf = {
    b0: (high + (mid * k1) / q1 + k1 * k1) / n1,
    b1: (2 * (k1 * k1 - high)) / n1,
    b2: (high - (mid * k1) / q1 + k1 * k1) / n1,
    a1: (2 * (k1 * k1 - 1)) / n1,
    a2: (1 - k1 / q1 + k1 * k1) / n1
  }

  const k2 = Math.tan((Math.PI * 38.13547087602444) / rate)
  const q2 = 0.5003270373238773
  const n2 = 1 + k2 / q2 + k2 * k2
  return [shelf, { b0: 1, b1: -2, b2: 1, a1: (2 * (k2 * k2 - 1)) / n2, a2: (1 - k2 / q2 + k2 * k2) / n2 }]
}

// Энергия сигнала по отрезкам HOP
function hopEnergy(samples: Float32Array, rate: number): number[] {
  const [f, g] = kWeighting(rate)
  const hop = Math.round(rate * HOP)
  const energy: number[] = []
  let [x1, x2, y1, y2, z1, z2] = [0, 0, 0, 0, 0, 0]
  let sum = 0

  for (let i = 0; i < samples.length; i++) {
    const x = samples[i]!
    const y = f.b0 * x + f.b1 * x1 + f.b2 * x2 - f.a1 * y1 - f.a2 * y2
    const z = g.b0 * y + g.b1 * y1 + g.b2 * y2 - g.a1 * z1 - g.a2 * z2
    x2 = x1
    x1 = x
    y2 = y1
    y1 = y
    z2 = z1
    z1 = z
    sum += z * z
    if ((i + 1) % hop === 0) {
      energy.push(sum / hop)
      sum = 0
    }
  }
  return energy
}

const toLufs = (energy: number) => -0.691 + 10 * Math.log10(energy)
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length

// Энергия каналов, звучащих вместе (стерео — два). Куски одной записи можно
// измерить по отдельности и сложить списки подряд
export function energyOf(channels: Float32Array[], rate: number): number[] {
  const perChannel = channels.map((channel) => hopEnergy(channel, rate))
  return perChannel[0]?.map((_, i) => perChannel.reduce((sum, energy) => sum + energy[i]!, 0)) ?? []
}

// Громкость по энергии отрезков. Тишина — −Infinity
export function loudness(hops: number[]): number {
  const size = Math.round(BLOCK / HOP)
  const blocks = hops.slice(size - 1).map((_, i) => mean(hops.slice(i, i + size)))

  const audible = blocks.filter((block) => toLufs(block) > ABSOLUTE_GATE)
  if (!audible.length) return -Infinity
  const gate = toLufs(mean(audible)) + RELATIVE_GATE
  return toLufs(mean(audible.filter((block) => toLufs(block) > gate)))
}

// Наибольший отсчёт, dBFS
export function peak(channels: Float32Array[]): number {
  let max = 0
  channels.forEach((channel) => {
    for (let i = 0; i < channel.length; i++) max = Math.max(max, Math.abs(channel[i]!))
  })
  return 20 * Math.log10(max)
}
