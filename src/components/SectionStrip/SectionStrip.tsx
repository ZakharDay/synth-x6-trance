import { createRef, PureComponent } from 'react'

import type { Engine } from '../../engine/engine.ts'
import { t } from '../../ui/labels.ts'
import type { Moment } from '../../ui/moment.ts'

// Полоса секций с курсором: клик — переход к началу секции в текущем цикле

type Props = { engine: Engine }

export default class SectionStrip extends PureComponent<Props> {
  root = createRef<HTMLDivElement>()
  track = createRef<HTMLDivElement>()

  draw({ frame }: Moment) {
    if (!frame) return
    const { cycleProgress, phaseIndex } = frame.structure
    this.root.current?.style.setProperty('--cycle', cycleProgress.toFixed(4))
    Array.from(this.track.current?.children ?? []).forEach((segment, i) => segment.classList.toggle('is-current', i === phaseIndex))
  }

  handleClick(bar: number) {
    const { engine } = this.props
    const cycle = engine.currentFrame()?.structure.cycle ?? 0
    engine.seek(cycle * engine.structure.cycleBars + bar)
  }

  render() {
    const { phases, cycleBars } = this.props.engine.structure

    return (
      <div className="SectionStrip" ref={this.root}>
        <div className="track" ref={this.track}>
          {phases.map(({ id, name, bars: [from, to] }) => (
            <div
              key={id}
              className="segment"
              title={t('wall.jumpToSection', { name })}
              style={{ flexGrow: to - from }}
              onClick={() => this.handleClick(from)}
            >
              <span>{name}</span>
            </div>
          ))}
        </div>
        <div className="cursor" />
        <div className="scale">
          <span>0</span>
          <span>{cycleBars} bar</span>
        </div>
      </div>
    )
  }
}
