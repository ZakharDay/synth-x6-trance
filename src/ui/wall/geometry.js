// Геометрия стены: плитки на сетке, джеки (входы сверху, выходы снизу)
// и кабели между ними. Всё в «дизайнерских» пикселях патча; на экран стена
// масштабируется целиком, поэтому координаты не зависят от размера окна.

function tileRect([col, row, w, h], { cell: [cw, ch], gap, rowGap = gap }) {
  return {
    x: col * (cw + gap),
    y: row * (ch + rowGap),
    w: w * cw + (w - 1) * gap,
    h: h * ch + (h - 1) * rowGap
  }
}

// Кабель выходит из нижнего края вниз и входит в верхний край сверху,
// с лёгким провисанием, как настоящий провод
function cablePath(a, b) {
  const dy = b.y - a.y
  const distance = Math.hypot(b.x - a.x, dy)
  const reach = Math.max(30, Math.abs(dy) * 0.4, distance * 0.18)
  const sag = Math.min(40, 8 + distance * 0.06)

  return (
    `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} ` +
    `C ${a.x.toFixed(1)} ${(a.y + reach + sag).toFixed(1)}, ` +
    `${b.x.toFixed(1)} ${(b.y - reach + sag).toFixed(1)}, ` +
    `${b.x.toFixed(1)} ${b.y.toFixed(1)}`
  )
}

// Точки вдоль края плитки между долями from и to её ширины
function spread(rect, count, from, to) {
  if (count === 1) return [rect.x + rect.w * ((from + to) / 2)]
  return Array.from({ length: count }, (_, i) => rect.x + rect.w * (from + ((to - from) * i) / (count - 1)))
}

function buildGeometry(engine) {
  const { patch } = engine
  const layout = patch.layout
  const modIds = new Set(patch.modulators.map((m) => m.id))
  const busIds = Object.keys(patch.mix?.buses ?? {})

  const tiles = {}

  function addTile(key, kind, id, cell, spec) {
    tiles[key] = { key, kind, id, spec, rect: tileRect(cell, layout), inputs: [], outputs: [] }
  }

  Object.entries(layout.modulators ?? {}).forEach(([id, cell]) => {
    addTile(`mod:${id}`, 'mod', id, cell, patch.modulators.find((m) => m.id === id))
  })
  Object.entries(layout.voices ?? {}).forEach(([id, cell]) => {
    addTile(`voice:${id}`, 'voice', id, cell, patch.voices[id])
  })
  Object.entries(layout.sequencers ?? {}).forEach(([id, cell]) => {
    addTile(`seq:${id}`, 'seq', id, cell, patch.voices[id])
  })
  Object.entries(layout.system ?? {}).forEach(([id, cell]) => {
    addTile(`sys:${id}`, 'system', id, cell, null)
  })

  // Плитка, куда приходит связь 'модуль.параметр'
  function targetTile(path) {
    const [owner, param] = path.split('.')
    if (modIds.has(owner)) return `mod:${owner}`
    if (owner === 'send') return param.startsWith('reverb') ? 'sys:reverb' : 'sys:delay'
    return `voice:${owner}`
  }

  // Сначала собираем все входы и выходы, потом раскладываем их по краям
  const wires = []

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

  Object.entries(patch.voices).forEach(([id, spec]) => {
    const from = `voice:${id}`
    if (!tiles[from] || !tiles['sys:buses']) return
    const bus = spec.channel?.bus
    if (!bus) return
    wires.push({ id: `audio-${id}`, kind: 'audio', from, to: 'sys:buses', out: 'audio', in: bus, source: id, label: `${id} → ${bus}` })
  })

  if (tiles['sys:buses'] && tiles['sys:master']) {
    busIds.forEach((bus) => {
      wires.push({ id: `bus-${bus}`, kind: 'audio', from: 'sys:buses', to: 'sys:master', out: bus, in: bus, source: `bus:${bus}`, label: `${bus} → master` })
    })
  }

  ;['delay', 'reverb'].forEach((name) => {
    if (tiles[`sys:${name}`] && tiles['sys:master']) {
      wires.push({ id: `ret-${name}`, kind: 'audio', from: `sys:${name}`, to: 'sys:master', out: 'out', in: name, source: `bus:${name}`, label: `${name} → master` })
    }
  })

  // Порядок джеков на краю: cv-входы слева, триггер и аудио правее
  const kindOrder = { cv: 0, gate: 1, audio: 2 }

  wires.forEach((wire) => {
    const inputs = tiles[wire.to].inputs
    if (!inputs.some((jack) => jack.name === wire.in)) inputs.push({ name: wire.in, kind: wire.kind })

    const outputs = tiles[wire.from].outputs
    if (!outputs.some((jack) => jack.name === wire.out)) outputs.push({ name: wire.out, kind: wire.kind })
  })

  // Входы шин и master — в порядке шин, чтобы кабели не перекрещивались
  const busOrder = (name) => {
    const index = busIds.indexOf(name)
    return index < 0 ? busIds.length + ['delay', 'reverb'].indexOf(name) : index
  }

  Object.values(tiles).forEach((tile) => {
    const { rect } = tile
    const isMixer = tile.key === 'sys:buses' || tile.key === 'sys:master'

    tile.inputs.sort((a, b) => (isMixer ? busOrder(a.name) - busOrder(b.name) : kindOrder[a.kind] - kindOrder[b.kind]))
    tile.outputs.sort((a, b) => (isMixer ? busOrder(a.name) - busOrder(b.name) : kindOrder[a.kind] - kindOrder[b.kind]))

    spread(rect, tile.inputs.length, 0.16, 0.84).forEach((x, i) => {
      tile.inputs[i].point = { x, y: rect.y }
    })
    spread(rect, tile.outputs.length, isMixer ? 0.16 : 0.3, isMixer ? 0.84 : 0.7).forEach((x, i) => {
      tile.outputs[i].point = { x, y: rect.y + rect.h }
    })
  })

  const cables = wires.map((wire) => {
    const a = tiles[wire.from].outputs.find((jack) => jack.name === wire.out).point
    const b = tiles[wire.to].inputs.find((jack) => jack.name === wire.in).point
    return { ...wire, a, b, d: cablePath(a, b) }
  })

  // Связи для подсветки при наведении
  const related = {}
  Object.keys(tiles).forEach((key) => (related[key] = { cables: new Set(), tiles: new Set([key]) }))

  cables.forEach((cable) => {
    ;[cable.from, cable.to].forEach((key) => {
      related[key].cables.add(cable.id)
      related[key].tiles.add(cable.from)
      related[key].tiles.add(cable.to)
    })
  })

  const { cols, rows, cell: [cw, ch], gap } = layout
  const rowGap = layout.rowGap ?? gap

  // Подписи рядов — в отступе над каждым рядом
  const rowLabels = (layout.rowLabels ?? []).map((text, row) => ({ text, y: row * (ch + rowGap) }))

  return {
    tiles,
    cables,
    related,
    rowLabels,
    width: cols * cw + (cols - 1) * gap,
    height: rows * ch + (rows - 1) * rowGap
  }
}

export { buildGeometry, tileRect, cablePath }
