import React, { PureComponent } from 'react'

import { init } from '../javascript/controller.js'
import { getDrumsStore } from '../javascript/store.js'

import Button from '../components/Button/Button.jsx'
import ToggleButtonSet from '../components/ToggleButtonSet/ToggleButtonSet.jsx'
import Surface from '../components/Surface/Surface.jsx'
import ToggleButton from '../components/ToggleButton/ToggleButton.jsx'

export default class Container extends PureComponent {
  constructor(props) {
    super(props)

    const { drums, effects, controls } = props

    const drumsState = []
    const effectsState = []
    const controlsState = []

    drums.forEach((drum) => {
      drumsState.push({
        sequences: drum.sequences,
        current: 0
      })
    })

    effects.forEach((effect) => {
      effectsState.push({
        active: false,
        x: effect.x,
        y: effect.y
      })
    })

    controls.forEach(() => {
      controlsState.push({
        muted: false
      })
    })

    this.state = {
      room: 'start',
      drums: drumsState,
      effects: effectsState,
      controls: controlsState
    }
  }

  componentDidMount() {
    document.body.addEventListener('mouseup', () => {
      this.handleSurfacesInactive()
    })
  }

  handleSurfaceActive = (index) => {
    const effects = structuredClone(this.state.effects)

    effects.forEach((effect, i) => {
      if (i == index) {
        effect.active = true
      }
    })

    this.setState({ effects })
  }

  handleSurfacesInactive = () => {
    const effects = structuredClone(this.state.effects)

    effects.forEach((effect) => {
      effect.active = false
    })

    this.setState({ effects })
  }

  handleSurfaceValueChange = (index, x, y) => {
    const { update } = this.props.effects[index]
    const effects = structuredClone(this.state.effects)

    effects.forEach((effect, i) => {
      if (i == index) {
        effect.x = x
        effect.y = y
      }
    })

    this.setState({ effects })
    update(x, y)
  }

  handleStartClick = () => {
    this.setState({
      room: 'synth'
    })

    init()
  }

  handleDrumChange = (index, sequence) => {
    const { update } = this.props.drums[index]
    const { sequences } = this.state.drums[index]
    const drums = structuredClone(this.state.drums)
    drums[index].current = sequence

    this.setState({ drums })
    update(sequences, sequence)
  }

  handleChannelToggleMute = (index) => {
    const { toggleMute } = this.props.controls[index]
    const controls = structuredClone(this.state.controls)
    controls[index].muted = !controls[index].muted

    this.setState({ controls })
    toggleMute(index)
  }

  renderStartRoom = () => {
    return (
      <div className="startRoom">
        <Button text="Start" handleClick={this.handleStartClick} />
      </div>
    )
  }

  renderDrumsRow = () => {
    const { drums } = this.state
    const elements = []

    drums.forEach((drum, index) => {
      const options = []

      drum.sequences.forEach((s, index) => {
        options.push(index)
      })

      elements.push(
        <ToggleButtonSet
          value={drum.current}
          options={options}
          handleClick={(sequence) => {
            this.handleDrumChange(index, sequence)
          }}
          key={`drum_${index}`}
        />
      )
    })

    return elements
  }

  renderEffectsZone = () => {
    const { effects } = this.state
    const elements = []

    effects.forEach((effect, index) => {
      const { active, x, y } = effect

      elements.push(
        <Surface
          active={active}
          x={x}
          y={y}
          handleSurfaceActive={() => {
            this.handleSurfaceActive(index)
          }}
          handleSurfaceValueChange={(x, y) => {
            this.handleSurfaceValueChange(index, x, y)
          }}
          key={`effect_${index}`}
        />
      )
    })

    return elements
  }

  renderControlsRow = () => {
    const { controls } = this.state
    const elements = []

    controls.forEach((control, index) => {
      elements.push(
        <section key={`channel_${index}`}>
          <ToggleButton
            active={!control.muted}
            handleClick={() => {
              this.handleChannelToggleMute(index)
            }}
          />
        </section>
      )
    })

    return <section className="ControlsRow">{elements}</section>
  }

  renderSynthRoom = () => {
    return (
      <div className="synthRoom">
        <section className="DrumsRow">{this.renderDrumsRow()}</section>
        <section className="EffectsZone">{this.renderEffectsZone()}</section>
        <section className="ControlsRow">{this.renderControlsRow()}</section>
      </div>
    )
  }

  render() {
    const { room } = this.state

    return (
      <div className="Container">
        {room == 'synth' ? this.renderSynthRoom() : this.renderStartRoom()}
      </div>
    )
  }
}
