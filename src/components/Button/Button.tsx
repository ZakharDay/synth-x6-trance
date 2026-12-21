import classnames from 'classnames'
import { PureComponent } from 'react'

type Props = { text: string; disabled?: boolean; handleClick(): void }

export default class Button extends PureComponent<Props> {
  render() {
    const { text, disabled, handleClick } = this.props

    return (
      <div className={classnames('Button', { disabled })} onClick={handleClick}>
        {text}
      </div>
    )
  }
}
