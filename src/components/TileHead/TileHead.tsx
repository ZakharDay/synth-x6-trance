import { PureComponent, type ReactNode } from 'react'

import { classes } from '../../ui/moment.ts'

// Имя и строка подробностей: столбиком у плиток, в строку у широких панелей

type Props = { name?: string; meta?: string; inline?: boolean; className?: string; children?: ReactNode }

export default class TileHead extends PureComponent<Props> {
  render() {
    const { name, meta, inline, className, children } = this.props

    return (
      <div className={classes('TileHead', inline && 'inline', className)}>
        <span className="name">{name}</span>
        {meta && <span className="meta">{meta}</span>}
        {children}
      </div>
    )
  }
}
