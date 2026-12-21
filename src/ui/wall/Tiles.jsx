import React from 'react'

import { shapes } from '../../types/modulators/lfo.js'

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

// Цикл энергии: кривая энергии E за весь цикл, курсор — где мы сейчас,
// пунктиры — пороги, по которым дирижёр открывает слои
const BREATH_W = 100
const BREATH_H = 56

function breathY(value) {
  return BREATH_H - 2 - value * (BREATH_H - 6)
}

function BreathTile({ spec, gates = {} }) {
  const shape = shapes[spec.shape] ?? shapes.sine
  const points = []
  for (let i = 0; i <= 64; i++) {
    const raw = i / 64 + (spec.phase ?? 0)
    const value = shape(raw - Math.floor(raw))
    points.push(`${((i / 64) * BREATH_W).toFixed(1)},${breathY(value).toFixed(1)}`)
  }

  const thresholds = Object.entries(gates)
    .filter(([, rule]) => rule.above !== undefined)
    .map(([layer, rule]) => ({ layer: layer.split('.')[0], value: rule.above }))

  return (
    <>
      <Head name={spec.name} meta={`${formatBars(spec.period)} · E 0…1`} />
      <svg className="Breath" viewBox={`0 0 ${BREATH_W} ${BREATH_H}`} preserveAspectRatio="none">
        {thresholds.map(({ layer, value }) => (
          <g key={layer} className="Breath__gate">
            <line x1="0" x2={BREATH_W} y1={breathY(value)} y2={breathY(value)} />
          </g>
        ))}
        <polyline className="Breath__curve" points={points.join(' ')} />
        <line className="Breath__cursor" data-el="cursor" x1="0" x2="0" y1="0" y2={BREATH_H} />
      </svg>
      <div className="Breath__gates">
        {thresholds.map(({ layer, value }) => (
          <span key={layer} title={`дирижёр открывает ${layer} при E > ${value}`}>
            {layer} {value}
          </span>
        ))}
      </div>
      <div className="Tile__readout">
        <span data-el="value">—</span>
      </div>
      <Bar />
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
        {/* У S&H — что он выбирает; у аудио-LFO сюда пишется частота */}
        <span className="Tile__extra" data-el="extra">
          {spec.type === 'sampleHold' ? spec.label : null}
        </span>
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
        {/* Если петля задаёт ноты, здесь видно, какую ноту она даёт сейчас */}
        <span className="Tile__extra" data-el="extra">
          {spec.label}
        </span>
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

function ModTile({ spec, gates }) {
  if (spec.id === 'breath') return <BreathTile spec={spec} gates={gates} />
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
      <div className="Tile__foot" data-el="foot">
        {spec.channel?.bus ?? 'master'}
      </div>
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

// Дирижёр: полоса секций с курсором (клик — переход), текущая секция,
// грув, аккорд, режим (нарастание, сбивка) и энергия цикла. Кабели от него
// идут к голосам, которыми он управляет сам
function ConductorTile({ strip }) {
  return (
    <>
      <div className="Cond__head">
        <span className="Tile__name">Дирижёр</span>
        <span className="Tile__meta">conductor · секции, пороги энергии, нарастания, сбивки</span>
        <span className="Cond__position" data-caption-position>
          —
        </span>
      </div>
      {strip}
      <div className="Cond__row">
        <span>секция</span>
        <b data-el="phase-name">—</b>
        <span>грув</span>
        <b data-el="groove">—</b>
        <span>аккорд</span>
        <b data-el="chord">—</b>
        <span className="Form__mode" data-el="mode" />
        <span className="Cond__energy">энергия</span>
        <b data-el="value">—</b>
      </div>
      <Bar />
    </>
  )
}

function FormTile() {
  return (
    <>
      <Head name="Секция" meta="conductor" />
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

// Шкала фейдера канала: −40…0 дБ снизу вверх
const FADER_FLOOR = -40

function faderPosition(db) {
  return Math.min(1, Math.max(0, (db - FADER_FLOOR) / -FADER_FLOOR))
}

// Полоса канала голоса: уровень, фейдер (метка автора и текущая громкость
// после дирижёра), панорама, отправки, состояние и кнопка mute
function ChannelTile({ spec, onMute }) {
  const author = spec.channel?.volume ?? 0
  const sends = spec.channel?.sends ?? {}

  return (
    <>
      <div className="Chan__name">{spec.name}</div>
      <div className="Chan__db" data-el="value">
        —
      </div>
      <div className="Chan__fader">
        <div className="Chan__meter" data-el="meter">
          <div className="Chan__meterFill" />
        </div>
        <div className="Chan__track">
          <div
            className="Chan__mark Chan__mark--author"
            style={{ bottom: `${faderPosition(author) * 100}%` }}
            title={`громкость в патче ${author} дБ`}
          />
          <div className="Chan__mark Chan__mark--live" data-el="fader" />
        </div>
      </div>
      <div className="Chan__pan" title="панорама">
        <div className="Chan__panDot" data-el="pan" />
      </div>
      <div className="Chan__sends">
        {['delay', 'reverb'].map((name) => (
          <div
            key={name}
            className={`Chan__send ${sends[name] === undefined ? 'is-off' : ''}`}
            title={sends[name] === undefined ? `${name}: нет отправки` : `${name} ${sends[name]} дБ`}
            style={{ '--v': sends[name] === undefined ? 0 : faderPosition(sends[name]) }}
          >
            <span>{name === 'delay' ? 'd' : 'r'}</span>
            <i />
          </div>
        ))}
      </div>
      <div className="Chan__state" data-el="state">
        —
      </div>
      <button type="button" className="Chan__mute" data-el="mute" title="выключить канал (mute)" onClick={onMute}>
        M
      </button>
    </>
  )
}

// Полоса шины — как полоса канала: имя в две строки, уровень, фейдер
// шины, sidechain (если есть), состояние и кнопка mute
function BusTile({ id, spec, sidechain, onMute }) {
  const ducked = sidechain?.buses?.includes(id)
  const volume = spec?.volume ?? 0

  return (
    <>
      <div className="Chan__name Chan__name--two">
        <span>Шина</span>
        <span>{id}</span>
      </div>
      <div className="Chan__db" data-el="value">
        —
      </div>
      <div className="Chan__fader">
        <div className="Chan__meter" data-el="meter">
          <div className="Chan__meterFill" />
        </div>
        <div className="Chan__track">
          <div
            className="Chan__mark Chan__mark--author"
            style={{ bottom: `${faderPosition(volume) * 100}%` }}
            title={`громкость шины в патче ${volume} дБ`}
          />
          <div className="Chan__mark Chan__mark--live" data-el="fader" />
        </div>
      </div>
      <div className="Chan__note" title={ducked ? `шина приседает от каждого удара ${sidechain.source} на ${Math.round(sidechain.depth * 100)}%` : undefined}>
        {ducked ? `sc ← ${sidechain.source} ${Math.round(sidechain.depth * 100)}%` : '\u00a0'}
      </div>
      <div className="Chan__state" data-el="state">
        —
      </div>
      <button type="button" className="Chan__mute" data-el="mute" title="выключить шину (mute)" onClick={onMute}>
        M
      </button>
    </>
  )
}

// Возврат send-эффекта: сверху полоса как у шины (громкость возврата,
// уровень, фейдер с меткой из патча), снизу — ручки эффекта, как ручки
// параметров на плитках голосов. Задержка: обратная связь и срез верхов;
// реверб: размер комнаты и демпфирование. Ручки показывают живое значение.
const RETURN_KNOBS = {
  delay: ['fb', 'lp'],
  reverb: ['size', 'damp']
}

function ReturnTile({ name, author, onMute }) {
  return (
    <>
      <div className="Chan__name Chan__name--two">
        <span>Возврат</span>
        <span>{name}</span>
      </div>
      <div className="Chan__db" data-el="value">
        —
      </div>
      <div className="Chan__fader">
        <div className="Chan__meter" data-el="meter">
          <div className="Chan__meterFill" />
        </div>
        <div className="Chan__track">
          <div
            className="Chan__mark Chan__mark--author"
            style={{ bottom: `${faderPosition(author) * 100}%` }}
            title={`громкость возврата в патче ${author} дБ`}
          />
          <div className="Chan__mark Chan__mark--live" data-el="fader" />
        </div>
      </div>
      <div className="Voice__params Ret__knobs">
        {RETURN_KNOBS[name].map((label, i) => (
          <div className="Knob" key={label} data-el={`title-${i}`}>
            <svg viewBox="-12 -12 24 24">
              <circle className="Knob__track" r="9" pathLength="100" />
              <circle className="Knob__value" r="9" pathLength="100" data-el={`knob-${i}`} />
            </svg>
            <span>{label}</span>
          </div>
        ))}
      </div>
      <button type="button" className="Chan__mute" data-el="mute" title="выключить возврат (mute)" onClick={onMute}>
        M
      </button>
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

// Выход: уровень, а справа — цепочка мастера: компрессор и лимитер.
// У каждого — настройки и полоска «насколько сейчас поджимает» (дБ)
function MasterTile({ master = {} }) {
  const comp = master.compressor ?? {}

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
        <div className="Master__chain">
          <div className="Dyn">
            <div className="Dyn__head">
              <b>comp</b>
              <span data-el="comp-gr">0.0 dB</span>
            </div>
            <div className="Dyn__bar">
              <i data-el="comp-bar" />
            </div>
            <div className="Dyn__params">
              {comp.threshold ?? -14} dB · {comp.ratio ?? 2.5}:1 · {Math.round((comp.attack ?? 0.01) * 1000)}/{Math.round((comp.release ?? 0.15) * 1000)} ms
            </div>
          </div>
          <div className="Dyn">
            <div className="Dyn__head">
              <b>limit</b>
              <span data-el="limit-gr">0.0 dB</span>
            </div>
            <div className="Dyn__bar">
              <i data-el="limit-bar" />
            </div>
            <div className="Dyn__params">{master.limiter ?? -1} dB</div>
          </div>
        </div>
      </div>
      <div className="Tile__foot">громкость {master.volume ?? 0} dB → comp → limit</div>
    </>
  )
}

function SystemTile({ id, engine, buses, onMute }) {
  switch (id) {
    case 'clock':
      return <ClockTile bpm={engine.patch.meta.bpm} />
    case 'form':
      return <FormTile />
    case 'delay':
    case 'reverb':
      return <ReturnTile name={id} author={engine.patch.mix?.sends?.[id]?.volume ?? 0} onMute={onMute} />
    case 'master':
      return <MasterTile master={engine.patch.mix?.master} />
    default:
      return <Head name={id} />
  }
}

export { ModTile, VoiceTile, SystemTile, ChannelTile, BusTile, ConductorTile, faderPosition }
