import React, { Component } from 'react'

import { describeArrangement, normalizeConductor } from '../../engine/conductor.ts'
import { createLfo } from '../../types/modulators/lfo.ts'
import { t, rollTitle } from '../labels.ts'

// Карта дирижёра — аранжировка на весь цикл, только просмотр.
// Сверху — секции и кривая энергии с порогами. Ниже — строка на каждый слой:
//   сплошная полоса — слой есть в секции и звучит (яркость — сдвиг громкости
//   секции в дБ), штрих — слой есть в секции, но закрыт порогом энергии,
//   красная штриховка — дирижёр его глушит (конец нарастания, сбивка),
//   у малого и нарастания — события, которые дирижёр играет сам.
// Курсор — текущая позиция в цикле. Всё считается заранее по правилам патча
// (describeArrangement в conductor.js), так что карта совпадает со звуком.


// Слои карты: голоса в порядке стены, у хэтов — обе дорожки
function layersOf(engine) {
  const order = Object.entries(engine.patch.layout?.voices ?? {})
    .sort(([, a], [, b]) => a[1] - b[1] || a[0] - b[0])
    .map(([id]) => id)

  return order.flatMap((voice) => {
    // Дорожки голоса — из описания его типа (у хэтов — closed / open)
    const lanes = engine.voices.find((v) => v.id === voice)?.lanes
    return lanes ? lanes.map((lane) => ({ key: `${voice}.${lane}`, voice, lane })) : [{ key: voice, voice }]
  })
}

// Яркость полосы по сдвигу громкости секции: 0 дБ — полная, −16 — бледная
function levelOpacity(db) {
  return Math.max(0.25, Math.min(1, 0.85 + db / 30))
}

export default class ConductorMap extends Component {
  constructor(props) {
    super(props)

    const { engine } = props
    const { patch, structure } = engine
    this.cycleBars = structure.cycleBars
    this.phases = structure.phases

    const energySpec = patch.modulators.find((m) => m.id === patch.conductor?.energy?.source)
    const lfo = energySpec?.type === 'lfo' ? createLfo(energySpec) : null
    this.energyAt = (bar) => (lfo ? lfo.compute(bar, { depth: energySpec.depth ?? 1 }).value : 1)

    this.layers = layersOf(engine)
    this.map = describeArrangement(normalizeConductor(patch.conductor, patch.voices), structure, this.energyAt, this.layers)
    this.cursor = React.createRef()
  }

  tick(step) {
    if (!step || !this.cursor.current) return
    const bar = (step.step / 16) % this.cycleBars
    this.cursor.current.style.left = `${(bar / this.cycleBars) * 100}%`
  }

  x(bar) {
    return (bar / this.cycleBars) * 100
  }

  labelOf({ key, voice }) {
    const lane = key.split('.')[1]
    const name = this.props.engine.patch.voices[voice]?.name ?? voice
    return lane ? `${name} ${t(`lanesShort.${lane}`)}` : name
  }

  renderEnergy() {
    const points = []
    for (let i = 0; i <= 128; i++) {
      const bar = (i / 128) * this.cycleBars
      points.push(`${this.x(bar).toFixed(2)},${(30 - this.energyAt(bar) * 28).toFixed(2)}`)
    }

    return (
      <svg className="Map__energy" viewBox="0 0 100 31" preserveAspectRatio="none">
        {Object.entries(this.map.gates).map(([key, rule]) =>
          rule.above !== undefined ? (
            <line key={key} className="Map__threshold" x1="0" x2="100" y1={30 - rule.above * 28} y2={30 - rule.above * 28} />
          ) : null
        )}
        <polyline className="Map__curve" points={points.join(' ')} />
      </svg>
    )
  }

  renderRow(row) {
    const tip = (text) => <title>{text}</title>

    return (
      <svg className="Map__row" viewBox="0 0 100 10" preserveAspectRatio="none">
        {row.runs.map((run, i) => (
          <rect
            key={`r${i}`}
            className={`Map__run Map__run--${run.state}`}
            x={this.x(run.from)}
            y="1"
            width={this.x(run.to - run.from)}
            height="8"
            style={{ opacity: run.state === 'on' ? levelOpacity(run.level) : undefined }}
          >
            {tip(
              t(run.state === 'on' ? 'map.runOn' : 'map.runGated', { from: run.from, to: run.to, value: row.gate?.above }) +
                (run.level ? t('map.level', { level: run.level }) : '')
            )}
          </rect>
        ))}
        {row.events.map((event, i) => (
          <rect
            key={`e${i}`}
            className={`Map__event Map__event--${event.kind}`}
            x={this.x(event.from)}
            y="1"
            width={Math.max(0.35, this.x(event.to - event.from))}
            height="8"
          >
            {tip(t('map.eventSpan', { from: +event.from.toFixed(2), to: event.to, title: rollTitle(event) }))}
          </rect>
        ))}
        {row.mutes.map((mute, i) => (
          <rect key={`m${i}`} className="Map__mute" x={this.x(mute.from)} y="0" width={Math.max(0.35, this.x(mute.to - mute.from))} height="10">
            {tip(t('map.muteSpan', { from: +mute.from.toFixed(2), to: mute.to }))}
          </rect>
        ))}
      </svg>
    )
  }

  render() {
    const { onClose } = this.props
    const gates = Object.entries(this.map.gates)
      .map(([key, rule]) => `${key.split('.')[0]} ${rule.above}`)
      .join(' · ')

    return (
      <>
        <div className="Seq__head">
          <span className="Tile__name">{t('map.title')}</span>
          <span className="Tile__meta">{t('map.meta', { bars: this.cycleBars })}</span>
          <span className="Map__legend">
            <i className="is-on" /> {t('map.on')} <i className="is-gated" /> {t('map.gated')} <i className="is-mute" /> {t('map.muted')}
            <i className="is-event" /> {t('map.event')}
          </span>
          <div className="Seq__actions">
            {onClose && (
              <button type="button" className="Seq__action" title={t('sequencer.close')} onClick={onClose}>
                ×
              </button>
            )}
          </div>
        </div>

        <div className="Map">
          <div className="Map__labels">
            <span className="Map__label Map__label--sections">{t('map.sections')}</span>
            <span className="Map__label Map__label--energy" title={t('map.thresholds', { list: gates })}>
              {t('map.energy')}
            </span>
            {this.map.rows.map((row) => (
              <span key={row.key} className="Map__label" title={row.gate ? t('map.playsAbove', { value: row.gate.above }) : undefined}>
                {this.labelOf(row)}
                {row.gate && <em> E&gt;{row.gate.above}</em>}
              </span>
            ))}
          </div>

          <div className="Map__lanes">
            <div className="Map__sections">
              {this.phases.map((phase) => (
                <div
                  key={phase.id}
                  className="Map__section"
                  style={{ left: `${this.x(phase.bars[0])}%`, width: `${this.x(phase.bars[1] - phase.bars[0])}%` }}
                >
                  {phase.name}
                </div>
              ))}
            </div>
            {this.renderEnergy()}
            {this.map.rows.map((row) => (
              <React.Fragment key={row.key}>{this.renderRow(row)}</React.Fragment>
            ))}
            {this.phases.slice(1).map((phase) => (
              <div key={phase.id} className="Map__boundary" style={{ left: `${this.x(phase.bars[0])}%` }} />
            ))}
            <div className="Map__cursor" ref={this.cursor} />
          </div>
        </div>
      </>
    )
  }
}
