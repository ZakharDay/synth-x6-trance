import * as Tone from 'tone'

import { createEffect, effectValues, effectTypes, exposedName } from '../types/effects/index.ts'
import type { EffectInstance } from '../types/define.ts'
import type { ParamDef } from '../types/voices/index.ts'
import type { EffectSpec } from '../schema/effects.ts'
import type { ChannelSpec, MixSpec } from '../schema/sound.ts'

// Микшер: канал на голос → шина → master → выход. Эффекты — цепочки из
// патча (src/types/effects): у возвратов, у шин (вставки) и у мастера.
//
// patch.mix: {
//   buses:     { drums: { volume, chain? }, … },
//   returns:   { delay: { volume, chain: [{ type, id?, … }], knobs? }, … },
//   sidechain: { source: 'kick', buses: ['music'], depth, release },
//   master:    { volume, chain: [{ type: 'compressor', … }, { type: 'limiter', … }] }
// }
// Модулируемые параметры возврата — по его имени: delay.level (уровень
// возврата 0…1, 0.5 — громкость из патча), delay.feedback, delay.lpFrequency
// (у звена с id имя параметра — id + Param).
// Канал голоса создаётся по voices.<id>.channel: { bus, volume, pan, sends }.
// sends голоса — уровни отправки в дБ: { delay: -12, reverb: -10 }.
//
// Все каналы стерео (channelCount: 2). По умолчанию Tone.Channel сводит
// вход в моно, и стерео океана, цикад и панорамы птиц пропадало бы.
//
// Ручной mute (кнопки M на стене) — отдельный узел-выключатель после канала,
// шины или возврата. Встроенный mute Tone.Channel работает через громкость,
// а её двигают дирижёр (уровни секций) и модуляция (возврат задержки) —
// они бы снимали mute. Отправки в эффекты идут после выключателя, поэтому
// mute канала глушит и их.

const STEREO = { channelCount: 2 }
const MUTE_RAMP = 0.01
// Открытие и закрытие общего выхода, с. Открытие короче запаса перед первым
// тиком (clock.start), чтобы первый удар прозвучал целиком
const OUTPUT_OPEN = 0.05
const OUTPUT_CLOSE = 0.3

// Звено цепочки: запись из патча и созданный по ней эффект
type ChainLink = { entry: EffectSpec; effect: EffectInstance }

// Полоса канала, шины и возврата в данный момент — для стены. Громкости в дБ
export type BusState = { level: number; volume: number; muted: boolean }
export type ChannelState = BusState & { pan: number; sends: Record<string, number> }
export type ReturnState = BusState & {
  // Громкость из патча: volume двигает модуляция
  author: number
  // Текущие значения параметров цепочки (имена снаружи) и сводка настроек
  values: Record<string, number>
  summary: string
}
export type MasterLinkState = { type: string; summary: string; reduction: number | null }

// Ручной выключатель: узел громкости 0/1
type Gate = { node: Tone.Gain; muted: boolean; setMuted(muted: boolean): void }

function createGate(): Gate {
  const node = new Tone.Gain({ ...STEREO, gain: 1 })
  const gate: Gate = {
    node,
    muted: false,
    setMuted(muted) {
      gate.muted = muted
      node.gain.rampTo(muted ? 0 : 1, MUTE_RAMP)
    }
  }
  return gate
}

function createMixer(mix: MixSpec) {
  const masterSpec = mix.master ?? {}
  const master = new Tone.Channel({ ...STEREO, volume: masterSpec.volume ?? 0 })
  const meter = new Tone.Meter({ smoothing: 0.6 })

  // Цепочка звеньев эффектов: вход → … → выход
  function buildChain(entries: EffectSpec[] = []): ChainLink[] {
    return entries.map((entry) => ({ entry, effect: createEffect(entry) }))
  }

  function connectChain(from: Tone.ToneAudioNode, chain: ChainLink[], to: Tone.ToneAudioNode) {
    const nodes = chain.map(({ effect }) => effect.node)
    from.chain(...nodes, to)
  }

  // Общий выход закрыт, пока система не играет: генераторы шума у постоянных
  // голосов (океан, цикады) работают с момента создания
  const output = new Tone.Gain({ ...STEREO, gain: 0 })

  // Мастер: громкость → цепочка (обычно компрессор и лимитер) → выход
  const masterChain = buildChain(masterSpec.chain)
  connectChain(master, masterChain, output)
  output.toDestination()
  output.connect(meter)

  function setOutput(open: boolean) {
    const now = Tone.now()
    output.gain.cancelAndHoldAtTime(now)
    output.gain.linearRampToValueAtTime(open ? 1 : 0, now + (open ? OUTPUT_OPEN : OUTPUT_CLOSE))
  }

  // Sidechain: шины, которые приседают от удара источника (обычно бочки)
  const sidechain = mix.sidechain ?? null
  const duckers: Record<string, Tone.Gain> = {}

  const buses: Record<string, Tone.Channel> = {}
  // Выключатели mute: каналов (по голосу), шин и возвратов
  const gates: Record<'channels' | 'buses' | 'returns', Record<string, Gate>> = { channels: {}, buses: {}, returns: {} }

  Object.entries(mix.buses ?? {}).forEach(([id, spec]) => {
    const bus = new Tone.Channel({ ...STEREO, volume: spec.volume ?? 0 })
    const gate = createGate()
    gates.buses[id] = gate

    // Вставки шины (необязательно) — после выключателя mute
    const inserts = buildChain(spec.chain)
    const tail = new Tone.Gain({ ...STEREO, gain: 1 })
    connectChain(gate.node, inserts, tail)
    bus.connect(gate.node)

    if (sidechain?.buses?.includes(id)) {
      const ducker = new Tone.Gain(1)
      duckers[id] = ducker
      tail.chain(ducker, master)
    } else {
      tail.connect(master)
    }

    buses[id] = bus
  })

  // Метры шин и возвратов — для интерфейса
  const meters: Record<string, Tone.Meter> = {}

  function attachMeter(id: string, node: Tone.ToneAudioNode) {
    const meter = new Tone.Meter({ smoothing: 0.7 })
    meters[id] = meter
    node.connect(meter)
  }

  Object.keys(buses).forEach((id) => attachMeter(id, gates.buses[id]!.node))

  // Возвраты эффектов. Каналы голосов отправляют в них сигнал по имени
  // (voices.*.channel.sends): вход → цепочка → громкость возврата → mute → мастер
  const returns: Record<string, Tone.Channel> = {}
  const returnSpecs = mix.returns ?? {}
  const returnChains: Record<string, ChainLink[]> = {}
  const sendInputs: Record<string, Tone.Channel> = {}
  // Модулируемые параметры возвратов: { delay: { level, feedback, … } }
  const returnParams: Record<string, Record<string, ParamDef>> = {}

  Object.entries(returnSpecs).forEach(([name, spec]) => {
    const input = new Tone.Channel({ ...STEREO })
    const chain = buildChain(spec.chain)
    const output = new Tone.Channel({ ...STEREO, volume: spec.volume ?? 0 })
    const gate = createGate()
    returns[name] = output
    gates.returns[name] = gate
    connectChain(input, chain, output)
    output.chain(gate.node, master)
    sendInputs[name] = input
    returnChains[name] = chain
    attachMeter(name, gate.node)

    const params: Record<string, ParamDef> = {
      // Уровень возврата 0…1: 0.5 — громкость из патча, ±6 дБ на ±0.25
      level: {
        min: 0,
        max: 1,
        value: 0.5,
        apply: (v, time) =>
          output.volume.linearRampToValueAtTime((spec.volume ?? 0) + 20 * Math.log10(Math.max(v * 2, 0.001)), time)
      }
    }
    chain.forEach(({ entry, effect }) => {
      const descriptor = effectTypes[entry.type]!
      const values = effectValues(entry)
      Object.entries(descriptor.params).forEach(([param, def]) => {
        params[exposedName(entry, param)] = {
          min: def.min,
          max: def.max,
          curve: def.curve ?? 'linear',
          value: values[param],
          apply: effect.apply[param]!
        }
      })
    })
    returnParams[name] = params
  })

  const channels: Record<string, Tone.Channel> = {}
  // Уровни отправок каждого канала (дБ) — для полос каналов на стене
  const sendLevels: Record<string, Record<string, number>> = {}

  function createChannel(voiceId: string, spec: ChannelSpec) {
    const bus = spec.bus ? buses[spec.bus] : master

    if (!bus) {
      throw new Error(`Голос ${voiceId}: нет шины ${spec.bus}`)
    }

    const channel = new Tone.Channel({
      ...STEREO,
      volume: spec.volume ?? 0,
      pan: spec.pan ?? 0
    })
    const gate = createGate()
    channel.chain(gate.node, bus)
    gates.channels[voiceId] = gate

    // Отправки — после выключателя, чтобы mute канала глушил и их
    const levels: Record<string, number> = {}
    sendLevels[voiceId] = levels
    Object.entries(spec.sends ?? {}).forEach(([name, volume]) => {
      const input = sendInputs[name]
      if (!input) throw new Error(`Голос ${voiceId}: нет send-эффекта ${name}`)
      const send = new Tone.Gain({ ...STEREO, gain: volume, units: 'decibels' })
      gate.node.chain(send, input)
      levels[name] = volume
    })

    channels[voiceId] = channel
    attachMeter(`ch:${voiceId}`, gate.node)
    return channel
  }

  // Присесть шинам sidechain в момент удара
  function duck(time: number) {
    if (!sidechain) return

    const depth = sidechain.depth ?? 0.5
    const release = sidechain.release ?? 0.2

    Object.values(duckers).forEach((ducker) => {
      ducker.gain.cancelAndHoldAtTime(time)
      ducker.gain.linearRampToValueAtTime(1 - depth, time + 0.004)
      ducker.gain.linearRampToValueAtTime(1, time + release)
    })
  }

  function setMute(voiceId: string, muted: boolean) {
    gates.channels[voiceId]!.setMuted(muted)
  }

  // Звук голоса после канала — для замера громкости (src/tools/measure.ts)
  function channelOutput(voiceId: string): Tone.ToneAudioNode {
    return gates.channels[voiceId]!.node
  }

  function isMuted(voiceId: string): boolean {
    return gates.channels[voiceId]!.muted
  }

  function level(): number {
    return meter.getValue() as number
  }

  // Возврат сейчас: уровень, громкость возврата (её двигает модуляция),
  // громкость из патча, mute, текущие значения параметров цепочки и сводка
  function returnState(name: string): ReturnState | null {
    const channel = returns[name]
    if (!channel) return null
    const values: Record<string, number> = {}
    returnChains[name]!.forEach(({ entry, effect }) => {
      Object.entries(effect.read).forEach(([param, read]) => (values[exposedName(entry, param)] = read()))
    })
    return {
      level: levelOf(name),
      volume: channel.volume.value,
      author: returnSpecs[name]!.volume ?? 0,
      muted: gates.returns[name]!.muted,
      values,
      summary: returnChains[name]!
        .map(({ entry }) => effectTypes[entry.type]!.summary?.(effectValues(entry)))
        .filter(Boolean)
        .join(' · ')
    }
  }

  // Звенья мастера для плитки Выход: тип, сводка, поджатие сейчас
  function masterState(): MasterLinkState[] {
    return masterChain.map(({ entry, effect }) => ({
      type: entry.type,
      summary: effectTypes[entry.type]!.summary?.(effectValues(entry)) ?? '',
      reduction: effect.reduction ? effect.reduction() : null
    }))
  }

  function setReturnMute(name: string, muted: boolean) {
    gates.returns[name]!.setMuted(muted)
  }

  // Шина сейчас: уровень, громкость, mute (шина — тоже Tone.Channel)
  function busState(id: string): BusState | null {
    const bus = buses[id]
    if (!bus) return null
    return { level: levelOf(id), volume: bus.volume.value, muted: gates.buses[id]!.muted }
  }

  function setBusMute(id: string, muted: boolean) {
    gates.buses[id]!.setMuted(muted)
  }

  // Канал голоса сейчас: уровень (дБ), громкость фейдера с учётом дирижёра,
  // панорама, отправки
  function channelState(voiceId: string): ChannelState | null {
    const channel = channels[voiceId]
    if (!channel) return null
    return {
      level: levelOf(`ch:${voiceId}`),
      volume: channel.volume.value,
      pan: channel.pan.value,
      muted: gates.channels[voiceId]!.muted,
      sends: sendLevels[voiceId]!
    }
  }

  // Уровень шины или возврата send-эффекта, дБ
  function levelOf(id: string): number {
    // Метр стерео-узла сводит каналы в одно число (channelCount: 1)
    return meters[id] ? (meters[id].getValue() as number) : -Infinity
  }

  return {
    master,
    buses,
    channels,
    returns,
    returnNames: Object.keys(returnSpecs),
    returnParams,
    duckers,
    sidechainSource: sidechain?.source ?? null,
    createChannel,
    channelOutput,
    setOutput,
    duck,
    setMute,
    isMuted,
    level,
    levelOf,
    channelState,
    busState,
    setBusMute,
    returnState,
    masterState,
    setReturnMute
  }
}

export type Mixer = ReturnType<typeof createMixer>

export { createMixer }
