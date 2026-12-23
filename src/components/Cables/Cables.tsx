import { createRef, PureComponent } from 'react'

import type { Cable, Geometry, Related } from '../../ui/geometry.ts'
import { dbToNorm, type Moment } from '../../ui/moment.ts'

// Кабели и джеки поверх плиток. Кабель светится своим сигналом

const HIT_TIME = 0.2
// Тусклый след, чтобы молчащий кабель был виден
const IDLE = 0.15

type Props = { geometry: Geometry }

export default class Cables extends PureComponent<Props> {
  root = createRef<SVGSVGElement>()

  // Кабели идут первыми, в порядке geometry.cables
  eachCable(visit: (element: SVGElement, cable: Cable) => void) {
    const elements = this.root.current?.children
    if (elements) this.props.geometry.cables.forEach((cable, i) => visit(elements[i] as SVGElement, cable))
  }

  draw(moment: Moment) {
    if (!moment.frame) return
    this.eachCable((element, cable) => element.style.setProperty('--sig', this.signalOf(cable, moment).toFixed(3)))
  }

  // Подсветка связей плитки; null — снять
  setFocus(related: Related | null) {
    this.eachCable((element, { id }) => element.classList.toggle('is-related', Boolean(related?.cables.has(id))))
  }

  signalOf({ kind, source, gain = 0 }: Cable, { engine, frame, form, flashes }: Moment): number {
    const [scope, id] = source.split(':') as [string, string | undefined]
    const hit = (voice: string) => Math.max(IDLE, 1 - engine.sinceHit(voice) / HIT_TIME)

    if (id !== undefined) {
      switch (scope) {
        case 'cond':
          // Дирижёр: ярко в нарастании и на сбивке, приглушённо, пока слой звучит
          return form?.mode ? 0.9 : form?.active.has(id) ? 0.4 : 0.1
        case 'voice':
          return hit(id)
        case 'bus':
          return dbToNorm(engine.mixer.levelOf(id))
        default:
          // Уровень канала микшер хранит под именем 'ch:<голос>'; у посыла к
          // нему прибавляется величина посыла
          return dbToNorm(engine.mixer.levelOf(source) + gain)
      }
    }

    switch (kind) {
      case 'cv':
        return frame?.values[source] ?? 0
      case 'gate':
        return flashes[source] ?? 0
      case 'select':
        return Math.max(0.25, flashes[source] ?? 0)
      default: {
        // Голос. Постоянный (океан, цикады) светится ровно, без ударов
        if (form && !form.active.has(source)) return 0
        return engine.voices.find((voice) => voice.id === source)?.continuous ? 0.45 : hit(source)
      }
    }
  }

  render() {
    const { tiles, cables, width, height } = this.props.geometry

    return (
      <svg className="Cables" ref={this.root} width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {cables.map(({ id, kind, d, label }) => (
          <path key={id} className={`cable ${kind}`} d={d}>
            <title>{label}</title>
          </path>
        ))}
        {Object.values(tiles).flatMap(({ key, inputs, outputs }) =>
          [...inputs.map((jack) => ({ side: 'in', ...jack })), ...outputs.map((jack) => ({ side: 'out', ...jack }))].map(
            ({ side, name, kind, point }) => <circle key={`${key}:${side}:${name}`} className={`jack ${kind}`} cx={point.x} cy={point.y} r="2.6" />
          )
        )}
      </svg>
    )
  }
}
