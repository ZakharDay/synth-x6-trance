import { Component, createRef } from 'react'

import { describeRolls, normalizeConductor, type RollEvent } from '../../engine/conductor.ts'
import { STEPS_PER_BAR } from '../../engine/sequencer.ts'
import type { VoiceSpec } from '../../schema/sound.ts'
import { rollTitle, t } from '../../ui/labels.ts'
import { classes, type Moment } from '../../ui/moment.ts'
import PanelHead from '../PanelHead/PanelHead.tsx'
import StepGrid, { cellClass, sizeText } from '../StepGrid/StepGrid.tsx'
import Tile, { type TileShell } from '../Tile/Tile.tsx'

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

type Props = { shell: TileShell; voice: string; spec: VoiceSpec; onClose(): void }
type State = { pinned: number | null; shown: number }

export default class RollPanel extends Component<Props, State> {
  engine = this.props.shell.engine
  events = describeRolls(normalizeConductor(this.engine.patch.conductor, this.engine.patch.voices), this.engine.structure, this.props.voice)

  state: State = { pinned: null, shown: 0 }

  cursor = createRef<HTMLDivElement>()
  grid = createRef<StepGrid>()

  // Место такта на карте, %
  x(bar: number): number {
    return (bar / this.engine.structure.cycleBars) * 100
  }

  // Событие, которое идёт сейчас, или ближайшее впереди (по кругу)
  eventAt(bar: number): number {
    const playing = this.events.findIndex(({ from, to }) => bar >= from && bar < to)
    if (playing >= 0) return playing
    return Math.max(0, this.events.findIndex(({ from }) => from > bar))
  }

  draw({ step }: Moment) {
    if (!step || !this.events.length) return
    const { pinned, shown } = this.state
    const bar = (step.step / STEPS_PER_BAR) % this.engine.structure.cycleBars

    if (this.cursor.current) this.cursor.current.style.left = `${this.x(bar)}%`

    const near = this.eventAt(bar)
    if (pinned === null && near !== shown) this.setState({ shown: near })

    const event = this.events[shown]
    if (event) this.grid.current?.setPlayhead(bar >= event.from && bar < event.to ? (bar - event.from) * STEPS_PER_BAR : null)
  }

  handleEvent(index: number) {
    if (this.state.pinned === index) this.setState({ pinned: null })
    else this.setState({ pinned: index, shown: index })
  }

  layerName(layer: string): string {
    const [voice, lane] = layer.split('.') as [string, string | undefined]
    const name = this.engine.patch.voices[voice]?.name ?? voice
    return lane ? `${name} (${t(`lanesShort.${lane}`)})` : name
  }

  renderMark(event: RollEvent, index: number) {
    const { shown, pinned } = this.state
    const from = this.x(event.from)
    const to = this.x(event.to)
    const props = {
      key: index,
      className: classes('mark', index === shown && 'is-shown', index === pinned && 'is-pinned'),
      onClick: () => this.handleEvent(index)
    }

    // Клин: узкий в начале дроби, во всю высоту к переходу
    if (event.kind === 'build') {
      const { key, ...rest } = props
      return <polygon key={key} {...rest} points={`${from},20 ${to},20 ${to},2`} />
    }

    const { key, ...rest } = props
    const top = event.big ? 4 : 10
    return <rect key={key} {...rest} x={from - 0.25} y={top} width={Math.max(0.5, to - from)} height={20 - top} />
  }

  renderMap() {
    return (
      <div className="map">
        {this.engine.structure.phases.map(({ id, name, bars: [from, to] }) => (
          <div key={id} className="section" style={{ left: `${this.x(from)}%`, width: `${this.x(to - from)}%` }}>
            <span>{name}</span>
          </div>
        ))}
        <svg className="marks" viewBox="0 0 100 20" preserveAspectRatio="none">
          {this.events.map((event, i) => this.renderMark(event, i))}
        </svg>
        <div className="cursor" ref={this.cursor} />
      </div>
    )
  }

  renderUnroll(event: RollEvent) {
    const { from, to, length, steps, mute } = event
    const hits = new Map(steps.map((hit) => [hit.step, hit]))

    return (
      <div className="unroll">
        <div className="caption">
          <b>{rollTitle(event)}</b>
          <span>{t('rule.span', { from: +from.toFixed(2), to, size: sizeText(length), hits: steps.length })}</span>
        </div>
        <StepGrid ref={this.grid} wide labels={mute ? [t('rule.hit'), t('rule.mute')] : [t('rule.hit')]} columns={length}>
          {Array.from({ length }, (_, i) => {
            const hit = hits.get(i)
            return (
              <div
                key={i}
                className={cellClass(i, 'hit', hit && 'is-on', hit?.doubled && 'is-doubled')}
                style={{ gridRow: 1, gridColumn: i + 1, '--v': hit?.velocity ?? 0 }}
                title={hit && t('rule.hitTitle', { velocity: hit.velocity.toFixed(2) }) + (hit.doubled ? t('rule.doubled') : '')}
              />
            )
          })}
          {mute && (
            <div className="muted" style={{ gridRow: 2, gridColumn: `${mute.from + 1} / ${length + 1}` }} title={t('rule.muteTitle')}>
              {mute.layers.map((layer) => this.layerName(layer)).join(', ')}
            </div>
          )}
        </StepGrid>
      </div>
    )
  }

  render() {
    const { shell, spec, onClose } = this.props
    const event = this.events[this.state.shown]

    return (
      <Tile {...shell} className="RollPanel panel">
        <PanelHead name={t('rule.title', { name: spec.name })} meta={t('rule.meta')} onClose={onClose} />
        {event ? (
          <>
            {this.renderMap()}
            {this.renderUnroll(event)}
          </>
        ) : (
          <div className="none">{t('rule.none')}</div>
        )}
      </Tile>
    )
  }
}
