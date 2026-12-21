import * as Tone from 'tone'

// Микшер: канал на голос → шина → master (компрессор + лимитер) → выход.
//
// patch.mix: {
//   buses:     { drums: { volume }, … },
//   sends:     { delay: { time, feedback, highpass, lowpass, volume },
//                reverb: { roomSize, dampening, volume } },
//   sidechain: { source: 'kick', buses: ['music'], depth, release },
//   master:    { volume, compressor: {…}, limiter: дБ }
// }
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

  const compressor = new Tone.Compressor({
    threshold: -14,
    ratio: 2.5,
    attack: 0.01,
    release: 0.15,
    knee: 6,
    ...masterSpec.compressor
  })
  const limiter = new Tone.Limiter(masterSpec.limiter ?? -1)
  const master = new Tone.Channel({ ...STEREO, volume: masterSpec.volume ?? 0 })
  const meter = new Tone.Meter({ smoothing: 0.6 })

  master.chain(compressor, limiter, Tone.getDestination())
  limiter.connect(meter)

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

    if (sidechain?.buses?.includes(id)) {
      duckers[id] = new Tone.Gain(1)
      bus.chain(gate, duckers[id], master)
    } else {
      bus.chain(gate, master)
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

  // Send-эффекты. Каналы голосов отправляют в них сигнал по имени.
  const sendsSpec = mix.sends ?? {}
  const returns = {}

  const delaySpec = { time: '8n.', feedback: 0.35, highpass: 300, lowpass: 3500, volume: -6, ...sendsSpec.delay }
  const delayIn = new Tone.Channel({ ...STEREO })
  const delayHigh = new Tone.Filter({ type: 'highpass', frequency: delaySpec.highpass })
  const delay = new Tone.PingPongDelay({ delayTime: delaySpec.time, feedback: delaySpec.feedback, wet: 1 })
  const delayLow = new Tone.Filter({ type: 'lowpass', frequency: delaySpec.lowpass })
  returns.delay = new Tone.Channel({ ...STEREO, volume: delaySpec.volume })
  gates.returns.delay = createGate()
  delayIn.chain(delayHigh, delay, delayLow, returns.delay, gates.returns.delay, master)

  const reverbSpec = { roomSize: 0.8, dampening: 3000, volume: -8, ...sendsSpec.reverb }
  const reverbIn = new Tone.Channel({ ...STEREO })
  const reverbHigh = new Tone.Filter({ type: 'highpass', frequency: 250 })
  const reverb = new Tone.Freeverb({ roomSize: reverbSpec.roomSize, dampening: reverbSpec.dampening, wet: 1 })
  returns.reverb = new Tone.Channel({ ...STEREO, volume: reverbSpec.volume })
  gates.returns.reverb = createGate()
  reverbIn.chain(reverbHigh, reverb, returns.reverb, gates.returns.reverb, master)

  // Входы эффектов — сюда приходят отправки каналов
  const sendInputs = { delay: delayIn, reverb: reverbIn }

  attachMeter('delay', gates.returns.delay)
  attachMeter('reverb', gates.returns.reverb)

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

  // Модулируемые параметры send-эффектов (регистрируются как 'send.*')
  const params = {
    // Уровень возврата задержки 0…1
    delay: {
      min: 0,
      max: 1,
      value: 0.5,
      apply: (v, time) => returns.delay.volume.linearRampToValueAtTime(delaySpec.volume + 20 * Math.log10(Math.max(v * 2, 0.001)), time)
    },
    delayFeedback: {
      min: 0,
      max: 0.8,
      value: delaySpec.feedback,
      apply: (v, time) => delay.feedback.linearRampToValueAtTime(v, time)
    },
    reverbSize: {
      min: 0.5,
      max: 0.97,
      value: reverbSpec.roomSize,
      apply: (v, time) => reverb.roomSize.linearRampToValueAtTime(v, time)
    },
    reverb: {
      min: 0,
      max: 1,
      value: 0.5,
      apply: (v, time) => returns.reverb.volume.linearRampToValueAtTime(reverbSpec.volume + 20 * Math.log10(Math.max(v * 2, 0.001)), time)
    }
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

  // Возврат send-эффекта сейчас: уровень, громкость возврата (её двигает
  // модуляция), громкость из патча, mute и живые параметры эффекта
  function returnState(name) {
    const channel = returns[name]
    if (!channel) return null
    const state = {
      level: levelOf(name),
      volume: channel.volume.value,
      author: name === 'delay' ? delaySpec.volume : reverbSpec.volume,
      muted: gates.returns[name].muted
    }
    if (name === 'delay') {
      state.feedback = delay.feedback.value
      state.time = delaySpec.time
      state.highpass = delaySpec.highpass
      state.lowpass = delaySpec.lowpass
    } else {
      state.roomSize = reverb.roomSize.value
      state.dampening = reverbSpec.dampening
    }
    return state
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
    compressor,
    limiter,
    buses,
    channels,
    returns,
    duckers,
    params,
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
    setReturnMute
  }
}

export { createMixer }
