import classnames from 'classnames'
import React, { PureComponent } from 'react'

export default class ToggleButton extends PureComponent {
  constructor(props) {
    super(props)
  }

  render() {
    const { active, handleClick } = this.props

    const classes = classnames({
      ToggleButton: true,
      active: active
    })

    return <div className={classes} onClick={handleClick}></div>
  }
}
