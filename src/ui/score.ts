import { describeArrangement, normalizeConductor, type MapRow } from '../engine/conductor.ts'
import type { Engine } from '../engine/engine.ts'
import { createModulation } from '../engine/modulation.ts'
import { mapNormalized } from '../engine/params.ts'
import { createParticipation } from '../engine/participation.ts'
import { TICKS_PER_BAR } from '../engine/tape.ts'
import { simulate, type HitSource } from '../tools/simulate.ts'
import { createModulator } from '../types/modulators/index.ts'
import type { VoiceEvent } from '../types/define.ts'
import { voiceTypes } from '../types/voices/index.ts'
import { t } from './labels.ts'

// Партитура цикла для карты дирижёра: что известно заранее.
//
// Ноты берём из прогона патча без звука (simulate) на два круга: удар, который
// повторился на том же месте, предписан патчем, остальные рождаются на ходу.
// Так же с автоматизацией: план кривой — это вклад модуляторов, которые
// зависят только от времени; случайных в нём нет.

// Модуляторы без случайности — если и всё, что в них входит, такое же
const TIMED = new Set(['lfo', 'sampleHold', 'euclid'])
// Точек плана на такт
export const PLAN_RATE = 32
// Если за такт кривая проходит больше стольких полных размахов, это уже не
// линия, а заливка
const FAST = 4

const HEIGHT = { energy: 60, hits: 36, pitched: 76, curve: 52, fast: 32 }
const GROUP_GAP = 12

export type Mark = { tick: number; source: HitSource; event: VoiceEvent }
export type LayerRow = { kind: 'layer'; key: string; top: number; height: number; label: string; map: MapRow; marks: Mark[]; range: [number, number] | null }
export type CurveRow = {
  kind: 'curve'
  key: string
  top: number
  height: number
  label: string
  // Плана нет, если кривую ведёт только случайность или зритель
  planned: boolean
  // Есть ли в кривой то, чего план не знает
  live: boolean
  fast: boolean
  // Какой ход кривой растянут на высоту строки: малый ход на полной шкале
  // выглядел бы прямой
  span: [number, number]
}
export type EnergyRow = { kind: 'energy'; key: string; top: number; height: number; label: string }
export type ScoreRow = LayerRow | CurveRow | EnergyRow

export type Score = {
  rows: ScoreRow[]
  height: number
  known: Set<string>
  energyAt: ((bar: number) => number) | null
  thresholds: { layer: string; value: number }[]
}

// Высоты ноты или аккорда; у ударных без высоты — пусто
export function pitchesOf({ note, notes }: VoiceEvent): number[] {
  return notes ?? (note === undefined ? [] : [note])
}

// Удар на своём месте цикла — чтобы сравнивать круги
export function markKey(layer: string, tick: number, event: VoiceEvent, range: LayerRow['range']): string {
  return `${layer}|${tick}|${range ? pitchesOf(event).join(',') : ''}`
}

export function layerKey(voice: string, { lane }: VoiceEvent): string {
  return lane ? `${voice}.${lane}` : voice
}

// Слои карты: голоса в порядке стены, у хэтов — обе дорожки
function layersOf({ patch, voices }: Engine): { key: string; voice: string }[] {
  const order = Object.entries(patch.layout.voices ?? {})
    .sort(([, a], [, b]) => a[1] - b[1] || a[0] - b[0])
    .map(([id]) => id)

  return order.flatMap((voice) => {
    const lanes = voices.find(({ id }) => id === voice)?.lanes
    return lanes ? lanes.map((lane) => ({ key: `${voice}.${lane}`, voice })) : [{ key: voice, voice }]
  })
}

// Энергия по ходу цикла — только если это LFO: он зависит лишь от времени
function energyOf({ patch, seed }: Engine): Score['energyAt'] {
  const spec = patch.modulators.find(({ id }) => id === patch.conductor?.energy?.source)
  if (spec?.type !== 'lfo') return null
  const lfo = createModulator(spec, { seed })
  return (bar) => lfo.compute(bar, lfo.params, {}, 0).value
}

// Модуляторы, чей ход известен заранее
function timedModulators({ patch }: Engine): Set<string> {
  const known = new Map<string, boolean>()
  const isTimed = (id: string): boolean => {
    const seen = known.get(id)
    if (seen !== undefined) return seen
    known.set(id, false)
    const spec = patch.modulators.find((modulator) => modulator.id === id)
    const inputs = [...(spec?.sources ?? []), ...patch.routes.filter(({ to }) => to.split('.')[0] === id).map(({ from }) => from)]
    const result = Boolean(spec && TIMED.has(spec.type) && inputs.every(isTimed))
    known.set(id, result)
    return result
  }
  return new Set(patch.modulators.map(({ id }) => id).filter(isTimed))
}

// План кривых на круг: нормированные значения, PLAN_RATE точек на такт. Период
// модулятора может не делиться на цикл, поэтому у каждого круга план свой
export function planOf(engine: Engine, cycle: number): Record<string, Float32Array> {
  const { patch, seed, params, structure } = engine
  const timed = timedModulators(engine)
  const modulation = createModulation({
    // Случайные связи остаются, но не сдвигают кривую
    patch: { ...patch, routes: patch.routes.map((route) => (timed.has(route.from) ? route : { ...route, amount: 0 })) },
    seed,
    params,
    // Свой экземпляр: пути те же, но касаний нет
    participation: createParticipation(patch.participation)
  })
  const { cycleBars } = structure
  const plan = Object.fromEntries(modulation.targetPaths.map((path) => [path, new Float32Array(cycleBars * PLAN_RATE)]))

  for (let i = 0; i < cycleBars * PLAN_RATE; i++) {
    const bars = cycle * cycleBars + i / PLAN_RATE
    const { targets } = modulation.compute(0, bars, structure.at(bars))
    modulation.targetPaths.forEach((path) => (plan[path]![i] = targets[path]!.norm))
  }
  return plan
}

// Ход кривой: план с запасом на случайные связи и руку зрителя
function spanOf({ patch, participation }: Engine, path: string, curve: Float32Array, timed: Set<string>): [number, number] {
  const random = patch.routes.filter(({ from, to }) => to === path && !timed.has(from)).reduce((sum, { amount }) => sum + Math.abs(amount), 0)
  const [down, up] = participation.controls[path]?.range ?? [0, 0]
  let low = 1
  let high = 0
  curve.forEach((value) => {
    low = Math.min(low, value)
    high = Math.max(high, value)
  })
  return [Math.max(0, low - random + Math.min(0, down)), Math.min(1, high + random + Math.max(0, up))]
}

function isFast(curve: Float32Array | undefined): boolean {
  if (!curve) return false
  for (let from = 0; from < curve.length; from += PLAN_RATE) {
    let travel = 0
    for (let i = from + 1; i < from + PLAN_RATE; i++) travel += Math.abs(curve[i]! - curve[i - 1]!)
    if (travel > FAST) return true
  }
  return false
}

function buildScore(engine: Engine): Score {
  const { patch, structure } = engine
  const { cycleBars } = structure
  const energyAt = energyOf(engine)
  const { rows: maps, gates } = describeArrangement(normalizeConductor(patch.conductor, patch.voices), structure, energyAt ?? (() => 1), layersOf(engine))
  const thresholds = Object.entries(gates).flatMap(([layer, rule]) => ('above' in rule ? [{ layer, value: rule.above }] : []))

  // Два круга: известно то, что повторилось
  const length = cycleBars * TICKS_PER_BAR
  const hits = simulate(patch, { seed: engine.seed, bars: cycleBars * 2 }).hits
  const ranges: Record<string, [number, number]> = {}
  hits.forEach(({ voice, event }) => {
    if (voiceTypes[patch.voices[voice]!.type]!.capabilities?.unpitched) return
    const layer = layerKey(voice, event)
    pitchesOf(event).forEach((pitch) => {
      const range = (ranges[layer] ??= [pitch, pitch])
      range[0] = Math.min(range[0], pitch)
      range[1] = Math.max(range[1], pitch)
    })
  })
  const rangeOf = (layer: string) => {
    const range = ranges[layer]
    return range && range[0] !== range[1] ? range : null
  }

  const first: { layer: string; key: string; mark: Mark }[] = []
  const second = new Set<string>()
  hits.forEach(({ voice, bars, source, event }) => {
    // Триггер — это событие случайного модулятора
    if (source === 'trigger') return
    const tick = Math.round(bars * TICKS_PER_BAR)
    const layer = layerKey(voice, event)
    const key = markKey(layer, tick % length, event, rangeOf(layer))
    if (tick < length) first.push({ layer, key, mark: { tick, source, event } })
    else second.add(key)
  })
  const repeated = first.filter(({ key }) => second.has(key))
  const known = new Set(repeated.map(({ key }) => key))

  const plan = planOf(engine, 0)
  const timed = timedModulators(engine)
  const rows: ScoreRow[] = []
  let top = 0
  const add = (row: LayerRow | CurveRow | EnergyRow) => {
    row.top = top
    top += row.height
    rows.push(row)
  }

  const addCurves = (owner: string) =>
    engine.targetPaths
      .filter((path) => path.split('.')[0] === owner)
      .forEach((path) => {
        const param = path.split('.')[1]!
        const routes = patch.routes.filter(({ to }) => to === path)
        const fast = isFast(plan[path])
        const name = t(`params.${param}`)
        add({
          kind: 'curve',
          key: path,
          top,
          height: fast ? HEIGHT.fast : HEIGHT.curve,
          label: name === `params.${param}` ? param : name,
          planned: routes.some(({ from }) => timed.has(from)),
          live: routes.some(({ from }) => !timed.has(from)) || path in engine.participation.controls,
          fast,
          span: spanOf(engine, path, plan[path]!, timed)
        })
      })

  if (energyAt) {
    add({ kind: 'energy', key: 'energy', top, height: HEIGHT.energy, label: t('map.energy') })
    top += GROUP_GAP
  }

  // Слой, который не звучит ни в одной секции, строки не получает
  const shown = maps.filter(({ runs, events }) => runs.length || events.length)
  shown.forEach((map, i) => {
    const { key, voice } = map
    const range = rangeOf(key)
    const lane = key.split('.')[1]
    const name = patch.voices[voice]?.name ?? voice
    add({
      kind: 'layer',
      key,
      top,
      height: range ? HEIGHT.pitched : HEIGHT.hits,
      label: lane ? `${name} ${t(`lanesShort.${lane}`)}` : name,
      map,
      marks: repeated.filter(({ layer }) => layer === key).map(({ mark }) => mark),
      range
    })
    // Кривые голоса — под последней его дорожкой
    if (shown[i + 1]?.voice !== voice) {
      addCurves(voice)
      top += GROUP_GAP
    }
  })

  // Возвраты эффектов: у них только автоматизация
  Object.keys(patch.mix.returns ?? {}).forEach((name) => {
    const from = rows.length
    addCurves(name)
    rows.slice(from).forEach((row) => (row.label = `${name} · ${row.label}`))
    if (rows.length > from) top += GROUP_GAP
  })

  return { rows, height: top, known, energyAt, thresholds }
}

const scores = new WeakMap<Engine, Score>()

// Партитура считается около 0,1 с и не меняется, поэтому хранится. Первый раз
// её просит App до старта, чтобы расчёт не пришёлся на звучащую музыку
export function scoreOf(engine: Engine): Score {
  let score = scores.get(engine)
  if (!score) {
    score = buildScore(engine)
    scores.set(engine, score)
  }
  return score
}

// Значение параметра словами: 1.2k, 420, 0.35
export function valueText({ params }: Engine, path: string, norm: number): string {
  const param = params.get(path)
  if (!param) return norm.toFixed(2)
  const real = mapNormalized(norm, param)
  if (Math.abs(real) >= 1000) return `${(real / 1000).toFixed(1)}k`
  return Math.abs(real) >= 10 ? real.toFixed(0) : real.toFixed(2)
}
