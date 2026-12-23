import { createRef, PureComponent, type ReactNode } from 'react'

import type { Engine } from '../../engine/engine.ts'
import type { ModulatorSpec } from '../../schema/modulators.ts'
import type { VoiceEvent } from '../../types/define.ts'
import { formatBars, modulatorMeta } from '../../ui/glyphs.ts'
import { classes, dbToNorm, setText } from '../../ui/moment.ts'
import type { PatchLink } from '../App/App.tsx'
import Meter from '../Meter/Meter.tsx'

// Отладочный экран: видно, что часы идут, модуляторы живут, связи
// считаются, секции сменяются. Покадровое обновление, как на стене, идёт
// мимо React: requestAnimationFrame пишет в DOM кадр слышимого момента.

function describeModulator(spec: ModulatorSpec): string {
  switch (spec.type) {
    case 'smoothRandom':
      return `smooth random · ${formatBars(spec.period)}`
    case 'sampleHold':
      return `s&h ${spec.sources?.join('+')} · ${formatBars(spec.interval)}`
    case 'turing':
    case 'euclid':
      return `${modulatorMeta(spec)} · 1/${spec.stepsPerBar}`
    default:
      return modulatorMeta(spec)
  }
}

// Живые части строк модулятора и цели
type Row = { root: HTMLElement | null; meter: Meter | null; value: HTMLElement | null; extra: HTMLElement | null }

type Props = { engine: Engine; patches: PatchLink[]; running: boolean; onToggle(): void }
type State = {
  muted: Record<string, boolean>
  groove: string | null
  variants: Record<string, number | null>
  modulation: boolean
  conductor: boolean
}

export default class DebugView extends PureComponent<Props, State> {
  engine = this.props.engine

  state: State = {
    muted: Object.fromEntries(this.engine.voices.map(({ id }) => [id, this.engine.mixer.isMuted(id)])),
    groove: this.engine.sequencer.getOverride(),
    variants: Object.fromEntries(this.engine.sequencer.variantLanes.map(({ key }) => [key, this.engine.sequencer.getVariant(key)])),
    modulation: this.engine.isModulationOn(),
    conductor: this.engine.isConductorOn()
  }

  position = createRef<HTMLSpanElement>()
  cycle = createRef<HTMLSpanElement>()
  phase = createRef<HTMLSpanElement>()
  phases = createRef<HTMLDivElement>()
  track = createRef<HTMLDivElement>()
  groove = createRef<HTMLElement>()
  chord = createRef<HTMLElement>()
  mode = createRef<HTMLElement>()
  energy = createRef<HTMLElement>()
  master = createRef<Meter>()
  level = createRef<HTMLSpanElement>()
  voices: Record<string, HTMLElement | null> = {}
  rows: Record<string, Row> = {}
  frameRequest = 0

  componentDidMount() {
    this.frameRequest = requestAnimationFrame(this.draw)
  }

  componentWillUnmount() {
    cancelAnimationFrame(this.frameRequest)
  }

  componentDidUpdate(previous: Props) {
    // После остановки транспорт вернулся в начало: сбрасываем индикацию
    if (previous.running && !this.props.running) {
      setText(this.position.current, '1.1.1')
      this.phases.current?.style.setProperty('--cycle', '0')
    }
  }

  row(key: string): Row {
    return (this.rows[key] ??= { root: null, meter: null, value: null, extra: null })
  }

  handleVariant(key: string, index: number | null) {
    this.engine.sequencer.setVariant(key, index)
    this.setState({ variants: { ...this.state.variants, [key]: index } })
  }

  handleConductor = () => {
    const conductor = !this.state.conductor
    this.engine.setConductor(conductor)
    this.setState({ conductor })
  }

  // Перейти к началу секции в текущем цикле
  handleSeek(bar: number) {
    const cycle = this.engine.currentFrame()?.structure.cycle ?? 0
    this.engine.seek(cycle * this.engine.structure.cycleBars + bar)
  }

  handleMute(id: string) {
    const muted = { ...this.state.muted, [id]: !this.state.muted[id] }
    this.engine.mixer.setMute(id, muted[id]!)
    this.setState({ muted })
  }

  handleGroove(groove: string | null) {
    this.engine.sequencer.setOverride(groove)
    this.setState({ groove })
  }

  handleModulation = () => {
    const modulation = !this.state.modulation
    this.engine.setModulation(modulation)
    this.setState({ modulation })
  }

  draw = () => {
    this.frameRequest = requestAnimationFrame(this.draw)
    const { engine } = this

    const level = engine.mixer.level()
    this.master.current?.set(dbToNorm(level))
    setText(this.level.current, Number.isFinite(level) ? `${level.toFixed(1)} dB` : '−∞')

    const frame = engine.currentFrame()
    if (!frame) return

    const form = engine.currentForm()
    if (form) {
      setText(this.mode.current, form.mode === 'build' ? 'нарастание' : form.mode === 'fill' ? 'сбивка' : '—')
      setText(this.energy.current, form.energy.toFixed(2))
    }

    // Голоса: вспышка на удар, приглушены, если слой сейчас не звучит
    Object.entries(this.voices).forEach(([id, row]) => {
      row?.style.setProperty('--hit', String(Math.max(0, 1 - engine.sinceHit(id) / 0.15)))
      row?.classList.toggle('is-silent', Boolean(form && !form.active.has(id)))
    })

    const step = engine.currentStep()
    if (step) {
      setText(this.groove.current, step.groove)
      setText(this.chord.current, step.chord)
    }

    const { structure } = frame
    setText(this.position.current, `${structure.bar}.${structure.beat}.${structure.step}`)
    setText(this.cycle.current, `цикл ${structure.cycle + 1} · фраза ${structure.phrase + 1}`)
    setText(this.phase.current, structure.phaseName)
    this.phases.current?.style.setProperty('--cycle', String(structure.cycleProgress))
    Array.from(this.track.current?.children ?? []).forEach((segment, i) => segment.classList.toggle('is-current', i === structure.phaseIndex))

    engine.modulators.forEach(({ id }) => {
      const row = this.row(`mod:${id}`)
      const { hz, bits, pulses } = frame.extras[id] ?? {}

      row.root?.style.setProperty('--phase', String(frame.phases[id]))
      row.root?.style.setProperty('--gate-on', String(frame.gates[id]))
      row.meter?.set(frame.values[id]!)
      setText(row.value, frame.values[id]!.toFixed(2))
      if (hz !== undefined) setText(row.extra, `${hz.toFixed(1)} Hz`)
      else if (bits) setText(row.extra, bits.join(''))
      else if (pulses !== undefined) setText(row.extra, `${pulses} hits`)
    })

    engine.targetPaths.forEach((path) => {
      const target = frame.targets[path]
      const row = this.row(`target:${path}`)
      if (!target) return
      row.meter?.set(target.norm)
      setText(row.value, (target.real ?? target.norm).toFixed(2))
    })
  }

  renderPhases() {
    const { phases, cycleBars } = this.engine.structure

    return (
      <div className="phases" ref={this.phases}>
        <div className="track" ref={this.track}>
          {phases.map(({ id, name, bars: [from, to] }) => (
            <div key={id} className="phase" title="перейти к секции (отладка)" onClick={() => this.handleSeek(from)} style={{ flexGrow: to - from }}>
              <span>{name}</span>
              <span className="bar">{from}</span>
            </div>
          ))}
        </div>
        <div className="cursor" />
        <div className="end">{cycleBars}</div>
      </div>
    )
  }

  renderToggle(label: string, onClick: () => void, state?: 'is-active' | 'is-off' | false) {
    return (
      <button type="button" key={label} className={classes('toggle', state)} onClick={onClick}>
        {label}
      </button>
    )
  }

  renderGroup(label: string, children: ReactNode) {
    return (
      <div className="group" key={label}>
        <span className="label">{label}</span>
        {children}
      </div>
    )
  }

  renderControls() {
    const { engine } = this
    const { groove, modulation, conductor, variants } = this.state

    return (
      <div className="controls">
        {this.renderGroup(
          'грув',
          <>
            {[null, ...engine.sequencer.grooveIds].map((id) => this.renderToggle(id ?? 'по секции', () => this.handleGroove(id), groove === id && 'is-active'))}
            <span className="now">
              сейчас <b ref={this.groove}>—</b> · аккорд <b ref={this.chord}>—</b>
            </span>
          </>
        )}
        {engine.sequencer.variantLanes.map(({ key, count, select, cycle }) =>
          this.renderGroup(key, [
            this.renderToggle(select ? `авто · ${select}` : cycle ? 'по порядку' : 'по умолч.', () => this.handleVariant(key, null), variants[key] === null && 'is-active'),
            ...Array.from({ length: count }, (_, i) => this.renderToggle(String(i + 1), () => this.handleVariant(key, i), variants[key] === i && 'is-active'))
          ])
        )}
        {this.renderGroup(
          'события',
          engine.voices.flatMap(({ id, spec }) => {
            const { manual } = spec
            if (!manual) return []
            const event: VoiceEvent = manual === true ? {} : manual
            return [this.renderToggle(spec.name.toLowerCase(), () => engine.fire(id, event))]
          })
        )}
        {this.renderGroup(
          'форма',
          <>
            {this.renderToggle(conductor ? 'дирижёр' : 'всё звучит', this.handleConductor, conductor && 'is-active')}
            <span className="now">
              E <b ref={this.energy}>—</b> · <b ref={this.mode}>—</b>
            </span>
          </>
        )}
        {this.renderGroup('модуляция', this.renderToggle(modulation ? 'вкл' : 'выкл', this.handleModulation, modulation && 'is-active'))}
        <div className="group master">
          <span className="label">master</span>
          <Meter horizontal ref={this.master} />
          <span className="level" ref={this.level}>
            —
          </span>
        </div>
      </div>
    )
  }

  renderVoices() {
    const { muted } = this.state

    return this.engine.voices.map(({ id, spec }) => (
      <div className="row voice" key={id} ref={(el) => void (this.voices[id] = el)}>
        <div className="hit" />
        <div className="name">
          {spec.name}
          <span className="id">{id}</span>
        </div>
        <div className="note">
          {spec.type} · {spec.channel.bus ?? 'master'} · {spec.channel.volume ?? 0} dB
        </div>
        {this.renderToggle(muted[id] ? 'muted' : 'on', () => this.handleMute(id), muted[id] && 'is-off')}
      </div>
    ))
  }

  renderModulators() {
    return this.engine.modulators.map(({ id, spec }) => {
      const row = this.row(`mod:${id}`)

      return (
        <div className="row modulator" key={id} ref={(el) => void (row.root = el)}>
          <div className="phasor">
            <div className="hand" />
          </div>
          <div className="gate" />
          <div className="name">
            {spec.name}
            <span className="id">{id}</span>
          </div>
          <div className="note">{describeModulator(spec)}</div>
          <div className="note">{spec.label}</div>
          <div className="note extra" ref={(el) => void (row.extra = el)} />
          <Meter horizontal ref={(meter) => void (row.meter = meter)} />
          <div className="value" ref={(el) => void (row.value = el)}>
            —
          </div>
        </div>
      )
    })
  }

  renderTargets() {
    const { patch, params, targetPaths } = this.engine

    return targetPaths.map((path) => {
      const row = this.row(`target:${path}`)
      const sources = patch.routes.filter(({ to }) => to === path).map(({ from, amount }) => `${from} ${amount > 0 ? '+' : ''}${amount}`)

      return (
        <div className="row target" key={path}>
          <div className="name">{path}</div>
          <div className="note">← {sources.join(', ')}</div>
          <div className="note extra">{params.has(path) ? 'live' : 'virtual'}</div>
          <Meter horizontal ref={(meter) => void (row.meter = meter)} />
          <div className="value" ref={(el) => void (row.value = el)}>
            —
          </div>
        </div>
      )
    })
  }

  render() {
    const { patches, running, onToggle } = this.props
    const { meta } = this.engine.patch

    return (
      <div className="DebugView">
        <header>
          <div className="title">
            web-synth-system
            <span>
              {meta.id} · {meta.title} · {meta.bpm} bpm · seed {this.engine.seed}
            </span>
          </div>
          <div className="transport">
            <span className="phaseName" ref={this.phase}>
              —
            </span>
            <span className="cycle" ref={this.cycle}>
              —
            </span>
            <span className="position" ref={this.position}>
              1.1.1
            </span>
            {this.renderToggle(running ? 'stop' : 'play', onToggle)}
          </div>
        </header>

        {this.renderPhases()}
        {this.renderControls()}

        <section>
          <h2>голоса</h2>
          {this.renderVoices()}
        </section>

        <section>
          <h2>модуляторы</h2>
          {this.renderModulators()}
        </section>

        <section>
          <h2>цели связей</h2>
          {this.renderTargets()}
        </section>

        <footer>
          <span>пробел — play/stop</span>
          <span>
            патчи:{' '}
            {patches.map(({ id }) => (
              <a key={id} href={`?patch=${id}`}>
                {id}
              </a>
            ))}
          </span>
          <span>отладка · клик по секции — переход · D — назад к стене</span>
        </footer>
      </div>
    )
  }
}
