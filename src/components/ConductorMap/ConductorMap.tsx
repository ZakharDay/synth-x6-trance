import { Component, createRef } from 'react'

import { describeArrangement, normalizeConductor, type MapRow } from '../../engine/conductor.ts'
import type { Engine } from '../../engine/engine.ts'
import { STEPS_PER_BAR } from '../../engine/sequencer.ts'
import { createModulator } from '../../types/modulators/index.ts'
import { rollTitle, t } from '../../ui/labels.ts'
import type { Moment } from '../../ui/moment.ts'
import PanelHead from '../PanelHead/PanelHead.tsx'
import Tile, { type TileShell } from '../Tile/Tile.tsx'

// Карта дирижёра — аранжировка на весь цикл, только просмотр.
// Сверху — секции и кривая энергии с порогами. Ниже — строка на каждый слой:
//   сплошная полоса — слой есть в секции и звучит (яркость — сдвиг громкости
//   секции в дБ), штрих — слой есть в секции, но закрыт порогом энергии,
//   красная штриховка — дирижёр его глушит (конец нарастания, сбивка),
//   у малого и нарастания — события, которые дирижёр играет сам.
// Курсор — текущая позиция в цикле. Всё считается заранее по правилам патча
// (describeArrangement в conductor.ts), так что карта совпадает со звуком.

// Слои карты: голоса в порядке стены, у хэтов — обе дорожки
function layersOf({ patch, voices }: Engine): { key: string; voice: string }[] {
  const order = Object.entries(patch.layout.voices ?? {})
    .sort(([, a], [, b]) => a[1] - b[1] || a[0] - b[0])
    .map(([id]) => id)

  return order.flatMap((voice) => {
    const lanes = voices.find(({ id }) => id === voice)?.lanes
    return lanes ? lanes.map((lane) => ({ key: `${voice}.${lane}`, voice })) : [{ key: voice, voice }]
  })
}

// Энергия по ходу цикла. Считаем её, только если это LFO: он зависит лишь от
// времени. Без него карта показывает слои так, будто все пороги открыты
function energyOf({ patch, seed }: Engine): (bar: number) => number {
  const spec = patch.modulators.find(({ id }) => id === patch.conductor?.energy?.source)
  if (spec?.type !== 'lfo') return () => 1
  const lfo = createModulator(spec, { seed })
  return (bar) => lfo.compute(bar, lfo.params, {}, 0).value
}

// Яркость полосы по сдвигу громкости секции: 0 дБ — полная, −16 — бледная
function levelOpacity(db: number): number {
  return Math.max(0.25, Math.min(1, 0.85 + db / 30))
}

type Props = { shell: TileShell; onClose(): void }

export default class ConductorMap extends Component<Props> {
  engine = this.props.shell.engine
  energyAt = energyOf(this.engine)
  map = describeArrangement(
    normalizeConductor(this.engine.patch.conductor, this.engine.patch.voices),
    this.engine.structure,
    this.energyAt,
    layersOf(this.engine)
  )
  // Пороги «звучит выше»: слой → энергия
  thresholds = Object.entries(this.map.gates).flatMap(([layer, rule]) => ('above' in rule ? [{ layer, value: rule.above }] : []))

  cursor = createRef<HTMLDivElement>()

  draw({ step }: Moment) {
    if (!step || !this.cursor.current) return
    this.cursor.current.style.left = `${this.x((step.step / STEPS_PER_BAR) % this.engine.structure.cycleBars)}%`
  }

  // Место такта на карте, %
  x(bar: number): number {
    return (bar / this.engine.structure.cycleBars) * 100
  }

  labelOf({ key, voice }: MapRow): string {
    const lane = key.split('.')[1]
    const name = this.engine.patch.voices[voice]?.name ?? voice
    return lane ? `${name} ${t(`lanesShort.${lane}`)}` : name
  }

  renderEnergy() {
    const { cycleBars } = this.engine.structure
    const yOf = (value: number) => 30 - value * 28
    const points = Array.from({ length: 129 }, (_, i) => {
      const bar = (i / 128) * cycleBars
      return `${this.x(bar).toFixed(2)},${yOf(this.energyAt(bar)).toFixed(2)}`
    })

    return (
      <svg className="energy" viewBox="0 0 100 31" preserveAspectRatio="none">
        {this.thresholds.map(({ layer, value }) => (
          <line key={layer} className="threshold" x1="0" x2="100" y1={yOf(value)} y2={yOf(value)} />
        ))}
        <polyline className="curve" points={points.join(' ')} />
      </svg>
    )
  }

  renderRow(row: MapRow) {
    const width = (from: number, to: number) => Math.max(0.35, this.x(to - from))
    const above = row.gate && 'above' in row.gate ? row.gate.above : undefined

    return (
      <svg key={row.key} className="row" viewBox="0 0 100 10" preserveAspectRatio="none">
        {row.runs.map(({ from, to, state, level }, i) => (
          <rect
            key={`r${i}`}
            className={`run ${state}`}
            x={this.x(from)}
            y="1"
            width={this.x(to - from)}
            height="8"
            style={{ opacity: state === 'on' ? levelOpacity(level) : undefined }}
          >
            <title>{t(state === 'on' ? 'map.runOn' : 'map.runGated', { from, to, value: above }) + (level ? t('map.level', { level }) : '')}</title>
          </rect>
        ))}
        {row.events.map((event, i) => (
          <rect key={`e${i}`} className={`event ${event.kind}`} x={this.x(event.from)} y="1" width={width(event.from, event.to)} height="8">
            <title>{t('map.eventSpan', { from: +event.from.toFixed(2), to: event.to, title: rollTitle(event) })}</title>
          </rect>
        ))}
        {row.mutes.map(({ from, to }, i) => (
          <rect key={`m${i}`} className="muted" x={this.x(from)} y="0" width={width(from, to)} height="10">
            <title>{t('map.muteSpan', { from: +from.toFixed(2), to })}</title>
          </rect>
        ))}
      </svg>
    )
  }

  renderLabel(row: MapRow) {
    const above = row.gate && 'above' in row.gate ? row.gate.above : undefined

    return (
      <span key={row.key} className="label" title={above === undefined ? undefined : t('map.playsAbove', { value: above })}>
        {this.labelOf(row)}
        {above !== undefined && <em> E&gt;{above}</em>}
      </span>
    )
  }

  render() {
    const { shell, onClose } = this.props
    const { phases, cycleBars } = this.engine.structure
    const list = this.thresholds.map(({ layer, value }) => `${layer.split('.')[0]} ${value}`).join(' · ')

    return (
      <Tile {...shell} className="ConductorMap panel">
        <PanelHead name={t('map.title')} meta={t('map.meta', { bars: cycleBars })} onClose={onClose}>
          <span className="legend">
            <i className="on" /> {t('map.on')} <i className="gated" /> {t('map.gated')} <i className="muted" /> {t('map.muted')}
            <i className="event" /> {t('map.event')}
          </span>
        </PanelHead>

        <div className="map">
          <div className="labels">
            <span className="label sections">{t('map.sections')}</span>
            <span className="label energy" title={t('map.thresholds', { list })}>
              {t('map.energy')}
            </span>
            {this.map.rows.map((row) => this.renderLabel(row))}
          </div>

          <div className="lanes">
            <div className="names">
              {phases.map(({ id, name, bars: [from, to] }) => (
                <div key={id} className="name" style={{ left: `${this.x(from)}%`, width: `${this.x(to - from)}%` }}>
                  {name}
                </div>
              ))}
            </div>
            {this.renderEnergy()}
            {this.map.rows.map((row) => this.renderRow(row))}
            {phases.slice(1).map(({ id, bars: [from] }) => (
              <div key={id} className="boundary" style={{ left: `${this.x(from)}%` }} />
            ))}
            <div className="cursor" ref={this.cursor} />
          </div>
        </div>
      </Tile>
    )
  }
}
