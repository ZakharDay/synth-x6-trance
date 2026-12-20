import * as Tone from 'tone'

import { tunes } from './tunes.js'

import {
  getInstrumentsStoreItem,
  updateInstrumentsStoreItem,
  //
  getEffectsStoreItem,
  getChannelsStoreItem,
  updateDrumsBusStoreItem,
  updateEffectsStoreItem,
  updateChannelsStoreItem
} from './store.js'

let transport

// DRUMS

function initDrumsStack() {
  const { drumsBus, drumsKick, drumsSnare, drumsHat } = tunes

  // BUS

  const drumsBusTremolo = new Tone.Tremolo(drumsBus.tremolo).start()
  const drumsBusJCReverb = new Tone.JCReverb(drumsBus.jcReverb)
  const drumsBusChannel = new Tone.Channel(drumsBus.channel).toDestination()
  drumsBusTremolo.chain(drumsBusJCReverb, drumsBusChannel)

  updateDrumsBusStoreItem('tremolo', drumsBusTremolo)
  updateDrumsBusStoreItem('jcReverb', drumsBusJCReverb)
  updateDrumsBusStoreItem('channel', drumsBusChannel)

  // KICK

  const drumsKickSampler = new Tone.Sampler(drumsKick.sampler)
  const drumsKickChannel = new Tone.Channel(drumsKick.channel)
  drumsKickSampler.chain(drumsKickChannel, drumsBusTremolo)

  const drumsKickSequence = new Tone.Part((time, note) => {
    const { noteName, duration, velocity } = note
    drumsKickSampler.triggerAttackRelease(noteName, duration, time, velocity)
  }, []).start(0)

  drumsKickSequence.loopEnd = drumsKick.sequence.loop
  drumsKickSequence.loop = true
  updateInstrumentsStoreItem('drumsKickSequence', drumsKickSequence)

  // SNARE

  const drumsSnareSampler = new Tone.Sampler(drumsSnare.sampler)
  const drumsSnareChannel = new Tone.Channel(drumsSnare.channel)
  drumsSnareSampler.chain(drumsSnareChannel, drumsBusTremolo)

  const drumsSnareSequence = new Tone.Part((time, note) => {
    const { noteName, duration, velocity } = note
    drumsSnareSampler.triggerAttackRelease(noteName, duration, time, velocity)
  }, []).start(0)

  drumsSnareSequence.loopEnd = drumsSnare.sequence.loop
  drumsSnareSequence.loop = true
  updateInstrumentsStoreItem('drumsSnareSequence', drumsSnareSequence)

  // HAT

  const drumsHatSampler = new Tone.Sampler(drumsHat.sampler)
  const drumsHatChannel = new Tone.Channel(drumsHat.channel)
  drumsHatSampler.chain(drumsHatChannel, drumsBusTremolo)

  const drumsHatSequence = new Tone.Part((time, note) => {
    const { noteName, duration, velocity } = note
    drumsHatSampler.triggerAttackRelease(noteName, duration, time, velocity)
  }, []).start(0)

  drumsHatSequence.loopEnd = drumsHat.sequence.loop
  drumsHatSequence.loop = true
  updateInstrumentsStoreItem('drumsHatSequence', drumsHatSequence)
}

// BASS LOW

function initBassLow() {
  const { bassLow } = tunes
  const bassLowSynth = new Tone.PolySynth(bassLow.synth)
  const bassLowTremolo = new Tone.Tremolo(bassLow.tremolo).start()
  const bassLowStereoWidener = new Tone.StereoWidener(bassLow.stereoWidener)
  const bassLowChannel = new Tone.Channel(bassLow.channel).toDestination()
  bassLowSynth.chain(bassLowTremolo, bassLowStereoWidener, bassLowChannel)
  updateEffectsStoreItem('bassLowSynth', bassLowSynth)
  updateEffectsStoreItem('bassLowTremolo', bassLowTremolo)
  updateEffectsStoreItem('bassLowStereoWidener', bassLowStereoWidener)
  updateChannelsStoreItem('bassLowChannel', bassLowChannel)

  const bassLowSynthSequence = new Tone.Part((time, note) => {
    const { noteName, duration, velocity } = note
    bassLowSynth.triggerAttackRelease(noteName, duration, time, velocity)
  }, []).start(0)

  bassLowSynthSequence.loopEnd = bassLow.loop
  bassLowSynthSequence.loop = true
  updateInstrumentsStoreItem('bassLowSynthSequence', bassLowSynthSequence)
}

// BASS MID

function initBassMid() {
  const { bassMid } = tunes
  const bassMidSynth = new Tone.FMSynth(bassMid.synth)
  const bassMidStereoWidener = new Tone.StereoWidener(bassMid.stereoWidener)
  const bassMidJCReverb = new Tone.JCReverb(bassMid.jcReverb)
  const bassMidChannel = new Tone.Channel(bassMid.channel).toDestination()
  bassMidSynth.chain(bassMidStereoWidener, bassMidJCReverb, bassMidChannel)

  const part = new Tone.Part((time, note) => {
    const { noteName, duration, velocity } = note
    bassMidSynth.triggerAttackRelease(noteName, duration, time, velocity)
  }, []).start(0)

  part.loopEnd = bassMid.loop
  part.loop = true

  updateEffectsStoreItem('bassMidSynth', bassMidSynth)
  updateEffectsStoreItem('bassMidStereoWidener', bassMidStereoWidener)
  updateEffectsStoreItem('bassMidJCReverb', bassMidJCReverb)
  updateChannelsStoreItem('bassMidChannel', bassMidChannel)
}

// BASS HIGH

function initBassHigh() {
  const { bassHigh } = tunes
  const bassHighSynth = new Tone.PolySynth(Tone.FMSynth, bassHigh.synth)
  const bassHighVibrato = new Tone.Vibrato(bassHigh.vibrato)
  const bassHighJCReverb = new Tone.JCReverb(bassHigh.jcReverb)
  const bassHighChannel = new Tone.Channel(bassHigh.channel).toDestination()
  bassHighSynth.chain(bassHighVibrato, bassHighJCReverb, bassHighChannel)

  const bassHighSynthSequence = new Tone.Part((time, note) => {
    const { noteName, duration, velocity } = note
    bassHighSynth.triggerAttackRelease(noteName, duration, time, velocity)
  }, []).start(0)

  bassHighSynthSequence.loopEnd = bassHigh.loop
  bassHighSynthSequence.loop = true
  updateInstrumentsStoreItem('bassHighSynthSequence', bassHighSynthSequence)

  updateEffectsStoreItem('bassHighSynth', bassHighSynth)
  updateEffectsStoreItem('bassHighVibrato', bassHighVibrato)
  updateEffectsStoreItem('bassHighJCReverb', bassHighJCReverb)
  updateChannelsStoreItem('bassHighChannel', bassHighChannel)
}

// HIGH VOICE

function initHighVoice() {
  const { highVoice } = tunes
  const highVoiceSynth = new Tone.AMSynth(highVoice.synth)
  const highVoiceAutoFilter = new Tone.AutoFilter(highVoice.autoFilter).start()
  const highVoicePingPongDelay = new Tone.PingPongDelay(highVoice.pingPongDelay)
  const highVoiceJCReverb = new Tone.JCReverb(highVoice.jcReverb)
  const highVoiceChannel = new Tone.Channel(highVoice.channel).toDestination()

  highVoiceSynth.chain(
    highVoiceAutoFilter,
    highVoicePingPongDelay,
    highVoiceJCReverb,
    highVoiceChannel
  )

  highVoice.sequence.node = new Tone.Part((time, note) => {
    const { noteName, duration, velocity } = note
    highVoiceSynth.triggerAttackRelease(noteName, duration, time, velocity)
  }, []).start(0)

  highVoice.sequence.node.loopEnd = highVoice.sequence.loop
  highVoice.sequence.node.loop = true

  updateEffectsStoreItem('highVoiceSynth', highVoiceSynth)
  updateEffectsStoreItem('highVoiceJCReverb', highVoiceJCReverb)
  updateEffectsStoreItem('highVoicePingPongDelay', highVoicePingPongDelay)
  updateChannelsStoreItem('highVoiceChannel', highVoiceChannel)
}

function updateInstrumentSequence(name, sequences, sequence) {
  const node = getInstrumentsStoreItem(name)
  node.clear()

  sequences[sequence].forEach((note) => {
    node.add(note)
  })
}

function updateEffectParam(name, type, paramGroup, param, value) {
  const node = getEffectsStoreItem(name)

  if (type == 'synth') {
    if (paramGroup != null) {
      node.set({
        [`${paramGroup}`]: {
          [`${param}`]: value
        }
      })
    } else {
      node.set({
        [`${param}`]: value
      })
    }
  } else {
    node[paramGroup][param] = value
  }
}

function updateChannelParam(name, param, value) {
  const node = getChannelsStoreItem(name)
  node[param].value = value
}

function toggleMuteChannel(name) {
  const node = getChannelsStoreItem(name)
  node.mute = !node.mute
}

// WEB AUDIO AND TONE STUFF

function initWebAudio() {
  Tone.start()
}

function initTransport() {
  transport = Tone.getTransport()
  transport.bpm.value = 112
  transport.scheduleRepeat(nextMeasure, '16n')
  transport.start()
}

function initKeyboard() {
  document.addEventListener('keydown', handleKeydown)
}

function handleKeydown(e) {
  console.log(e.key, e.code, e.keyCode)

  switch (e.key) {
    case 'q':
      fadeInBassHighSynth()
      break
  }
}

function fadeInBassHighSynth() {
  const currentSecond = Math.floor(transport.seconds)
  const endSecond = currentSecond + 10

  const interval = setInterval(() => {
    if (transport.seconds > endSecond) {
      clearInterval(interval)
    }

    const currentParam = Math.floor(transport.seconds) - currentSecond
    const volume = currentParam * 6

    updateChannelParam(
      'bassHighChannel',
      'volume',
      tunes.bassLow.channel.volume + volume
    )
  }, 100)
}

function nextMeasure() {
  const bars = transport.position.split(':')[0]
  const quarters = transport.position.split(':')[1]
  const sixteenths = transport.position.split(':')[2][0]

  // console.log(bars, quarters, sixteenths, Math.floor(transport.seconds))

  // if (bars == 4 && quarters == 0 && sixteenths == 0) {
  //   console.log('YO')
  // } else if (bars == 8 && quarters == 0 && sixteenths == 0) {
  //   console.log('YO YO')
  // }

  if (transport.seconds < 32) {
    const volume = Math.floor(transport.seconds) * 2

    updateChannelParam(
      'bassLowChannel',
      'volume',
      tunes.bassLow.channel.volume + volume
    )

    // console.log(tunes.bassLow.channel.volume + volume)
  }

  if (quarters == '0' && sixteenths == '0') {
    switch (bars) {
      case '0':
        // updateInstrumentSequence(
        //   'drumsKickSequence',
        //   tunes.drumsKick.sequence.parts,
        //   0
        // )

        updateInstrumentSequence(
          'bassLowSynthSequence',
          tunes.bassLow.sequence.parts,
          0
        )

        updateInstrumentSequence(
          'bassHighSynthSequence',
          tunes.bassHigh.sequence.parts,
          0
        )

        break

      case '4':
        // updateInstrumentSequence(
        //   'drumsHatSequence',
        //   tunes.drumsHat.sequence.parts,
        //   0
        // )

        break

      case '8':
        console.log('YO YO')
        break
    }
  }
}

function init() {
  initWebAudio()

  initDrumsStack()
  initBassLow()
  initBassMid()
  initBassHigh()
  initHighVoice()

  initKeyboard()

  setTimeout(() => {
    initTransport()
  }, 1000)
}

export { init, updateInstrumentSequence, updateEffectParam, toggleMuteChannel }
