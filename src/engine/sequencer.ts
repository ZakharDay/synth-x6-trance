import { noteToMidi, degreeToMidi, midiToNote, NOTE_NAMES } from './music.ts'
import { createHistory } from './history.ts'
import type { BarClock } from './clock.ts'
import type { Conductor } from './conductor.ts'
import type { Key } from './music.ts'
import type { Position, Structure } from './structure.ts'
import type { PhaseSpec } from '../schema/form.ts'
import type { PatchData } from '../schema/patch.ts'
import type { ArpMode, ArpSpec, ChordSpec, DrumSpec, GrooveSpec, HarmonySpec, MelodicSpec, PatternSpec } from '../schema/grooves.ts'
import type { Voice } from '../types/voices/index.ts'

// Секвенсер: шаг — шестнадцатая. На каждом шаге выбирает грув (A/B),
// аккорд из дорожки гармонии и играет дорожки голосов.
//
// patch.grooves.<id>: {
//   harmony: {
//     chords: ['C2']                     — или variants: [[…], […]] + select
//     barsPerChord: 1
//   },
//   patterns: { 'голос' или 'голос.дорожка': паттерн }
// }
//
// Виды паттернов:
//
// 1. Ударный — строка: X акцент, x обычный, o тихий, . пауза.
//    { steps, notes: { шаг: полутоны } } — то же с нотой от корня аккорда;
//    или { steps, pitches: '. 0 0 12 …' } — сдвиг в полутонах на каждый шаг
//    отдельной строкой той же длины (. — без сдвига).
//
// 2. Мелодический — { tokens, octave, transpose } или
//    { variants: [tokens, …], select: 'модулятор', octave, transpose }.
//    Токены через пробел, по одному на шестнадцатую:
//      3     — ступень лада от корня аккорда (0 корень, 2 терция, 4 квинта, 7 октава)
//      1b 3# — ступень, пониженная или повышенная на полутон (краски Db, E)
//      ^     — акцент, ~ — глайд в следующую ноту (как у TB-303)
//      -     — продлить предыдущую ноту, . — пауза
//    transpose: false — ступени от тоники патча, а не от аккорда (хук).
//    cycle: true — варианты идут по порядку, каждый на длину паттерна,
//    отсчёт от начала фазы: тема развивается (A → A′ → A″ → … → снова A).
//    cycle: [0, 1, 3, 2, …] — свой порядок вариантов (номера с нуля).
//
// 3. Аккорд — { chord: [0, 2, 4], steps: 'x--- ----', octave }:
//    x — взять аккорд, - — держать, . — пауза.
//
// 4. Арпеджио — { arp: { steps, degrees, octave, octaves, modes, select } }:
//    ноты аккорда по кругу, режим (up/down/updown/converge) выбирает модулятор.
//
// 5. По фазам — { phases: { trail: паттерн, … }, default: паттерн }:
//    в каждой фазе свой паттерн дорожки, в остальных — default.
//
// Пробелы в строках шагов игнорируются. Паттерн зацикливается по своей длине.

// Разобранные паттерны. Длина — в шестнадцатых

export type DrumPattern = {
  kind: 'drum'
  length: number
  // Громкость на каждый шаг, 0 — пауза
  velocities: number[]
  // Сдвиг в полутонах от корня аккорда по номеру шага
  notes: Record<number, number>
}

export type MelodicEvent = {
  degree: number
  alter: number
  accent: boolean
  slide: boolean
  slideIn: boolean
  length: number
}

export type MelodicPattern = {
  kind: 'melodic'
  sources: string[][]
  labels: string[] | null
  defaultVariant: number | null
  length: number
  lengths: number[]
  cycleOffsets: number[]
  cycleLength: number
  variants: (MelodicEvent | null)[][]
  select: string | null
  cycle: number[] | null
  octave: number
  transpose: boolean
}

export type ChordPattern = {
  kind: 'chord'
  source: string[]
  length: number
  // Длительность аккорда, взятого на этом шаге, 0 — не берётся
  lengths: number[]
  degrees: number[]
  octave: number
  velocity: number
}

export type ArpPattern = {
  kind: 'arp'
  length: number
  velocities: number[]
  degrees: number[]
  octave: number
  octaves: number
  modes: ArpMode[]
  select: string | null
  // Режим, выбранный на стене; null — выбирает модулятор
  modeOverride: ArpMode | null
}

export type PlainPattern = DrumPattern | MelodicPattern | ChordPattern | ArpPattern
export type ByPhasePattern = { kind: 'byPhase'; byPhase: Record<string, PlainPattern>; fallback: PlainPattern | null }
export type Pattern = PlainPattern | ByPhasePattern

// Запись паттерна в патче без деления по фазам
type PlainSpec = Exclude<PatternSpec, { phases: unknown }>

type Lane = { key: string; voice: string; lane?: string; pattern: Pattern }
type Harmony = { names: string[][]; variants: number[][]; select: string | null; barsPerChord: number }
type Groove = { id: string; harmony: Harmony; lanes: Lane[] }

// Секвенция на стене: паттерн дорожки, который можно править вживую
type SequenceBase = {
  id: string
  voice: string
  lane?: string
  laneKey: string
  groove: string
  phaseKey: string
  phases: string[]
  title: string
  // Модуляторы, которые на неё влияют
  inputs: string[]
  // Снимок записи из патча — для сброса и отметки «изменено»
  original: string
}

export type DrumSequence = SequenceBase & { kind: 'drum'; pattern: DrumPattern; pitched: boolean; modes: null }
export type ArpSequence = SequenceBase & { kind: 'arp'; pattern: ArpPattern; pitched: false; modes: ArpMode[] }
export type ChordSequence = SequenceBase & { kind: 'chord'; pattern: ChordPattern }
export type MelodicSequence = SequenceBase & {
  kind: 'melodic'
  pattern: MelodicPattern
  transpose: boolean
  variantLabels: (string | null)[]
  noteName(row: string): string | null
}
export type Sequence = DrumSequence | ArpSequence | ChordSequence | MelodicSequence

// Какой вариант мелодии и какой его шаг сейчас играет дорожка
type LanePosition = { variant: number; position: number }

// Что сыграл секвенсор на шаге
export type StepState = {
  time: number
  phaseId: string
  arpMode: ArpMode | null
  // Режим каждого арпеджио, сыгравшего на этом шаге
  arpModes: Record<string, ArpMode>
  lanes: Record<string, LanePosition>
  groove: string
  chord: string
  harmonyVariant: number
  step: number
}

type StepContext = {
  index: number
  time: number
  root: number
  values: Record<string, number>
  phaseId: string
  // Шаг от начала текущей фазы: развитие по порядку (cycle) начинается
  // с первого варианта при каждом входе в фазу
  phaseStep: number
  stepSeconds: number
  lanes: Record<string, LanePosition>
  arpMode: ArpMode | null
  arpModes: Record<string, ArpMode>
}

type SequencerOptions = {
  clock: BarClock
  structure: Structure
  voices: Record<string, Voice>
  grooves: Record<string, GrooveSpec>
  phases: PhaseSpec[]
  layers?: Record<string, string[]>
  editable?: string[]
  key: Key
  getValues(time: number): Record<string, number> | undefined
  conductor?: Conductor
}

const STEPS_PER_BAR = 16
const VELOCITY: Record<string, number> = { X: 1, x: 0.75, o: 0.45 }
const VELOCITY_CHAR: [number, string][] = [[1, 'X'], [0.75, 'x'], [0.45, 'o']]

function velocityChar(velocity: number): string {
  if (!velocity) return '.'
  return VELOCITY_CHAR.find(([v]) => Math.abs(v - velocity) < 0.01)?.[1] ?? 'x'
}

// Строки шагов и высот по тактам — в той же записи, что в патче
function stepsText(velocities: number[]): string[] {
  const bars: string[] = []
  for (let i = 0; i < velocities.length; i += STEPS_PER_BAR) {
    const bar = velocities.slice(i, i + STEPS_PER_BAR).map(velocityChar).join('')
    bars.push(bar.replace(/(.{4})(?=.)/g, '$1 '))
  }
  return bars
}

function pitchesText(velocities: number[], notes: Record<number, number>): string[] {
  const bars: string[] = []
  for (let i = 0; i < velocities.length; i += STEPS_PER_BAR) {
    const tokens = velocities.slice(i, i + STEPS_PER_BAR).map((v, j) => (v ? String(notes[i + j] ?? 0) : '.'))
    const beats: string[] = []
    for (let b = 0; b < tokens.length; b += 4) beats.push(tokens.slice(b, b + 4).join(' '))
    bars.push(beats.join('   '))
  }
  return bars
}

function tokensText(tokens: string[]): string[] {
  const bars: string[] = []
  for (let i = 0; i < tokens.length; i += STEPS_PER_BAR) {
    const beats: string[] = []
    for (let b = i; b < Math.min(i + STEPS_PER_BAR, tokens.length); b += 4) beats.push(tokens.slice(b, b + 4).join(' '))
    bars.push(beats.join('   '))
  }
  return bars
}

function joinedLines(name: string, lines: string[], indent: string): string {
  if (lines.length === 1) return `${indent}${name}: '${lines[0]}'`
  return `${indent}${name}: [\n${lines.map((line) => `${indent}  '${line}'`).join(',\n')}\n${indent}].join(' ')`
}

const TOKEN = /^(-?\d+)([#b]?)([\^~]*)$/

function compactSteps(steps: string): string {
  return steps.replace(/\s+/g, '')
}

function parseDrum(source: string | DrumSpec): DrumPattern {
  const spec: DrumSpec = typeof source === 'string' ? { steps: source } : source
  const steps = compactSteps(spec.steps)

  for (const char of steps) {
    if (char !== '.' && !(char in VELOCITY)) {
      throw new Error(`Паттерн: неизвестный символ «${char}» в «${spec.steps}»`)
    }
  }

  const notes: Record<number, number> = { ...spec.notes }

  if (spec.pitches) {
    const pitches = spec.pitches.trim().split(/\s+/)

    if (pitches.length !== steps.length) {
      throw new Error(`Паттерн: в pitches ${pitches.length} шагов, а в steps ${steps.length}`)
    }

    pitches.forEach((token, i) => {
      if (token === '.') return
      if (!/^-?\d+$/.test(token)) throw new Error(`Паттерн: непонятная высота «${token}»`)
      notes[i] = Number(token)
    })
  }

  return {
    kind: 'drum',
    length: steps.length,
    velocities: [...steps].map((char) => VELOCITY[char] ?? 0),
    notes
  }
}

function parseTokens(source: string): (MelodicEvent | null)[] {
  const tokens = source.trim().split(/\s+/)
  const steps = new Array<MelodicEvent | null>(tokens.length).fill(null)
  let last: MelodicEvent | null = null

  for (const [i, token] of tokens.entries()) {
    if (token === '.') {
      last = null
      continue
    }

    if (token === '-') {
      if (last) last.length++
      continue
    }

    const match = TOKEN.exec(token)
    if (!match) throw new Error(`Мелодия: непонятный токен «${token}» в «${source}»`)

    const [, degree, alter, marks = ''] = match
    const event: MelodicEvent = {
      degree: Number(degree),
      alter: alter === '#' ? 1 : alter === 'b' ? -1 : 0,
      accent: marks.includes('^'),
      slide: marks.includes('~'),
      // Глайд в эту ноту, если предыдущая нота со слайдом звучала до неё без паузы
      slideIn: Boolean(last?.slide),
      length: 1
    }
    last = event
    steps[i] = event
  }

  // Слайд последней ноты паттерна въезжает в первую при повторе
  const first = steps[0]
  if (first && last?.slide) first.slideIn = true

  return steps
}

function parseMelodic(spec: MelodicSpec): MelodicPattern {
  const sources = spec.variants ?? [spec.tokens ?? '']
  const variants = sources.map(parseTokens)
  // Варианты могут быть разной длины (например, 4 и 8 тактов)
  const lengths = variants.map((variant) => variant.length)
  const length = lengths[0]!

  let order: number[] | null = null

  if (spec.cycle === true) {
    order = variants.map((_, i) => i)
  } else if (Array.isArray(spec.cycle)) {
    spec.cycle.forEach((i) => {
      if (!Number.isInteger(i) || i < 0 || i >= variants.length) {
        throw new Error(`Мелодия: в cycle нет варианта ${i}`)
      }
    })
    order = spec.cycle
  }

  // Длина круга cycle и смещение каждого его шага
  const cycleOffsets: number[] = []
  let cycleLength = 0
  ;(order ?? []).forEach((i) => {
    cycleOffsets.push(cycleLength)
    cycleLength += lengths[i]!
  })

  return {
    kind: 'melodic',
    // Исходные токены вариантов — их правит секвенсор на стене
    sources: sources.map((source) => source.trim().split(/\s+/)),
    labels: spec.labels ?? null,
    defaultVariant: spec.defaultVariant ?? null,
    length,
    lengths,
    cycleOffsets,
    cycleLength,
    variants,
    select: spec.select ?? null,
    cycle: order,
    octave: spec.octave ?? 4,
    transpose: spec.transpose ?? true
  }
}

function parseChord(spec: ChordSpec): ChordPattern {
  const steps = compactSteps(spec.steps)
  const lengths = new Array<number>(steps.length).fill(0)
  let start = -1

  ;[...steps].forEach((char, i) => {
    if (char === 'x') {
      start = i
      lengths[i] = 1
    } else if (char === '-' && start >= 0) {
      lengths[start]!++
    } else if (char === '.') {
      start = -1
    } else if (char !== '-') {
      throw new Error(`Аккорд: неизвестный символ «${char}»`)
    }
  })

  return {
    kind: 'chord',
    // Исходные шаги — их правит секвенсор на стене
    source: [...steps],
    length: steps.length,
    lengths,
    degrees: spec.chord,
    octave: spec.octave ?? 3,
    velocity: spec.velocity ?? 0.7
  }
}

function parseArp(spec: ArpSpec): ArpPattern {
  const drum = parseDrum(spec.steps)

  return {
    kind: 'arp',
    length: drum.length,
    velocities: drum.velocities,
    degrees: spec.degrees ?? [0, 2, 4, 6],
    octave: spec.octave ?? 4,
    octaves: spec.octaves ?? 2,
    modes: spec.modes ?? ['up'],
    select: spec.select ?? null,
    modeOverride: null
  }
}

function parsePattern(source: PatternSpec): Pattern {
  if (typeof source !== 'string' && 'phases' in source) {
    const byPhase: Record<string, PlainPattern> = {}
    Object.entries(source.phases).forEach(([phaseId, pattern]) => {
      byPhase[phaseId] = parsePlain(pattern)
    })
    return {
      kind: 'byPhase',
      byPhase,
      fallback: source.default ? parsePlain(source.default) : null
    }
  }
  return parsePlain(source)
}

function parsePlain(source: PlainSpec): PlainPattern {
  if (typeof source === 'string') return parseDrum(source)
  if ('arp' in source) return parseArp(source.arp)
  if ('chord' in source) return parseChord(source)
  if ('steps' in source) return parseDrum(source)
  return parseMelodic(source)
}

function parseHarmony(harmony: HarmonySpec = {}): Harmony {
  const variants = harmony.variants ?? [harmony.chords ?? ['C2']]

  return {
    names: variants,
    variants: variants.map((chords) => chords.map(noteToMidi)),
    select: harmony.select ?? null,
    barsPerChord: harmony.barsPerChord ?? 1
  }
}

function parseGrooves(grooves: Record<string, GrooveSpec>): Record<string, Groove> {
  const parsed: Record<string, Groove> = {}

  Object.entries(grooves).forEach(([id, groove]) => {
    const lanes = Object.entries(groove.patterns).map(([key, source]): Lane => {
      const [voice, lane] = key.split('.') as [string, string | undefined]
      return { key, voice, lane, pattern: parsePattern(source) }
    })

    parsed[id] = { id, harmony: parseHarmony(groove.harmony), lanes }
  })

  return parsed
}

// Индекс варианта по значению модулятора 0…1
function pick(count: number, value: number | undefined): number {
  if (count <= 1 || value === undefined) return 0
  return Math.min(count - 1, Math.floor(value * count))
}

// Значение модулятора по имени; без имени — undefined
function valueOf(values: Record<string, number>, source: string | null): number | undefined {
  return source === null ? undefined : values[source]
}

function arpIndex(mode: ArpMode, counter: number, size: number): number {
  switch (mode) {
    case 'down':
      return size - 1 - (counter % size)
    case 'updown': {
      const period = Math.max(1, size * 2 - 2)
      const i = counter % period
      return i < size ? i : period - i
    }
    case 'converge': {
      const i = counter % size
      return i % 2 === 0 ? i / 2 : size - 1 - (i - 1) / 2
    }
    default:
      return counter % size
  }
}

function createSequencer({ clock, structure, voices, grooves, phases, layers = {}, editable = [], key, getValues, conductor }: SequencerOptions) {
  const parsed = parseGrooves(grooves)
  const grooveIds = Object.keys(parsed)
  const history = createHistory<StepState>(256)
  const keyRootClass = NOTE_NAMES.indexOf(key.root)

  checkLanes()

  // Паттерны по фазам должны ссылаться на существующие фазы
  const phaseIds = new Set(phases.map((phase) => phase.id))
  Object.values(parsed).forEach((groove) => {
    groove.lanes.forEach(({ key, pattern }) => {
      if (pattern.kind !== 'byPhase') return
      Object.keys(pattern.byPhase).forEach((phaseId) => {
        if (!phaseIds.has(phaseId)) console.warn(`[patch] ${groove.id}.${key}: нет фазы ${phaseId}`)
      })
    })
  })

  let override: string | null = null

  // Ручной выбор варианта дорожки (отладка: прослушать варианты по очереди).
  // null — вариант выбирает модулятор select (или первый, если select нет)
  const variantOverrides: Record<string, number | null> = {}

  // Дорожки с несколькими вариантами — для переключателя в отладке
  const variantLanes: { key: string; count: number; select: string | null; cycle: boolean }[] = []
  Object.values(parsed).forEach((groove) => {
    groove.lanes.forEach(({ key, pattern }) => {
      if (pattern.kind === 'melodic' && pattern.variants.length > 1 && !variantLanes.some((l) => l.key === key)) {
        variantLanes.push({ key, count: pattern.variants.length, select: pattern.select, cycle: Boolean(pattern.cycle) })
        // Вариант по умолчанию — как будто выбран в отладке
        if (pattern.defaultVariant !== null) variantOverrides[key] = Math.min(pattern.defaultVariant, pattern.variants.length - 1)
      }
    })
  })

  // Редактируемые секвенции (бас, арпеджио): шаги можно менять вживую
  // на стене, а текст секвенций скопировать, чтобы перенести в патч.
  // Правка меняет разобранный паттерн на месте — до перезагрузки.
  const sequences: Sequence[] = []

  Object.values(parsed).forEach((groove) => {
    groove.lanes.forEach(({ key: laneKey, voice, lane, pattern }) => {
      if (!editable.includes(voice)) return

      // Модуляторы, которые влияют на эту секвенцию: выбор варианта и
      // выбор прогрессии (если ноты идут от корня аккорда)
      const inputsFor = (target: PlainPattern): string[] => {
        const inputs: string[] = []
        if ('select' in target && target.select) inputs.push(target.select)
        const followsChord =
          (target.kind === 'drum' && Object.keys(target.notes).length > 0) ||
          target.kind === 'chord' ||
          target.kind === 'arp' ||
          (target.kind === 'melodic' && target.transpose)
        if (followsChord && groove.harmony.select) inputs.push(groove.harmony.select)
        return inputs
      }

      // Фазы этого грува, где голос вообще звучит
      const groovePhases = phases.filter(
        (phase) => phase.groove === groove.id && (!layers[phase.id] || layers[phase.id]!.includes(voice) || layers[phase.id]!.includes(laneKey))
      )

      const add = (phaseKey: string, target: PlainPattern, phaseList: PhaseSpec[]) => {
        const base: SequenceBase = {
          id: `${groove.id}:${laneKey}:${phaseKey}`,
          voice,
          lane,
          laneKey,
          groove: groove.id,
          phaseKey,
          phases: phaseList.map((phase) => phase.id),
          title: phaseList.map((phase) => phase.name).join(' · ') || groove.id,
          inputs: inputsFor(target),
          original: JSON.stringify(snapshot(target))
        }

        switch (target.kind) {
          case 'melodic':
            sequences.push(melodicSequence(base, target))
            return
          case 'chord':
            sequences.push({ ...base, kind: 'chord', pattern: target })
            return
          case 'arp':
            sequences.push({ ...base, kind: 'arp', pattern: target, pitched: false, modes: target.modes })
            return
          case 'drum':
            // Есть высоты (бас) — строки по высоте, иначе по силе удара
            sequences.push({ ...base, kind: 'drum', pattern: target, pitched: Object.keys(target.notes).length > 0, modes: null })
        }
      }

      if (pattern.kind === 'byPhase') {
        Object.entries(pattern.byPhase).forEach(([phaseId, target]) => {
          add(phaseId, target, groovePhases.filter((phase) => phase.id === phaseId))
        })
        if (pattern.fallback) {
          add('default', pattern.fallback, groovePhases.filter((phase) => !pattern.byPhase[phase.id]))
        }
      } else {
        add('*', pattern, groovePhases)
      }
    })
  })

  // Мелодия: вкладки — варианты, ноты — токены (ступень, длина, ^ и ~)
  function melodicSequence(base: SequenceBase, pattern: MelodicPattern): MelodicSequence {
    // Подпись строки: имя ноты, если ступени от тоники (лид), иначе ступень
    const noteName = (row: string) => {
      if (pattern.transpose) return null
      const match = /^(-?\d+)([#b]?)$/.exec(row)
      if (!match) return null
      const tonic = keyRootClass + (pattern.octave + 1) * 12
      const alter = match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0
      return midiToNote(degreeToMidi(tonic, Number(match[1]), key) + alter)
    }

    return {
      ...base,
      kind: 'melodic',
      pattern,
      transpose: pattern.transpose,
      // Подписи вариантов из патча (labels); без подписи — null, номер ставит стена
      variantLabels: pattern.sources.map((_, i) => pattern.labels?.[i] ?? null),
      noteName
    }
  }

  function snapshot(pattern: PlainPattern) {
    if (pattern.kind === 'melodic') return pattern.sources
    if (pattern.kind === 'chord') return pattern.source
    if (pattern.kind === 'arp') return { velocities: [...pattern.velocities], mode: pattern.modeOverride }
    return { velocities: [...pattern.velocities], notes: { ...pattern.notes } }
  }

  function findSequence(id: string): Sequence {
    const sequence = sequences.find((s) => s.id === id)
    if (!sequence) throw new Error(`Секвенция ${id} не найдена`)
    return sequence
  }

  // Шаг секвенции: velocity 0 — пауза; note — сдвиг от корня (только бас)
  function setStep(id: string, index: number, { velocity, note }: { velocity: number; note?: number }) {
    const { pattern } = findSequence(id)
    if (pattern.kind !== 'drum' && pattern.kind !== 'arp') return
    if (index < 0 || index >= pattern.length) return
    pattern.velocities[index] = velocity
    if (pattern.kind === 'drum' && note !== undefined) pattern.notes[index] = note
  }

  // Режим арпеджио: null — выбирает модулятор, как в патче
  function setArpMode(id: string, mode: ArpMode | null) {
    const { pattern } = findSequence(id)
    if (pattern.kind === 'arp') pattern.modeOverride = mode
  }

  // Мелодия: заменить токены варианта (длина варианта не меняется)
  function setVariantTokens(id: string, variantIndex: number, tokens: string[]) {
    const { pattern } = findSequence(id)
    if (pattern.kind !== 'melodic') return
    if (tokens.length !== pattern.lengths[variantIndex]) throw new Error('Мелодия: длина варианта изменилась')
    pattern.variants[variantIndex] = parseTokens(tokens.join(' '))
    pattern.sources[variantIndex] = [...tokens]
  }

  // Аккорд: заменить шаги (x — взять, - — держать, . — пауза)
  function setChordSteps(id: string, steps: string[]) {
    const { pattern } = findSequence(id)
    if (pattern.kind !== 'chord') return
    if (steps.length !== pattern.length) throw new Error('Аккорд: длина изменилась')
    const parsed = parseChord({ chord: pattern.degrees, steps: steps.join(''), octave: pattern.octave, velocity: pattern.velocity })
    pattern.lengths = parsed.lengths
    pattern.source = parsed.source
  }

  // Вернуть секвенцию к записи в патче
  function resetSequence(id: string) {
    const sequence = findSequence(id)
    const original = JSON.parse(sequence.original)

    if (sequence.kind === 'chord') {
      setChordSteps(id, original)
      return
    }

    if (sequence.kind === 'melodic') {
      original.forEach((tokens: string[], i: number) => setVariantTokens(id, i, tokens))
      return
    }

    sequence.pattern.velocities.splice(0, Infinity, ...original.velocities)
    if (sequence.kind === 'drum') sequence.pattern.notes = original.notes
    else sequence.pattern.modeOverride = original.mode
  }

  function isEdited(id: string): boolean {
    const sequence = findSequence(id)
    return JSON.stringify(snapshot(sequence.pattern)) !== sequence.original
  }

  // Текст секвенций в записи патча — только шаги, высоты и режим
  function exportSequences(): string {
    const blocks = sequences.map((sequence) => {
      const head = `// ${sequence.laneKey} · грув ${sequence.groove} · ${sequence.phaseKey === '*' ? 'все фазы' : sequence.phaseKey} (${sequence.title})${isEdited(sequence.id) ? ' · изменено' : ''}`

      if (sequence.kind === 'melodic') {
        const { pattern } = sequence
        const variants = pattern.sources.map((tokens, i) => {
          const bars = tokensText(tokens).map((line) => `      '${line}'`)
          return `    // ${i + 1}.${sequence.variantLabels[i] ? ` ${sequence.variantLabels[i]}` : ''}\n    [\n${bars.join(',\n')}\n    ].join(' ')`
        })
        return `${head}\n{\n  variants: [\n${variants.join(',\n')}\n  ]${pattern.cycle ? `,\n  cycle: [${pattern.cycle.join(', ')}]` : ''}${pattern.select ? `,\n  select: '${pattern.select}'` : ''}\n}`
      }

      if (sequence.kind === 'chord') {
        const { pattern } = sequence
        const bars: string[] = []
        for (let i = 0; i < pattern.source.length; i += STEPS_PER_BAR) {
          bars.push(pattern.source.slice(i, i + STEPS_PER_BAR).join('').replace(/(.{4})(?=.)/g, '$1 '))
        }
        return `${head}\n{\n${joinedLines('steps', bars, '  ')}\n}`
      }

      // Ударные без высот — только шаги
      const lines = [joinedLines('steps', stepsText(sequence.pattern.velocities), '  ')]
      if (sequence.kind === 'drum') {
        if (sequence.pitched) lines.push(joinedLines('pitches', pitchesText(sequence.pattern.velocities, sequence.pattern.notes), '  '))
      } else {
        const { pattern } = sequence
        lines.push(`  mode: ${pattern.modeOverride ? `'${pattern.modeOverride}'` : `'auto' // ${pattern.select ?? 'нет select'}: ${pattern.modes.join(', ')}`}`)
      }

      return `${head}\n{\n${lines.join(',\n')}\n}`
    })

    return blocks.join('\n\n')
  }

  function checkLanes() {
    Object.values(parsed).forEach((groove) => {
      groove.lanes.forEach(({ key: laneKey, voice, lane }) => {
        const target = voices[voice]
        if (!target) {
          throw new Error(`Грув ${groove.id}: нет голоса ${voice} (${laneKey})`)
        }
        if (lane && !(target.lanes ?? []).includes(lane)) {
          throw new Error(`Грув ${groove.id}: у голоса ${voice} нет дорожки ${lane}`)
        }
      })
    })
  }

  function grooveFor(position: Position): string {
    if (override) return override
    return phases[position.phaseIndex]?.groove ?? grooveIds[0]
  }

  // Нота октавы `octave` с той же высотой, что корень (или тоника патча)
  function baseNote(root: number, octave: number, transpose: boolean): number {
    const pitchClass = transpose ? root % 12 : keyRootClass
    return pitchClass + (octave + 1) * 12
  }

  function playLane({ key: laneKey, voice, lane, pattern: source }: Lane, context: StepContext) {
    // Слой молчит, если conductor его сейчас не пускает
    if (conductor && !conductor.isActive(laneKey, voice)) return

    // Паттерн по фазам: берём паттерн текущей фазы
    const pattern = source.kind === 'byPhase' ? source.byPhase[context.phaseId] ?? source.fallback : source
    if (!pattern) return

    const { index, time, root, stepSeconds, values } = context
    const local = index % pattern.length
    // Голос есть: дорожки проверены в checkLanes()
    const target = voices[voice]!

    switch (pattern.kind) {
      case 'drum': {
        const velocity = pattern.velocities[local]
        if (!velocity) return

        target.trigger(time, {
          velocity,
          lane,
          note: root + (pattern.notes[local] ?? 0),
          step: stepSeconds
        })
        return
      }

      case 'melodic': {
        const forced = variantOverrides[laneKey]
        let variantIndex: number
        let position: number

        if (forced !== undefined && forced !== null) {
          variantIndex = Math.min(forced, pattern.variants.length - 1)
          position = index % pattern.lengths[variantIndex]!
        } else if (pattern.cycle) {
          // Где мы в круге вариантов (от начала фазы)
          const inCycle = context.phaseStep % pattern.cycleLength
          let entry = pattern.cycle.length - 1
          while (entry > 0 && pattern.cycleOffsets[entry]! > inCycle) entry--
          variantIndex = pattern.cycle[entry]!
          position = inCycle - pattern.cycleOffsets[entry]!
        } else {
          variantIndex = pick(pattern.variants.length, valueOf(values, pattern.select))
          position = index % pattern.lengths[variantIndex]!
        }

        context.lanes[laneKey] = { variant: variantIndex, position }

        const event = pattern.variants[variantIndex]?.[position]
        if (!event) return

        const base = baseNote(root, pattern.octave, pattern.transpose)

        target.trigger(time, {
          velocity: event.accent ? 1 : 0.7,
          accent: event.accent,
          slide: event.slide,
          slideIn: event.slideIn,
          note: degreeToMidi(base, event.degree, key) + event.alter,
          duration: event.length * stepSeconds,
          step: stepSeconds
        })
        return
      }

      case 'chord': {
        const length = pattern.lengths[local]
        if (!length) return

        const base = baseNote(root, pattern.octave, true)

        target.trigger(time, {
          velocity: pattern.velocity,
          notes: pattern.degrees.map((degree) => degreeToMidi(base, degree, key)),
          duration: length * stepSeconds,
          step: stepSeconds
        })
        return
      }

      case 'arp': {
        const velocity = pattern.velocities[local]
        if (!velocity) return

        const base = baseNote(root, pattern.octave, true)
        const notes: number[] = []

        for (let o = 0; o < pattern.octaves; o++) {
          pattern.degrees.forEach((degree) => {
            notes.push(degreeToMidi(base, degree + 7 * o, key))
          })
        }

        const mode = pattern.modeOverride ?? pattern.modes[pick(pattern.modes.length, valueOf(values, pattern.select))]!
        context.arpMode = mode
        context.arpModes[laneKey] = mode

        target.trigger(time, {
          velocity,
          note: notes[arpIndex(mode, index, notes.length)],
          duration: stepSeconds,
          step: stepSeconds
        })
        return
      }
    }
  }

  function step(time: number) {
    const bars = clock.barsAt(time)
    const index = Math.round(bars * STEPS_PER_BAR)
    const bar = Math.floor(index / STEPS_PER_BAR)
    const position = structure.at(index / STEPS_PER_BAR)
    const groove = parsed[grooveFor(position)]!
    const values = getValues(time) ?? {}

    // Сначала форма: фазы, энергия, нарастания, сбивки
    conductor?.step(time, index, position, values)

    const { harmony } = groove
    const variantIndex = pick(harmony.variants.length, valueOf(values, harmony.select))
    const chords = harmony.variants[variantIndex]!
    const chordIndex = Math.floor(bar / harmony.barsPerChord) % chords.length
    const root = chords[chordIndex]!

    const context: StepContext = {
      index,
      time,
      root,
      values,
      phaseId: position.phaseId,
      lanes: {},
      arpMode: null,
      arpModes: {},
      phaseStep: Math.round((position.cycleBar - phases[position.phaseIndex]!.bars[0]) * STEPS_PER_BAR),
      stepSeconds: clock.barsToSeconds(1 / STEPS_PER_BAR)
    }

    groove.lanes.forEach((lane) => playLane(lane, context))

    history.push({
      time,
      phaseId: position.phaseId,
      arpMode: context.arpMode,
      arpModes: context.arpModes,
      lanes: context.lanes,
      groove: groove.id,
      chord: harmony.names[variantIndex]![chordIndex]!,
      harmonyVariant: variantIndex,
      step: index
    })
  }

  return {
    grooveIds,
    step,
    setOverride: (id: string | null) => (override = id),
    getOverride: () => override,
    variantLanes,
    setVariant: (laneKey: string, index: number | null) => (variantOverrides[laneKey] = index),
    getVariant: (laneKey: string) => variantOverrides[laneKey] ?? null,
    sequences,
    setStep,
    setArpMode,
    setVariantTokens,
    setChordSteps,
    resetSequence,
    isEdited,
    exportSequences,
    stateAt: history.at,
    reset: history.clear
  }
}

// Что секвенсор берёт из патча
function sequencerPatch(patch: PatchData) {
  return {
    grooves: patch.grooves,
    phases: patch.structure.phases,
    // Какие слои звучат в каждой фазе — чтобы подписать редактируемые секвенции
    layers: Object.fromEntries(Object.entries(patch.conductor?.phases ?? {}).map(([id, phase]) => [id, phase.layers])),
    // Голоса, чьи секвенции можно править на стене
    editable: patch.layout.sequencers ?? [],
    key: { root: patch.meta.root, scale: patch.meta.harmonyScale ?? 'minor' } satisfies Key
  }
}

export type Sequencer = ReturnType<typeof createSequencer>

export { createSequencer, sequencerPatch, parsePattern, parseTokens, STEPS_PER_BAR }
