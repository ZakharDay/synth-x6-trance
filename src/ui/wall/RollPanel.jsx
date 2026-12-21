import React, { Component } from 'react'

import { describeRolls, normalizeConductor } from '../../engine/conductor.ts'
import { t, rollTitle } from '../labels.ts'

// Панель голоса, которым управляет дирижёр (малый барабан): у него нет
// паттерна, есть правило — дробь в нарастаниях и сбивки в конце фраз.
// Только просмотр.
//
// Карта: весь цикл, секции фоном; нарастания — клинья, которые сгущаются
// к переходу, сбивки — засечки (длинные — выше). Курсор — позиция в цикле.
// Развёртка: шаги выбранного события, как их считает правило; яркость —
// громкость, двойная клетка — тридцать вторые; ниже — что глушится.
// Открыто текущее или ближайшее событие; клик по событию на карте
// закрепляет его, повторный клик — снова следить.

const STEPS_PER_BAR = 16

export default class RollPanel extends Component {
  constructor(props) {
    super(props)

    const { engine, voice } = props
    this.cycleBars = engine.structure.cycleBars
    this.phases = engine.structure.phases
    this.events = describeRolls(normalizeConductor(engine.patch.conductor, engine.patch.voices), engine.structure, voice)

    this.state = { pinned: null, shown: this.events.length ? 0 : null }

    this.cursor = React.createRef()
    this.playhead = React.createRef()
    this.current = null
  }

  // Событие, которое идёт сейчас, или ближайшее впереди (по кругу)
  eventAt(cycleBar) {
    const playing = this.events.findIndex((e) => cycleBar >= e.from && cycleBar < e.to)
    if (playing >= 0) return { index: playing, playing: true }
    const next = this.events.findIndex((e) => e.from > cycleBar)
    return { index: next >= 0 ? next : 0, playing: false }
  }

  // Вызывается из цикла кадров стены
  tick(step) {
    if (!step || !this.events.length) return
    const cycleBar = (step.step / STEPS_PER_BAR) % this.cycleBars

    if (this.cursor.current) this.cursor.current.style.left = `${(cycleBar / this.cycleBars) * 100}%`

    const { index, playing } = this.eventAt(cycleBar)
    if (this.state.pinned === null && index !== this.state.shown) this.setState({ shown: index })

    const shown = this.events[this.state.shown]
    const head = this.playhead.current
    if (head && shown) {
      const inside = cycleBar >= shown.from && cycleBar < shown.to
      head.style.opacity = inside ? 1 : 0
      if (inside) head.style.left = `${(((cycleBar - shown.from) * STEPS_PER_BAR) / shown.length) * 100}%`
    }

    this.current = playing ? index : null
  }

  handleEvent = (index) => {
    if (this.state.pinned === index) this.setState({ pinned: null })
    else this.setState({ pinned: index, shown: index })
  }

  layerName(layer) {
    const [voice, lane] = layer.split('.')
    const name = this.props.engine.patch.voices[voice]?.name ?? voice
    return lane ? `${name} (${t(`lanesShort.${lane}`)})` : name
  }

  renderMap() {
    const { shown, pinned } = this.state
    const x = (bar) => (bar / this.cycleBars) * 100

    return (
      <div className="Roll__map">
        {this.phases.map((phase) => (
          <div
            key={phase.id}
            className="Roll__phase"
            style={{ left: `${x(phase.bars[0])}%`, width: `${x(phase.bars[1] - phase.bars[0])}%` }}
          >
            <span>{phase.name}</span>
          </div>
        ))}
        <svg className="Roll__marks" viewBox="0 0 100 20" preserveAspectRatio="none">
          {this.events.map((event, i) => {
            const cls = `Roll__mark Roll__mark--${event.kind} ${i === shown ? 'is-shown' : ''} ${i === pinned ? 'is-pinned' : ''}`
            if (event.kind === 'build') {
              // Клин: узкий в начале дроби, во всю высоту к переходу
              const points = `${x(event.from)},20 ${x(event.to)},20 ${x(event.to)},2`
              return <polygon key={i} className={cls} points={points} onClick={() => this.handleEvent(i)} />
            }
            const top = event.big ? 4 : 10
            return (
              <rect
                key={i}
                className={cls}
                x={x(event.from) - 0.25}
                y={top}
                width={Math.max(0.5, x(event.to - event.from))}
                height={20 - top}
                onClick={() => this.handleEvent(i)}
              />
            )
          })}
        </svg>
        <div className="Roll__cursor" ref={this.cursor} />
      </div>
    )
  }

  renderUnroll() {
    const event = this.events[this.state.shown]
    if (!event) return null

    const bars = event.length / STEPS_PER_BAR
    const size = bars >= 1 ? t('wall.bars', { bars }) : `${event.length}/16`
    const hits = new Map(event.steps.map((s) => [s.step, s]))

    return (
      <div className="Roll__unroll">
        <div className="Roll__caption">
          <b>{rollTitle(event)}</b>
          <span>
            {t('rule.span', { from: +event.from.toFixed(2), to: event.to, size, hits: event.steps.length })}
          </span>
        </div>
        <div className="Roll__rows">
          <div className="Seq__labels Seq__labels--wide">
            <span>{t('rule.hit')}</span>
            {event.mute && <span>{t('rule.mute')}</span>}
          </div>
          <div
            className="Seq__grid"
            style={{ gridTemplateColumns: `repeat(${event.length}, 1fr)`, gridTemplateRows: `repeat(${event.mute ? 2 : 1}, 1fr)` }}
          >
            {Array.from({ length: event.length }, (_, i) => {
              const hit = hits.get(i)
              return (
                <div
                  key={`h${i}`}
                  className={`Seq__cell Roll__hit ${i % 4 === 0 ? 'is-beat' : ''} ${i % 16 === 0 && i > 0 ? 'is-bar' : ''} ${hit ? 'is-on' : ''} ${hit?.doubled ? 'is-doubled' : ''}`}
                  style={{ gridRow: 1, gridColumn: i + 1, '--v': hit ? hit.velocity : 0 }}
                  title={hit ? t('rule.hitTitle', { velocity: hit.velocity.toFixed(2) }) + (hit.doubled ? t('rule.doubled') : '') : undefined}
                />
              )
            })}
            {event.mute && (
              <div
                className="Roll__mute"
                style={{ gridRow: 2, gridColumn: `${event.mute.from + 1} / ${event.length + 1}` }}
                title={t('rule.muteTitle')}
              >
                {event.mute.layers.map((layer) => this.layerName(layer)).join(', ')}
              </div>
            )}
            <div className="Seq__playhead" ref={this.playhead} style={{ width: `${100 / event.length}%` }} />
          </div>
        </div>
      </div>
    )
  }

  render() {
    const { spec, onClose } = this.props

    return (
      <>
        <div className="Seq__head">
          <span className="Tile__name">{t('rule.title', { name: spec?.name })}</span>
          <span className="Tile__meta">{t('rule.meta')}</span>
          <div className="Seq__actions">
            {onClose && (
              <button type="button" className="Seq__action" title={t('sequencer.close')} onClick={onClose}>
                ×
              </button>
            )}
          </div>
        </div>
        {this.events.length ? (
          <>
            {this.renderMap()}
            {this.renderUnroll()}
          </>
        ) : (
          <div className="Tile__meta">{t('rule.none')}</div>
        )}
      </>
    )
  }
}
