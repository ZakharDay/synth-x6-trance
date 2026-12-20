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
    this.frameRequest = null
  }

  componentDidMount() {
    const root = this.root.current

    this.position = root.querySelector('[data-position]')
    this.cycle = root.querySelector('[data-cycle]')
    this.phaseName = root.querySelector('[data-phase-name]')
    this.phaseSegments = [...root.querySelectorAll('[data-phase-segment]')]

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

    const frame = this.props.engine.currentFrame()
    if (!frame) return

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
          <span>отладочный экран фундамента · звука пока нет</span>
        </footer>
      </div>
    )
  }
}
