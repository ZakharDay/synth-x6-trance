import type { Frame } from './modulation.ts'
import type { VoiceEvent } from '../types/define.ts'

// Лента: что система сыграла на самом деле за последний круг — значения
// модулируемых параметров и удары голосов. Место на ленте — тик внутри цикла,
// новый круг пишет поверх старого. Карта дирижёра рисует по ней живой след.
//
// У каждого места есть метка — тик от начала игры. По ней видно, записано ли
// оно на этом круге или осталось от прошлого.

export const TICKS_PER_BAR = 64

export type TapeNote = { voice: string; event: VoiceEvent }

type TapeOptions = { cycleBars: number; paths: string[]; barsAt(time: number): number }

function createTape({ cycleBars, paths, barsAt }: TapeOptions) {
  const length = cycleBars * TICKS_PER_BAR
  const stamps = new Int32Array(length).fill(-1)
  const values = Object.fromEntries(paths.map((path) => [path, new Float32Array(length)]))
  // Касался ли параметра зритель
  const touched = Object.fromEntries(paths.map((path) => [path, new Uint8Array(length)]))
  const notes: ({ tick: number; list: TapeNote[] } | undefined)[] = new Array(length)

  function writeFrame(frame: Frame) {
    const tick = Math.round(frame.bars * TICKS_PER_BAR)
    const place = tick % length
    stamps[place] = tick
    paths.forEach((path) => {
      values[path]![place] = frame.targets[path]?.norm ?? 0
      touched[path]![place] = frame.participation[path] ? 1 : 0
    })
  }

  function writeNote(voice: string, time: number, event: VoiceEvent) {
    const tick = Math.round(barsAt(time) * TICKS_PER_BAR)
    const place = tick % length
    const cell = notes[place]
    if (cell?.tick === tick) cell.list.push({ voice, event })
    else notes[place] = { tick, list: [{ voice, event }] }
  }

  function reset() {
    stamps.fill(-1)
    notes.fill(undefined)
  }

  return { length, stamps, values, touched, notes, writeFrame, writeNote, reset }
}

export type Tape = ReturnType<typeof createTape>

export { createTape }
