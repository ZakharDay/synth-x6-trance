import { createRef, PureComponent, type PointerEvent } from 'react'

import type { Engine } from '../../engine/engine.ts'
import type { Frame } from '../../engine/modulation.ts'
import { modulatorTypes } from '../../types/modulators/index.ts'
import { voiceTypes } from '../../types/voices/index.ts'
import { buildGeometry, type ModulatorTile, type WallTile } from '../../ui/geometry.ts'
import { t } from '../../ui/labels.ts'
import type { Live, Moment } from '../../ui/moment.ts'
import BusStrip from '../BusStrip/BusStrip.tsx'
import Cables from '../Cables/Cables.tsx'
import Caption from '../Caption/Caption.tsx'
import ChannelStrip from '../ChannelStrip/ChannelStrip.tsx'
import ConductorMap from '../ConductorMap/ConductorMap.tsx'
import ConductorTile from '../ConductorTile/ConductorTile.tsx'
import DiceTile from '../DiceTile/DiceTile.tsx'
import EnergyTile from '../EnergyTile/EnergyTile.tsx'
import EuclidTile from '../EuclidTile/EuclidTile.tsx'
import LfoTile, { type NoteSource } from '../LfoTile/LfoTile.tsx'
import MasterTile from '../MasterTile/MasterTile.tsx'
import ReturnTile from '../ReturnTile/ReturnTile.tsx'
import RollPanel from '../RollPanel/RollPanel.tsx'
import SequencerPanel from '../SequencerPanel/SequencerPanel.tsx'
import StickyBar from '../StickyBar/StickyBar.tsx'
import type { TileShell } from '../Tile/Tile.tsx'
import TuringTile from '../TuringTile/TuringTile.tsx'
import VoiceTile from '../VoiceTile/VoiceTile.tsx'

// Патч на стене. Компактный блок плиток в центре чёрного экрана,
// поверх — SVG-кабели по типам сигнала.
//
// React рисует раскладку один раз. Всё живое делает цикл
// requestAnimationFrame: стена собирает слышимый момент (moment.ts) и
// просит каждую плитку нарисовать его — draw(moment).

const DRAG_RANGE = 90 // дизайнерских пикселей на весь авторский диапазон
const DRAG_START = 3 // ближе этого — ещё клик
const FLASH_TIME = 0.18
const MAX_SCALE = 1.6
const WIDTH_SHARE = 0.88
const MAX_KNOBS = 2

const CONDUCTOR = 'sys:conductor'

type Drag = { key: string; path?: string; startY: number; moved: boolean }

type Props = { engine: Engine }
// Раскрытая панель: голос или 'conductor'. Открыта только одна
type State = { open: string | null }

export default class Wall extends PureComponent<Props, State> {
  state: State = { open: null }
  geometry = buildGeometry(this.props.engine)

  root = createRef<HTMLDivElement>()
  frame = createRef<HTMLDivElement>()
  stage = createRef<HTMLDivElement>()
  sticky = createRef<StickyBar>()
  cables = createRef<Cables>()

  // Плитки и панели, которые рисуют себя покадрово
  live = new Map<string, Live>()
  registrars = new Map<string, (tile: Live | null) => void>()

  scale = 1
  drag: Drag | null = null
  frameRequest = 0
  lastFrame: Frame | null = null
  lastTrigger: Record<string, number> = {}

  componentDidMount() {
    this.resize()
    window.addEventListener('resize', this.resize)
    this.frameRequest = requestAnimationFrame(this.draw)
  }

  // Раскрыли или закрыли панель: стена стала другой высоты
  componentDidUpdate(_: Props, previous: State) {
    if (previous.open === this.state.open) return
    this.resize()
    // Панель закрыли из-под указателя: он с неё уже не «уйдёт» сам
    if (!this.state.open) this.setFocus(null)
  }

  componentWillUnmount() {
    window.removeEventListener('resize', this.resize)
    cancelAnimationFrame(this.frameRequest)
  }

  // Стена вписывается по ширине окна; если она выше окна, страница
  // прокручивается вниз. Рамка занимает место уже отмасштабированной сцены.
  resize = () => {
    const stage = this.stage.current
    const frame = this.frame.current
    if (!stage || !frame) return

    const { width } = this.geometry
    this.scale = Math.min(MAX_SCALE, (window.innerWidth * WIDTH_SHARE) / width)
    stage.style.transform = `scale(${this.scale})`
    frame.style.width = `${width * this.scale}px`
    frame.style.height = `${stage.offsetHeight * this.scale}px`
  }

  // Ссылка на живую плитку. Функция на ключ одна и та же, чтобы React не
  // снимал и не ставил ссылку на каждой перерисовке
  register(key: string) {
    let registrar = this.registrars.get(key)
    if (!registrar) {
      registrar = (tile) => {
        if (tile) this.live.set(key, tile)
        else this.live.delete(key)
      }
      this.registrars.set(key, registrar)
    }
    return registrar
  }

  // Покадровая отрисовка

  draw = () => {
    this.frameRequest = requestAnimationFrame(this.draw)

    const { engine } = this.props
    const frame = engine.currentFrame()
    const moment: Moment = {
      engine,
      now: engine.clock.audibleTime(),
      frame,
      form: engine.currentForm(),
      step: engine.currentStep(),
      flashes: {}
    }
    if (frame) moment.flashes = this.flashesOf(frame, moment.now)

    this.live.forEach((tile) => tile.draw(moment))
    this.cables.current?.draw(moment)
    this.sticky.current?.draw(moment)
    this.lastFrame = frame
  }

  // Событие модулятора вспыхивает и гаснет за FLASH_TIME
  flashesOf(frame: Frame, now: number): Record<string, number> {
    return Object.fromEntries(
      this.props.engine.modulators.map(({ id }) => {
        if (frame.triggers[id] && frame !== this.lastFrame) this.lastTrigger[id] = frame.time
        const since = now - (this.lastTrigger[id] ?? -Infinity)
        return [id, Math.max(0, 1 - since / FLASH_TIME)]
      })
    )
  }

  // Что показывает и умеет плитка

  // Панель плитки: секвенсор, правило дирижёра или его карта
  panelOf({ key, kind, id }: WallTile): 'seq' | 'rule' | 'map' | null {
    if (key === CONDUCTOR) return 'map'
    if (kind !== 'voice' || !this.geometry.sequencerVoices.includes(id)) return null
    return this.hasSequence(id) ? 'seq' : 'rule'
  }

  hasSequence(voice: string): boolean {
    return this.props.engine.sequencer.sequences.some((sequence) => sequence.voice === voice)
  }

  // Какой параметр тянет плитка
  touchPathOf({ kind, id }: WallTile): string | undefined {
    const { engine } = this.props
    if (kind !== 'mod' && kind !== 'voice') return undefined
    return Object.keys(engine.participation.controls).find((path) => path.split('.')[0] === id && (kind === 'mod' || engine.params.has(path)))
  }

  // Можно ли «сыграть» голос касанием
  isPlayable({ kind, id }: WallTile): boolean {
    return kind === 'voice' && Boolean(this.props.engine.participation.events[id])
  }

  // Ручки голоса: из патча (voices.<id>.ui.knobs), из описания типа
  // (ui.knobs) или — по умолчанию — параметры со связями или касанием
  knobsOf(id: string): string[] {
    const { engine } = this.props
    const spec = engine.patch.voices[id]!
    const chosen = spec.ui?.knobs ?? voiceTypes[spec.type]?.ui?.knobs
    const paths = chosen
      ? chosen.map((name) => `${id}.${name}`).filter((path) => engine.params.has(path))
      : engine.targetPaths.filter((path) => path.split('.')[0] === id)
    return paths.slice(0, MAX_KNOBS)
  }

  // Модулятор даёт ноты другому голосу (Turing → Дерево)
  notesFrom(id: string): NoteSource | undefined {
    const { engine } = this.props
    const trigger = engine.triggerSpecs.findLast(({ note }) => note?.source === id)
    if (!trigger?.note || trigger.to === id) return undefined
    return { range: trigger.note.scale, voice: engine.patch.voices[trigger.to]?.name ?? trigger.to }
  }

  // Откуда голос берёт ноту, если её даёт модулятор
  noteOf(id: string) {
    const note = this.props.engine.triggerSpecs.findLast(({ to, note }) => to === id && note)?.note
    return note ? { source: note.source, range: note.scale } : undefined
  }

  // Подсветка плитки и её связей; null — снять
  setFocus(key: string | null) {
    const related = key ? this.geometry.related[key] ?? null : null
    this.root.current?.classList.toggle('has-focus', Boolean(related))
    this.root.current?.querySelectorAll<HTMLElement>('[data-tile]').forEach((tile) => {
      tile.classList.toggle('is-related', Boolean(related?.tiles.has(tile.dataset.tile!)))
    })
    this.cables.current?.setFocus(related)
  }

  // Действия

  togglePanel = (id: string) => {
    const open = this.state.open === id ? null : id
    this.geometry = buildGeometry(this.props.engine, open ? [open] : [])
    this.setState({ open })
  }

  // Липкая панель сменяет плитку дирижёра, когда та ушла за край окна;
  // сама плитка остаётся на месте вместе со своими кабелями
  handleScroll = () => {
    const conductor = this.root.current?.querySelector(`[data-tile="${CONDUCTOR}"]`)
    if (conductor) this.sticky.current?.setShown(conductor.getBoundingClientRect().bottom < 0)
  }

  handleEnter = (key: string) => {
    if (!this.drag) this.setFocus(key)
  }

  handleLeave = () => {
    if (!this.drag) this.setFocus(null)
  }

  handleDown = (event: PointerEvent<HTMLElement>, key: string) => {
    const tile = this.geometry.tiles[key]
    if (!tile) return
    const path = this.touchPathOf(tile)
    if (!path && !this.isPlayable(tile) && !this.panelOf(tile)) return
    // Клик по полосе секций — переход, а не карта
    if ((event.target as Element).closest('.SectionStrip')) return

    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Указатель уже отпущен — перетаскивание просто не захватится
    }
    this.drag = { key, path, startY: event.clientY, moved: false }
  }

  handleMove = (event: PointerEvent<HTMLElement>) => {
    const drag = this.drag
    if (!drag) return

    const dy = (event.clientY - drag.startY) / this.scale
    if (Math.abs(dy) > DRAG_START) drag.moved = true
    if (drag.path && drag.moved) this.props.engine.touch(drag.path, -dy / DRAG_RANGE)
  }

  handleUp = (event: PointerEvent<HTMLElement>, key: string) => {
    const drag = this.drag
    if (!drag) return
    this.drag = null

    const { engine } = this.props
    const tile = this.geometry.tiles[key]
    if (drag.path && drag.moved) engine.untouch(drag.path)

    // Клик без протяжки раскрывает панель или играет голос
    if (tile && !drag.moved) {
      if (this.panelOf(tile)) this.togglePanel(tile.id)
      else if (this.isPlayable(tile)) this.showFired(event.currentTarget, engine.fireEvent(tile.id))
    }

    if (!event.currentTarget.matches(':hover')) this.setFocus(null)
  }

  // Вспышка рамки: голос сыграл или ещё рано
  showFired(element: HTMLElement, accepted: boolean) {
    element.classList.remove('is-fired', 'is-denied')
    void element.offsetWidth
    element.classList.add(accepted ? 'is-fired' : 'is-denied')
  }

  toggleChannel = (id: string) => {
    const { mixer } = this.props.engine
    mixer.setMute(id, !mixer.isMuted(id))
  }

  toggleBus = (id: string) => {
    const { mixer } = this.props.engine
    mixer.setBusMute(id, !mixer.busState(id)?.muted)
  }

  toggleReturn = (name: string) => {
    const { mixer } = this.props.engine
    mixer.setReturnMute(name, !mixer.returnState(name)?.muted)
  }

  // Разметка

  shellOf(tile: WallTile): TileShell {
    const panel = this.panelOf(tile)
    const touchPath = this.touchPathOf(tile)
    const playable = this.isPlayable(tile)

    const drag = touchPath && t('wall.drag', { path: touchPath })
    const title = panel ? [t('wall.openSequencer'), drag].filter(Boolean).join(' · ') : drag || (playable ? t('wall.play') : undefined)

    return {
      engine: this.props.engine,
      tile,
      title,
      mark: panel ? t(`marks.${panel}`) : undefined,
      open: panel !== null && this.state.open === tile.id,
      playable,
      touchPath,
      onEnter: this.handleEnter,
      onLeave: this.handleLeave,
      onDown: this.handleDown,
      onMove: this.handleMove,
      onUp: this.handleUp
    }
  }

  renderTile(tile: WallTile) {
    const { engine } = this.props
    const { id, key } = tile
    const shell = this.shellOf(tile)
    const ref = this.register(key)
    const onClose = () => this.togglePanel(id)

    switch (tile.kind) {
      case 'mod':
        return this.renderModulator(tile, shell)
      case 'voice':
        return <VoiceTile key={key} ref={ref} shell={shell} id={id} spec={tile.spec} knobs={this.knobsOf(id)} note={this.noteOf(id)} />
      case 'channel':
        return <ChannelStrip key={key} ref={ref} shell={shell} id={id} spec={tile.spec} returns={engine.mixer.returnNames} onMute={this.toggleChannel} />
      case 'bus':
        return <BusStrip key={key} ref={ref} shell={shell} id={id} onMute={this.toggleBus} />
      case 'map':
        return <ConductorMap key={key} ref={ref} shell={shell} onClose={onClose} />
      case 'seq': {
        const Panel = this.hasSequence(id) ? SequencerPanel : RollPanel
        return <Panel key={key} ref={ref} shell={shell} voice={id} spec={tile.spec} onClose={onClose} />
      }
      case 'system':
        if (id === 'conductor') return <ConductorTile key={key} ref={ref} shell={shell} />
        if (id === 'master') return <MasterTile key={key} ref={ref} shell={shell} />
        return <ReturnTile key={key} ref={ref} shell={shell} name={id} onMute={this.toggleReturn} />
    }
  }

  // Вид плитки — из описания типа. Модулятор энергии дирижёра (роль из
  // патча, conductor.energy.source) рисуется кривой энергии с порогами
  renderModulator({ id, key, spec }: ModulatorTile, shell: TileShell) {
    const energy = this.props.engine.patch.conductor?.energy
    if (id === energy?.source && spec.type === 'lfo') {
      return <EnergyTile key={key} ref={this.register(key)} shell={shell} spec={spec} gates={energy.gates} />
    }

    const views = { phasor: LfoTile, hold: LfoTile, bits: TuringTile, ring: EuclidTile, dice: DiceTile }
    const View = views[modulatorTypes[spec.type]!.view]
    return <View key={key} ref={this.register(key)} shell={shell} spec={spec} notes={this.notesFrom(id)} />
  }

  render() {
    const { engine } = this.props
    const { tiles, rowLabels, width, height } = this.geometry

    return (
      <div className="Wall" ref={this.root} onScroll={this.handleScroll}>
        <StickyBar ref={this.sticky} engine={engine} />

        <div className="frame" ref={this.frame}>
          <div className="stage" ref={this.stage} style={{ width }}>
            <Caption engine={engine} />
            <div className="patch" style={{ width, height }}>
              {rowLabels.map(({ text, x, y }) => (
                <div key={text} className="row" style={{ left: x, top: y }}>
                  {text}
                </div>
              ))}
              {Object.values(tiles).map((tile) => this.renderTile(tile))}
              <Cables ref={this.cables} geometry={this.geometry} />
            </div>
            <div className="hint">{t('hint')}</div>
          </div>
        </div>
      </div>
    )
  }
}
