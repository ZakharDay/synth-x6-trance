import React, { PureComponent } from 'react'

import { buildGeometry } from './geometry.js'
import { ModTile, VoiceTile, SystemTile } from './Tiles.jsx'
import { euclidHit } from '../../engine/mod/euclid.js'
import SequencerTile from './Sequencer.jsx'

// Патч на стене. Компактный блок плиток в центре чёрного экрана,
// поверх — SVG-кабели по типам сигнала, под ним — полоса фаз.
//
// React рисует статичную раскладку один раз. Всё живое делает цикл
// requestAnimationFrame: берёт кадр движка для слышимого момента и пишет
// CSS-переменные прямо в DOM.

const DRAG_RANGE = 90 // дизайнерских пикселей на весь авторский диапазон
const FLASH_TIME = 0.18

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

function dbToNorm(db) {
  return Number.isFinite(db) ? clamp01((db + 48) / 48) : 0
}

export default class Wall extends PureComponent {
  constructor(props) {
    super(props)

    const { engine } = props
    this.geometry = buildGeometry(engine)
    this.root = React.createRef()
    this.frame = React.createRef()
    // Плитки секвенсоров обновляются из цикла кадров
    this.sequencers = {}
    this.stage = React.createRef()
    this.scale = 1
    this.drag = null
    this.lastFrame = null
    this.lastTrigger = {}
    this.views = {}

    const controls = engine.participation.controls
    const events = engine.participation.events
    const modIds = new Set(engine.patch.modulators.map((m) => m.id))

    // Какой параметр тянет плитка и можно ли её «сыграть» касанием
    this.touchPath = {}
    this.playable = {}

    Object.values(this.geometry.tiles).forEach((tile) => {
      const owned = Object.keys(controls).find((path) => {
        const owner = path.split('.')[0]
        if (owner !== tile.id) return false
        return tile.kind === 'mod' ? modIds.has(owner) : tile.kind === 'voice' && engine.params.has(path)
      })

      if (owned) this.touchPath[tile.key] = owned
      if (tile.kind === 'voice' && events[tile.id]) this.playable[tile.key] = true
    })

    // Ручки на плитках голосов: параметры со связями или касанием, не больше двух
    const knobPaths = [...engine.targetPaths]
    this.knobs = {}

    Object.keys(engine.patch.voices).forEach((id) => {
      this.knobs[id] = knobPaths.filter((path) => path.split('.')[0] === id).slice(0, 2)
    })

    this.buses = Object.keys(engine.patch.mix?.buses ?? {})
  }

  componentDidMount() {
    this.collectViews()
    this.resize()
    window.addEventListener('resize', this.resize)
    this.frameRequest = requestAnimationFrame(this.draw)
  }

  componentWillUnmount() {
    window.removeEventListener('resize', this.resize)
    cancelAnimationFrame(this.frameRequest)
  }

  // Стена вписывается по ширине окна; если она выше окна, страница
  // прокручивается вниз. Рамка занимает место уже отмасштабированной сцены.
  resize = () => {
    const { width } = this.geometry
    const stage = this.stage.current
    this.scale = Math.min(1.6, (window.innerWidth * 0.88) / width)
    stage.style.transform = `scale(${this.scale})`
    this.frame.current.style.width = `${width * this.scale}px`
    this.frame.current.style.height = `${stage.offsetHeight * this.scale}px`
  }

  collectViews() {
    const root = this.root.current
    const views = this.views

    views.tiles = {}
    root.querySelectorAll('[data-tile]').forEach((el) => {
      const pick = (name) => el.querySelector(`[data-el="${name}"]`)
      views.tiles[el.dataset.tile] = {
        el,
        value: pick('value'),
        extra: pick('extra'),
        bar: pick('bar'),
        phasor: pick('phasor'),
        flash: pick('flash'),
        hit: pick('hit'),
        energy: pick('energy'),
        phaseName: pick('phase-name'),
        position: pick('position'),
        cycle: pick('cycle'),
        groove: pick('groove'),
        chord: pick('chord'),
        mode: pick('mode'),
        bits: pick('bits') ? [...pick('bits').children] : null,
        steps: pick('steps') ? [...pick('steps').children] : null,
        knobs: [pick('knob-0'), pick('knob-1')].filter(Boolean),
        beats: [...el.querySelectorAll('[data-beat]')],
        breathPhases: [...el.querySelectorAll('[data-phase]')],
        meters: Object.fromEntries([...el.querySelectorAll('[data-meter]')].map((m) => [m.dataset.meter, m])),
        bitsText: '',
        euclidKey: ''
      }
    })

    views.cables = [...root.querySelectorAll('[data-cable]')].map((el) => ({
      el,
      cable: this.geometry.cables.find((c) => c.id === el.dataset.cable)
    }))

    views.segments = [...root.querySelectorAll('[data-segment]')]
    views.caption = root.querySelector('[data-caption-position]')
  }

  // Подсветка модуля и его связей
  setFocus(key) {
    const root = this.root.current
    const views = this.views

    if (!key) {
      root.classList.remove('has-focus')
      Object.values(views.tiles).forEach((view) => view.el.classList.remove('is-related'))
      views.cables.forEach(({ el }) => el.classList.remove('is-related'))
      return
    }

    const related = this.geometry.related[key]
    root.classList.add('has-focus')
    Object.entries(views.tiles).forEach(([k, view]) => view.el.classList.toggle('is-related', related.tiles.has(k)))
    views.cables.forEach(({ el, cable }) => el.classList.toggle('is-related', related.cables.has(cable.id)))
  }

  handlePointerEnter = (key) => {
    if (!this.drag) this.setFocus(key)
  }

  handlePointerLeave = () => {
    if (!this.drag) this.setFocus(null)
  }

  handlePointerDown = (e, key) => {
    const path = this.touchPath[key]
    if (!path && !this.playable[key]) return

    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // Указатель уже отпущен — перетаскивание просто не захватится
    }
    this.drag = { key, path, startY: e.clientY, moved: false }
  }

  handlePointerMove = (e) => {
    const drag = this.drag
    if (!drag) return

    const dy = (e.clientY - drag.startY) / this.scale
    if (Math.abs(dy) > 3) drag.moved = true

    if (drag.path && drag.moved) {
      this.props.engine.touch(drag.path, -dy / DRAG_RANGE)
    }
  }

  handlePointerUp = (e, key) => {
    const drag = this.drag
    if (!drag) return
    this.drag = null

    const { engine } = this.props

    if (drag.path && drag.moved) engine.untouch(drag.path)

    if (!drag.moved && this.playable[key]) {
      const tile = this.views.tiles[key]
      const accepted = engine.fireEvent(tile && this.geometry.tiles[key].id)
      tile.el.classList.remove('is-fired', 'is-denied')
      void tile.el.offsetWidth
      tile.el.classList.add(accepted ? 'is-fired' : 'is-denied')
    }

    if (!e.currentTarget.matches(':hover')) this.setFocus(null)
  }

  // Переход к началу фазы в текущем цикле — клик по полосе фаз
  handlePhaseClick = (phase) => {
    const { engine } = this.props
    const frame = engine.currentFrame()
    const cycle = frame ? frame.structure.cycle : 0
    engine.seek(cycle * engine.structure.cycleBars + phase.bars[0])
  }

  flash(id, frame, now) {
    if (frame.triggers[id] && frame !== this.lastFrame) this.lastTrigger[id] = frame.time
    const since = now - (this.lastTrigger[id] ?? -Infinity)
    return Math.max(0, 1 - since / FLASH_TIME)
  }

  draw = () => {
    this.frameRequest = requestAnimationFrame(this.draw)

    const { engine } = this.props
    const { tiles, cables } = this.views
    const now = engine.clock.audibleTime()

    // Микшер виден и без кадра модуляции
    this.drawMixer()

    const frame = engine.currentFrame()
    if (!frame) return

    const form = engine.currentForm()
    const step = engine.currentStep()

    Object.values(this.sequencers).forEach((tile) => tile?.tick(step))
    const { structure } = frame
    const controls = engine.participation.controls

    const flashes = {}
    engine.modulators.forEach(({ id }) => {
      flashes[id] = this.flash(id, frame, now)
    })

    // Модуляторы
    engine.modulators.forEach(({ id, spec }) => {
      const view = tiles[`mod:${id}`]
      if (!view) return

      const value = frame.values[id]
      const el = view.el
      el.style.setProperty('--v', value.toFixed(3))
      el.style.setProperty('--flash', flashes[id].toFixed(3))

      if (id === 'breath') {
        el.style.setProperty('--phase', structure.cycleProgress.toFixed(4))
        view.energy.style.strokeDashoffset = 100 - value * 100
        view.phaseName.textContent = structure.phaseName
        view.value.textContent = `E ${value.toFixed(2)}`
        view.breathPhases.forEach((g, i) => g.classList.toggle('is-current', i === structure.phaseIndex))
        return
      }

      el.style.setProperty('--phase', frame.phases[id].toFixed(4))
      if (view.value) view.value.textContent = value.toFixed(2)

      const extra = frame.extras[id]

      if (spec.type === 'audioLfo' && view.extra) {
        view.extra.textContent = `${extra.hz.toFixed(1)} Hz`
      }

      if (view.bits && extra.bits) {
        const text = extra.bits.join('')
        if (text !== view.bitsText) {
          view.bitsText = text
          view.bits.forEach((bit, i) => bit.classList.toggle('is-on', extra.bits[i] === 1))
        }
      }

      if (view.steps) {
        const current = Math.round(frame.phases[id] * spec.steps) % spec.steps
        const key = `${extra.pulses}:${current}`

        if (key !== view.euclidKey) {
          view.euclidKey = key
          view.steps.forEach((dot, i) => {
            dot.classList.toggle('is-hit', euclidHit(i, extra.pulses, spec.steps) === 1)
            dot.classList.toggle('is-current', i === current)
          })
          view.extra.textContent = `${extra.pulses} / ${spec.steps}`
        }
      }

      this.drawTouch(`mod:${id}`, frame, controls)
    })

    // Голоса
    engine.voices.forEach(({ id }) => {
      const view = tiles[`voice:${id}`]
      if (!view) return

      const hit = Math.max(0, 1 - engine.sinceHit(id) / 0.16)
      view.el.style.setProperty('--hit', hit.toFixed(3))
      view.el.classList.toggle('is-silent', Boolean(form && !form.active.has(id)))

      this.knobs[id].forEach((path, i) => {
        const target = frame.targets[path]
        if (target && view.knobs[i]) view.knobs[i].style.strokeDashoffset = 100 - target.norm * 100
      })

      this.drawTouch(`voice:${id}`, frame, controls)
    })

    // Часы и форма
    const clock = tiles['sys:clock']
    if (clock) {
      clock.position.textContent = `${structure.bar}.${structure.beat}.${structure.step}`
      clock.cycle.textContent = `цикл ${structure.cycle + 1} · фраза ${structure.phrase + 1}`
      clock.beats.forEach((beat, i) => beat.classList.toggle('is-on', i === structure.beat - 1))
    }

    const formView = tiles['sys:form']
    if (formView && form) {
      formView.phaseName.textContent = structure.phaseName
      formView.value.textContent = form.energy.toFixed(2)
      formView.el.style.setProperty('--v', form.energy.toFixed(3))
      formView.mode.textContent = form.mode === 'build' ? 'нарастание' : form.mode === 'fill' ? 'сбивка' : ''
      if (step) {
        formView.groove.textContent = step.groove
        formView.chord.textContent = step.chord
      }
    }

    // Отправки
    ;[['sys:delay', 'send.delay'], ['sys:reverb', 'send.reverbSize']].forEach(([key, path]) => {
      const view = tiles[key]
      const target = frame.targets[path]
      if (!view || !target) return
      view.el.style.setProperty('--v', target.norm.toFixed(3))
      view.extra.textContent = `${path.split('.')[1]} ${target.real.toFixed(2)}`
    })

    // Кабели светятся сигналом
    cables.forEach(({ el, cable }) => {
      let signal = 0

      if (cable.kind === 'cv') signal = frame.values[cable.source] ?? 0
      else if (cable.kind === 'gate') signal = flashes[cable.source] ?? 0
      else if (cable.source.startsWith('bus:')) signal = dbToNorm(engine.mixer.levelOf(cable.source.slice(4)))
      else {
        const voice = engine.voices.find((v) => v.id === cable.source)
        const silent = form && !form.active.has(cable.source)
        signal = silent ? 0 : Math.max(0.15, 1 - engine.sinceHit(cable.source) / 0.2)
        if (voice?.spec.type === 'ocean' || voice?.spec.type === 'cicadas') signal = silent ? 0 : 0.45
      }

      el.style.setProperty('--sig', signal.toFixed(3))
    })

    // Полоса фаз
    this.root.current.style.setProperty('--cycle', structure.cycleProgress.toFixed(4))
    this.views.segments.forEach((segment, i) => segment.classList.toggle('is-current', i === structure.phaseIndex))
    this.views.caption.textContent = `${structure.phaseName} · цикл ${structure.cycle + 1} · ${structure.bar}.${structure.beat}`

    this.lastFrame = frame
  }

  // Касание зрителя: где сейчас сдвиг внутри авторского диапазона
  drawTouch(key, frame, controls) {
    const path = this.touchPath[key]
    if (!path) return

    const view = this.views.tiles[key]
    const offset = frame.participation[path] ?? 0
    const [low, high] = controls[path].range
    const amount = offset >= 0 ? (high ? offset / high : 0) : low ? -offset / low : 0

    view.el.style.setProperty('--touch', amount.toFixed(3))
    view.el.classList.toggle('is-touched', Math.abs(offset) > 0.002)
  }

  drawMixer() {
    const { engine } = this.props
    const { tiles } = this.views

    const buses = tiles['sys:buses']
    if (buses) {
      this.buses.forEach((bus) => {
        buses.meters[bus]?.style.setProperty('--v', dbToNorm(engine.mixer.levelOf(bus)).toFixed(3))
      })
    }

    ;['delay', 'reverb'].forEach((name) => {
      const view = tiles[`sys:${name}`]
      view?.meters[name]?.style.setProperty('--v', dbToNorm(engine.mixer.levelOf(name)).toFixed(3))
    })

    const master = tiles['sys:master']
    if (master) {
      const level = engine.mixer.level()
      master.meters.master.style.setProperty('--v', dbToNorm(level).toFixed(3))
      master.value.textContent = Number.isFinite(level) ? `${level.toFixed(1)} dB` : '−∞'
    }
  }

  renderTile(tile) {
    const { engine } = this.props
    const { key, kind, id, rect, spec } = tile
    const touchable = Boolean(this.touchPath[key])
    const playable = Boolean(this.playable[key])

    const classes = [
      'Tile',
      `Tile--${kind}`,
      kind === 'mod' ? `Tile--${spec.type}` : '',
      kind === 'system' ? `Tile--${id}` : '',
      id === 'breath' && kind === 'mod' ? 'Tile--breath' : '',
      touchable ? 'is-touchable' : '',
      playable ? 'is-playable' : ''
    ]
      .filter(Boolean)
      .join(' ')

    let content = null

    if (kind === 'seq') {
      content = <SequencerTile ref={(el) => (this.sequencers[id] = el)} engine={engine} voice={id} spec={spec} />
    } else if (kind === 'mod') {
      content = <ModTile spec={spec} phases={engine.structure.phases} cycleBars={engine.structure.cycleBars} />
    } else if (kind === 'voice') {
      content = <VoiceTile id={id} spec={spec} params={this.knobs[id]} />
    } else {
      content = <SystemTile id={id} engine={engine} buses={this.buses} />
    }

    const title = touchable
      ? `тяните вверх или вниз: ${this.touchPath[key]}`
      : playable
        ? 'коснитесь, чтобы сыграть'
        : undefined

    return (
      <div
        key={key}
        className={classes}
        data-tile={key}
        title={title}
        style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
        onPointerEnter={() => this.handlePointerEnter(key)}
        onPointerLeave={this.handlePointerLeave}
        onPointerDown={(e) => this.handlePointerDown(e, key)}
        onPointerMove={this.handlePointerMove}
        onPointerUp={(e) => this.handlePointerUp(e, key)}
        onPointerCancel={(e) => this.handlePointerUp(e, key)}
      >
        {content}
      </div>
    )
  }

  renderCables() {
    const { tiles, cables, width, height } = this.geometry
    const jacks = []

    Object.values(tiles).forEach((tile) => {
      tile.inputs.forEach((jack) => jacks.push({ key: `${tile.key}:in:${jack.name}`, ...jack }))
      tile.outputs.forEach((jack) => jacks.push({ key: `${tile.key}:out:${jack.name}`, ...jack }))
    })

    return (
      <svg className="Cables" width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {cables.map((cable) => (
          <path key={cable.id} className={`Cable Cable--${cable.kind}`} d={cable.d} data-cable={cable.id}>
            <title>{cable.label}</title>
          </path>
        ))}
        {jacks.map((jack) => (
          <circle key={jack.key} className={`Jack Jack--${jack.kind}`} cx={jack.point.x} cy={jack.point.y} r="2.6" />
        ))}
      </svg>
    )
  }

  renderStrip() {
    const { phases, cycleBars } = this.props.engine.structure

    return (
      <div className="Strip">
        <div className="Strip__track">
          {phases.map((phase) => (
            <div
              key={phase.id}
              className="Strip__segment"
              data-segment
              title={`перейти к фазе «${phase.name}»`}
              style={{ flexGrow: phase.bars[1] - phase.bars[0] }}
              onClick={() => this.handlePhaseClick(phase)}
            >
              <span>{phase.name}</span>
            </div>
          ))}
        </div>
        <div className="Strip__cursor" />
        <div className="Strip__scale">
          <span>0</span>
          <span>{cycleBars} bar</span>
        </div>
      </div>
    )
  }

  render() {
    const { engine } = this.props
    const { meta } = engine.patch
    const { width, height } = this.geometry

    return (
      <div className="Wall" ref={this.root}>
        <div className="Wall__frame" ref={this.frame}>
        <div className="Wall__stage" ref={this.stage} style={{ width }}>
          <div className="Wall__caption">
            <span>
              synth-x6-trance <i>{meta.id} · {meta.title}</i>
            </span>
            <span data-caption-position>—</span>
          </div>

          {this.renderStrip()}

          <div className="Wall__patch" style={{ width, height }}>
            {this.geometry.rowLabels.map((label) => (
              <div key={label.text} className="Wall__row" style={{ top: label.y }}>
                {label.text}
              </div>
            ))}
            {Object.values(this.geometry.tiles).map((tile) => this.renderTile(tile))}
            {this.renderCables()}
          </div>

          <div className="Wall__hint">
            тяните модуль вверх или вниз · коснитесь голоса · клик по фазе — переход · D — отладка · F — полный экран
          </div>
        </div>
        </div>
      </div>
    )
  }
}
