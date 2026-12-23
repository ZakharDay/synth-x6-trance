// Геометрия стены: плитки на сетке, джеки (входы сверху, выходы снизу)
// и кабели между ними. Всё в «дизайнерских» пикселях патча; на экран стена
// масштабируется целиком, поэтому координаты не зависят от размера окна.
//
// Секвенсор голоса раскрывается панелью на всю ширину стены над рядом
// своей плитки (open — список открытых голосов); этот ряд и ряды ниже
// сдвигаются. В панель сверху идут модуляторы, которые выбирают варианты
// и аккорды, из панели снизу — триггеры в плитку голоса.

import { normalizeConductor } from '../engine/conductor.ts'
import type { Engine } from '../engine/engine.ts'
import type { ModulatorSpec } from '../schema/modulators.ts'
import type { VoiceSpec } from '../schema/sound.ts'
import { t } from './labels.ts'
import { scoreOf } from './score.ts'

// Заголовок карты дирижёра, имена секций и поля — всё, кроме строк
const MAP_FRAME = 58

export type Point = { x: number; y: number }
export type Rect = Point & { w: number; h: number }
type Cell = [col: number, row: number, w: number, h: number]
type Grid = { cell: [number, number]; gap: number; rowGap?: number }

export type CableKind = 'cv' | 'gate' | 'audio' | 'send' | 'select' | 'pitch' | 'conductor'
export type Jack = { name: string; kind: CableKind; point: Point }

type TileBase = { key: string; id: string; rect: Rect; inputs: Jack[]; outputs: Jack[] }

// Плитка стены: что это и где стоит
export type ModulatorTile = TileBase & { kind: 'mod'; spec: ModulatorSpec }
export type VoiceKindTile = TileBase & { kind: 'voice' | 'channel' | 'seq'; spec: VoiceSpec }
export type PlainTile = TileBase & { kind: 'bus' | 'system' | 'map' }
export type WallTile = ModulatorTile | VoiceKindTile | PlainTile

// Кабель: от выхода плитки к входу другой. source — чей сигнал он показывает:
// id модулятора или голоса, 'voice:id', 'ch:id', 'bus:id' или 'cond:id'
type Wire = {
  id: string
  kind: CableKind
  from: string
  to: string
  out: string
  in: string
  source: string
  label: string
  // Величина посыла, дБ: слабый посыл светится тусклее
  gain?: number
  // Соседи в одном ряду соединены сбоку, короткой прямой
  side?: boolean
}
export type Cable = Wire & { d: string }

// Что подсветить вместе с плиткой
export type Related = { cables: Set<string>; tiles: Set<string> }

export type Geometry = {
  tiles: Record<string, WallTile>
  cables: Cable[]
  related: Record<string, Related>
  rowLabels: (Point & { text: string })[]
  sequencerVoices: string[]
  width: number
  height: number
}

// Шина тише этого уровня — глушитель: голос слышен только через возвраты,
// и кабель в неё показывал бы звук, которого нет
const SILENT_BUS = -60

// Посылы почти не провисают: их много, и они остаются в зазоре между рядами,
// не ложась на плитки возвратов и выхода
const SEND_SLACK = 0.25

function tileRect([col, row, w, h]: Cell, { cell: [cw, ch], gap, rowGap = gap }: Grid): Rect {
  return {
    x: col * (cw + gap),
    y: row * (ch + rowGap),
    w: w * cw + (w - 1) * gap,
    h: h * ch + (h - 1) * rowGap
  }
}

// Кабель выходит из нижнего края вниз и входит в верхний край сверху,
// с лёгким провисанием, как настоящий провод
// slack — доля обычного провисания
function cablePath(a: Point, b: Point, slack = 1): string {
  const dy = b.y - a.y
  const distance = Math.hypot(b.x - a.x, dy)
  const reach = Math.max(30, Math.abs(dy) * 0.4, distance * 0.18 * slack)
  const sag = Math.min(40, 8 + distance * 0.06) * slack

  return (
    `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} ` +
    `C ${a.x.toFixed(1)} ${(a.y + reach + sag).toFixed(1)}, ` +
    `${b.x.toFixed(1)} ${(b.y - reach + sag).toFixed(1)}, ` +
    `${b.x.toFixed(1)} ${b.y.toFixed(1)}`
  )
}

// Точки вдоль края плитки между долями from и to её ширины
function spread(rect: Rect, count: number, from: number, to: number): number[] {
  if (count === 1) return [rect.x + rect.w * ((from + to) / 2)]
  return Array.from({ length: count }, (_, i) => rect.x + rect.w * (from + ((to - from) * i) / (count - 1)))
}

function buildGeometry(engine: Engine, open: string[] = []): Geometry {
  const { patch } = engine
  const layout = patch.layout
  const { cell: [cw, ch], gap } = layout
  const rowGap = layout.rowGap ?? gap
  const panelHeight = layout.sequencerHeight ?? ch
  const width = layout.cols * cw + (layout.cols - 1) * gap
  const modIds = new Set(patch.modulators.map((m) => m.id))
  const busIds = Object.keys(patch.mix?.buses ?? {})
  const audible = (bus: string) => (patch.mix?.buses?.[bus]?.volume ?? 0) > SILENT_BUS
  // Возвраты эффектов (mix.returns) — их плитки в layout.system по имени
  const returnIds = Object.keys(patch.mix?.returns ?? {})

  const tiles: Record<string, WallTile> = {}
  // Есть ли у голоса паттерн, который правит секвенсор
  const hasSequence = (id: string) => engine.sequencer.sequences.some((s) => s.voice === id)

  // Неполный ряд центрируется по ширине сетки: сдвиг в колонках для
  // каждого ряда; высокая плитка считается в ряду, где она начинается
  const rowShift: Record<number, number> = {}
  const extents: Record<number, { from: number; to: number }> = {}
  ;(['modulators', 'voices', 'buses', 'system'] as const).forEach((group) => {
    Object.values(layout[group] ?? {}).forEach(([col, row, w]) => {
      const extent = (extents[row] ??= { from: Infinity, to: -Infinity })
      extent.from = Math.min(extent.from, col)
      extent.to = Math.max(extent.to, col + w)
    })
  })
  Object.entries(extents).forEach(([row, { from, to }]) => {
    rowShift[Number(row)] = (layout.cols - (to - from)) / 2 - from
  })

  // Открытые секвенсоры по рядам их плиток, слева направо; карта дирижёра —
  // над рядом дирижёра, по высоте своих строк
  const panelsByRow: Record<number, string[]> = {}
  ;(layout.sequencers ?? [])
    .filter((id) => open.includes(id) && layout.voices?.[id])
    .sort((a, b) => layout.voices![a]![0] - layout.voices![b]![0])
    .forEach((id) => (panelsByRow[layout.voices![id]![1]] ??= []).push(id))
  if (open.includes('conductor') && layout.system?.conductor) {
    ;(panelsByRow[layout.system.conductor[1]] ??= []).push('conductor')
  }
  // Карта дирижёра высотой по своим строкам, conductorMapHeight — не меньше
  const mapHeight = () => Math.max(layout.conductorMapHeight ?? 0, scoreOf(engine).height + MAP_FRAME)
  const heightOf = (id: string) => (id === 'conductor' ? mapHeight() : panelHeight)

  // Сдвиг вниз: panelTop — где начинаются панели ряда (сумма панелей выше),
  // rowOffset — сдвиг плиток ряда (панели выше и панели самого ряда)
  const panelTop: number[] = []
  const rowOffset: number[] = []
  let offset = 0
  for (let row = 0; row < layout.rows; row++) {
    panelTop[row] = offset
    offset += (panelsByRow[row] ?? []).reduce((sum, id) => sum + heightOf(id) + rowGap, 0)
    rowOffset[row] = offset
  }
  const extraHeight = offset

  function base(key: string, id: string, rect: Rect): TileBase {
    return { key, id, rect, inputs: [], outputs: [] }
  }

  function rectOf([col, row, w, h]: Cell): Rect {
    const rect = tileRect([col + (rowShift[row] ?? 0), row, w, h], layout)
    return { ...rect, y: rect.y + (rowOffset[row] ?? 0) }
  }

  Object.entries(layout.modulators ?? {}).forEach(([id, cell]) => {
    const spec = patch.modulators.find((m) => m.id === id)
    if (spec) tiles[`mod:${id}`] = { ...base(`mod:${id}`, id, rectOf(cell)), kind: 'mod', spec }
  })
  Object.entries(layout.voices ?? {}).forEach(([id, cell]) => {
    const spec = patch.voices[id]
    if (spec) tiles[`voice:${id}`] = { ...base(`voice:${id}`, id, rectOf(cell)), kind: 'voice', spec }
  })
  // Панели секвенсоров: над рядом плитки, на всю ширину стены
  Object.entries(panelsByRow).forEach(([key, ids]) => {
    const row = Number(key)
    let top = row * (ch + rowGap) + panelTop[row]!
    ids.forEach((id) => {
      const height = heightOf(id)
      const panel = base(`seq:${id}`, id, { x: 0, y: top, w: width, h: height })
      // Карта дирижёра — своя панель без кабелей секвенсора
      tiles[panel.key] = id === 'conductor' ? { ...panel, kind: 'map' } : { ...panel, kind: 'seq', spec: patch.voices[id]! }
      top += height + rowGap
    })
  })
  Object.entries(layout.buses ?? {}).forEach(([id, cell]) => {
    tiles[`bus:${id}`] = { ...base(`bus:${id}`, id, rectOf(cell)), kind: 'bus' }
  })
  Object.entries(layout.system ?? {}).forEach(([id, cell]) => {
    tiles[`sys:${id}`] = { ...base(`sys:${id}`, id, rectOf(cell)), kind: 'system' }
  })

  // Ряд каналов: узкие полосы на всю ширину, голоса сгруппированы по шинам
  if (layout.channels) {
    const row = layout.channels.row
    const order = busIds.flatMap((bus) =>
      Object.entries(patch.voices)
        .filter(([, spec]) => spec.channel?.bus === bus)
        .map(([id]) => id)
    )
    const stripWidth = (width - (order.length - 1) * gap) / order.length
    const y = row * (ch + rowGap) + (rowOffset[row] ?? 0)

    order.forEach((id, i) => {
      const rect = { x: i * (stripWidth + gap), y, w: stripWidth, h: ch }
      tiles[`ch:${id}`] = { ...base(`ch:${id}`, id, rect), kind: 'channel', spec: patch.voices[id]! }
    })
  }

  // Плитка, куда приходит связь 'модуль.параметр'
  function targetTile(path: string): string {
    const owner = path.split('.')[0]!
    if (modIds.has(owner)) return `mod:${owner}`
    if (returnIds.includes(owner)) return `sys:${owner}`
    return `voice:${owner}`
  }

  // Сначала собираем все входы и выходы, потом раскладываем их по краям
  const wires: Wire[] = []

  patch.routes.forEach((route, i) => {
    const from = `mod:${route.from}`
    const to = targetTile(route.to)
    if (!tiles[from] || !tiles[to]) return
    wires.push({ id: `cv-${i}`, kind: 'cv', from, to, out: 'cv', in: route.to, source: route.from, label: route.to })
  })

  engine.triggerSpecs.forEach((trigger, i) => {
    const from = `mod:${trigger.from}`
    const to = `voice:${trigger.to}`
    if (!tiles[from] || !tiles[to]) return
    wires.push({ id: `gate-${i}`, kind: 'gate', from, to, out: 'gate', in: 'trig', source: trigger.from, label: `${trigger.from} → ${trigger.to}` })
  })

  // Аудио: голос → канал → шина → выход; заглушённая шина — без кабелей
  Object.entries(patch.voices).forEach(([id, spec]) => {
    const voice = `voice:${id}`
    const channel = `ch:${id}`
    const bus = spec.channel?.bus
    if (!tiles[voice] || !bus) return

    if (tiles[channel]) {
      wires.push({ id: `audio-${id}`, kind: 'audio', from: voice, to: channel, out: 'audio', in: 'in', source: id, label: t('cables.toChannel', { id }) })
      if (tiles[`bus:${bus}`] && audible(bus)) {
        wires.push({ id: `ch-${id}`, kind: 'audio', from: channel, to: `bus:${bus}`, out: 'out', in: id, source: `ch:${id}`, label: t('cables.channelToBus', { id, bus }) })
      }
    } else if (tiles[`bus:${bus}`] && audible(bus)) {
      wires.push({ id: `audio-${id}`, kind: 'audio', from: voice, to: `bus:${bus}`, out: 'audio', in: id, source: id, label: `${id} → ${bus}` })
    }

    // Посылы: канал → возвраты эффектов, все из одного джека
    Object.entries(spec.channel?.sends ?? {}).forEach(([name, gain]) => {
      if (!tiles[`sys:${name}`]) return
      const from = tiles[channel] ? channel : voice
      wires.push({ id: `send-${id}-${name}`, kind: 'send', from, to: `sys:${name}`, out: 'send', in: 'send', source: `ch:${id}`, gain, label: t('cables.send', { id, name, volume: gain }) })
    })
  })

  if (tiles['sys:master']) {
    busIds.forEach((bus) => {
      if (!tiles[`bus:${bus}`] || !audible(bus)) return
      wires.push({ id: `bus-${bus}`, kind: 'audio', from: `bus:${bus}`, to: 'sys:master', out: 'out', in: bus, source: `bus:${bus}`, label: `${bus} → master` })
    })
  }

  returnIds.forEach((name) => {
    if (tiles[`sys:${name}`] && tiles['sys:master']) {
      wires.push({ id: `ret-${name}`, kind: 'audio', from: `sys:${name}`, to: 'sys:master', out: 'out', in: name, source: `bus:${name}`, label: `${name} → master` })
    }
  })

  // Дирижёр: вход — модулятор энергии; выходы — голоса, которыми он
  // управляет сам: пороги энергии, нарастания (шум, дробь), сбивки, глушение.
  // Выходы идут по нижнему краю в порядке целей слева направо
  if (tiles['sys:conductor']) {
    const spec = normalizeConductor(patch.conductor, patch.voices)
    const energy = spec.energy?.source
    if (energy && tiles[`mod:${energy}`]) {
      // Стоят рядом в одном ряду — соединены сбоку короткой перемычкой
      const side = tiles[`mod:${energy}`]!.rect.y === tiles['sys:conductor'].rect.y
      wires.push({ id: 'cond-in', kind: 'cv', from: `mod:${energy}`, to: 'sys:conductor', out: 'side', in: 'side', source: energy, label: t('cables.energyIn', { source: energy }), side })
    }

    const reasons: Record<string, Set<string>> = {}
    const add = (layer: string, why: string) => (reasons[layer.split('.')[0]!] ??= new Set()).add(why)
    Object.entries(spec.energy?.gates ?? {}).forEach(([layer, rule]) => {
      add(layer, 'above' in rule ? t('cables.gateAbove', { value: rule.above }) : t('cables.gateBelow', { value: rule.below }))
    })
    ;(spec.builds ?? []).forEach((build) => {
      if (build.riser?.voice) add(build.riser.voice, t('cables.riser'))
      if (build.roll?.voice) add(build.roll.voice, t('cables.roll'))
      ;(build.mute?.layers ?? []).forEach((layer) => add(layer, t('cables.buildMute')))
    })
    if (spec.fills) {
      add(spec.fills.voice, t('cables.fill'))
      ;(spec.fills.mute ?? []).forEach((layer) => add(layer, t('cables.fillMute')))
    }

    Object.entries(reasons)
      .filter(([id]) => tiles[`voice:${id}`])
      .sort(([a], [b]) => tiles[`voice:${a}`]!.rect.x - tiles[`voice:${b}`]!.rect.x)
      .forEach(([id, why]) => {
        // У раскрытой панели правила (малый) кабель идёт в панель
        const to = tiles[`seq:${id}`] && !hasSequence(id) ? `seq:${id}` : `voice:${id}`
        wires.push({
          id: `cond-${id}`,
          kind: 'conductor',
          from: 'sys:conductor',
          to,
          out: `cond:${id}`,
          in: 'conductor',
          source: `cond:${id}`,
          label: t('cables.conductorTo', { id, why: [...why].join(', ') })
        })
      })
  }

  // Высота нот: триггер берёт ноту у другого модулятора (Turing → Дерево).
  // Пунктир своего цвета; если нота с того же модулятора, что и триггер, —
  // её показывает сам кабель триггера
  engine.triggerSpecs.forEach((trigger, i) => {
    const source = trigger.note?.source
    if (!source || source === trigger.from) return
    if (!tiles[`mod:${source}`] || !tiles[`voice:${trigger.to}`]) return
    wires.push({
      id: `pitch-${i}`,
      kind: 'pitch',
      from: `mod:${source}`,
      to: `voice:${trigger.to}`,
      out: 'pitch',
      in: 'pitch',
      source: trigger.to,
      label: t('cables.pitch', { source, voice: trigger.to })
    })
  })

  // Источники S&H: из какого модулятора он берёт значение (spec.sources)
  patch.modulators.forEach((spec) => {
    ;(spec.sources ?? []).forEach((sourceId) => {
      if (!tiles[`mod:${sourceId}`] || !tiles[`mod:${spec.id}`]) return
      wires.push({
        id: `src-${sourceId}-${spec.id}`,
        kind: 'cv',
        from: `mod:${sourceId}`,
        to: `mod:${spec.id}`,
        out: 'cv',
        in: `src:${sourceId}`,
        source: sourceId,
        label: t('cables.source', { source: sourceId, target: spec.id })
      })
    })
  })

  // Выбор: модулятор выбирает вариант паттерна или прогрессию для голоса
  // (select в грувах). Пунктир, чтобы отличался от модуляции параметров.
  // Для раскрытого секвенсора эти кабели идут в его панель (ниже)
  const selectPairs = new Set<string>()
  engine.sequencer.sequences.forEach((sequence) => {
    if (open.includes(sequence.voice)) return
    ;(sequence.inputs ?? []).forEach((modId) => selectPairs.add(`${modId}|${sequence.voice}`))
  })
  selectPairs.forEach((pair) => {
    const [modId, voiceId] = pair.split('|') as [string, string]
    if (!tiles[`mod:${modId}`] || !tiles[`voice:${voiceId}`]) return
    wires.push({
      id: `sel-${modId}-${voiceId}`,
      kind: 'select',
      from: `mod:${modId}`,
      to: `voice:${voiceId}`,
      out: 'select',
      in: 'select',
      source: modId,
      label: t('cables.select', { source: modId, voice: voiceId })
    })
  })

  // Секвенсор: модуляторы-выборщики → панель, панель → плитка голоса
  Object.values(tiles)
    .filter((tile) => tile.kind === 'seq')
    .forEach(({ key, id }) => {
      const sequences = engine.sequencer.sequences.filter((s) => s.voice === id)
      const inputs = new Set(sequences.flatMap((s) => s.inputs ?? []))
      // Голос без паттерна (малый): его правило — дирижёра, кабель от
      // дирижёра в панель проложен выше
      inputs.forEach((modId) => {
        if (!tiles[`mod:${modId}`]) return
        wires.push({ id: `seq-in-${id}-${modId}`, kind: 'select', from: `mod:${modId}`, to: key, out: 'select', in: modId, source: modId, label: t('cables.toSequencer', { source: modId, voice: id }) })
      })
      wires.push({ id: `seq-out-${id}`, kind: 'gate', from: key, to: `voice:${id}`, out: 'gate', in: 'seq', source: `voice:${id}`, label: t('cables.fromSequencer', { voice: id }) })
    })

  // Порядок джеков на краю: cv-входы слева, триггер и аудио правее
  const kindOrder: Record<CableKind, number> = { conductor: -1, cv: 0, select: 1, pitch: 2, gate: 3, audio: 4, send: 5 }

  // Точку джек получит ниже, когда известны все джеки его края
  const addJack = (jacks: Jack[], name: string, kind: CableKind) => {
    if (!jacks.some((jack) => jack.name === name)) jacks.push({ name, kind, point: { x: 0, y: 0 } })
  }

  wires.forEach((wire) => {
    if (wire.side) return
    addJack(tiles[wire.to]!.inputs, wire.in, wire.kind)
    addJack(tiles[wire.from]!.outputs, wire.out, wire.kind)
  })

  // Входы шин и master — в порядке шин, чтобы кабели не перекрещивались
  const busOrder = (name: string) => {
    const index = busIds.indexOf(name)
    return index < 0 ? busIds.length + returnIds.indexOf(name) : index
  }

  Object.values(tiles).forEach((tile) => {
    const { rect } = tile
    const isMixer = tile.key === 'sys:master'

    tile.inputs.sort((a, b) => (isMixer ? busOrder(a.name) - busOrder(b.name) : kindOrder[a.kind] - kindOrder[b.kind]))
    tile.outputs.sort((a, b) => (isMixer ? busOrder(a.name) - busOrder(b.name) : kindOrder[a.kind] - kindOrder[b.kind]))

    spread(rect, tile.inputs.length, 0.16, 0.84).forEach((x, i) => {
      tile.inputs[i]!.point = { x, y: rect.y }
    })
    // У широкого дирижёра выходы по всей ширине
    const wide = tile.key === 'sys:conductor'
    spread(rect, tile.outputs.length, isMixer ? 0.16 : wide ? 0.04 : 0.3, isMixer ? 0.84 : wide ? 0.96 : 0.7).forEach((x, i) => {
      tile.outputs[i]!.point = { x, y: rect.y + rect.h }
    })
  })

  // Боковые перемычки: выход справа посередине, вход слева посередине
  wires
    .filter((wire) => wire.side)
    .forEach((wire) => {
      const from = tiles[wire.from]!.rect
      const to = tiles[wire.to]!.rect
      const y = from.y + from.h / 2
      tiles[wire.from]!.outputs.push({ name: wire.out, kind: wire.kind, point: { x: from.x + from.w, y } })
      tiles[wire.to]!.inputs.push({ name: wire.in, kind: wire.kind, point: { x: to.x, y } })
    })

  const cables = wires.map((wire): Cable => {
    const a = tiles[wire.from]!.outputs.find((jack) => jack.name === wire.out)!.point
    const b = tiles[wire.to]!.inputs.find((jack) => jack.name === wire.in)!.point
    // Короткая перемычка — прямая, без провисания
    const d = wire.side ? `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} L ${b.x.toFixed(1)} ${b.y.toFixed(1)}` : cablePath(a, b, wire.kind === 'send' ? SEND_SLACK : 1)
    return { ...wire, d }
  })

  // Связи для подсветки при наведении
  const related: Record<string, Related> = {}
  Object.keys(tiles).forEach((key) => (related[key] = { cables: new Set(), tiles: new Set([key]) }))

  cables.forEach((cable) => {
    ;[cable.from, cable.to].forEach((key) => {
      related[key]!.cables.add(cable.id)
      related[key]!.tiles.add(cable.from)
      related[key]!.tiles.add(cable.to)
    })
  })

  // Подписи рядов — в отступе над рядом, над первой плиткой ряда
  // (ряд может быть сдвинут к центру и вниз раскрытыми секвенсорами)
  const rowLabels = (layout.rowLabels ?? []).map((text, row) => ({
    text,
    x: extents[row] ? (extents[row].from + rowShift[row]!) * (cw + gap) : 0,
    y: row * (ch + rowGap) + (rowOffset[row] ?? 0)
  }))

  return {
    tiles,
    cables,
    related,
    rowLabels,
    sequencerVoices: layout.sequencers ?? [],
    width,
    height: layout.rows * ch + (layout.rows - 1) * rowGap + extraHeight
  }
}

export { buildGeometry }
