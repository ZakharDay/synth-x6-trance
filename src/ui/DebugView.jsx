import React, { PureComponent } from 'react'

// Отладочный экран фундамента: видно, что часы идут, модуляторы живут,
// связи считаются, фазы сменяются. Это не финальный визуал.
//
// Покадровое обновление идёт мимо React: requestAnimationFrame берёт кадр
// для слышимого момента и пишет CSS-переменные и текст прямо в DOM.

function format(value, digits = 2) {
  return value === null || value === undefined ? '—' : value.toFixed(digits)
}

function describeModulator(spec) {
  switch (spec.type) {
    case 'lfo':
      return `${spec.shape} · ${formatBars(spec.period)}`
    case 'smoothRandom':
      return `smooth random · ${formatBars(spec.period)}`
    case 'sampleHold':
      return `s&h ${spec.sources.join('+')} · ${formatBars(spec.interval)}`
    case 'turing':
      return `turing ${spec.length} bit · 1/${spec.stepsPerBar}`
    case 'euclid':
      return `euclid ${spec.steps} · 1/${spec.stepsPerBar}`
    case 'dice':
      return `dice · 1/${spec.stepsPerBar}`
    case 'audioLfo':
      return `audio lfo · ${spec.hz[0]}–${spec.hz[1]} Hz`
    default:
      return spec.type
  }
}

function formatBars(bars) {
  if (bars >= 1) return `${+bars.toFixed(2)} bar`
  return `${Math.round(bars * 16)}/16`
}

export default class DebugView extends PureComponent {
  constructor(props) {
    super(props)

    this.root = React.createRef()
    this.modRows = {}
    this.targetRows = {}
    this.voiceRows = {}
    this.frameRequest = null

    const { engine } = props
    const muted = {}
    engine.voices.forEach(({ id }) => {
      muted[id] = engine.mixer.isMuted(id)
    })

    this.state = {
      muted,
      groove: engine.sequencer.getOverride(),
      variants: Object.fromEntries(engine.sequencer.variantLanes.map(({ key }) => [key, engine.sequencer.getVariant(key)])),
      modulation: engine.isModulationOn(),
      conductor: engine.isConductorOn()
    }
  }

  handleVariant = (key, index) => {
    this.props.engine.sequencer.setVariant(key, index)
    this.setState({ variants: { ...this.state.variants, [key]: index } })
  }

  handleConductor = () => {
    const conductor = !this.state.conductor
    this.props.engine.setConductor(conductor)
    this.setState({ conductor })
  }

  // Перейти к началу фазы в текущем цикле (только отладка)
  handleSeek = (phase) => {
    const { engine } = this.props
    const frame = engine.currentFrame()
    const cycle = frame ? frame.structure.cycle : 0
    engine.seek(cycle * engine.structure.cycleBars + phase.bars[0])
  }

  handleMute = (id) => {
    const muted = { ...this.state.muted, [id]: !this.state.muted[id] }
    this.props.engine.mixer.setMute(id, muted[id])
    this.setState({ muted })
  }

  handleGroove = (groove) => {
    this.props.engine.sequencer.setOverride(groove)
    this.setState({ groove })
  }

  handleModulation = () => {
    const modulation = !this.state.modulation
    this.props.engine.setModulation(modulation)
    this.setState({ modulation })
  }

  componentDidMount() {
    const root = this.root.current

    this.position = root.querySelector('[data-position]')
    this.cycle = root.querySelector('[data-cycle]')
    this.phaseName = root.querySelector('[data-phase-name]')
    this.phaseSegments = [...root.querySelectorAll('[data-phase-segment]')]
    this.grooveNow = root.querySelector('[data-groove-now]')
    this.chordNow = root.querySelector('[data-chord-now]')
    this.master = root.querySelector('[data-master]')
    this.masterValue = root.querySelector('[data-master-value]')
    this.formMode = root.querySelector('[data-form-mode]')
    this.formEnergy = root.querySelector('[data-form-energy]')

    root.querySelectorAll('[data-voice]').forEach((row) => {
      this.voiceRows[row.dataset.voice] = row
    })

    root.querySelectorAll('[data-mod]').forEach((row) => {
      this.modRows[row.dataset.mod] = {
        row,
        value: row.querySelector('[data-value]'),
        extra: row.querySelector('[data-extra]')
      }
    })

    root.querySelectorAll('[data-target]').forEach((row) => {
      this.targetRows[row.dataset.target] = {
        row,
        value: row.querySelector('[data-value]')
      }
    })

    this.frameRequest = requestAnimationFrame(this.draw)
  }

  componentWillUnmount() {
    cancelAnimationFrame(this.frameRequest)
  }

  componentDidUpdate(prevProps) {
    // После остановки транспорт вернулся в начало: сбрасываем индикацию
    if (prevProps.running && !this.props.running) {
      this.position.textContent = '1.1.1'
      this.root.current.style.setProperty('--cycle-progress', 0)
    }
  }

  draw = () => {
    this.frameRequest = requestAnimationFrame(this.draw)

    const { engine } = this.props

    // Уровень на выходе
    const level = engine.mixer.level()
    const levelNorm = Math.max(0, Math.min(1, (level + 48) / 48))
    this.master.style.setProperty('--value', levelNorm)
    this.masterValue.textContent = Number.isFinite(level) ? `${level.toFixed(1)} dB` : '−∞'

    const frame = engine.currentFrame()
    if (!frame) return

    // Форма: что пускает conductor
    const form = engine.currentForm()

    if (form) {
      this.formMode.textContent = form.mode === 'build' ? 'нарастание' : form.mode === 'fill' ? 'сбивка' : '—'
      this.formEnergy.textContent = form.energy.toFixed(2)
    }

    // Голоса: вспышка на удар, приглушены, если слой сейчас не звучит
    Object.entries(this.voiceRows).forEach(([id, row]) => {
      const since = engine.sinceHit(id)
      row.style.setProperty('--hit', Math.max(0, 1 - since / 0.15))
      row.classList.toggle('is-silent', Boolean(form && !form.active.has(id)))
    })

    const step = engine.currentStep()
    if (step) {
      this.grooveNow.textContent = step.groove
      this.chordNow.textContent = step.chord
    }

    const root = this.root.current
    const { structure } = frame

    // Позиция и фаза
    this.position.textContent = `${structure.bar}.${structure.beat}.${structure.step}`
    this.cycle.textContent = `цикл ${structure.cycle + 1} · фраза ${structure.phrase + 1}`
    this.phaseName.textContent = structure.phaseName
    root.style.setProperty('--cycle-progress', structure.cycleProgress)

    this.phaseSegments.forEach((segment, i) => {
      segment.classList.toggle('is-current', i === structure.phaseIndex)
    })

    // Модуляторы
    Object.entries(this.modRows).forEach(([id, view]) => {
      const value = frame.values[id]
      const extra = frame.extras[id]

      view.row.style.setProperty('--value', value)
      view.row.style.setProperty('--phase', frame.phases[id])
      view.row.style.setProperty('--gate', frame.gates[id])
      view.value.textContent = format(value)

      if (extra.hz !== undefined) {
        view.extra.textContent = `${extra.hz.toFixed(1)} Hz`
      } else if (extra.bits) {
        view.extra.textContent = extra.bits.join('')
      } else if (extra.pulses !== undefined) {
        view.extra.textContent = `${extra.pulses} hits`
      }
    })

    // Цели связей
    Object.entries(this.targetRows).forEach(([path, view]) => {
      const target = frame.targets[path]
      if (!target) return

      view.row.style.setProperty('--value', target.norm)
      view.value.textContent = target.virtual
        ? format(target.norm)
        : `${format(target.real)}`
    })
  }

  renderPhases() {
    const { phases, cycleBars } = this.props.engine.structure

    return (
      <div className="Phases">
        <div className="Phases__track">
          {phases.map((phase) => (
            <div
              key={phase.id}
              className="Phases__segment"
              data-phase-segment
              title="перейти к фазе (отладка)"
              onClick={() => this.handleSeek(phase)}
              style={{ flexGrow: phase.bars[1] - phase.bars[0] }}
            >
              <span>{phase.name}</span>
              <span className="Phases__bars">{phase.bars[0]}</span>
            </div>
          ))}
        </div>
        <div className="Phases__cursor" />
        <div className="Phases__end">{cycleBars}</div>
      </div>
    )
  }

  renderVoices() {
    const { engine } = this.props
    const { muted } = this.state

    return engine.voices.map(({ id, spec }) => (
      <div className="VoiceRow" data-voice={id} key={id}>
        <div className="VoiceRow__hit" />
        <div className="ModRow__name">
          {spec.name}
          <span className="ModRow__id">{id}</span>
        </div>
        <div className="ModRow__type">
          {spec.type} · {spec.channel?.bus ?? 'master'} · {spec.channel?.volume ?? 0} dB
        </div>
        <button
          className={`DebugView__toggle ${muted[id] ? 'is-off' : ''}`}
          onClick={() => this.handleMute(id)}
        >
          {muted[id] ? 'muted' : 'on'}
        </button>
      </div>
    ))
  }

  renderControls() {
    const { engine } = this.props
    const { groove, modulation } = this.state
    const options = [null, ...engine.sequencer.grooveIds]

    return (
      <div className="Controls">
        <div className="Controls__group">
          <span className="Controls__label">грув</span>
          {options.map((id) => (
            <button
              key={id ?? 'auto'}
              className={`DebugView__toggle ${groove === id ? 'is-active' : ''}`}
              onClick={() => this.handleGroove(id)}
            >
              {id ?? 'по фазе'}
            </button>
          ))}
          <span className="Controls__now">
            сейчас <b data-groove-now>—</b> · аккорд <b data-chord-now>—</b>
          </span>
        </div>
        {engine.sequencer.variantLanes.map(({ key, count, select, cycle }) => (
          <div className="Controls__group" key={key}>
            <span className="Controls__label">{key}</span>
            <button
              className={`DebugView__toggle ${this.state.variants[key] === null ? 'is-active' : ''}`}
              onClick={() => this.handleVariant(key, null)}
            >
              {select ? `авто · ${select}` : cycle ? 'по порядку' : 'по умолч.'}
            </button>
            {Array.from({ length: count }, (_, i) => (
              <button
                key={i}
                className={`DebugView__toggle ${this.state.variants[key] === i ? 'is-active' : ''}`}
                onClick={() => this.handleVariant(key, i)}
              >
                {i + 1}
              </button>
            ))}
          </div>
        ))}
        <div className="Controls__group">
          <span className="Controls__label">события</span>
          {engine.voices
            .filter(({ spec }) => spec.manual)
            .map(({ id, spec }) => (
              <button
                key={id}
                className="DebugView__toggle"
                onClick={() => engine.fire(id, spec.manual === true ? {} : spec.manual)}
              >
                {spec.name.toLowerCase()}
              </button>
            ))}
        </div>
        <div className="Controls__group">
          <span className="Controls__label">форма</span>
          <button
            className={`DebugView__toggle ${this.state.conductor ? 'is-active' : ''}`}
            onClick={this.handleConductor}
          >
            {this.state.conductor ? 'conductor' : 'всё звучит'}
          </button>
          <span className="Controls__now">
            E <b data-form-energy>—</b> · <b data-form-mode>—</b>
          </span>
        </div>
        <div className="Controls__group">
          <span className="Controls__label">модуляция</span>
          <button
            className={`DebugView__toggle ${modulation ? 'is-active' : ''}`}
            onClick={this.handleModulation}
          >
            {modulation ? 'вкл' : 'выкл'}
          </button>
        </div>
        <div className="Controls__group Controls__master" data-master>
          <span className="Controls__label">master</span>
          <div className="Meter">
            <div className="Meter__fill" />
          </div>
          <span data-master-value>—</span>
        </div>
      </div>
    )
  }

  renderModulators() {
    const { engine } = this.props

    return engine.modulators.map(({ id, spec }) => (
      <div className="ModRow" data-mod={id} key={id}>
        <div className="ModRow__phasor">
          <div className="ModRow__hand" />
        </div>
        <div className="ModRow__gate" />
        <div className="ModRow__name">
          {spec.name}
          <span className="ModRow__id">{id}</span>
        </div>
        <div className="ModRow__type">{describeModulator(spec)}</div>
        <div className="ModRow__label">{spec.label}</div>
        <div className="Meter">
          <div className="Meter__fill" />
        </div>
        <div className="ModRow__value" data-value>
          —
        </div>
        <div className="ModRow__extra" data-extra />
      </div>
    ))
  }

  renderTargets() {
    const { engine } = this.props
    const routes = engine.patch.routes

    return engine.targetPaths.map((path) => {
      const sources = routes
        .filter((route) => route.to === path)
        .map((route) => `${route.from} ${route.amount > 0 ? '+' : ''}${route.amount}`)

      const virtual = !engine.params.has(path)

      return (
        <div className="TargetRow" data-target={path} key={path}>
          <div className="TargetRow__path">{path}</div>
          <div className="TargetRow__sources">← {sources.join(', ')}</div>
          <div className="Meter">
            <div className="Meter__fill" />
          </div>
          <div className="TargetRow__value" data-value>
            —
          </div>
          <div className="TargetRow__state">{virtual ? 'virtual' : 'live'}</div>
        </div>
      )
    })
  }

  render() {
    const { engine, patches, running, onToggle } = this.props
    const { meta } = engine.patch

    return (
      <div className="DebugView" ref={this.root}>
        <header className="DebugView__header">
          <div className="DebugView__title">
            synth-x6-trance
            <span>
              {meta.id} · {meta.title} · {meta.bpm} bpm · seed {engine.seed}
            </span>
          </div>
          <div className="DebugView__transport">
            <span className="DebugView__phase" data-phase-name>
              —
            </span>
            <span className="DebugView__cycle" data-cycle>
              —
            </span>
            <span className="DebugView__position" data-position>
              1.1.1
            </span>
            <button className="DebugView__toggle" onClick={onToggle}>
              {running ? 'stop' : 'play'}
            </button>
          </div>
        </header>

        {this.renderPhases()}

        {this.renderControls()}

        <section className="DebugView__section">
          <h2>голоса</h2>
          {this.renderVoices()}
        </section>

        <section className="DebugView__section">
          <h2>модуляторы</h2>
          {this.renderModulators()}
        </section>

        <section className="DebugView__section">
          <h2>цели связей</h2>
          {this.renderTargets()}
        </section>

        <footer className="DebugView__footer">
          <span>space — play/stop</span>
          <span>
            патчи:{' '}
            {patches.map((p) => (
              <a key={p.id} href={`?patch=${p.id}`}>
                {p.id}
              </a>
            ))}
          </span>
          <span>отладка · клик по фазе — переход · D — назад к стене</span>
        </footer>
      </div>
    )
  }
}
