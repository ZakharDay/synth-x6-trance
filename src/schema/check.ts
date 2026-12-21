import { MODULATOR_PARAMS } from './modulators.ts'
import { VOICE_LANES, VOICE_PARAMS } from './sound.ts'
import { EFFECT_PARAMS } from './effects.ts'
import { labelPaths } from '../ui/labels.ts'
import { patternLength, compactSteps, splitTokens } from './grooves.ts'
import type { PatchData } from './patch.ts'

// Сквозные проверки патча: то, что не выразить схемой одной части, —
// ссылки по id между частями, согласованность длин, слои дирижёра, раскладка.
// Запускаются только для патча, который уже прошёл схему.

export type Issue = { path: string; message: string }

// Модуляторы и голоса в схеме собираются из описаний типов на лету, поэтому
// TypeScript не знает их точную форму — описываем то, что нужно проверкам
type ModulatorSpec = { id: string; type: string; sources?: string[]; hz?: [number, number] }
type VoiceSpec = {
  name: string
  type: string
  channel: { bus: string; sends?: Record<string, number> }
  params?: Record<string, number>
  ui?: { knobs?: string[] }
}

// Ближайшее похожее имя — для подсказки при опечатке
function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]!
    row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const current = row[j]!
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = current
    }
  }
  return row[b.length]!
}

function suggest(name: string, known: Iterable<string>): string {
  let best: string | null = null
  let bestDistance = Infinity
  for (const candidate of known) {
    const d = distance(name.toLowerCase(), candidate.toLowerCase())
    if (d < bestDistance) {
      best = candidate
      bestDistance = d
    }
  }
  return best !== null && bestDistance <= Math.max(2, Math.floor(name.length / 3)) ? ` Может, «${best}»?` : ''
}

function list(known: Iterable<string>): string {
  const all = [...known]
  return all.length ? ` Есть: ${all.join(', ')}.` : ''
}

export function checkPatch(patch: PatchData): { errors: Issue[]; warnings: Issue[] } {
  const errors: Issue[] = []
  const warnings: Issue[] = []
  const error = (path: string, message: string) => errors.push({ path, message })
  const warn = (path: string, message: string) => warnings.push({ path, message })

  const modulatorList = patch.modulators as unknown as ModulatorSpec[]
  const modulators = new Map(modulatorList.map((m) => [m.id, m]))
  const voices = new Map(Object.entries(patch.voices as unknown as Record<string, VoiceSpec>))
  const phases = new Map(patch.structure.phases.map((p) => [p.id, p]))
  const buses = new Set(Object.keys(patch.mix.buses))
  const returnSpecs = (patch.mix.returns ?? {}) as Record<string, { chain: { type: string; id?: string }[]; knobs?: string[] }>
  const sends = new Set(Object.keys(returnSpecs))

  // Параметры возврата снаружи цепочки: level + параметры звеньев
  // (у звена с id — id + Param)
  const exposed = (entry: { type: string; id?: string }, param: string) =>
    entry.id ? `${entry.id}${param[0]!.toUpperCase()}${param.slice(1)}` : param
  const returnParams = new Map<string, string[]>()
  Object.entries(returnSpecs).forEach(([name, spec]) => {
    const names = ['level']
    spec.chain.forEach((entry) => (EFFECT_PARAMS[entry.type] ?? []).forEach((param) => names.push(exposed(entry, param))))
    returnParams.set(name, names)
  })

  // Ссылка на модулятор
  const needModulator = (path: string, id: string) => {
    if (!modulators.has(id)) error(path, `нет модулятора «${id}».${suggest(id, modulators.keys())}`)
  }

  // Ссылка на голос
  const needVoice = (path: string, id: string) => {
    if (!voices.has(id)) error(path, `нет голоса «${id}».${suggest(id, voices.keys())}`)
  }

  // Слой дирижёра: голос или голос.дорожка
  const lanesOf = (voiceId: string): string[] => VOICE_LANES[voices.get(voiceId)!.type] ?? []
  const needLayer = (path: string, layer: string) => {
    const [voiceId, lane] = layer.split('.') as [string, string | undefined]
    if (!voices.has(voiceId)) {
      error(path, `слой «${layer}»: нет голоса «${voiceId}».${suggest(voiceId, voices.keys())}`)
      return
    }
    if (lane && !lanesOf(voiceId).includes(lane)) {
      error(path, `у голоса «${voiceId}» нет дорожки «${lane}».${list(lanesOf(voiceId)) || ' Дорожек у него нет.'}`)
    }
  }

  // Цель связи или касания: модулятор.параметр, голос.параметр, возврат.параметр
  const needParamPath = (path: string, target: string) => {
    const [owner, param] = target.split('.') as [string, string]
    const modulator = modulators.get(owner)
    if (modulator) {
      const known = MODULATOR_PARAMS[modulator.type]
      if (!known.includes(param)) {
        error(path, `у модулятора «${owner}» (${modulator.type}) нет параметра «${param}».${suggest(param, known)}${list(known)}`)
      }
      return
    }
    const ownParams = returnParams.get(owner)
    if (ownParams) {
      if (!ownParams.includes(param)) error(path, `у возврата «${owner}» нет параметра «${param}».${suggest(param, ownParams)}${list(ownParams)}`)
      return
    }
    const voice = voices.get(owner)
    if (!voice) {
      error(path, `«${owner}» — не модулятор, не голос и не возврат.${suggest(owner, [...modulators.keys(), ...voices.keys(), ...sends])}`)
      return
    }
    const known = Object.keys(VOICE_PARAMS[voice.type] ?? {})
    if (!known.includes(param)) {
      error(path, `у голоса «${owner}» (${voice.type}) нет параметра «${param}».${suggest(param, known)}${list(known)}`)
    }
  }

  // --- Модуляторы
  const seen = new Set<string>()
  modulatorList.forEach((m, i) => {
    if (seen.has(m.id)) error(`modulators[${i}].id`, `модулятор «${m.id}» объявлен дважды`)
    seen.add(m.id)
    if (voices.has(m.id)) warn(`modulators[${i}].id`, `«${m.id}» — и модулятор, и голос: в путях «${m.id}.параметр» будет иметься в виду модулятор`)
    ;(m.sources ?? []).forEach((s, j) => needModulator(`modulators[${i}].sources[${j}]`, s))
    if (m.hz && m.hz[0] >= m.hz[1]) error(`modulators[${i}].hz`, 'нижняя частота должна быть меньше верхней')
  })

  // --- Связи
  patch.routes.forEach((route, i) => {
    needModulator(`routes[${i}].from`, route.from)
    needParamPath(`routes[${i}].to`, route.to)
  })

  // --- Триггеры
  ;(patch.triggers ?? []).forEach((trigger, i) => {
    needModulator(`triggers[${i}].from`, trigger.from)
    needVoice(`triggers[${i}].to`, trigger.to)
    if (trigger.note) needModulator(`triggers[${i}].note.source`, trigger.note.source)
  })

  // --- Голоса и микшер
  voices.forEach((voice, id) => {
    const known = Object.keys(VOICE_PARAMS[voice.type] ?? {})
    Object.keys(voice.params ?? {}).forEach((param) => {
      if (!known.includes(param)) {
        error(`voices.${id}.params.${param}`, `у типа ${voice.type} нет параметра «${param}».${suggest(param, known)}${list(known)}`)
      }
    })
    ;(voice.ui?.knobs ?? []).forEach((knob, i) => {
      if (!known.includes(knob)) error(`voices.${id}.ui.knobs[${i}]`, `у типа ${voice.type} нет параметра «${knob}».${suggest(knob, known)}${list(known)}`)
    })
    if (!buses.has(voice.channel.bus)) {
      error(`voices.${id}.channel.bus`, `нет шины «${voice.channel.bus}».${suggest(voice.channel.bus, buses)}${list(buses)}`)
    }
    Object.keys(voice.channel.sends ?? {}).forEach((name) => {
      if (!sends.has(name)) error(`voices.${id}.channel.sends.${name}`, `нет эффекта «${name}».${list(sends)}`)
    })
  })

  // Возвраты: имена не совпадают с голосами и модуляторами (иначе пути
  // «имя.параметр» двусмысленны), параметры цепочки не повторяются,
  // ручки ссылаются на существующие параметры
  Object.entries(returnSpecs).forEach(([name, spec]) => {
    const path = `mix.returns.${name}`
    if (voices.has(name) || modulators.has(name) || name === 'master' || name === 'conductor') {
      error(path, `имя возврата «${name}» уже занято голосом, модулятором или частью прибора`)
    }
    const seenParams = new Map<string, number>()
    spec.chain.forEach((entry, i) => {
      ;(EFFECT_PARAMS[entry.type] ?? []).forEach((param) => {
        const outside = exposed(entry, param)
        if (seenParams.has(outside)) {
          error(`${path}.chain[${i}]`, `в цепочке два параметра «${outside}» (звенья ${seenParams.get(outside)} и ${i}) — задайте звеньям id, например { id: 'lp', … } → lpFrequency`)
        }
        seenParams.set(outside, i)
      })
    })
    const known = returnParams.get(name) ?? []
    ;(spec.knobs ?? []).forEach((knob, i) => {
      if (!known.includes(knob)) error(`${path}.knobs[${i}]`, `нет параметра «${knob}».${suggest(knob, known)}${list(known)}`)
    })
  })

  const sidechain = patch.mix.sidechain
  if (sidechain) {
    needVoice('mix.sidechain.source', sidechain.source)
    sidechain.buses.forEach((bus, i) => {
      if (!buses.has(bus)) error(`mix.sidechain.buses[${i}]`, `нет шины «${bus}».${suggest(bus, buses)}`)
    })
  }

  // --- Форма: секции подряд, без дыр, грувы существуют
  const { cycleBars } = patch.structure
  let cursor = 0
  patch.structure.phases.forEach((phase, i) => {
    const path = `structure.phases[${i}]`
    if (phase.bars[0] !== cursor) error(`${path}.bars`, `секция «${phase.id}» начинается с такта ${phase.bars[0]}, а предыдущая кончается на ${cursor}`)
    if (phase.bars[1] <= phase.bars[0]) error(`${path}.bars`, `секция «${phase.id}» кончается раньше, чем начинается`)
    cursor = phase.bars[1]
    if (!patch.grooves[phase.groove]) error(`${path}.groove`, `нет грува «${phase.groove}».${list(Object.keys(patch.grooves))}`)
  })
  if (cursor !== cycleBars) error('structure.phases', `секции кончаются на такте ${cursor}, а цикл — ${cycleBars} тактов`)
  if (cycleBars % patch.structure.phraseBars !== 0) warn('structure.phraseBars', `цикл ${cycleBars} тактов не делится на фразы по ${patch.structure.phraseBars}`)

  // --- Грувы
  Object.entries(patch.grooves).forEach(([grooveId, groove]) => {
    const base = `grooves.${grooveId}`
    const harmony = groove.harmony
    if (harmony?.select) needModulator(`${base}.harmony.select`, harmony.select)
    if (harmony?.variants && harmony.variants.length > 1 && !harmony.select) {
      warn(`${base}.harmony`, 'несколько вариантов прогрессии, но нет select — будет звучать только первый')
    }

    Object.entries(groove.patterns).forEach(([laneKey, pattern]) => {
      const path = `${base}.patterns.${laneKey}`
      needLayer(path, laneKey)

      const checkPlain = (p: any, at: string) => {
        if (p && typeof p === 'object') {
          const select = p.select ?? p.arp?.select
          if (select) needModulator(`${at}.select`, select)
          if (typeof p.steps === 'string' && typeof p.pitches === 'string') {
            const stepCount = compactSteps(p.steps).length
            const pitchCount = splitTokens(p.pitches).length
            if (stepCount !== pitchCount) error(`${at}.pitches`, `в steps ${stepCount} шагов, а в pitches ${pitchCount}`)
          }
          if (!p.arp && !p.chord && p.steps === undefined && !p.tokens && !p.variants) {
            error(at, 'мелодии нужен tokens или variants')
          }
          if (p.variants && Array.isArray(p.cycle)) {
            p.cycle.forEach((index: number, j: number) => {
              if (index >= p.variants.length) error(`${at}.cycle[${j}]`, `нет варианта ${index}: вариантов ${p.variants.length} (номера с нуля)`)
            })
          }
          if (p.variants && p.defaultVariant !== undefined && p.defaultVariant >= p.variants.length) {
            error(`${at}.defaultVariant`, `нет варианта ${p.defaultVariant}: вариантов ${p.variants.length} (номера с нуля)`)
          }
          if (p.variants && p.labels && p.labels.length !== p.variants.length) {
            warn(`${at}.labels`, `подписей ${p.labels.length}, а вариантов ${p.variants.length}`)
          }
          ;(p.variants ?? (p.tokens ? [p.tokens] : [])).forEach((variant: string, j: number) => {
            const length = splitTokens(variant).length
            if (length % 16 !== 0) warn(`${at}.variants[${j}]`, `${length} шагов — не кратно такту (16)`)
          })
        }
        const length = patternLength(p)
        if (length !== null && length % 16 !== 0) warn(at, `${length} шагов — не кратно такту (16)`)
      }

      if (pattern && typeof pattern === 'object' && 'phases' in pattern) {
        Object.entries(pattern.phases).forEach(([phaseId, p]) => {
          if (!phases.has(phaseId)) error(`${path}.phases.${phaseId}`, `нет секции «${phaseId}».${suggest(phaseId, phases.keys())}${list(phases.keys())}`)
          checkPlain(p, `${path}.phases.${phaseId}`)
        })
        if (pattern.default) checkPlain(pattern.default, `${path}.default`)
      } else {
        checkPlain(pattern, path)
      }
    })
  })

  // --- Дирижёр
  const conductor = patch.conductor
  if (conductor) {
    if (conductor.energy) {
      needModulator('conductor.energy.source', conductor.energy.source)
      Object.keys(conductor.energy.gates ?? {}).forEach((layer) => needLayer(`conductor.energy.gates.${layer}`, layer))
    }

    phases.forEach((_, phaseId) => {
      if (!conductor.phases[phaseId]) warn('conductor.phases', `для секции «${phaseId}» нет правил — в ней будет звучать всё`)
    })

    Object.entries(conductor.phases).forEach(([phaseId, rules]) => {
      const path = `conductor.phases.${phaseId}`
      if (!phases.has(phaseId)) error(path, `нет секции «${phaseId}».${suggest(phaseId, phases.keys())}${list(phases.keys())}`)
      rules.layers.forEach((layer, i) => needLayer(`${path}.layers[${i}]`, layer))
      Object.keys(rules.levels ?? {}).forEach((voiceId) => needVoice(`${path}.levels.${voiceId}`, voiceId))
    })

    ;(conductor.builds ?? []).forEach((build, i) => {
      const path = `conductor.builds[${i}]`
      if (build.bars[1] <= build.bars[0] || build.bars[1] > cycleBars) error(`${path}.bars`, `нарастание ${build.bars[0]}–${build.bars[1]} вне цикла (${cycleBars} тактов)`)
      if (build.riser !== undefined) {
        const explicit = typeof build.riser === 'object' ? build.riser.voice : undefined
        if (explicit) needVoice(`${path}.riser.voice`, explicit)
        else {
          const risers = [...voices].filter(([, voice]) => voice.type === 'riser').map(([id]) => id)
          if (risers.length === 0) error(`${path}.riser`, 'шумовой подъём играет голос типа riser, а такого голоса в патче нет')
          if (risers.length > 1) error(`${path}.riser`, `голосов типа riser несколько (${risers.join(', ')}) — укажите riser: { voice, bars }`)
        }
      }
      if (build.roll) {
        needVoice(`${path}.roll.voice`, build.roll.voice)
        if (build.roll.bars > build.bars[1] - build.bars[0]) error(`${path}.roll.bars`, 'дробь длиннее самого нарастания')
      }
      build.mute?.layers.forEach((layer, j) => needLayer(`${path}.mute.layers[${j}]`, layer))
    })

    const fills = conductor.fills
    if (fills) {
      needVoice('conductor.fills.voice', fills.voice)
      fills.mute?.forEach((layer, i) => needLayer(`conductor.fills.mute[${i}]`, layer))
      fills.skip?.forEach((phaseId, i) => {
        if (!phases.has(phaseId)) error(`conductor.fills.skip[${i}]`, `нет секции «${phaseId}».${suggest(phaseId, phases.keys())}`)
      })
      if (fills.bigEvery && fills.bigEvery % fills.every !== 0) error('conductor.fills.bigEvery', `длинная сбивка каждые ${fills.bigEvery} тактов — не кратно фразе (${fills.every})`)
    }
  }

  // --- Участие зрителя
  const participation = patch.participation
  Object.keys(participation?.controls ?? {}).forEach((target) => needParamPath(`participation.controls.${target}`, target))
  Object.keys(participation?.events ?? {}).forEach((voiceId) => needVoice(`participation.events.${voiceId}`, voiceId))

  // --- Раскладка стены
  const layout = patch.layout
  const occupied = new Map<string, string>()
  const place = (path: string, cell: [number, number, number, number]) => {
    const [col, row, w, h] = cell
    if (col + w > layout.cols || row + h > layout.rows) {
      error(path, `плитка [${cell.join(', ')}] не помещается в сетку ${layout.cols}×${layout.rows}`)
      return
    }
    for (let r = row; r < row + h; r++) {
      for (let c = Math.floor(col); c < Math.ceil(col + w); c++) {
        const key = `${c}:${r}`
        const other = occupied.get(key)
        if (other) error(path, `плитка накрывает «${other}» (колонка ${c}, ряд ${r})`)
        else occupied.set(key, path)
      }
    }
  }

  Object.entries(layout.modulators ?? {}).forEach(([id, cell]) => {
    needModulator(`layout.modulators.${id}`, id)
    place(`layout.modulators.${id}`, cell)
  })
  Object.entries(layout.voices ?? {}).forEach(([id, cell]) => {
    needVoice(`layout.voices.${id}`, id)
    place(`layout.voices.${id}`, cell)
  })
  Object.entries(layout.buses ?? {}).forEach(([id, cell]) => {
    if (!buses.has(id)) error(`layout.buses.${id}`, `нет шины «${id}».${suggest(id, buses)}`)
    place(`layout.buses.${id}`, cell)
  })
  const SYSTEM = ['conductor', 'master', ...sends]
  Object.entries(layout.system ?? {}).forEach(([id, cell]) => {
    if (!SYSTEM.includes(id)) error(`layout.system.${id}`, `неизвестная системная плитка «${id}».${suggest(id, SYSTEM)}${list(SYSTEM)}`)
    place(`layout.system.${id}`, cell)
  })
  ;(layout.sequencers ?? []).forEach((id, i) => {
    needVoice(`layout.sequencers[${i}]`, id)
    if (voices.has(id) && !layout.voices?.[id]) error(`layout.sequencers[${i}]`, `у голоса «${id}» нет плитки на стене — секвенсору некуда раскрыться`)
  })
  if (layout.channels) {
    const row = layout.channels.row
    if (row >= layout.rows) error('layout.channels.row', `ряд ${row} вне сетки (${layout.rows} рядов)`)
    for (let c = 0; c < layout.cols; c++) {
      const other = occupied.get(`${c}:${row}`)
      if (other) {
        error('layout.channels.row', `ряд каналов ${row} занят плиткой «${other}»`)
        break
      }
    }
  }
  if (layout.rowLabels && layout.rowLabels.length > layout.rows) warn('layout.rowLabels', `подписей ${layout.rowLabels.length}, а рядов ${layout.rows}`)

  modulators.forEach((_, id) => {
    if (!layout.modulators?.[id]) warn(`layout.modulators`, `у модулятора «${id}» нет плитки на стене`)
  })
  voices.forEach((_, id) => {
    if (!layout.voices?.[id]) warn(`layout.voices`, `у голоса «${id}» нет плитки на стене`)
  })

  // --- Подписи интерфейса: ключи — как в src/ui/labels.ts, значения — строки
  const known = labelPaths()
  const walk = (node: unknown, prefix: string) => {
    Object.entries((node ?? {}) as Record<string, unknown>).forEach(([key, value]) => {
      const path = `${prefix}${key}`
      if (typeof value === 'string') {
        if (!known.includes(path)) error(`ui.labels.${path}`, `нет такой подписи.${suggest(path, known)}`)
      } else if (value && typeof value === 'object') {
        if (!known.some((k) => k.startsWith(`${path}.`))) error(`ui.labels.${path}`, `нет такой группы подписей.${suggest(path, known.map((k) => k.split('.')[0]!))}`)
        else walk(value, `${path}.`)
      } else {
        error(`ui.labels.${path}`, 'подпись должна быть строкой')
      }
    })
  }
  walk((patch as { ui?: { labels?: unknown } }).ui?.labels, '')

  return { errors, warnings }
}
