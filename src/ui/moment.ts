import type { Engine } from '../engine/engine.ts'
import type { Frame } from '../engine/modulation.ts'
import type { FormState } from '../engine/conductor.ts'
import type { StepState } from '../engine/sequencer.ts'
import { t } from './labels.ts'

// Слышимый момент: всё, что движок знает о нём, — для покадровой отрисовки.
// React строит разметку один раз, а живое каждая плитка рисует сама:
// цикл кадров стены (Wall) вызывает у неё draw(moment).

export type Moment = {
  engine: Engine
  // Время, которое слышно прямо сейчас
  now: number
  // Кадр модуляции; null — музыка ещё не началась
  frame: Frame | null
  form: FormState | null
  step: StepState | null
  // Вспышки событий модуляторов, 1 → 0
  flashes: Record<string, number>
}

// То, что умеет рисовать себя покадрово
export type Live = { draw(moment: Moment): void }

export function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value
}

// Уровень метра: −48…0 дБ → 0…1
export function dbToNorm(db: number): number {
  return Number.isFinite(db) ? clamp01((db + 48) / 48) : 0
}

// Текст меняется, только если он другой: лишняя запись в DOM стоит кадра
export function setText(element: Element | null, text: string) {
  if (element && element.textContent !== text) element.textContent = text
}

// Список классов без пустых мест
export function classes(...names: (string | false | null | undefined)[]): string {
  return names.filter(Boolean).join(' ')
}

// Где мы в форме: «Тема · цикл 1 · 40.2»
export function positionText({ structure }: Frame): string {
  const { phaseName, cycle, bar, beat } = structure
  return t('wall.position', { section: phaseName, cycle: cycle + 1, bar, beat })
}
