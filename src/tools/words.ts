import { effectTypes } from '../types/effects/index.ts'
import type { PatchData } from '../schema/patch.ts'

// Общие слова и числа для осмотра и сравнения патчей.

export const LANES: Record<string, string> = { closed: 'закрытые', open: 'открытые' }

// Число без лишних знаков: 0.35, 1.5, 236, 3500
export function num(value: number): string {
  const size = Math.abs(value)
  return String(Number(value.toFixed(size >= 100 ? 0 : size >= 10 ? 1 : 3)))
}

export const percent = (share: number) => `${Math.round(share * 100)}%`

// Такты для человека считаются с единицы: [0, 16) → 1–16
export const barSpan = ([from, to]: [number, number] | number[]) => (to! - from! <= 1 ? num(from! + 1) : `${num(from! + 1)}–${num(to!)}`)

export function clockTime(seconds: number): string {
  const whole = Math.round(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

// Имя сущности патча для человека: «Лид (lead)»
export function named(patch: PatchData, id: string): string {
  const name = patch.voices[id]?.name ?? patch.modulators.find((m) => m.id === id)?.name
  if (name) return `${name} (${id})`
  if (patch.mix.returns?.[id]) return `возврат ${id}`
  return id
}

// Слой: «Хэты закрытые (hats.closed)»
export function layerName(patch: PatchData, key: string): string {
  const [voice, lane] = key.split('.') as [string, string | undefined]
  const name = patch.voices[voice]?.name ?? voice
  return lane ? `${name} ${LANES[lane] ?? lane}` : name
}

// «удар», «удара», «ударов»
export function plural(count: number, one: string, few: string, many: string): string {
  const tens = count % 100
  const units = count % 10
  const word = tens > 10 && tens < 20 ? many : units === 1 ? one : units > 1 && units < 5 ? few : many
  return `${count} ${word}`
}

// Цепочка эффектов: «filter highpass 300 Гц → …» — сводками из описаний типов
export function chainWords(chain: { type: string; [key: string]: unknown }[] = []): string {
  return chain
    .map((entry) => {
      const type = effectTypes[entry.type]!
      const values = { ...Object.fromEntries(Object.entries(type.params).map(([name, param]) => [name, param.default])), ...entry }
      return `${type.short ?? type.type}: ${type.summary?.(values) ?? ''}`
    })
    .join(' → ')
}

// Таблица с ровными колонками
export function table(rows: string[][], indent = '  '): string[] {
  const widths = rows[0]?.map((_, i) => Math.max(...rows.map((row) => row[i]?.length ?? 0))) ?? []
  return rows.map((row) => (indent + row.map((cell, i) => (i === row.length - 1 ? cell : cell.padEnd(widths[i]!))).join('  ')).trimEnd())
}
