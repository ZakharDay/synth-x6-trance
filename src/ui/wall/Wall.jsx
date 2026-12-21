import React, { PureComponent } from 'react'

import { buildGeometry } from './geometry.js'
import { ModTile, VoiceTile, SystemTile, ChannelTile, BusTile, ConductorTile, faderPosition, returnKnobs } from './Tiles.jsx'
import { normalize } from '../../engine/params.js'
import { euclidHit } from '../../types/modulators/euclid.js'
import { quantize, midiToNote } from '../../engine/music.js'
import SequencerTile from './Sequencer.jsx'
import RollPanel from './RollPanel.jsx'
import ConductorMap from './ConductorMap.jsx'
import { voiceTypes } from '../../types/voices/index.js'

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
    // Раскрытый секвенсор голоса (клик по плитке голоса); открыт только один
    this.state = { open: null }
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

    // Ручки на плитках голосов: из патча (voices.<id>.ui.knobs), из описания
    // типа (ui.knobs) или — по умолчанию — параметры со связями или касанием,
    // не больше двух
    const knobPaths = [...engine.targetPaths]
    this.knobs = {}

    Object.entries(engine.patch.voices).forEach(([id, spec]) => {
      const chosen = spec.ui?.knobs ?? voiceTypes[spec.type]?.ui?.knobs
      this.knobs[id] = chosen
        ? chosen.map((name) => `${id}.${name}`).filter((path) => engine.params.has(path)).slice(0, 2)
        : knobPaths.filter((path) => path.split('.')[0] === id).slice(0, 2)
    })

    // Модулятор энергии дирижёра — его плитка рисуется кривой энергии
    this.energySource = engine.patch.conductor?.energy?.source ?? null

    this.buses = Object.keys(engine.patch.mix?.buses ?? {})

    // Ручки возвратов: какие параметры цепочки и их диапазоны
    this.returnKnobs = Object.fromEntries(
      Object.entries(engine.patch.mix?.returns ?? {}).map(([name, spec]) => [name, returnKnobs(spec)])
    )

    // Триггеры с нотой: модулятор-источник ноты и лад — чтобы показать ноту
    // на плитке источника (Turing) и на плитке голоса после удара (Дерево)
    this.noteSources = {}
    this.noteTargets = {}
    engine.triggerSpecs.forEach(({ to, note }) => {
      if (!note) return
      this.noteTargets[to] = note
      this.noteSources[note.source] = { note, to }
    })
  }

  componentDidMount() {
    this.collectViews()
    this.resize()
    window.addEventListener('resize', this.resize)
    this.root.current.addEventListener('scroll', this.handleScroll, { passive: true })
    this.frameRequest = requestAnimationFrame(this.draw)
  }

  // Липкая верхняя панель появляется, когда плитка дирижёра ушла за край
  // окна; сама плитка остаётся на месте вместе со своими кабелями
  handleScroll = () => {
    const conductor = this.views.tiles?.['sys:conductor']?.el
    if (!conductor) return
    const stuck = conductor.getBoundingClientRect().bottom < 0
    this.root.current.classList.toggle('is-stuck', stuck)
  }

  // Раскрыли или закрыли секвенсор: стена перестроилась — заново
  // собираем ссылки на элементы и подгоняем масштаб
  componentDidUpdate(_, previous) {
    if (previous.open !== this.state.open) {
      this.collectViews()
      this.resize()
    }
  }

  // Mute канала вручную: канал молчит целиком, вместе с отправками
  toggleMute(id) {
    const { mixer } = this.props.engine
    mixer.setMute(id, !mixer.isMuted(id))
  }

  toggleReturnMute(name) {
    const { mixer } = this.props.engine
    mixer.setReturnMute(name, !mixer.returnState(name).muted)
  }

  toggleBusMute(id) {
    const { mixer } = this.props.engine
    mixer.setBusMute(id, !mixer.busState(id).muted)
  }

  // Голос с секвенсором или дирижёр (у него — карта)
  hasSequencer(key) {
    if (key === 'sys:conductor') return true
    return key.startsWith('voice:') && this.geometry.sequencerVoices.includes(key.slice(6))
  }

  toggleSequencer = (id) => {
    const next = this.state.open === id ? null : id
    this.geometry = buildGeometry(this.props.engine, next ? [next] : [])
    this.setState({ open: next })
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
        meter: pick('meter'),
        fader: pick('fader'),
        pan: pick('pan'),
        state: pick('state'),
        muteButton: pick('mute'),
        knobTitles: [pick('title-0'), pick('title-1')].filter(Boolean),
        foot: pick('foot'),
        dyns: [...el.querySelectorAll('[data-dyn]')].map((dyn) => ({
          gr: dyn.querySelector('[data-dyn-gr]'),
          bar: dyn.querySelector('[data-dyn-bar]')
        })),
        beats: [...el.querySelectorAll('[data-beat]')],
        cursor: pick('cursor'),
        meters: Object.fromEntries([...el.querySelectorAll('[data-meter]')].map((m) => [m.dataset.meter, m])),
        bitsText: '',
        euclidKey: ''
      }
    })

    views.cables = [...root.querySelectorAll('[data-cable]')].map((el) => ({
      el,
      cable: this.geometry.cables.find((c) => c.id === el.dataset.cable)
    }))

    // Полос секций две: в плитке дирижёра и в липкой панели
    views.segments = [...root.querySelectorAll('[data-segment]')]
    views.captions = [...root.querySelectorAll('[data-caption-position]')]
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
    if (!path && !this.playable[key] && !this.hasSequencer(key)) return
    // Клик по полосе секций — переход, а не карта
    if (e.target.closest?.('.Strip')) return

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

    // Клик без протяжки по голосу с секвенсором раскрывает или закрывает его
    if (!drag.moved && this.hasSequencer(key)) {
      this.toggleSequencer(this.geometry.tiles[key].id)
    } else if (!drag.moved && this.playable[key]) {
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

      if (id === this.energySource && spec.type === 'lfo') {
        const x = (frame.phases[id] - (spec.phase ?? 0) + 1) % 1
        view.cursor.setAttribute('x1', (x * 100).toFixed(2))
        view.cursor.setAttribute('x2', (x * 100).toFixed(2))
        view.value.textContent = `E ${value.toFixed(2)}`
        return
      }

      el.style.setProperty('--phase', frame.phases[id].toFixed(4))
      if (view.value) view.value.textContent = value.toFixed(2)

      const extra = frame.extras[id]

      // Модулятор отдаёт частоту (аудио-LFO) — пишем её на плитке
      if (extra?.hz !== undefined && view.extra) {
        view.extra.textContent = `${extra.hz.toFixed(1)} Hz`
      }

      // Модулятор задаёт ноты другому голосу: какая нота сейчас (Turing → Дерево)
      const noteSource = this.noteSources[id]
      if (noteSource && noteSource.to !== id && view.extra) {
        const name = engine.patch.voices[noteSource.to]?.name ?? noteSource.to
        const text = `${midiToNote(quantize(value, noteSource.note.scale))} → ${name.toLowerCase()}`
        if (view.extra.textContent !== text) view.extra.textContent = text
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

      // Голос, которому ноту даёт модулятор: нота последнего удара
      const noteTarget = this.noteTargets[id]
      if (noteTarget && view.foot && hit > 0.85) {
        const value = frame.values[noteTarget.source]
        const text = `${engine.patch.voices[id].channel?.bus ?? ''} · ${midiToNote(quantize(value, noteTarget.scale))}`
        if (view.foot.textContent !== text) view.foot.textContent = text
      }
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

    const formView = tiles['sys:conductor']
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

    // Кабели светятся сигналом
    cables.forEach(({ el, cable }) => {
      let signal = 0

      if (cable.source.startsWith('cond:')) {
        // Дирижёр: ярко в нарастании и на сбивке, приглушённо, пока слой звучит
        const id = cable.source.slice(5)
        signal = form?.mode ? 0.9 : form?.active?.has(id) ? 0.4 : 0.1
      } else if (cable.source.startsWith('voice:')) signal = Math.max(0.15, 1 - engine.sinceHit(cable.source.slice(6)) / 0.2)
      else if (cable.kind === 'cv') signal = frame.values[cable.source] ?? 0
      else if (cable.kind === 'gate' || cable.kind === 'select') signal = Math.max(cable.kind === 'select' ? 0.25 : 0, flashes[cable.source] ?? 0)
      else if (cable.source.startsWith('bus:')) signal = dbToNorm(engine.mixer.levelOf(cable.source.slice(4)))
      else if (cable.source.startsWith('ch:')) signal = dbToNorm(engine.mixer.levelOf(cable.source))
      else {
        const voice = engine.voices.find((v) => v.id === cable.source)
        const silent = form && !form.active.has(cable.source)
        signal = silent ? 0 : Math.max(0.15, 1 - engine.sinceHit(cable.source) / 0.2)
        // Постоянный голос (океан, цикады) светится ровно, без ударов
        if (voice?.continuous) signal = silent ? 0 : 0.45
      }

      el.style.setProperty('--sig', signal.toFixed(3))
    })

    // Полоса фаз
    this.root.current.style.setProperty('--cycle', structure.cycleProgress.toFixed(4))
    this.views.segments.forEach((segment) => segment.classList.toggle('is-current', Number(segment.dataset.segment) === structure.phaseIndex))
    const position = `${structure.phaseName} · цикл ${structure.cycle + 1} · ${structure.bar}.${structure.beat}`
    this.views.captions.forEach((caption) => {
      if (caption.textContent !== position) caption.textContent = position
    })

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

    // Полосы шин: уровень, фейдер шины, mute
    this.buses.forEach((bus) => {
      const view = tiles[`bus:${bus}`]
      const state = engine.mixer.busState(bus)
      if (!view || !state) return

      view.meter.style.setProperty('--v', dbToNorm(state.level).toFixed(3))
      view.fader.style.bottom = `${(faderPosition(state.volume) * 100).toFixed(1)}%`
      view.value.textContent = state.muted ? '−∞' : state.volume.toFixed(1)

      const text = state.muted ? 'mute' : Number.isFinite(state.level) && state.level > -60 ? 'звучит' : 'тихо'
      if (view.state.textContent !== text) {
        view.state.textContent = text
        view.el.dataset.state = state.muted ? 'off' : text === 'звучит' ? 'on' : 'silent'
        view.muteButton?.classList.toggle('is-on', state.muted)
      }
    })

    // Полосы каналов: уровень, фейдер после дирижёра, панорама, состояние
    const form = engine.currentForm()
    engine.voices.forEach(({ id }) => {
      const view = tiles[`ch:${id}`]
      const state = engine.mixer.channelState(id)
      if (!view || !state) return

      view.meter.style.setProperty('--v', dbToNorm(state.level).toFixed(3))
      view.fader.style.bottom = `${(faderPosition(state.volume) * 100).toFixed(1)}%`
      view.value.textContent = state.muted || state.volume <= -69 ? '−∞' : state.volume.toFixed(1)
      view.pan.style.left = `${((state.pan + 1) / 2) * 100}%`

      // Состояние: заглушён сбивкой/нарастанием, молчит в секции, звучит
      const muted = form?.mutes && [...form.mutes].some((layer) => layer === id || layer.startsWith(`${id}.`))
      const silent = form && !form.active.has(id)
      // Ручной mute важнее всего: канал выключен целиком
      const off = state.muted
      const text = off ? 'mute' : muted ? 'глушит' : silent ? 'молчит' : 'звучит'
      if (view.state.textContent !== text) {
        view.state.textContent = text
        view.el.dataset.state = off ? 'off' : muted ? 'muted' : silent ? 'silent' : 'on'
        view.muteButton?.classList.toggle('is-on', off)
      }
    })

    // Возвраты: полоса (уровень, фейдер возврата) и ручки цепочки
    engine.mixer.returnNames.forEach((name) => {
      const view = tiles[`sys:${name}`]
      const state = engine.mixer.returnState(name)
      if (!view || !state) return

      const level = dbToNorm(state.level)
      view.meter.style.setProperty('--v', level.toFixed(3))
      view.fader.style.bottom = `${(faderPosition(state.volume) * 100).toFixed(1)}%`
      view.value.textContent = state.muted ? '−∞' : state.volume.toFixed(1)
      view.el.dataset.state = state.muted ? 'off' : 'on'
      view.muteButton?.classList.toggle('is-on', state.muted)

      // Ручки цепочки: доля диапазона и подсказка с точным значением
      this.returnKnobs[name].forEach((knob, i) => {
        const value = knob.name === 'level' ? 0.5 : state.values[knob.name]
        if (value === undefined) return
        if (view.knobs[i]) view.knobs[i].style.strokeDashoffset = 100 - normalize(value, knob) * 100
        const title = `${knob.describe ?? knob.name}: ${Number(value.toFixed(2))} · ${state.summary}`
        if (view.knobTitles[i] && view.knobTitles[i].title !== title) view.knobTitles[i].title = title
      })
    })

    const master = tiles['sys:master']
    if (master) {
      const level = engine.mixer.level()
      master.meters.master.style.setProperty('--v', dbToNorm(level).toFixed(3))
      master.value.textContent = Number.isFinite(level) ? `${level.toFixed(1)} dB` : '−∞'

      // Насколько поджимают звенья мастера (дБ, полоска до −6 дБ);
      // у звеньев без сжатия — прочерк
      engine.mixer.masterState().forEach(({ reduction }, i) => {
        const dyn = master.dyns[i]
        if (!dyn) return
        if (reduction === null) {
          if (dyn.gr) dyn.gr.textContent = '—'
          return
        }
        const raw = Number.isFinite(reduction) ? Math.min(0, reduction) : 0
        const db = raw > -0.05 ? 0 : raw
        if (dyn.gr) dyn.gr.textContent = `${db.toFixed(1)} dB`
        if (dyn.bar) dyn.bar.style.width = `${Math.min(100, (-db / 6) * 100).toFixed(1)}%`
      })
    }
  }

  renderTile(tile) {
    const { engine } = this.props
    const { key, kind, id, rect, spec } = tile
    const touchable = Boolean(this.touchPath[key])
    const playable = Boolean(this.playable[key])
    const sequenced = this.hasSequencer(key)

    const classes = [
      'Tile',
      `Tile--${kind}`,
      kind === 'mod' ? `Tile--${spec.type}` : '',
      kind === 'system' ? `Tile--${id}` : '',
      kind === 'system' && engine.patch.mix?.returns?.[id] ? 'Tile--return' : '',
      id === this.energySource && kind === 'mod' ? 'Tile--energy' : '',
      touchable ? 'is-touchable' : '',
      playable ? 'is-playable' : '',
      sequenced ? 'has-seq' : '',
      sequenced && this.state.open === id ? 'is-open' : ''
    ]
      .filter(Boolean)
      .join(' ')

    let content = null

    if (kind === 'map') {
      content = <ConductorMap ref={(el) => (this.sequencers[id] = el)} engine={engine} onClose={() => this.toggleSequencer(id)} />
    } else if (kind === 'seq' && !engine.sequencer.sequences.some((s) => s.voice === id)) {
      content = (
        <RollPanel
          ref={(el) => (this.sequencers[id] = el)}
          engine={engine}
          voice={id}
          spec={spec}
          onClose={() => this.toggleSequencer(id)}
        />
      )
    } else if (kind === 'seq') {
      content = (
        <SequencerTile
          ref={(el) => (this.sequencers[id] = el)}
          engine={engine}
          voice={id}
          spec={spec}
          onClose={() => this.toggleSequencer(id)}
        />
      )
    } else if (kind === 'channel') {
      content = <ChannelTile spec={spec} returns={engine.mixer.returnNames} onMute={() => this.toggleMute(id)} />
    } else if (kind === 'bus') {
      content = <BusTile id={id} spec={spec} sidechain={engine.patch.mix?.sidechain} onMute={() => this.toggleBusMute(id)} />
    } else if (kind === 'mod') {
      content = (
        <ModTile
          spec={spec}
          gates={engine.patch.conductor?.energy?.gates}
          energy={id === this.energySource && spec.type === 'lfo'}
        />
      )
    } else if (kind === 'voice') {
      content = <VoiceTile id={id} spec={spec} params={this.knobs[id]} />
    } else {
      content =
        id === 'conductor' ? (
          <ConductorTile strip={this.renderStrip()} />
        ) : (
          <SystemTile id={id} engine={engine} buses={this.buses} onMute={() => this.toggleReturnMute(id)} />
        )
    }

    const title = sequenced
      ? `клик — секвенсор${touchable ? ` · тяните вверх или вниз: ${this.touchPath[key]}` : ''}`
      : touchable
      ? `тяните вверх или вниз: ${this.touchPath[key]}`
      : playable
        ? 'коснитесь, чтобы сыграть'
        : undefined

    return (
      <div
        key={key}
        className={classes}
        data-tile={key}
        data-seq={sequenced ? (key === 'sys:conductor' ? 'карта' : engine.sequencer.sequences.some((s) => s.voice === id) ? 'seq' : 'rule') : undefined}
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
          {phases.map((phase, i) => (
            <div
              key={phase.id}
              className="Strip__segment"
              data-segment={i}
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
        {/* Липкая панель: название, позиция и полоса секций, на всю ширину
            окна. Появляется при прокрутке, когда плитка дирижёра ушла вверх */}
        <div className="Wall__top">
          <div className="Wall__caption">
            <span>
              synth-x6-trance <i>{meta.id} · {meta.title}</i>
            </span>
            <span data-caption-position>—</span>
          </div>

          {this.renderStrip()}
        </div>

        <div className="Wall__frame" ref={this.frame}>
        <div className="Wall__stage" ref={this.stage} style={{ width }}>
          <div className="Wall__caption Wall__caption--stage">
            <span>
              synth-x6-trance <i>{meta.id} · {meta.title}</i>
            </span>
          </div>
          <div className="Wall__patch" style={{ width, height }}>
            {this.geometry.rowLabels.map((label) => (
              <div key={label.text} className="Wall__row" style={{ left: label.x, top: label.y }}>
                {label.text}
              </div>
            ))}
            {Object.values(this.geometry.tiles).map((tile) => this.renderTile(tile))}
            {this.renderCables()}
          </div>

          <div className="Wall__hint">
            тяните модуль вверх или вниз · клик по голосу — секвенсор · коснитесь голоса · клик по секции — переход · D — отладка · F — полный экран
          </div>
        </div>
        </div>
      </div>
    )
  }
}
