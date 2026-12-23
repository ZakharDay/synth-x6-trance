import { createRef, PureComponent } from 'react'

import type { Engine } from '../../engine/engine.ts'
import Help from '../Help/Help.tsx'
import { positionText, setText, type Moment } from '../../ui/moment.ts'

// Подпись патча: имя системы, версия, название; справа — где мы в форме или
// значок с инструкцией

type Props = { engine: Engine; position?: boolean; help?: boolean }

export default class Caption extends PureComponent<Props> {
  position = createRef<HTMLSpanElement>()

  draw({ frame }: Moment) {
    if (frame) setText(this.position.current, positionText(frame))
  }

  render() {
    const { engine, position, help } = this.props
    const { id, title } = engine.patch.meta

    return (
      <div className="Caption">
        <span>
          web-synth-system{' '}
          <i>
            {id} · {title}
          </i>
        </span>
        {position && <span ref={this.position}>—</span>}
        {help && <Help engine={engine} />}
      </div>
    )
  }
}
