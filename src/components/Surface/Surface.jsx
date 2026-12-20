import classnames from 'classnames'
import React, { PureComponent } from 'react'
import { getRectWithoutBorder } from '../../javascript/utilities.js'

export default class Surface extends PureComponent {
  constructor(props) {
    super(props)

    this.state = {
      surface: { top: 0, left: 0, width: 0, height: 0 },
      thumb: { top: 0, left: 0, width: 0, height: 0 }
    }

    this.surface = React.createRef()
    this.thumb = React.createRef()
  }

  componentDidMount() {
    const surfaceBoudingBox = getRectWithoutBorder(this.surface.current)
    const thumbBoundingBox = getRectWithoutBorder(this.thumb.current)

    this.setState({
      surface: {
        top: surfaceBoudingBox.top,
        left: surfaceBoudingBox.left,
        width: surfaceBoudingBox.width,
        height: surfaceBoudingBox.height
      },
      thumb: {
        top: thumbBoundingBox.top,
        left: thumbBoundingBox.left,
        width: thumbBoundingBox.width,
        height: thumbBoundingBox.height
      }
    })
  }

  handleSurfaceActive = () => {
    const { handleSurfaceActive } = this.props
    handleSurfaceActive()
  }

  handleSurfaceValueChange = (e) => {
    const { active, x, y, handleSurfaceValueChange } = this.props
    const { surface, thumb } = this.state
    let updatedX, updatedY

    if (active) {
      const width = surface.width - thumb.width
      const height = surface.height - thumb.height

      const thumbLeft = Math.round(
        (e.clientX - surface.left - thumb.width / 2) / (width / 100)
      )

      const thumbBottom = Math.round(
        (surface.top + height - e.clientY + thumb.height / 2) / (height / 100)
      )

      if (thumbLeft >= 0 && thumbLeft <= 100) {
        updatedX = thumbLeft
      } else if (thumbLeft < 0) {
        updatedX = 0
      } else if (thumbLeft > 100) {
        updatedX = 100
      }

      if (thumbBottom >= 0 && thumbBottom <= 100) {
        updatedY = thumbBottom
      } else if (thumbBottom < 0) {
        updatedY = 0
      } else if (thumbBottom > 100) {
        updatedY = 100
      }

      handleSurfaceValueChange(updatedX, updatedY)
    }
  }

  render() {
    const { active, x, y } = this.props
    const { surface, thumb } = this.state

    const width = surface.width - thumb.width
    const height = surface.height - thumb.height

    const thumbLeft = Math.round((width / 100) * x)
    const thumbBottom = Math.round((height / 100) * y)

    const classes = classnames({
      Surface: true,
      active: active
    })

    const styles = {
      left: thumbLeft + 'px',
      bottom: thumbBottom + 'px'
    }

    return (
      <div
        className={classes}
        ref={this.surface}
        onMouseMove={this.handleSurfaceValueChange}
      >
        <div
          className="thumb"
          style={styles}
          ref={this.thumb}
          onMouseDown={this.handleSurfaceActive}
        />
      </div>
    )
  }
}
