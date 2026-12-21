import { createRef, PureComponent } from 'react'

import type { Engine } from '../../engine/engine.ts'
import type { Moment } from '../../ui/moment.ts'
import Caption from '../Caption/Caption.tsx'
import SectionStrip from '../SectionStrip/SectionStrip.tsx'

// Липкая панель на всю ширину окна: название, позиция и полоса секций.
// Появляется при прокрутке, когда плитка дирижёра ушла вверх

type Props = { engine: Engine }

export default class StickyBar extends PureComponent<Props> {
  root = createRef<HTMLDivElement>()
  caption = createRef<Caption>()
  strip = createRef<SectionStrip>()

  setShown(shown: boolean) {
    this.root.current?.classList.toggle('is-shown', shown)
  }

  draw(moment: Moment) {
    this.caption.current?.draw(moment)
    this.strip.current?.draw(moment)
  }

  render() {
    const { engine } = this.props

    return (
      <div className="StickyBar" ref={this.root}>
        <Caption ref={this.caption} engine={engine} position />
        <SectionStrip ref={this.strip} engine={engine} />
      </div>
    )
  }
}
