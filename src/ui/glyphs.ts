import type { ModulatorSpec } from '../schema/modulators.ts'

// Значки и подписи модуляторов

// Формы волн в коробке 32×20 вокруг центра
export function shapeGlyph(shape: string): string {
  const points: string[] = []
  const n = 32

  for (let i = 0; i <= n; i++) {
    const t = i / n
    points.push(`${(t * 32 - 16).toFixed(1)},${(10 - shapeAt(shape, t) * 20).toFixed(1)}`)
  }

  return `M ${points.join(' L ')}`
}

function shapeAt(shape: string, t: number): number {
  switch (shape) {
    case 'sine':
      return 0.5 - 0.5 * Math.cos(2 * Math.PI * t)
    case 'triangle':
      return t < 0.5 ? 2 * t : 2 - 2 * t
    case 'saw':
      return t
    case 'ramp':
      return 1 - t
    case 'square':
      return t < 0.5 ? 1 : 0
    case 'random':
      return 0.5 + 0.32 * Math.sin(t * 9.1) * Math.cos(t * 3.7 + 1)
    case 'steps':
      return [0.3, 0.8, 0.5, 0.9, 0.2][Math.min(4, Math.floor(t * 5))]!
    default:
      return 0.5
  }
}

export function formatBars(value: unknown): string {
  const bars = Number(value)
  if (bars >= 1) return `${+bars.toFixed(2)} bar`
  return `${Math.round(bars * 16)}/16`
}

// Строка под именем модулятора: вид и главная настройка
export function modulatorMeta(spec: ModulatorSpec): string {
  switch (spec.type) {
    case 'lfo':
      return `${spec.shape} · ${formatBars(spec.period)}`
    case 'smoothRandom':
      return `drift · ${formatBars(spec.period)}`
    case 'sampleHold':
      return `s&h · ${formatBars(spec.interval)}`
    case 'turing':
      return `turing · ${spec.length} bit`
    case 'euclid':
      return `euclid · ${spec.steps}`
    case 'dice':
      return `dice · 1/${spec.stepsPerBar}`
    case 'audioLfo':
      return `audio · ${spec.hz?.[0]}–${spec.hz?.[1]} Hz`
    default:
      return spec.type
  }
}
