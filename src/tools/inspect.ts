import { describeArrangement, normalizeConductor, type MapRow } from '../engine/conductor.ts'
import { midiToNote, noteToMidi, SCALES, NOTE_NAMES } from '../engine/music.ts'
import { returnParams } from '../types/effects/index.ts'
import { voiceTypes } from '../types/voices/index.ts'
import type { ArpSpec, MelodicSpec } from '../schema/grooves.ts'
import type { PatchData } from '../schema/patch.ts'
import { choiceKey, simulate, type Hit, type Simulation } from './simulate.ts'
import { barSpan, chainWords, clockTime, layerName, named, num, percent, plural, table } from './words.ts'

// Осмотр патча без звука: паспорт, форма, аранжировка, ноты, связи и
// замечания — текстом, чтобы понять трек, не слыша его.

const STEPS = 16
// Замечание, если параметр упирается в край диапазона дольше этой доли времени
const CLIPPED = 0.25
// Вариант «почти не звучит», если его доля меньше этой части от равной.
// Выбор бывает случайным, поэтому смотрим два срока: первый цикл (что услышат
// с этим зерном) и несколько циклов (не заперт ли вариант самой настройкой)
const RARE = 0.25
const CHOICE_CYCLES = 8

export type InspectOptions = {
  seed?: number
  // Подробные ноты одного голоса
  notes?: string
  // Только эта секция (для подробных нот)
  section?: string
}

export function inspect(patch: PatchData, options: InspectOptions = {}): string {
  const simulation = simulate(patch, { seed: options.seed })
  if (options.notes) return notesInDetail(patch, simulation, options.notes, options.section).join('\n')

  return [
    ...passport(patch, options.seed),
    ...block('Форма', form(patch, simulation)),
    ...block('Аранжировка', arrangement(patch, simulation)),
    ...block('Что играют голоса', voicesSummary(patch, simulation)),
    ...block('Связи', connections(patch, simulation)),
    ...block('Микшер', mixer(patch)),
    ...block('Замечания', remarks(patch, simulation, options.seed))
  ].join('\n')
}

const block = (title: string, lines: string[]) => ['', title.toUpperCase(), ...lines]

function passport(patch: PatchData, seed?: number): string[] {
  const { meta, structure } = patch
  const seconds = (structure.cycleBars * 240) / meta.bpm
  return [
    `${meta.id} · ${meta.title}`,
    `${meta.bpm} BPM · тоника ${meta.root} · лад мелодий ${meta.harmonyScale ?? 'minor'}, лад случайных нот ${meta.scale} · зерно ${seed ?? meta.seed ?? 1}`,
    `Цикл ${plural(structure.cycleBars, 'такт', 'такта', 'тактов')} (${clockTime(seconds)}), фраза ${structure.phraseBars}. Такты ниже считаются с 1, в патче — с 0.`
  ]
}

function form(patch: PatchData, { bars, hits }: Simulation): string[] {
  return table(
    patch.structure.phases.map((phase) => {
      const inside = bars.slice(...phase.bars)
      const energy = inside.map(({ form }) => form.energy)
      const chords = [...new Set(inside.map(({ chord }) => chord))]
      const density = hits.filter((hit) => hit.phaseId === phase.id).length / inside.length
      return [
        `${phase.name} (${phase.id})`,
        `такты ${barSpan(phase.bars)}`,
        `грув ${phase.groove}`,
        patch.conductor?.energy ? `энергия ${num(Math.min(...energy))}…${num(Math.max(...energy))}` : '',
        `${Math.round(density)} событий на такт`,
        `аккорды ${chords.join(' ')}`
      ]
    })
  )
}

// Строка на слой; символ — равный отрезок цикла
function arrangement(patch: PatchData, { bars }: Simulation): string[] {
  const { cycleBars, phases } = patch.structure
  const scale = Math.max(1, Math.ceil(cycleBars / 64))
  const cells = Math.ceil(cycleBars / scale)
  const layers = Object.entries(patch.voices).flatMap(([voice, spec]) => {
    const lanes = voiceTypes[spec.type]!.capabilities?.lanes
    return lanes ? lanes.map((lane) => ({ key: `${voice}.${lane}`, voice })) : [{ key: voice, voice }]
  })
  const rules = normalizeConductor(patch.conductor, patch.voices)
  const { rows } = describeArrangement(rules, patch.structure, (bar) => bars[bar]!.form.energy, layers)

  const overlaps = (cell: number, { from, to }: { from: number; to: number }) => from < (cell + 1) * scale && to > cell * scale
  const symbol = (row: MapRow, cell: number) => {
    const event = row.events.find((e) => overlaps(cell, e))
    if (event) return event.kind === 'riser' ? '/' : event.kind === 'build' ? 'd' : 'f'
    const runs = row.runs.filter((run) => overlaps(cell, run))
    if (runs.some((run) => run.state === 'on')) return '█'
    return runs.length ? '░' : '·'
  }

  const heads = phases.map((phase) => phase.name.slice(0, (phase.bars[1] - phase.bars[0]) / scale - 1).padEnd((phase.bars[1] - phase.bars[0]) / scale))
  return [
    `  символ — ${plural(scale, 'такт', 'такта', 'тактов')}: █ звучит  ░ закрыт порогом энергии  · молчит  / подъём  d дробь  f сбивка`,
    ...table([
      ['', heads.join('')],
      ...rows.map((row) => [
        layerName(patch, row.key),
        Array.from({ length: cells }, (_, cell) => symbol(row, cell)).join(''),
        row.gate ? `энергия ${'above' in row.gate ? `> ${row.gate.above}` : `< ${row.gate.below}`}` : ''
      ])
    ])
  ]
}

const midiNotes = ({ event }: Hit): number[] => event.notes ?? (event.note === undefined ? [] : [event.note])

function voicesSummary(patch: PatchData, { hits, bars }: Simulation): string[] {
  const rows: string[][] = []
  Object.entries(patch.voices).forEach(([id, spec]) => {
    const type = voiceTypes[spec.type]!
    if (type.capabilities?.continuous) {
      const sections = patch.structure.phases.filter((phase) => patch.conductor?.phases[phase.id]?.layers.includes(id) ?? true)
      rows.push([named(patch, id), 'постоянно', sections.map((phase) => phase.name).join(', ') || 'нигде'])
      return
    }
    const own = hits.filter((hit) => hit.voice === id)
    if (!own.length) {
      rows.push([named(patch, id), 'ни разу', ''])
      return
    }
    const pitched = melodic(own, bars)
    const sections = patch.structure.phases.flatMap((phase) => {
      const inside = own.filter((hit) => hit.phaseId === phase.id)
      if (!inside.length) return []
      const notes = inside.flatMap(midiNotes)
      const range = notes.length ? ` ${midiToNote(Math.min(...notes))}…${midiToNote(Math.max(...notes))}` : ''
      const perBar = inside.length / (phase.bars[1] - phase.bars[0])
      const often = inside.length < 5 ? plural(inside.length, 'раз', 'раза', 'раз') : `${num(Number(perBar.toFixed(1)))}/такт`
      return [`${phase.name} ${often}${pitched ? range : ''}`]
    })
    const by = new Set(own.map((hit) => hit.source))
    const who = [by.has('trigger') && 'от модулятора', by.has('conductor') && 'играет дирижёр'].filter(Boolean).join(', ')
    rows.push([named(patch, id), plural(own.length, 'событие', 'события', 'событий'), sections.join(' · ') + (who ? ` — ${who}` : '')])
  })
  return [...table(rows), '  Ноты по тактам: --notes <голос> [--section <секция>]']
}

// Ноты важны, только если голос играет не один корень аккорда: ударным
// секвенсор тоже передаёт ноту, но они её не слушают
function melodic(hits: Hit[], bars: Simulation['bars']): boolean {
  return hits.some((hit) => {
    const root = noteToMidi(bars[Math.floor(hit.bars + 1e-6)]!.chord)
    return midiNotes(hit).some((note) => (note - root) % 12 !== 0)
  })
}

function connections(patch: PatchData, { targets, choices }: Simulation): string[] {
  const { conductor } = patch
  const lines: string[] = []

  // Параметры: кто двигает и насколько
  const byTarget = new Map<string, typeof patch.routes>()
  patch.routes.forEach((route) => byTarget.set(route.to, [...(byTarget.get(route.to) ?? []), route]))
  byTarget.forEach((routes, path) => {
    const [owner, param] = path.split('.') as [string, string]
    const movers = routes.map(({ from, amount, mode }) => {
      const size = percent(Math.abs(amount))
      return `${named(patch, from)} ${mode === 'uni' ? (amount < 0 ? `до −${size}` : `до +${size}`) : amount < 0 ? `∓${size}` : `±${size}`}`
    })
    const seen = targets[path]
    const author = authorValue(patch, owner, param)
    const range = seen ? `: в патче ${num(author!)}, ходит ${num(seen.min)}…${num(seen.max)}` : ' (модулятор управляет модулятором)'
    lines.push(`  ${named(patch, owner)} · ${param}${range} ← ${movers.join(', ')}`)
  })

  // Выборы и события
  const { triggers = [] } = patch
  triggers.forEach(({ from, to, note }) => {
    lines.push(`  ${named(patch, from)} запускает ${named(patch, to)}${note ? `, ноту даёт ${named(patch, note.source)} в пределах ${note.low}…${note.high}` : ''}`)
  })
  findChoices(patch).forEach((choice) => {
    const shares = choiceShares(choice, choices)
    lines.push(`  ${choice.name}: ${choiceRule(patch, choice)}${shares ? ` — ${choice.options.map((option, i) => `${option} ${percent(shares[i]!)}`).join(' · ')}` : ' — не играет'}`)
  })
  if (conductor?.energy) lines.push(`  ${named(patch, conductor.energy.source)} — энергия: дирижёр открывает по ней слои ${Object.keys(conductor.energy.gates ?? {}).join(', ') || '(порогов нет)'}`)
  return lines.length ? lines : ['  нет']
}

function authorValue(patch: PatchData, owner: string, param: string): number | undefined {
  const voice = patch.voices[owner]
  if (voice) return voice.params?.[param] ?? voiceTypes[voice.type]!.params[param]?.default
  const spec = patch.mix.returns?.[owner]
  return spec ? returnParams(spec)[param]?.default : undefined
}

// Место в патче, где из нескольких вариантов звучит один: прогрессия,
// мелодия или режим арпеджио
type Choice = {
  name: string
  groove: string
  lane: string
  // Секции, где действует именно этот паттерн
  phaseIds: string[]
  // Как варианты подписаны в выводе и под какими ключами их считает прогон
  options: string[]
  keys: string[]
  select?: string
  cycle?: boolean
  fixed?: number
}

function findChoices(patch: PatchData): Choice[] {
  const found: Choice[] = []
  Object.entries(patch.grooves).forEach(([groove, { harmony, patterns }]) => {
    const phaseIds = patch.structure.phases.filter((phase) => phase.groove === groove).map((phase) => phase.id)
    const numbered = (count: number) => ({ options: Array.from({ length: count }, (_, i) => `№${i + 1}`), keys: Array.from({ length: count }, (_, i) => String(i)) })

    if (harmony?.variants && harmony.variants.length > 1) {
      found.push({ name: `прогрессия, грув ${groove}`, groove, lane: 'harmony', phaseIds, ...numbered(harmony.variants.length), select: harmony.select })
    }

    const add = (lane: string, pattern: unknown, inPhases: string[], place = '') => {
      if (!pattern || typeof pattern !== 'object') return
      const name = `${layerName(patch, lane)}, грув ${groove}${place}`
      if ('variants' in pattern) {
        const { variants, select, cycle, defaultVariant } = pattern as MelodicSpec
        if (!variants || variants.length < 2) return
        found.push({ name, groove, lane, phaseIds: inPhases, ...numbered(variants.length), select, cycle: Boolean(cycle), fixed: defaultVariant })
      } else if ('arp' in pattern) {
        const { modes = [], select } = (pattern as { arp: ArpSpec }).arp
        if (modes.length > 1) found.push({ name, groove, lane, phaseIds: inPhases, options: modes, keys: modes, select })
      }
    }

    Object.entries(patterns).forEach(([lane, pattern]) => {
      if (typeof pattern === 'object' && 'phases' in pattern) {
        const own = Object.keys(pattern.phases)
        own.forEach((phaseId) => add(lane, pattern.phases[phaseId], [phaseId], `, секция ${phaseId}`))
        add(lane, pattern.default, phaseIds.filter((id) => !own.includes(id)))
      } else {
        add(lane, pattern, phaseIds)
      }
    })
  })
  return found
}

// Доли вариантов по времени; null — выбор ни разу не понадобился
function choiceShares({ groove, lane, phaseIds, keys }: Choice, counts: Simulation['choices']): number[] | null {
  const played = keys.map((key) => phaseIds.reduce((sum, phaseId) => sum + (counts[choiceKey(groove, lane, phaseId)]?.[key] ?? 0), 0))
  const total = played.reduce((sum, count) => sum + count, 0)
  return total ? played.map((count) => count / total) : null
}

function rareOptions(choice: Choice, counts: Simulation['choices']): string[] {
  const shares = choiceShares(choice, counts)
  return shares ? choice.options.filter((_, i) => shares[i]! <= RARE / shares.length + 1e-9) : []
}

function choiceRule(patch: PatchData, { select, cycle, fixed }: Choice): string {
  if (fixed !== undefined) return `всегда №${fixed + 1} (defaultVariant)`
  if (cycle) return 'варианты по порядку (cycle)'
  return select ? `вариант выбирает ${named(patch, select)}` : 'всегда первый: нет ни select, ни cycle'
}

function mixer(patch: PatchData): string[] {
  const { mix } = patch
  const lines = Object.entries(mix.buses).map(([bus, spec]) => {
    const channels = Object.entries(patch.voices).filter(([, voice]) => voice.channel.bus === bus)
    const list = channels.map(([id, { channel }]) => {
      const sends = Object.entries(channel.sends ?? {}).map(([name, db]) => `${name} ${db}`)
      return `${id} ${channel.volume ?? 0}${sends.length ? ` [${sends.join(', ')}]` : ''}`
    })
    return `  шина ${bus} ${spec.volume ?? 0} дБ: ${list.join(' · ') || 'пусто'}${spec.chain ? ` → ${chainWords(spec.chain)}` : ''}`
  })
  Object.entries(mix.returns ?? {}).forEach(([name, spec]) => lines.push(`  возврат ${name} ${spec.volume ?? 0} дБ: ${chainWords(spec.chain)}`))
  if (mix.sidechain) lines.push(`  приседание: ${mix.sidechain.buses.join(', ')} от каждого удара ${mix.sidechain.source} на ${percent(mix.sidechain.depth)}`)
  lines.push(`  выход ${mix.master?.volume ?? 0} дБ${mix.master?.chain?.length ? `: ${chainWords(mix.master.chain)}` : ''}`)
  return lines
}

// На что обратить внимание: не ошибки (их ловит проверка), а подозрения
function remarks(patch: PatchData, { hits, targets, bars, choices }: Simulation, seed?: number): string[] {
  const lines: string[] = []

  Object.entries(patch.voices).forEach(([id, spec]) => {
    if (!voiceTypes[spec.type]!.capabilities?.continuous && !hits.some((hit) => hit.voice === id)) lines.push(`${named(patch, id)} за цикл не звучит ни разу`)
  })

  // Слой включён в секции, но играть ему там нечего
  patch.structure.phases.forEach((phase) => {
    const layers = patch.conductor?.phases[phase.id]?.layers ?? []
    const idle = [...new Set(layers.map((layer) => layer.split('.')[0]!))].filter(
      (id) => patch.voices[id] && !voiceTypes[patch.voices[id]!.type]!.capabilities?.continuous && !hits.some((hit) => hit.voice === id && hit.phaseId === phase.id)
    )
    if (idle.length) lines.push(`${phase.name}: в слоях есть, но не звучат — ${idle.join(', ')} (нет паттерна в груве ${phase.groove}, закрыты порогом или не выпали)`)
  })

  // Триггер проскочил туда, где слоя нет
  patch.structure.phases.forEach((phase) => {
    const layers = patch.conductor?.phases[phase.id]?.layers
    if (!layers) return
    const outside = [...new Set(hits.filter((hit) => hit.source === 'trigger' && hit.phaseId === phase.id && !layers.includes(hit.voice)).map((hit) => hit.voice))]
    if (outside.length) lines.push(`${phase.name}: звучат, хотя их нет в слоях, — ${outside.join(', ')}`)
  })

  // Модуляторы, которые ни на что не влияют
  const used = new Set([
    ...patch.routes.map((route) => route.from),
    ...(patch.triggers ?? []).flatMap(({ from, note }) => [from, note?.source]),
    ...patch.modulators.flatMap((m) => m.sources ?? []),
    ...findChoices(patch).map(({ select }) => select),
    patch.conductor?.energy?.source
  ])
  patch.modulators.filter((m) => !used.has(m.id)).forEach((m) => lines.push(`${named(patch, m.id)} ни на что не влияет`))

  Object.entries(targets).forEach(([path, { clipped }]) => {
    if (clipped > CLIPPED) lines.push(`${path} ${percent(clipped)} времени стоит на краю диапазона: связи слишком сильные или авторское значение у края`)
  })

  // Варианты, до которых дело почти не доходит. Закреплённый defaultVariant —
  // решение автора, о нём не напоминаем
  const { choices: later } = simulate(patch, { seed, bars: patch.structure.cycleBars * CHOICE_CYCLES })
  findChoices(patch)
    .filter(({ fixed }) => fixed === undefined)
    .forEach((choice) => {
      const always = rareOptions(choice, later)
      const first = rareOptions(choice, choices).filter((option) => !always.includes(option))
      if (always.length) {
        const why = choice.cycle
          ? 'нет в cycle или секция кончается раньше'
          : choice.select
            ? `${named(patch, choice.select)} почти не даёт нужных значений`
            : 'нет ни select, ни cycle'
        lines.push(`${choice.name}: и за ${plural(CHOICE_CYCLES, 'цикл', 'цикла', 'циклов')} почти не звучит ${always.join(', ')} — ${why}`)
      }
      if (first.length) lines.push(`${choice.name}: в первом цикле почти не звучит ${first.join(', ')} — так выпало с этим зерном, дальше появится`)
    })

  // Ноты мимо лада мелодий: краска, если их мало
  const degrees = SCALES[patch.meta.harmonyScale ?? 'minor']
  const root = NOTE_NAMES.indexOf(patch.meta.root)
  Object.keys(patch.voices).forEach((id) => {
    const notes = hits.filter((hit) => hit.voice === id && hit.source === 'pattern').flatMap(midiNotes)
    const outside = notes.filter((note) => !degrees.includes((note - root + 120) % 12))
    if (outside.length / notes.length > 0.15) {
      lines.push(`${named(patch, id)}: ${percent(outside.length / notes.length)} нот вне лада — ${[...new Set(outside.map((note) => NOTE_NAMES[note % 12]))].join(', ')}`)
    }
  })

  const silent = bars.findIndex(({ form }) => form.active.size === 0)
  if (silent >= 0) lines.push(`в такте ${silent + 1} не звучит ни один слой`)

  return lines.length ? lines.map((line) => `  • ${line}`) : ['  нет']
}

// Ноты голоса по тактам: одинаковые такты подряд сворачиваются
function notesInDetail(patch: PatchData, { hits, bars }: Simulation, voice: string, section?: string): string[] {
  if (!patch.voices[voice]) throw new Error(`нет голоса «${voice}». Есть: ${Object.keys(patch.voices).join(', ')}`)
  const phases = patch.structure.phases.filter((phase) => !section || phase.id === section || phase.name === section)
  if (!phases.length) throw new Error(`нет секции «${section}». Есть: ${patch.structure.phases.map((phase) => phase.id).join(', ')}`)

  const own = hits.filter((hit) => hit.voice === voice)
  const showNotes = melodic(own, bars)
  const lines = [`${named(patch, voice)} · столбец — шестнадцатая, . пауза, ^ акцент, ~ глайд в следующую ноту`]

  phases.forEach((phase) => {
    lines.push('', `${phase.name} · такты ${barSpan(phase.bars)}`)
    let previous = ''
    let from = phase.bars[0]
    const flush = (to: number) => {
      if (previous) lines.push(`  ${barSpan([from, to]).padEnd(8)} ${previous}`)
    }
    for (let bar = phase.bars[0]; bar < phase.bars[1]; bar++) {
      const cells = Array.from({ length: STEPS }, (_, step) => {
        const here = own.filter((hit) => Math.floor(hit.bars * STEPS + 1e-6) === bar * STEPS + step)
        if (!here.length) return '.'
        return here
          .map((hit) => {
            const notes = showNotes ? midiNotes(hit).map(midiToNote).join('+') : ''
            const lane = hit.event.lane ? hit.event.lane[0] : ''
            return `${lane || notes || 'x'}${hit.event.accent || (!notes && hit.event.velocity === 1) ? '^' : ''}${hit.event.slide ? '~' : ''}`
          })
          .join('/')
      })
      const line = `${bars[bar]!.chord.padEnd(3)} │ ${cells.map((cell) => cell.padEnd(showNotes ? 4 : 2)).join('')}`.trimEnd()
      if (line !== previous) {
        flush(bar)
        previous = line
        from = bar
      }
    }
    flush(phase.bars[1])
  })
  return lines
}
