import * as Tone from 'tone'

import { createEngine } from '../engine/engine.ts'
import type { PatchInput } from '../schema/patch.ts'
import { energyOf, loudness, peak } from './loudness.ts'
import { named, table } from './words.ts'

// Замер громкости: патч играет в OfflineAudioContext — тем же движком и теми
// же голосами, но быстрее реального времени и без динамиков. Нужен Web Audio,
// поэтому работает в браузере: await measure() в консоли на localhost.

const RATE = 44100
// Такты перед секцией, чтобы хвосты эффектов и переходы громкости устоялись
const WARMUP = 2
// Секция считается кусками: в одном рендере узлы всех ударов живут до конца,
// и длинный кусок считался бы непропорционально дольше
const CHUNK = 8
// Первые каналы — выход прибора, дальше по каналу (моно) на голос
const MASTER = 2

export type MeasureOptions = { seed?: number; section?: string }

type SectionLevels = { name: string; lufs: number; peak: number; voices: Record<string, number> }

type Chunk = { master: number[]; peak: number; voices: Record<string, number[]> }

async function measureChunk(input: PatchInput, seed: number | undefined, bars: [number, number]): Promise<Chunk> {
  const live = Tone.getContext()
  const barSeconds = 240 / input.meta.bpm
  const from = Math.max(0, bars[0] - WARMUP)
  // Движок запускает транспорт с запасом 0.1 с
  const skip = 0.1 + (bars[0] - from) * barSeconds
  const voiceIds = Object.keys(input.voices)
  const context = new Tone.OfflineContext(MASTER + voiceIds.length, skip + (bars[1] - bars[0]) * barSeconds, RATE)

  // Голоса создают узлы на каждом ударе, поэтому контекст подменён до конца рендера
  Tone.setContext(context)
  try {
    const engine = createEngine(input, { seed })
    const merger = context.createChannelMerger(MASTER + voiceIds.length)
    const split = context.createChannelSplitter(MASTER)
    const { destination } = context.rawContext
    destination.channelInterpretation = 'discrete'

    // Выход прибора идёт не в динамики, а в первые два канала записи
    const output = Tone.getDestination()
    output.disconnect()
    Tone.connect(output, split)
    split.connect(merger, 0, 0)
    split.connect(merger, 1, 1)
    voiceIds.forEach((id, i) => {
      const mono = context.createGain()
      mono.channelCount = 1
      mono.channelCountMode = 'explicit'
      Tone.connect(engine.mixer.channelOutput(id), mono)
      mono.connect(merger, 0, MASTER + i)
    })
    Tone.connect(merger, destination)

    await engine.start()
    engine.seek(from)
    // Без пауз на часах: в неактивной вкладке браузер растягивает паузы в разы
    const buffer = await context.render(false)

    const channel = (i: number) => buffer.getChannelData(i).subarray(Math.round(skip * RATE))
    const master = [channel(0), channel(1)]
    // Моно-сумма голоса звучит с двух сторон, поэтому считается дважды
    const voices = Object.fromEntries(voiceIds.map((id, i) => [id, energyOf([channel(MASTER + i), channel(MASTER + i)], RATE)]))
    return { master: energyOf(master, RATE), peak: peak(master), voices }
  } finally {
    Tone.setContext(live)
  }
}

async function measureSection(input: PatchInput, seed: number | undefined, [from, to]: [number, number]) {
  const chunks: Chunk[] = []
  for (let bar = from; bar < to; bar += CHUNK) {
    chunks.push(await measureChunk(input, seed, [bar, Math.min(to, bar + CHUNK)]))
  }
  return {
    lufs: loudness(chunks.flatMap(({ master }) => master)),
    peak: Math.max(...chunks.map((chunk) => chunk.peak)),
    voices: Object.fromEntries(Object.keys(input.voices).map((id) => [id, loudness(chunks.flatMap(({ voices }) => voices[id]!))]))
  }
}

export async function measure(input: PatchInput, options: MeasureOptions = {}): Promise<string> {
  if (Tone.getTransport().state === 'started') throw new Error('Сначала остановите музыку: замер занимает звуковой движок')

  const phases = input.structure.phases.filter((phase) => !options.section || phase.id === options.section)
  if (!phases.length) throw new Error(`нет секции «${options.section}»`)

  const sections: SectionLevels[] = []
  for (const phase of phases) {
    sections.push({ name: phase.name, ...(await measureSection(input, options.seed, phase.bars as [number, number])) })
  }
  return report(input, sections)
}

const level = (value: number) => (value < -70 || !Number.isFinite(value) ? '·' : value.toFixed(1))

function report(input: PatchInput, sections: SectionLevels[]): string {
  return [
    `${input.meta.id} · ${input.meta.title} · громкость, LUFS`,
    'Голоса — после канала и дирижёра, до шин и мастера; · — молчит',
    ...table([
      ['', ...sections.map(({ name }) => name)],
      ['ВЫХОД', ...sections.map(({ lufs }) => level(lufs))],
      ['пик, dBFS', ...sections.map((section) => level(section.peak))],
      ...Object.entries(input.voices).map(([id, voice]) => [`${voice.name} (${id})`, ...sections.map(({ voices }) => level(voices[id]!))])
    ])
  ].join('\n')
}
