import React from 'react'

// Статичная разметка плиток. Всё, что движется, обновляет цикл кадров
// в Wall.jsx через data-атрибуты и CSS-переменные — React здесь не участвует.

const RING = 30

// Глифы форм волн в коробке 32×20 вокруг центра
function shapeGlyph(shape) {
  const points = []
  const n = 32

  for (let i = 0; i <= n; i++) {
    const t = i / n
    let v

    switch (shape) {
      case 'sine':
        v = 0.5 - 0.5 * Math.cos(2 * Math.PI * t)
        break
      case 'triangle':
        v = t < 0.5 ? 2 * t : 2 - 2 * t
        break
      case 'saw':
        v = t
        break
      case 'ramp':
        v = 1 - t
        break
      case 'square':
        v = t < 0.5 ? 1 : 0
        break
      case 'random':
        v = 0.5 + 0.32 * Math.sin(t * 9.1) * Math.cos(t * 3.7 + 1)
        break
      case 'steps':
        v = [0.3, 0.8, 0.5, 0.9, 0.2][Math.min(4, Math.floor(t * 5))]
        break
      default:
        v = 0.5
    }

    points.push(`${(t * 32 - 16).toFixed(1)},${(10 - v * 20).toFixed(1)}`)
  }

  return `M ${points.join(' L ')}`
}

function arcPath(radius, from, to) {
  const a0 = (from - 0.25) * 2 * Math.PI
  const a1 = (to - 0.25) * 2 * Math.PI
  const x0 = radius * Math.cos(a0)
  const y0 = radius * Math.sin(a0)
  const x1 = radius * Math.cos(a1)
  const y1 = radius * Math.sin(a1)
  const large = to - from > 0.5 ? 1 : 0
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${radius} ${radius} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`
}

function formatBars(bars) {
  if (bars >= 1) return `${+bars.toFixed(2)} bar`
  return `${Math.round(bars * 16)}/16`
}

function Head({ name, meta }) {
  return (
    <div className="Tile__head">
      <span className="Tile__name">{name}</span>
      {meta && <span className="Tile__meta">{meta}</span>}
    </div>
  )
}

function Bar() {
  return (
    <div className="Bar" data-el="bar">
      <div className="Bar__fill" />
      <div className="Bar__touch" />
    </div>
  )
}

function Phasor({ glyph }) {
  return (
    <svg className="Phasor" viewBox="-50 -50 100 100" data-el="phasor">
      <circle className="Phasor__ring" r={RING} />
      {glyph && <path className="Phasor__glyph" d={glyph} />}
      <g className="Phasor__hand">
        <line className="Phasor__line" x1="0" y1="0" x2="0" y2={-RING} />
        <circle className="Phasor__dot" cy={-RING} r="3.4" />
      </g>
    </svg>
  )
}

// Модуляторы

function modMeta(spec) {
  switch (spec.type) {
    case 'lfo':
      return `${spec.shape} · ${formatBars(spec.period)}`
    case 'smoothRandom':
      return `drift · ${formatBars(spec.period)}`
    case 'sampleHold':
      return `s&h · ${formatBars(spec.interval)}`
    case 'turing':
      return `turing · ${spec.length} bit`
    case 'euclid':
      return `euclid · ${spec.steps}`
    case 'dice':
      return `dice · 1/${spec.stepsPerBar}`
    case 'audioLfo':
      return `audio · ${spec.hz[0]}–${spec.hz[1]} Hz`
    default:
      return spec.type
  }
}

function BreathTile({ spec, phases, cycleBars }) {
  return (
    <>
      <Head name={spec.name} meta={`${formatBars(spec.period)} · цикл`} />
      <svg className="Breath" viewBox="-50 -50 100 100" data-el="phasor">
        {phases.map((phase, i) => (
          <g key={phase.id} className="Breath__phase" data-phase={i}>
            <path
              className="Breath__arc"
              d={arcPath(42, phase.bars[0] / cycleBars + 0.004, phase.bars[1] / cycleBars - 0.004)}
            />
          </g>
        ))}
        <circle className="Breath__energy" r="33" pathLength="100" data-el="energy" />
        <g className="Phasor__hand">
          <circle className="Phasor__dot Breath__dot" cy="-42" r="3.6" />
        </g>
        <text className="Breath__phaseName" y="-2" data-el="phase-name">
          —
        </text>
        <text className="Breath__energyText" y="12" data-el="value">
          —
        </text>
      </svg>
      <div className="Tile__foot">{spec.label}</div>
    </>
  )
}

function LfoTile({ spec }) {
  const glyph =
    spec.type === 'lfo'
      ? shapeGlyph(spec.shape)
      : spec.type === 'smoothRandom'
        ? shapeGlyph('random')
        : spec.type === 'sampleHold'
          ? shapeGlyph('steps')
          : null

  return (
    <>
      <Head name={spec.name} meta={modMeta(spec)} />
      <Phasor glyph={glyph} />
      <div className="Tile__readout">
        <span data-el="value">—</span>
        <span className="Tile__extra" data-el="extra" />
      </div>
      <Bar />
    </>
  )
}

function TuringTile({ spec }) {
  return (
    <>
      <Head name={spec.name} meta={modMeta(spec)} />
      <div className="Bits" data-el="bits">
        {Array.from({ length: spec.length }, (_, i) => (
          <span key={i} className="Bits__bit" />
        ))}
      </div>
      <div className="Tile__readout">
        <span data-el="value">—</span>
        <span className="Tile__extra">{spec.label}</span>
      </div>
      <Bar />
    </>
  )
}

function EuclidTile({ spec }) {
  const dots = Array.from({ length: spec.steps }, (_, i) => {
    const angle = (i / spec.steps - 0.25) * 2 * Math.PI
    return { x: 30 * Math.cos(angle), y: 30 * Math.sin(angle) }
  })

  return (
    <>
      <Head name={spec.name} meta={modMeta(spec)} />
      <svg className="Euclid" viewBox="-50 -50 100 100" data-el="steps">
        {dots.map((dot, i) => (
          <circle key={i} className="Euclid__step" cx={dot.x} cy={dot.y} r="3.4" />
        ))}
      </svg>
      <div className="Tile__readout">
        <span data-el="extra">—</span>
      </div>
      <Bar />
    </>
  )
}

function DiceTile({ spec }) {
  return (
    <>
      <Head name={spec.name} meta={modMeta(spec)} />
      <div className="Dice">
        <div className="Dice__face" data-el="flash" />
      </div>
      <div className="Tile__readout">
        <span data-el="value">—</span>
        <span className="Tile__extra">{spec.label}</span>
      </div>
      <Bar />
    </>
  )
}

function ModTile({ spec, phases, cycleBars }) {
  if (spec.id === 'breath') return <BreathTile spec={spec} phases={phases} cycleBars={cycleBars} />
  if (spec.type === 'turing') return <TuringTile spec={spec} />
  if (spec.type === 'euclid') return <EuclidTile spec={spec} />
  if (spec.type === 'dice') return <DiceTile spec={spec} />
  return <LfoTile spec={spec} />
}

// Голоса

function VoiceTile({ id, spec, params }) {
  return (
    <>
      <Head name={spec.name} meta={spec.type} />
      <div className="Voice">
        <div className="Voice__hit" data-el="hit" />
        <div className="Voice__params">
          {params.map((path, i) => (
            <div className="Knob" key={path} data-knob={path}>
              <svg viewBox="-12 -12 24 24">
                <circle className="Knob__track" r="9" pathLength="100" />
                <circle className="Knob__value" r="9" pathLength="100" data-el={`knob-${i}`} />
              </svg>
              <span>{path.split('.')[1]}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="Tile__foot">{spec.channel?.bus ?? 'master'}</div>
    </>
  )
}

// Система

function ClockTile({ bpm }) {
  return (
    <>
      <Head name="Часы" meta={`${bpm} bpm`} />
      <div className="Clock">
        <div className="Clock__position" data-el="position">
          1.1.1
        </div>
        <div className="Clock__beats">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="Clock__beat" data-beat={i} />
          ))}
        </div>
      </div>
      <div className="Tile__foot" data-el="cycle">
        цикл 1 · фраза 1
      </div>
    </>
  )
}

function FormTile() {
  return (
    <>
      <Head name="Форма" meta="conductor" />
      <div className="Form">
        <div className="Form__phase" data-el="phase-name">
          —
        </div>
        <div className="Form__row">
          <span>грув</span>
          <b data-el="groove">—</b>
          <span>аккорд</span>
          <b data-el="chord">—</b>
          <span className="Form__mode" data-el="mode" />
        </div>
      </div>
      <div className="Tile__readout">
        <span>энергия</span>
        <span data-el="value">—</span>
      </div>
      <Bar />
    </>
  )
}

function BusesTile({ buses }) {
  return (
    <>
      <Head name="Шины" meta="mix" />
      <div className="Meters">
        {buses.map((bus) => (
          <div className="Meters__item" key={bus}>
            <div className="Meter" data-meter={bus}>
              <div className="Meter__fill" />
            </div>
            <span>{bus}</span>
          </div>
        ))}
      </div>
    </>
  )
}

function SendTile({ name, meta, param }) {
  return (
    <>
      <Head name={name} meta={meta} />
      <div className="Send">
        <div className="Meter" data-meter={param}>
          <div className="Meter__fill" />
        </div>
      </div>
      <div className="Tile__readout">
        <span data-el="extra">—</span>
      </div>
      <Bar />
    </>
  )
}

function MasterTile() {
  return (
    <>
      <Head name="Выход" meta="master" />
      <div className="Master">
        <div className="Meter Meter--master" data-meter="master">
          <div className="Meter__fill" />
        </div>
        <div className="Master__value" data-el="value">
          −∞
        </div>
      </div>
      <div className="Tile__foot">comp · limit −1 dB</div>
    </>
  )
}

function SystemTile({ id, engine, buses }) {
  switch (id) {
    case 'clock':
      return <ClockTile bpm={engine.patch.meta.bpm} />
    case 'form':
      return <FormTile />
    case 'buses':
      return <BusesTile buses={buses} />
    case 'delay':
      return <SendTile name="Задержка" meta="3/16 · ping-pong" param="delay" />
    case 'reverb':
      return <SendTile name="Реверб" meta="freeverb" param="reverb" />
    case 'master':
      return <MasterTile />
    default:
      return <Head name={id} />
  }
}

export { ModTile, VoiceTile, SystemTile }
