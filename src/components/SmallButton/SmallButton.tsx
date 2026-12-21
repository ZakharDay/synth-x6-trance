import { PureComponent, type ButtonHTMLAttributes } from 'react'

import { classes } from '../../ui/moment.ts'

// Мелкая текстовая кнопка панелей: вкладки, инструменты, действия

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { selected?: boolean; outlined?: boolean }

export default class SmallButton extends PureComponent<Props> {
  render() {
    const { selected, outlined, className, ...rest } = this.props

    return <button type="button" className={classes('SmallButton', outlined && 'outlined', selected && 'is-selected', className)} {...rest} />
  }
}
