import * as Tone from 'tone'

// Микшер: канал на голос → шина → master (компрессор + лимитер) → выход.
//
// patch.mix: {
//   buses:  { drums: { volume }, … },
//   master: { volume, compressor: {…}, limiter: дБ }
// }
// Канал голоса создаётся по voices.<id>.channel: { bus, volume, pan }.
//
// Все каналы стерео (channelCount: 2). По умолчанию Tone.Channel сводит
// вход в моно, и стерео океана, цикад и панорамы птиц пропадало бы.

const STEREO = { channelCount: 2 }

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

  const buses = {}

  Object.entries(mix.buses ?? {}).forEach(([id, spec]) => {
    buses[id] = new Tone.Channel({ ...STEREO, volume: spec.volume ?? 0 }).connect(master)
  })

  const channels = {}

  function createChannel(voiceId, spec = {}) {
    const bus = spec.bus ? buses[spec.bus] : master

    if (!bus) {
      throw new Error(`Голос ${voiceId}: нет шины ${spec.bus}`)
    }

    const channel = new Tone.Channel({
      ...STEREO,
      volume: spec.volume ?? 0,
      pan: spec.pan ?? 0
    }).connect(bus)

    channels[voiceId] = channel
    return channel
  }

  function setMute(voiceId, muted) {
    channels[voiceId].mute = muted
  }

  function isMuted(voiceId) {
    return channels[voiceId].mute
  }

  function level() {
    return meter.getValue()
  }

  return { master, buses, channels, createChannel, setMute, isMuted, level }
}

export { createMixer }
