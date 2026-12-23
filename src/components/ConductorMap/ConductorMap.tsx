import { Component, createRef, type PointerEvent } from 'react'

import { TICKS_PER_BAR, type TapeNote } from '../../engine/tape.ts'
import { t } from '../../ui/labels.ts'
import { setText, type Moment } from '../../ui/moment.ts'
import { layerKey, markKey, pitchesOf, PLAN_RATE, planOf, scoreOf, valueText, type CurveRow, type LayerRow, type Mark, type ScoreRow } from '../../ui/score.ts'
import PanelHead from '../PanelHead/PanelHead.tsx'
import Tile, { type TileShell } from '../Tile/Tile.tsx'

// Карта дирижёра — портрет всего цикла, только просмотр. Строка на каждый слой
// и на каждый параметр, который движется сам.
//
// Два холста. Нижний — план: всё, что известно заранее (ноты патча, дробь
// дирижёра, кривые от модуляторов без случайности), приглушённо. Верхний —
// след: курсор проходит и рисует по ленте прибора (engine/tape.ts), что
// сыграло на самом деле. Случайное и касания зрителя есть только на нём:
// справа от курсора ещё ничего не случилось. Перед курсором след прошлого
// круга стирается, как на кардиомониторе.

const PLAN_ALPHA = 0.45
const PAST_ALPHA = 0.22
// Просвет перед курсором, такты
const GAP = 1.5
// Больше стольких тиков за кадр — это переход, а не ход музыки
const JUMP = TICKS_PER_BAR
const MAX_RATIO = 3

type Colors = Record<'audio' | 'structure' | 'gate' | 'cv' | 'line' | 'label' | 'bright', string>
// Нота, которая ещё звучит: рисуется вслед за курсором
type Active = { row: LayerRow; mark: Mark; end: number; color: string }

type Props = { shell: TileShell; onClose(): void }

export default class ConductorMap extends Component<Props> {
  engine = this.props.shell.engine
  score = scoreOf(this.engine)
  ticks = this.engine.tape.length
  layerRows = new Map(this.score.rows.filter((row) => row.kind === 'layer').map((row) => [row.key, row]))
  curveRows = this.score.rows.filter((row) => row.kind === 'curve')

  lanes = createRef<HTMLDivElement>()
  planCanvas = createRef<HTMLCanvasElement>()
  trailCanvas = createRef<HTMLCanvasElement>()
  cursor = createRef<HTMLDivElement>()
  readout = createRef<HTMLSpanElement>()
  values = new Map<string, HTMLElement>()

  colors!: Colors
  width = 0
  plan: Record<string, Float32Array> = {}
  cycle = -1
  // Последний нарисованный тик от начала игры
  last: number | null = null
  active: Active[] = []

  componentDidMount() {
    const style = getComputedStyle(this.lanes.current!)
    const color = (name: string) => style.getPropertyValue(`--${name}`).trim()
    this.colors = {
      audio: color('audio'),
      structure: color('structure'),
      gate: color('gate'),
      cv: color('cv'),
      line: color('tile-line'),
      label: color('label'),
      bright: color('text-bright')
    }
    this.fit()
    window.addEventListener('resize', this.fit)
  }

  componentWillUnmount() {
    window.removeEventListener('resize', this.fit)
  }

  // Холсты — в точках экрана: стена масштабируется, а линии остаются чёткими
  fit = () => {
    const lanes = this.lanes.current!
    this.width = lanes.clientWidth
    const scale = lanes.getBoundingClientRect().width / this.width || 1
    const ratio = Math.min(MAX_RATIO, scale * window.devicePixelRatio)

    ;[this.planCanvas.current!, this.trailCanvas.current!].forEach((canvas) => {
      canvas.width = Math.round(this.width * ratio)
      canvas.height = Math.round(this.score.height * ratio)
      canvas.getContext('2d')!.scale(canvas.width / this.width, ratio)
    })
    this.showCycle(Math.max(0, this.cycle))
    this.last = null
  }

  // У каждого круга свой план кривых
  showCycle(cycle: number) {
    if (cycle !== this.cycle) this.plan = planOf(this.engine, cycle)
    this.cycle = cycle
    this.drawPlan()
  }

  x(tick: number): number {
    return (tick / this.ticks) * this.width
  }

  barX(bar: number): number {
    return this.x(bar * TICKS_PER_BAR)
  }

  // Высота значения 0…1 внутри строки
  yOf(row: ScoreRow, value: number): number {
    const [low, high] = row.kind === 'curve' ? row.span : [0, 1]
    const place = high > low ? (value - low) / (high - low) : 0.5
    return row.top + row.height - 3 - Math.max(0, Math.min(1, place)) * (row.height - 6)
  }

  lengthOf({ event }: Mark): number {
    return ((event.duration ?? 0) / this.engine.clock.barsToSeconds(1)) * TICKS_PER_BAR * 0.9
  }

  // Нота от тика from до to: высотой в строке, у ударных — столбик по силе
  drawNote(context: CanvasRenderingContext2D, row: LayerRow, { event }: Mark, from: number, to: number) {
    const x = this.x(from)
    const width = Math.max(0.9, this.x(to) - x)
    const { range } = row
    if (!range) {
      const height = (row.height - 6) * Math.max(0.3, event.velocity ?? 0.8)
      context.fillRect(x, row.top + row.height - 3 - height, width, height)
      return
    }
    // Сверху — место для подписи громкости секции
    const step = (row.height - 14) / (range[1] - range[0] + 1)
    const height = Math.max(1.8, Math.min(4, step))
    pitchesOf(event).forEach((pitch) => {
      const place = (Math.max(range[0], Math.min(range[1], pitch)) - range[0] + 0.5) * step
      context.fillRect(x, row.top + row.height - 4 - place - height / 2, width, height)
    })
  }

  // План

  drawPlan() {
    const context = this.planCanvas.current!.getContext('2d')!
    context.clearRect(0, 0, this.width, this.score.height)
    this.score.rows.forEach((row) => {
      if (row.kind === 'layer') this.drawLayer(context, row)
      else if (row.kind === 'curve') this.drawCurvePlan(context, row)
      else this.drawEnergy(context, row)
    })
    context.globalAlpha = 1
  }

  drawLayer(context: CanvasRenderingContext2D, row: LayerRow) {
    const { top, height, map, marks } = row
    const { audio, structure, gate, label } = this.colors
    const y = top + 1
    const h = height - 2
    // Голос звучит без нот (океан, ветер): подложка и есть его звук
    const continuous = this.engine.voices.find(({ id }) => id === map.voice)?.continuous

    map.runs.forEach(({ from, to, state, level }) => {
      const x = this.barX(from)
      const width = this.barX(to) - x
      context.fillStyle = audio
      if (state === 'on') {
        context.globalAlpha = continuous ? 0.4 : 0.09
        context.fillRect(x, y, width, h)
      } else {
        // Закрыт порогом: редкие штрихи
        context.globalAlpha = 0.2
        for (let dash = x + 1; dash < x + width; dash += 4) context.fillRect(dash, y, 0.7, h)
      }
      if (level) {
        context.globalAlpha = 1
        context.fillStyle = label
        context.font = '6.5px ui-monospace, Menlo, monospace'
        context.fillText(t('map.levelShort', { level: level > 0 ? `+${level}` : `−${-level}` }), x + 3, y + 6.5)
      }
    })

    map.events.forEach(({ from, to, kind }) => {
      context.fillStyle = structure
      context.globalAlpha = 0.16
      const x = this.barX(from)
      const width = Math.max(1, this.barX(to) - x)
      if (kind !== 'riser') return context.fillRect(x, y, width, h)
      // Шумовой подъём — клин
      context.globalAlpha = 0.45
      context.beginPath()
      context.moveTo(x, y + h)
      context.lineTo(x + width, y)
      context.lineTo(x + width, y + h)
      context.fill()
    })

    // Глушение — дыра в подложке с тонкой чертой
    map.mutes.forEach(({ from, to }) => {
      const x = this.barX(from)
      const width = Math.max(1.5, this.barX(to) - x)
      context.clearRect(x, top, width, height)
      context.globalAlpha = 0.9
      context.fillStyle = gate
      context.fillRect(x, top + height / 2 - 0.5, width, 1)
    })

    context.globalAlpha = PLAN_ALPHA
    marks.forEach((mark) => {
      context.fillStyle = this.colorOf(mark.source === 'conductor')
      this.drawNote(context, row, mark, mark.tick, mark.tick + this.lengthOf(mark))
    })
  }

  colorOf(byConductor: boolean): string {
    return byConductor ? this.colors.structure : this.colors.audio
  }

  drawCurvePlan(context: CanvasRenderingContext2D, row: CurveRow) {
    const curve = this.plan[row.key]!
    const { top, height, fast, planned } = row
    const bottom = top + height - 2
    const at = (i: number) => this.barX(i / PLAN_RATE)

    context.fillStyle = this.colors.cv
    context.strokeStyle = this.colors.cv

    if (fast) {
      // Слишком быстро для линии: полоса, плотнее там, где ход чаще
      for (let from = 0; from < curve.length; from += PLAN_RATE) {
        let travel = 0
        for (let i = from + 1; i < from + PLAN_RATE; i++) travel += Math.abs(curve[i]! - curve[i - 1]!)
        context.globalAlpha = Math.min(0.4, 0.04 + travel * 0.009)
        context.fillRect(at(from), top + 2, at(PLAN_RATE), height - 4)
      }
      return
    }

    context.beginPath()
    curve.forEach((value, i) => context.lineTo(at(i), this.yOf(row, value)))
    // Плана нет — только авторское значение, пунктиром
    context.setLineDash(planned ? [] : [2, 3])
    context.lineWidth = 1
    context.globalAlpha = planned ? 0.5 : 0.3
    context.stroke()
    context.setLineDash([])
    if (!planned) return

    context.lineTo(this.width, bottom)
    context.lineTo(0, bottom)
    context.globalAlpha = 0.08
    context.fill()
  }

  drawEnergy(context: CanvasRenderingContext2D, row: ScoreRow) {
    const { energyAt, thresholds } = this.score
    if (!energyAt) return
    context.lineWidth = 1
    context.strokeStyle = this.colors.structure
    context.globalAlpha = 0.5
    context.setLineDash([2, 2])
    thresholds.forEach(({ value }) => {
      context.beginPath()
      context.moveTo(0, this.yOf(row, value))
      context.lineTo(this.width, this.yOf(row, value))
      context.stroke()
    })
    context.setLineDash([])
    context.strokeStyle = this.colors.cv
    context.globalAlpha = 1
    context.beginPath()
    const bars = this.engine.structure.cycleBars
    for (let i = 0; i <= 256; i++) context.lineTo((i / 256) * this.width, this.yOf(row, energyAt((i / 256) * bars)))
    context.stroke()
  }

  // След

  draw({ frame }: Moment) {
    if (!frame) return
    const now = Math.round(frame.bars * TICKS_PER_BAR)
    if (now === this.last) return

    const cycle = Math.floor(now / this.ticks)
    const last = this.last
    if (cycle !== this.cycle) this.showCycle(cycle)
    if (last === null || now < last || now - last > JUMP || Math.floor(last / this.ticks) !== cycle) this.redraw(now)
    else this.advance(last, now)
    this.last = now

    const place = now % this.ticks
    this.cursor.current!.style.left = `${this.x(place)}px`
    this.curveRows.forEach(({ key }) => setText(this.values.get(key) ?? null, valueText(this.engine, key, frame.targets[key]?.norm ?? 0)))
  }

  // Весь след заново: после перехода, смены круга и открытия карты
  redraw(now: number) {
    const context = this.trailCanvas.current!.getContext('2d')!
    const start = now - (now % this.ticks)
    const here = now - start
    const ahead = here + GAP * TICKS_PER_BAR
    const { stamps, notes } = this.engine.tape

    context.clearRect(0, 0, this.width, this.score.height)
    this.active = []

    // Впереди — прошлый круг, и только то, чего нет в плане
    context.globalAlpha = PAST_ALPHA
    this.curveRows.filter(({ live }) => live).forEach((row) => this.drawTrail(context, row, ahead, this.ticks, (place) => stamps[place]! >= 0))
    for (let place = Math.ceil(ahead); place < this.ticks; place++) {
      notes[place]?.list.forEach((note) => {
        const row = this.layerRows.get(layerKey(note.voice, note.event))
        if (!row || this.score.known.has(markKey(row.key, place, note.event, row.range))) return
        const mark = this.markOf(row, place, note)
        context.fillStyle = this.colors.audio
        this.drawNote(context, row, mark, place, place + this.lengthOf(mark))
      })
    }

    // Позади — то, что сыграно на этом круге
    context.globalAlpha = 1
    this.curveRows.forEach((row) => this.drawTrail(context, row, 0, here, (place) => stamps[place] === start + place))
    for (let place = 0; place <= here; place++) this.playNotes(context, start + place, now)
  }

  // Прошло несколько тиков: стереть впереди, дорисовать позади
  advance(last: number, now: number) {
    const context = this.trailCanvas.current!.getContext('2d')!
    const start = now - (now % this.ticks)
    const from = last - start
    const to = now - start
    const gap = GAP * TICKS_PER_BAR
    const { stamps } = this.engine.tape

    const clear = this.x(from + gap)
    context.clearRect(clear, 0, this.x(to + gap) - clear + 1, this.score.height)

    context.globalAlpha = 1
    this.curveRows.forEach((row) => this.drawTrail(context, row, from, to, (place) => stamps[place] === start + place))
    this.active = this.active.filter(({ row, mark, end, color }) => {
      context.fillStyle = color
      this.drawNote(context, row, mark, from, Math.min(end, to))
      return end > to
    })
    for (let tick = last + 1; tick <= now; tick++) this.playNotes(context, tick, now)
  }

  markOf(row: LayerRow, place: number, { event }: TapeNote): Mark {
    // Дробь и подъём дирижёр играет внутри своих событий
    const bar = place / TICKS_PER_BAR
    const byConductor = row.map.events.some(({ from, to }) => bar >= from && bar < to)
    return { tick: place, source: byConductor ? 'conductor' : 'pattern', event }
  }

  // Ноты, взятые на этом тике, — до курсора; остальное дорисует advance
  playNotes(context: CanvasRenderingContext2D, tick: number, now: number) {
    const place = tick % this.ticks
    const cell = this.engine.tape.notes[place]
    if (cell?.tick !== tick) return
    const here = now % this.ticks

    cell.list.forEach((note) => {
      const row = this.layerRows.get(layerKey(note.voice, note.event))
      if (!row) return
      const mark = this.markOf(row, place, note)
      const color = this.colorOf(mark.source === 'conductor')
      const end = place + this.lengthOf(mark)
      context.fillStyle = color
      this.drawNote(context, row, mark, place, Math.min(end, here))
      if (end > here) this.active.push({ row, mark, end, color })
    })
  }

  // Кривая с ленты между местами from и to. Где параметр держит зритель,
  // линия белая
  drawTrail(context: CanvasRenderingContext2D, row: CurveRow, from: number, to: number, written: (place: number) => boolean) {
    const values = this.engine.tape.values[row.key]!
    const touched = this.engine.tape.touched[row.key]!
    const begin = Math.max(0, Math.floor(from))
    const end = Math.min(this.ticks - 1, Math.floor(to))
    const { cv, bright } = this.colors

    if (row.fast) {
      context.fillStyle = cv
      const bottom = this.yOf(row, row.span[0])
      const width = this.x(1)
      for (let place = begin; place <= end; place++) {
        if (!written(place)) continue
        const y = this.yOf(row, values[place]!)
        context.fillRect(this.x(place), y, width, bottom - y)
      }
      return
    }

    context.lineWidth = 1.5
    context.lineJoin = 'round'
    let color: string | null = null
    for (let place = begin; place <= end; place++) {
      const next = written(place) ? (touched[place] ? bright : cv) : null
      const y = this.yOf(row, values[place]!)
      if (next !== null && color !== null) context.lineTo(this.x(place), y)
      if (next !== color) {
        if (color !== null) context.stroke()
        if (next !== null) {
          context.strokeStyle = next
          context.beginPath()
          context.moveTo(this.x(place), y)
        }
        color = next
      }
    }
    if (color !== null) context.stroke()
  }

  // Что под указателем: такт, секция и состояние строки
  handleMove = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const bar = ((event.clientX - box.left) / box.width) * this.engine.structure.cycleBars
    const y = ((event.clientY - box.top) / box.height) * this.score.height
    const row = this.score.rows.find(({ top, height }) => y >= top && y < top + height)
    const { phaseName } = this.engine.structure.at(Math.max(0, bar))
    const place = t('map.place', { section: phaseName, bar: Math.floor(bar) + 1 })
    setText(this.readout.current, row ? `${row.label} · ${place} · ${this.describe(row, bar)}` : place)
  }

  handleOut = () => setText(this.readout.current, '')

  describe(row: ScoreRow, bar: number): string {
    if (row.kind === 'energy') return `E ${this.score.energyAt!(bar).toFixed(2)}`
    if (row.kind === 'curve') {
      const value = this.plan[row.key]![Math.floor(bar * PLAN_RATE)] ?? 0
      return row.planned ? t('map.planned', { value: valueText(this.engine, row.key, value) }) : t('map.unplanned')
    }
    const within = ({ from, to }: { from: number; to: number }) => bar >= from && bar < to
    const { runs, mutes, events, gate } = row.map
    if (mutes.some(within)) return t('map.muted')
    if (events.some(within)) return t('map.event')
    const run = runs.find(within)
    if (!run) return t('map.silent')
    if (run.state === 'gated') return gate && 'above' in gate ? t('map.playsAbove', { value: gate.above }) : t('map.gated')
    return t('map.on') + (run.level ? t('map.level', { level: run.level }) : '')
  }

  renderLabel(row: ScoreRow) {
    const { key, kind, top, height, label } = row
    const rule = kind === 'layer' ? row.map.gate : null
    return (
      <div key={key} className={`label ${kind}`} style={{ top, height }}>
        <span>{label}</span>
        {rule && 'above' in rule && <em>E&gt;{rule.above}</em>}
        {kind === 'curve' && (
          <b
            ref={(element) => {
              if (element) this.values.set(key, element)
              else this.values.delete(key)
            }}
          />
        )}
      </div>
    )
  }

  render() {
    const { shell, onClose } = this.props
    const { phases, cycleBars } = this.engine.structure
    const percent = (bar: number) => `${(bar / cycleBars) * 100}%`
    const { rows, height } = this.score

    return (
      <Tile {...shell} className="ConductorMap panel">
        <PanelHead name={t('map.title')} meta={t('map.meta', { bars: cycleBars })} onClose={onClose}>
          <span className="legend">
            <i className="played" /> {t('map.played')} <i className="ahead" /> {t('map.ahead')} <i className="event" /> {t('map.event')}
            <i className="muted" /> {t('map.muted')} <i className="curve" /> {t('map.curve')}
          </span>
          <span className="readout" ref={this.readout} />
        </PanelHead>

        <div className="names">
          {phases.map(({ id, name, bars: [from, to] }) => (
            <div key={id} className="name" style={{ left: percent(from), width: percent(to - from) }}>
              {name}
            </div>
          ))}
        </div>

        <div className="map" style={{ height }}>
          <div className="labels">{rows.map((row) => this.renderLabel(row))}</div>
          <div className="lanes" ref={this.lanes} onPointerMove={this.handleMove} onPointerLeave={this.handleOut}>
            {phases.slice(1).map(({ id, bars: [from] }) => (
              <div key={id} className="boundary" style={{ left: percent(from) }} />
            ))}
            <canvas ref={this.planCanvas} />
            <canvas ref={this.trailCanvas} />
            <div className="cursor" ref={this.cursor} />
          </div>
        </div>
      </Tile>
    )
  }
}
