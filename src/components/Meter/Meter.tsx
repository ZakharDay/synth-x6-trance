import { createRef, PureComponent } from 'react'

import { classes } from '../../ui/moment.ts'

// Полоска уровня: столбик снизу вверх или горизонтальная.
// Цвет задаёт родитель переменной --meter

type Props = { horizontal?: boolean }

export default class Meter extends PureComponent<Props> {
  root = createRef<HTMLDivElement>()

  // Уровень 0…1
  set(value: number) {
    this.root.current?.style.setProperty('--v', value.toFixed(3))
  }

  render() {
    return (
      <div className={classes('Meter', this.props.horizontal && 'horizontal')} ref={this.root}>
        <div className="fill" />
      </div>
    )
  }
}
