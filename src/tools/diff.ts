import { voiceTypes } from '../types/voices/index.ts'
import { modulatorTypes } from '../types/modulators/index.ts'
import type { PatchData } from '../schema/patch.ts'
import { simulate, type Simulation } from './simulate.ts'
import { barSpan, clockTime, layerName, named, num, plural, table } from './words.ts'

// Сравнение двух патчей словами музыки: что поменялось в записи и как это
// сказалось на том, что играет. Для разных треков — краткая сводка.

type Data = Record<string, unknown>
type Change = { path: string[]; before: unknown; after: unknown }

const isData = (value: unknown): value is Data => typeof value === 'object' && value !== null && !Array.isArray(value)

// Списки с именами сравниваются по именам, а не по порядку
function keyed(patch: PatchData) {
  const byKey = <T>(items: T[], key: (item: T) => string): Record<string, T> => {
    const result: Record<string, T> = {}
    items.forEach((item) => {
      let name = key(item)
      while (name in result) name += '′'
      result[name] = item
    })
    return result
  }
  return {
    phases: byKey(patch.structure.phases, (phase) => phase.id),
    modulators: byKey(patch.modulators, (m) => m.id),
    routes: byKey(patch.routes, (route) => `${route.from}→${route.to}`),
    triggers: byKey(patch.triggers ?? [], (trigger) => `${trigger.from}→${trigger.to}`)
  }
}

function changes(before: unknown, after: unknown, path: string[] = []): Change[] {
  if (Object.is(before, after) || (!isData(before) && JSON.stringify(before) === JSON.stringify(after))) return []
  if (isData(before) && isData(after)) {
    return [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap((key) => changes(before[key], after[key], [...path, key]))
  }
  return [{ path, before, after }]
}

function show(value: unknown): string {
  if (value === undefined) return 'не задано'
  if (typeof value === 'number') return num(value)
  if (typeof value === 'string') return value.length > 60 ? `${value.slice(0, 57)}…` : value
  const text = JSON.stringify(value)
  return text.length > 90 ? `${text.slice(0, 87)}…` : text
}

const line = (what: string, { before, after }: Change) => `${what}: ${show(before)} → ${show(after)}`

export type DiffOptions = {
  // Полный список или краткая сводка; не задано — решает родство патчей
  mode?: 'full' | 'short'
}

export function diff(a: PatchData, b: PatchData, { mode }: DiffOptions = {}): string {
  const short = mode ? mode === 'short' : kinship(a, b) < RELATED
  return short ? summary(a, b, !mode) : fullDiff(a, b)
}

// Версии одного трека держатся на общих id (правило руководства), у разных
// треков их мало, и полный список превращается в перечень двух патчей
const RELATED = 0.5

function kinship(a: PatchData, b: PatchData): number {
  const ids = (patch: PatchData) =>
    new Set([
      ...patch.structure.phases.map((phase) => `phase ${phase.id}`),
      ...Object.keys(patch.voices).map((id) => `voice ${id}`),
      ...Object.keys(patch.grooves).map((id) => `groove ${id}`),
      ...patch.modulators.map((m) => `modulator ${m.id}`)
    ])
  const [before, after] = [ids(a), ids(b)]
  const common = [...before].filter((id) => after.has(id)).length
  return common / Math.min(before.size, after.size)
}

// Два трека рядом: паспорт, форма, гармония и голоса по типам
function summary(a: PatchData, b: PatchData, automatic: boolean): string {
  const both = (title: string, value: (patch: PatchData) => string) => [title, value(a), value(b)]
  const count = (names: string[]) => {
    const seen = new Map<string, number>()
    names.forEach((name) => seen.set(name, (seen.get(name) ?? 0) + 1))
    return [...seen].map(([name, n]) => (n > 1 ? `${name} ×${n}` : name))
  }
  const rows = (left: string[], right: string[], title = '') => Array.from({ length: Math.max(left.length, right.length) }, (_, i) => [i ? '' : title, left[i] ?? '', right[i] ?? ''])

  const sections = (patch: PatchData) => patch.structure.phases.map((phase) => `${phase.name} ${barSpan(phase.bars)}, ${phase.groove}`)
  const harmony = (patch: PatchData) =>
    Object.entries(patch.grooves).flatMap(([id, groove]) => {
      const variants = groove.harmony?.variants ?? [groove.harmony?.chords ?? []]
      return variants.map((chords, i) => `${id}${variants.length > 1 ? ` №${i + 1}` : ''}: ${chords.join(' ') || 'не задана'}`)
    })

  const runs = new Map([a, b].map((patch) => [patch, simulate(patch)]))
  const voices = (patch: PatchData, type: string) =>
    Object.entries(patch.voices)
      .filter(([, voice]) => voice.type === type)
      .map(([id, voice]) => {
        if (voiceTypes[type]!.capabilities?.continuous) return `${voice.name} постоянно`
        const events = runs.get(patch)!.hits.filter((hit) => hit.voice === id).length
        const perBar = events / patch.structure.cycleBars
        return `${voice.name} ${perBar < 0.1 ? plural(events, 'раз', 'раза', 'раз') : `${num(Number(perBar.toFixed(1)))}/такт`}`
      })
      .join(', ') || '—'
  const types = Object.keys(voiceTypes).filter((type) => [a, b].some((patch) => Object.values(patch.voices).some((voice) => voice.type === type)))

  return [
    `${a.meta.id} «${a.meta.title}» и ${b.meta.id} «${b.meta.title}» — краткая сводка`,
    ...(automatic ? ['Общих id мало: похоже, это разные треки.'] : []),
    '',
    ...table([
      both('', (patch) => patch.meta.id),
      both('Темп', ({ meta }) => `${meta.bpm} BPM`),
      both('Лад мелодий', ({ meta }) => `${meta.root} ${meta.harmonyScale ?? 'minor'}`),
      both('Цикл', ({ meta, structure }) => `${plural(structure.cycleBars, 'такт', 'такта', 'тактов')} (${clockTime((structure.cycleBars * 240) / meta.bpm)})`),
      ['', '', ''],
      ['СЕКЦИИ', 'такты, грув', ''],
      ...rows(sections(a), sections(b)),
      ['', '', ''],
      ['АККОРДЫ', 'по грувам', ''],
      ...rows(harmony(a), harmony(b)),
      ['', '', ''],
      ['ГОЛОСА', 'событий в среднем за цикл', ''],
      ...types.map((type) => both(type, (patch) => voices(patch, type))),
      ['', '', ''],
      ['УСТРОЙСТВО', '', ''],
      ...rows(...([a, b].map((patch) => count(patch.modulators.map((m) => m.type))) as [string[], string[]]), 'Модуляторы'),
      both('Связи', (patch) => `${patch.routes.length} и ${plural(patch.triggers?.length ?? 0, 'запуск', 'запуска', 'запусков')} голоса`),
      both('Шины', (patch) => Object.keys(patch.mix.buses).join(', ')),
      both('Возвраты', (patch) => Object.keys(patch.mix.returns ?? {}).join(', ') || 'нет')
    ]),
    '',
    'Все изменения списком: та же команда с ключом --full'
  ].join('\n')
}

function fullDiff(a: PatchData, b: PatchData): string {
  const before = keyed(a)
  const after = keyed(b)
  const sections: [string, string[]][] = [
    ['Общее', [...changes(a.meta, b.meta), ...changes(a.engine, b.engine, ['engine'])].map((c) => line(c.path.join('.'), c))],
    ['Форма', formChanges(a, b, before.phases, after.phases)],
    ['Голоса', voiceChanges(a, b)],
    ['Паттерны', patternChanges(a, b)],
    ['Модуляторы', modulatorChanges(a, b, before.modulators, after.modulators)],
    ['Связи', linkChanges(a, b, before, after)],
    ['Дирижёр', changes(a.conductor, b.conductor).map((c) => conductorLine(b, c))],
    ['Микшер', changes(a.mix, b.mix).map((c) => line(c.path.join('.'), c))],
    ['Участие зрителя', changes(a.participation, b.participation).map((c) => line(c.path.join('.'), c))],
    ['Стена', wallChanges(a, b)]
  ]
  const lines = [`${a.meta.id} «${a.meta.title}» → ${b.meta.id} «${b.meta.title}»`]
  sections.filter(([, items]) => items.length).forEach(([title, items]) => lines.push('', title.toUpperCase(), ...items.map((item) => `  ${item}`)))
  if (lines.length === 1) return `${lines[0]}\n\nРазличий нет`

  const played = soundChanges(a, b)
  lines.push('', 'ЧТО ИЗМЕНИЛОСЬ В НОТАХ (за один цикл)', ...(played.length ? played : ['  ничего: события голосов те же']))
  return lines.join('\n')
}

function formChanges(a: PatchData, b: PatchData, before: Data, after: Data): string[] {
  const lines = [
    ...(a.structure.cycleBars === b.structure.cycleBars ? [] : [`цикл: ${a.structure.cycleBars} → ${b.structure.cycleBars} тактов`]),
    ...(a.structure.phraseBars === b.structure.phraseBars ? [] : [`фраза: ${a.structure.phraseBars} → ${b.structure.phraseBars} тактов`])
  ]
  const spans = (value: unknown) => (Array.isArray(value) ? `такты ${barSpan(value)}` : show(value))
  changes(before, after).forEach((c) => {
    const [id, field] = c.path as [string, string | undefined]
    const phase = (c.after ?? c.before) as { name: string; bars: number[] }
    if (!field) lines.push(`${c.after ? '+' : '−'} секция ${phase.name} (${id}), ${spans(phase.bars)}`)
    else if (field === 'bars') lines.push(`секция ${id}: ${spans(c.before)} → ${spans(c.after)}`)
    else lines.push(line(`секция ${id} · ${field}`, c))
  })
  return lines
}

function voiceChanges(a: PatchData, b: PatchData): string[] {
  return changes(a.voices, b.voices).flatMap((c) => {
    const [id, part, field] = c.path as [string, string | undefined, string | undefined]
    const patch = b.voices[id] ? b : a
    if (!part) return `${c.after ? '+' : '−'} голос ${named(patch, id)}, тип ${patch.voices[id]!.type}`
    if (part === 'params' && field) {
      // Не заданный параметр звучит со значением по умолчанию — его и показываем
      const value = (own: PatchData, given: unknown) => {
        const fallback = voiceTypes[own.voices[id]!.type]!.params[field]?.default
        return given === undefined && fallback !== undefined ? `${num(fallback)} (по умолчанию)` : show(given)
      }
      // Записали или убрали значение по умолчанию — звук тот же
      const heard = (own: PatchData, given: unknown) => given ?? voiceTypes[own.voices[id]!.type]!.params[field]?.default
      if (heard(a, c.before) === heard(b, c.after)) return []
      return `${named(patch, id)} · ${field}: ${value(a, c.before)} → ${value(b, c.after)}`
    }
    if (part === 'channel' && field === 'volume') {
      const [from, to] = [Number(c.before ?? 0), Number(c.after ?? 0)]
      return `${named(patch, id)} ${to > from ? 'громче' : 'тише'} на ${num(Math.abs(to - from))} дБ: ${num(from)} → ${num(to)}`
    }
    return line(`${named(patch, id)} · ${c.path.slice(1).join('.')}`, c)
  })
}

function patternChanges(a: PatchData, b: PatchData): string[] {
  return changes(a.grooves, b.grooves).flatMap((c) => {
    const [groove, part, lane, ...rest] = c.path as [string, string | undefined, string | undefined, ...string[]]
    if (!part) return [`${c.after ? '+' : '−'} грув ${groove}`]
    if (part === 'harmony') return [line(`грув ${groove} · гармония${lane ? ` · ${[lane, ...rest].join('.')}` : ''}`, c)]
    if (!lane) return [line(`грув ${groove}`, c)]
    const name = `${layerName(b.voices[lane.split('.')[0]!] ? b : a, lane)}, грув ${groove}${rest.length ? ` · ${rest.join('.')}` : ''}`
    if (c.before === undefined || c.after === undefined) return [`${c.after === undefined ? '−' : '+'} ${name}${rest.length ? `: ${show(c.after ?? c.before)}` : ''}`]
    return stepChanges(name, c) ?? [line(name, c)]
  })
}

// Строки шагов и токенов сравниваются по тактам
function stepChanges(name: string, { before, after }: Change): string[] | null {
  if (Array.isArray(before) && Array.isArray(after) && [...before, ...after].every((item) => typeof item === 'string')) {
    return Array.from({ length: Math.max(before.length, after.length) }, (_, i) => i).flatMap((i) => {
      if (before[i] === after[i]) return []
      const change = { path: [], before: before[i], after: after[i] }
      const variant = `${name} · вариант ${i + 1}`
      if (before[i] === undefined || after[i] === undefined) return [`${after[i] === undefined ? '−' : '+'} ${variant}`]
      return stepChanges(variant, change) ?? [line(variant, change)]
    })
  }
  if (typeof before !== 'string' || typeof after !== 'string') return null

  // Токены через пробел (высоты, мелодия) или сплошные символы (X..x)
  const words = (text: string) => (/^[Xxo.\s-]+$/.test(text) && !/(^|\s)[.-]\s+[.-](\s|$)/.test(text) ? [...text.replace(/\s+/g, '')] : text.trim().split(/\s+/))
  const [from, to] = [words(before), words(after)]
  const lines = from.length === to.length ? [] : [`${name}: длина ${from.length} → ${to.length} шестнадцатых`]
  for (let i = 0; i < Math.max(from.length, to.length); i += 16) {
    const [was, now] = [from.slice(i, i + 16).join(' '), to.slice(i, i + 16).join(' ')]
    if (was !== now) lines.push(`${name}, такт ${i / 16 + 1}: ${was || '—'}  →  ${now || '—'}`)
  }
  return lines.length ? lines : [`${name}: только пробелы в записи`]
}

function modulatorChanges(a: PatchData, b: PatchData, before: Data, after: Data): string[] {
  return changes(before, after).map((c) => {
    const [id, field] = c.path as [string, string | undefined]
    const patch = c.after === undefined && !field ? a : b
    const type = patch.modulators.find((m) => m.id === id)!.type
    if (!field) return `${c.after ? '+' : '−'} ${named(patch, id)}, тип ${type}`
    const param = Object.entries(modulatorTypes[type]!.params).find(([name, spec]) => (spec.field ?? name) === field)?.[1]
    const value = (given: unknown) => (given === undefined && param ? `${num(param.default)} (по умолчанию)` : show(given))
    return `${named(patch, id)} · ${c.path.slice(1).join('.')}: ${value(c.before)} → ${value(c.after)}`
  })
}

function linkChanges(a: PatchData, b: PatchData, before: ReturnType<typeof keyed>, after: ReturnType<typeof keyed>): string[] {
  const describe = (kind: 'routes' | 'triggers') =>
    changes(before[kind], after[kind]).map((c) => {
      const [key, ...field] = c.path as [string, ...string[]]
      const link = (after[kind][key] ?? before[kind][key]) as { from: string; to: string; amount?: number; mode?: string }
      const patch = after[kind][key] ? b : a
      const [owner, param] = link.to.split('.') as [string, string | undefined]
      const name = `${named(patch, link.from)} ${kind === 'routes' ? '→' : 'запускает'} ${named(patch, owner)}${param ? ` · ${param}` : ''}`
      if (field.length) return line(`${name} · ${field.join('.')}`, c)
      return `${c.after ? '+' : '−'} ${name}${link.amount === undefined ? '' : `, ${link.mode === 'uni' ? 'до ' : '±'}${num(link.amount)}`}`
    })
  return [...describe('routes'), ...describe('triggers')]
}

function conductorLine(patch: PatchData, c: Change): string {
  const [part, id, field] = c.path as [string, string | undefined, string | undefined]
  const section = patch.structure.phases.find((phase) => phase.id === id)?.name ?? id
  if (part === 'phases' && field === 'layers' && Array.isArray(c.before) && Array.isArray(c.after)) {
    const [was, now] = [c.before as string[], c.after as string[]]
    const added = now.filter((layer) => !was.includes(layer)).map((layer) => `+${layer}`)
    const removed = was.filter((layer) => !now.includes(layer)).map((layer) => `−${layer}`)
    return `${section} · слои: ${[...added, ...removed].join(', ') || 'другой порядок'}`
  }
  return line(part === 'phases' ? [section, ...c.path.slice(2)].join(' · ') : c.path.join('.'), c)
}

function wallChanges(a: PatchData, b: PatchData): string[] {
  const moved = changes(a.layout, b.layout)
  const labels = changes(a.ui, b.ui)
  return [
    ...(moved.length ? [`раскладка: ${plural(moved.length, 'изменение', 'изменения', 'изменений')} (${[...new Set(moved.map((c) => c.path.at(-1)))].slice(0, 8).join(', ')})`] : []),
    ...(labels.length ? [`подписи: ${plural(labels.length, 'изменение', 'изменения', 'изменений')}`] : [])
  ]
}

// Сколько событий голоса стало другими: сравниваем их по тактам
function soundChanges(a: PatchData, b: PatchData): string[] {
  const count = ({ hits }: Simulation, voice: string) => hits.filter((hit) => hit.voice === voice)
  const [was, now] = [simulate(a), simulate(b)]
  const rows = [...new Set([...Object.keys(a.voices), ...Object.keys(b.voices)])].flatMap((voice) => {
    const [before, after] = [count(was, voice), count(now, voice)]
    const signature = (hits: typeof before) => hits.map(({ bars, event }) => JSON.stringify([bars.toFixed(4), event.note, event.notes, event.lane, event.velocity, event.accent, event.slide]))
    const old = new Set(signature(before))
    const fresh = new Set(signature(after))
    const added = [...fresh].filter((hit) => !old.has(hit)).length
    const removed = [...old].filter((hit) => !fresh.has(hit)).length
    if (!added && !removed) return []
    const bars = new Set([...fresh, ...old].filter((hit) => !old.has(hit) || !fresh.has(hit)).map((hit) => Math.floor(Number((JSON.parse(hit) as [string])[0]) + 1e-6)))
    const where = b.structure.phases.filter((phase) => [...bars].some((bar) => bar >= phase.bars[0] && bar < phase.bars[1])).map((phase) => phase.name)
    return [[named(b.voices[voice] ? b : a, voice), `событий ${before.length} → ${after.length}`, `новых ${added}, ушло ${removed}`, where.join(', ')]]
  })
  return rows.length ? table(rows) : []
}
