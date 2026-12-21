import * as Tone from 'tone'

import { createEffect, effectValues, effectTypes, exposedName } from '../types/effects/index.js'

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

function createGate() {
  const gate = new Tone.Gain({ ...STEREO, gain: 1 })
  gate.muted = false
  gate.setMuted = (muted) => {
    gate.muted = muted
    gate.gain.rampTo(muted ? 0 : 1, MUTE_RAMP)
  }
  return gate
}

function createMixer(mix = {}) {
  const masterSpec = mix.master ?? {}
  const master = new Tone.Channel({ ...STEREO, volume: masterSpec.volume ?? 0 })
  const meter = new Tone.Meter({ smoothing: 0.6 })

  // Цепочка звеньев эффектов: вход → … → выход
  function buildChain(entries = []) {
    return entries.map((entry) => ({ entry, effect: createEffect(entry) }))
  }

  function connectChain(from, chain, to) {
    const nodes = chain.map(({ effect }) => effect.node)
    from.chain(...nodes, to)
  }

  // Мастер: громкость → цепочка (обычно компрессор и лимитер) → выход
  const masterChain = buildChain(masterSpec.chain)
  connectChain(master, masterChain, Tone.getDestination())
  ;(masterChain.at(-1)?.effect.node ?? master).connect(meter)

  // Sidechain: шины, которые приседают от удара источника (обычно бочки)
  const sidechain = mix.sidechain ?? null
  const duckers = {}

  const buses = {}
  // Выключатели mute: каналов (по голосу), шин и возвратов
  const gates = { channels: {}, buses: {}, returns: {} }

  Object.entries(mix.buses ?? {}).forEach(([id, spec]) => {
    const bus = new Tone.Channel({ ...STEREO, volume: spec.volume ?? 0 })
    const gate = createGate()
    gates.buses[id] = gate

    // Вставки шины (необязательно) — после выключателя mute
    const inserts = buildChain(spec.chain)
    const tail = new Tone.Gain({ ...STEREO, gain: 1 })
    connectChain(gate, inserts, tail)
    bus.connect(gate)

    if (sidechain?.buses?.includes(id)) {
      duckers[id] = new Tone.Gain(1)
      tail.chain(duckers[id], master)
    } else {
      tail.connect(master)
    }

    buses[id] = bus
  })

  // Метры шин и возвратов — для интерфейса
  const meters = {}

  function attachMeter(id, node) {
    meters[id] = new Tone.Meter({ smoothing: 0.7 })
    node.connect(meters[id])
  }

  Object.keys(buses).forEach((id) => attachMeter(id, gates.buses[id]))

  // Возвраты эффектов. Каналы голосов отправляют в них сигнал по имени
  // (voices.*.channel.sends): вход → цепочка → громкость возврата → mute → мастер
  const returns = {}
  const returnSpecs = mix.returns ?? {}
  const returnChains = {}
  const sendInputs = {}
  // Модулируемые параметры возвратов: { delay: { level, feedback, … } }
  const returnParams = {}

  Object.entries(returnSpecs).forEach(([name, spec]) => {
    const input = new Tone.Channel({ ...STEREO })
    const chain = buildChain(spec.chain)
    returns[name] = new Tone.Channel({ ...STEREO, volume: spec.volume ?? 0 })
    gates.returns[name] = createGate()
    connectChain(input, chain, returns[name])
    returns[name].chain(gates.returns[name], master)
    sendInputs[name] = input
    returnChains[name] = chain
    attachMeter(name, gates.returns[name])

    const params = {
      // Уровень возврата 0…1: 0.5 — громкость из патча, ±6 дБ на ±0.25
      level: {
        min: 0,
        max: 1,
        value: 0.5,
        apply: (v, time) =>
          returns[name].volume.linearRampToValueAtTime((spec.volume ?? 0) + 20 * Math.log10(Math.max(v * 2, 0.001)), time)
      }
    }
    chain.forEach(({ entry, effect }) => {
      const descriptor = effectTypes[entry.type]
      const values = effectValues(entry)
      Object.entries(descriptor.params).forEach(([param, def]) => {
        params[exposedName(entry, param)] = {
          min: def.min,
          max: def.max,
          curve: def.curve ?? 'linear',
          value: values[param],
          apply: effect.apply[param]
        }
      })
    })
    returnParams[name] = params
  })

  const channels = {}
  // Уровни отправок каждого канала (дБ) — для полос каналов на стене
  const sendLevels = {}

  function createChannel(voiceId, spec = {}) {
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
    channel.chain(gate, bus)
    gates.channels[voiceId] = gate

    // Отправки — после выключателя, чтобы mute канала глушил и их
    sendLevels[voiceId] = {}
    Object.entries(spec.sends ?? {}).forEach(([name, volume]) => {
      if (!sendInputs[name]) throw new Error(`Голос ${voiceId}: нет send-эффекта ${name}`)
      const send = new Tone.Gain({ ...STEREO, gain: volume, units: 'decibels' })
      gate.chain(send, sendInputs[name])
      sendLevels[voiceId][name] = volume
    })

    channels[voiceId] = channel
    attachMeter(`ch:${voiceId}`, gate)
    return channel
  }

  // Присесть шинам sidechain в момент удара
  function duck(time) {
    if (!sidechain) return

    const depth = sidechain.depth ?? 0.5
    const release = sidechain.release ?? 0.2

    Object.values(duckers).forEach((ducker) => {
      ducker.gain.cancelAndHoldAtTime(time)
      ducker.gain.linearRampToValueAtTime(1 - depth, time + 0.004)
      ducker.gain.linearRampToValueAtTime(1, time + release)
    })
  }

  function setMute(voiceId, muted) {
    gates.channels[voiceId].setMuted(muted)
  }

  function isMuted(voiceId) {
    return gates.channels[voiceId].muted
  }

  function level() {
    return meter.getValue()
  }

  // Возврат сейчас: уровень, громкость возврата (её двигает модуляция),
  // громкость из патча, mute, текущие значения параметров цепочки и сводка
  function returnState(name) {
    const channel = returns[name]
    if (!channel) return null
    const values = {}
    returnChains[name].forEach(({ entry, effect }) => {
      Object.entries(effect.read).forEach(([param, read]) => (values[exposedName(entry, param)] = read()))
    })
    return {
      level: levelOf(name),
      volume: channel.volume.value,
      author: returnSpecs[name].volume ?? 0,
      muted: gates.returns[name].muted,
      values,
      summary: returnChains[name]
        .map(({ entry }) => effectTypes[entry.type].summary?.(effectValues(entry)))
        .filter(Boolean)
        .join(' · ')
    }
  }

  // Звенья мастера для плитки Выход: тип, сводка, поджатие сейчас
  function masterState() {
    return masterChain.map(({ entry, effect }) => ({
      type: entry.type,
      summary: effectTypes[entry.type].summary?.(effectValues(entry)) ?? '',
      reduction: effect.reduction ? effect.reduction() : null
    }))
  }

  function setReturnMute(name, muted) {
    gates.returns[name].setMuted(muted)
  }

  // Шина сейчас: уровень, громкость, mute (шина — тоже Tone.Channel)
  function busState(id) {
    const bus = buses[id]
    if (!bus) return null
    return { level: levelOf(id), volume: bus.volume.value, muted: gates.buses[id].muted }
  }

  function setBusMute(id, muted) {
    gates.buses[id].setMuted(muted)
  }

  // Канал голоса сейчас: уровень (дБ), громкость фейдера с учётом дирижёра,
  // панорама, отправки
  function channelState(voiceId) {
    const channel = channels[voiceId]
    if (!channel) return null
    return {
      level: levelOf(`ch:${voiceId}`),
      volume: channel.volume.value,
      pan: channel.pan.value,
      muted: gates.channels[voiceId].muted,
      sends: sendLevels[voiceId]
    }
  }

  // Уровень шины или возврата send-эффекта, дБ
  function levelOf(id) {
    return meters[id] ? meters[id].getValue() : -Infinity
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

export { createMixer }
