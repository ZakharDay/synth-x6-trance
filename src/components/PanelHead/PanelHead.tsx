import { PureComponent, type ReactNode } from 'react'

import { t } from '../../ui/labels.ts'
import SmallButton from '../SmallButton/SmallButton.tsx'
import TileHead from '../TileHead/TileHead.tsx'

// Заголовок раскрытой панели: имя, подробности, действия и закрытие справа

type Props = { name: string; meta: string; actions?: ReactNode; children?: ReactNode; onClose(): void }

export default class PanelHead extends PureComponent<Props> {
  render() {
    const { name, meta, actions, children, onClose } = this.props

    return (
      <TileHead inline className="PanelHead" name={name} meta={meta}>
        {children}
        <div className="actions">
          {actions}
          <SmallButton outlined title={t('sequencer.close')} onClick={onClose}>
            ×
          </SmallButton>
        </div>
      </TileHead>
    )
  }
}
