import { noteToMidi, degreeToMidi, NOTE_NAMES } from './mod/utils.js'
import { createHistory } from './history.js'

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

const STEPS_PER_BAR = 16
const VELOCITY = { X: 1, x: 0.75, o: 0.45 }
const TOKEN = /^(-?\d+)([#b]?)([\^~]*)$/

function compactSteps(steps) {
  return steps.replace(/\s+/g, '')
}

function parseDrum(source) {
  const spec = typeof source === 'string' ? { steps: source } : source
  const steps = compactSteps(spec.steps)

  for (const char of steps) {
    if (char !== '.' && !(char in VELOCITY)) {
      throw new Error(`Паттерн: неизвестный символ «${char}» в «${spec.steps}»`)
    }
  }

  const notes = { ...(spec.notes ?? {}) }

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

function parseTokens(source) {
  const tokens = source.trim().split(/\s+/)
  const steps = new Array(tokens.length).fill(null)
  let last = null

  tokens.forEach((token, i) => {
    if (token === '.') {
      last = null
      return
    }

    if (token === '-') {
      if (last) last.length++
      return
    }

    const match = TOKEN.exec(token)
    if (!match) throw new Error(`Мелодия: непонятный токен «${token}» в «${source}»`)

    const [, degree, alter, marks] = match
    const event = {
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
  })

  // Слайд последней ноты паттерна въезжает в первую при повторе
  const first = steps[0]
  if (first && last?.slide) first.slideIn = true

  return steps
}

function parseMelodic(spec) {
  const sources = spec.variants ?? [spec.tokens]
  const variants = sources.map(parseTokens)
  // Варианты могут быть разной длины (например, 4 и 8 тактов)
  const lengths = variants.map((variant) => variant.length)
  const length = lengths[0]

  let order = null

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
  const cycleOffsets = []
  let cycleLength = 0
  ;(order ?? []).forEach((i) => {
    cycleOffsets.push(cycleLength)
    cycleLength += lengths[i]
  })

  return {
    kind: 'melodic',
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

function parseChord(spec) {
  const steps = compactSteps(spec.steps)
  const lengths = new Array(steps.length).fill(0)
  let start = -1

  ;[...steps].forEach((char, i) => {
    if (char === 'x') {
      start = i
      lengths[i] = 1
    } else if (char === '-' && start >= 0) {
      lengths[start]++
    } else if (char === '.') {
      start = -1
    } else if (char !== '-') {
      throw new Error(`Аккорд: неизвестный символ «${char}»`)
    }
  })

  return {
    kind: 'chord',
    length: steps.length,
    lengths,
    degrees: spec.chord,
    octave: spec.octave ?? 3,
    velocity: spec.velocity ?? 0.7
  }
}

function parseArp(spec) {
  const drum = parseDrum(spec.steps)

  return {
    kind: 'arp',
    length: drum.length,
    velocities: drum.velocities,
    degrees: spec.degrees ?? [0, 2, 4, 6],
    octave: spec.octave ?? 4,
    octaves: spec.octaves ?? 2,
    modes: spec.modes ?? ['up'],
    select: spec.select ?? null
  }
}

function parsePattern(source) {
  if (typeof source === 'string') return parseDrum(source)
  if (source.phases) {
    const byPhase = {}
    Object.entries(source.phases).forEach(([phaseId, pattern]) => {
      byPhase[phaseId] = parsePattern(pattern)
    })
    return {
      kind: 'byPhase',
      byPhase,
      fallback: source.default ? parsePattern(source.default) : null
    }
  }
  if (source.arp) return parseArp(source.arp)
  if (source.chord) return parseChord(source)
  if (source.tokens || source.variants) return parseMelodic(source)
  return parseDrum(source)
}

function parseHarmony(harmony = {}) {
  const variants = harmony.variants ?? [harmony.chords ?? ['C2']]

  return {
    names: variants,
    variants: variants.map((chords) => chords.map(noteToMidi)),
    select: harmony.select ?? null,
    barsPerChord: harmony.barsPerChord ?? 1
  }
}

function parseGrooves(grooves) {
  const parsed = {}

  Object.entries(grooves).forEach(([id, groove]) => {
    const lanes = Object.entries(groove.patterns ?? {}).map(([key, source]) => {
      const [voice, lane] = key.split('.')
      return { key, voice, lane, pattern: parsePattern(source) }
    })

    parsed[id] = { id, harmony: parseHarmony(groove.harmony), lanes }
  })

  return parsed
}

// Индекс варианта по значению модулятора 0…1
function pick(count, value) {
  if (count <= 1 || value === undefined) return 0
  return Math.min(count - 1, Math.floor(value * count))
}

function arpIndex(mode, counter, size) {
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

function createSequencer({ clock, structure, voices, grooves, phases, key, getValues, conductor }) {
  const parsed = parseGrooves(grooves)
  const grooveIds = Object.keys(parsed)
  const history = createHistory(256)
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

  let override = null

  // Ручной выбор варианта дорожки (отладка: прослушать варианты по очереди).
  // null — вариант выбирает модулятор select (или первый, если select нет)
  const variantOverrides = {}

  // Дорожки с несколькими вариантами — для переключателя в отладке
  const variantLanes = []
  Object.values(parsed).forEach((groove) => {
    groove.lanes.forEach(({ key, pattern }) => {
      if (pattern.kind === 'melodic' && pattern.variants.length > 1 && !variantLanes.some((l) => l.key === key)) {
        variantLanes.push({ key, count: pattern.variants.length, select: pattern.select, cycle: Boolean(pattern.cycle) })
      }
    })
  })

  function checkLanes() {
    Object.values(parsed).forEach((groove) => {
      groove.lanes.forEach(({ key: laneKey, voice, lane }) => {
        if (!voices[voice]) {
          throw new Error(`Грув ${groove.id}: нет голоса ${voice} (${laneKey})`)
        }
        if (lane && !(voices[voice].lanes ?? []).includes(lane)) {
          throw new Error(`Грув ${groove.id}: у голоса ${voice} нет дорожки ${lane}`)
        }
      })
    })
  }

  function grooveFor(position) {
    if (override) return override
    return phases[position.phaseIndex]?.groove ?? grooveIds[0]
  }

  // Нота октавы `octave` с той же высотой, что корень (или тоника патча)
  function baseNote(root, octave, transpose) {
    const pitchClass = transpose ? root % 12 : keyRootClass
    return pitchClass + (octave + 1) * 12
  }

  function playLane({ key: laneKey, voice, lane, pattern: source }, context) {
    // Слой молчит, если conductor его сейчас не пускает
    if (conductor && !conductor.isActive(laneKey, voice)) return

    // Паттерн по фазам: берём паттерн текущей фазы
    const pattern = source.kind === 'byPhase' ? source.byPhase[context.phaseId] ?? source.fallback : source
    if (!pattern) return

    const { index, time, root, stepSeconds, values } = context
    const local = index % pattern.length
    const target = voices[voice]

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
        let variantIndex
        let position

        if (forced !== undefined && forced !== null) {
          variantIndex = Math.min(forced, pattern.variants.length - 1)
          position = index % pattern.lengths[variantIndex]
        } else if (pattern.cycle) {
          // Где мы в круге вариантов (от начала фазы)
          const inCycle = context.phaseStep % pattern.cycleLength
          let entry = pattern.cycle.length - 1
          while (entry > 0 && pattern.cycleOffsets[entry] > inCycle) entry--
          variantIndex = pattern.cycle[entry]
          position = inCycle - pattern.cycleOffsets[entry]
        } else {
          variantIndex = pick(pattern.variants.length, values[pattern.select])
          position = index % pattern.lengths[variantIndex]
        }

        const variant = pattern.variants[variantIndex]
        const event = variant[position]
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
        const notes = []

        for (let o = 0; o < pattern.octaves; o++) {
          pattern.degrees.forEach((degree) => {
            notes.push(degreeToMidi(base, degree + 7 * o, key))
          })
        }

        const mode = pattern.modes[pick(pattern.modes.length, values[pattern.select])]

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

  function step(time) {
    const bars = clock.barsAt(time)
    const index = Math.round(bars * STEPS_PER_BAR)
    const bar = Math.floor(index / STEPS_PER_BAR)
    const position = structure.at(index / STEPS_PER_BAR)
    const groove = parsed[grooveFor(position)]
    const values = getValues(time) ?? {}

    // Сначала форма: фазы, энергия, нарастания, сбивки
    conductor?.step(time, index, position, values)

    const { harmony } = groove
    const variantIndex = pick(harmony.variants.length, values[harmony.select])
    const chords = harmony.variants[variantIndex]
    const chordIndex = Math.floor(bar / harmony.barsPerChord) % chords.length
    const root = chords[chordIndex]

    const context = {
      index,
      time,
      root,
      values,
      phaseId: position.phaseId,
      // Шаг от начала текущей фазы: развитие по порядку (cycle) начинается
      // с первого варианта при каждом входе в фазу
      phaseStep: Math.round((position.cycleBar - phases[position.phaseIndex].bars[0]) * STEPS_PER_BAR),
      stepSeconds: clock.barsToSeconds(1 / STEPS_PER_BAR)
    }

    groove.lanes.forEach((lane) => playLane(lane, context))

    history.push({
      time,
      groove: groove.id,
      chord: harmony.names[variantIndex][chordIndex],
      harmonyVariant: variantIndex,
      step: index
    })
  }

  return {
    grooveIds,
    step,
    setOverride: (id) => (override = id),
    getOverride: () => override,
    variantLanes,
    setVariant: (laneKey, index) => (variantOverrides[laneKey] = index),
    getVariant: (laneKey) => variantOverrides[laneKey] ?? null,
    stateAt: history.at,
    reset: history.clear
  }
}

export { createSequencer, parsePattern, parseTokens, STEPS_PER_BAR }
