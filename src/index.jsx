import { createRoot } from 'react-dom/client'
import { tunes } from './javascript/tunes.js'

import {
  updateDrumSequence,
  updateEffectParam,
  toggleMuteChannel
} from './javascript/controller.js'

import Container from './containers/Container.jsx'

const props = {
  drums: [
    {
      sequences: tunes.drumsKick.sequence.parts,
      update: (sequences, sequence) => {
        updateDrumSequence('drumsKickSequence', sequences, sequence)
      }
    },
    {
      sequences: tunes.drumsSnare.sequence.parts,
      update: (sequences, sequence) => {
        updateDrumSequence('drumsSnareSequence', sequences, sequence)
      }
    },
    {
      sequences: tunes.drumsHat.sequence.parts,
      update: (sequences, sequence) => {
        updateDrumSequence('drumsHatSequence', sequences, sequence)
      }
    }
  ],
  effects: [
    {
      x: tunes.bassLow.synth.envelope.attack,
      y: tunes.bassLow.synth.envelope.release,
      update: (x, y) => {
        updateEffectParam(
          'bassLowSynth',
          'synth',
          'envelope',
          'attack',
          x / 100
        )
        updateEffectParam(
          'bassLowSynth',
          'synth',
          'envelope',
          'release',
          y / 100
        )
      }
    },
    {
      x: tunes.bassMid.synth.envelope.attack,
      y: tunes.bassMid.synth.envelope.release,
      update: (x, y) => {
        updateEffectParam(
          'bassMidSynth',
          'synth',
          'envelope',
          'attack',
          x / 100
        )
        updateEffectParam(
          'bassMidSynth',
          'synth',
          'envelope',
          'release',
          y / 100
        )
      }
    },
    {
      x: tunes.bassHigh.synth.envelope.attack,
      y: tunes.bassHigh.synth.envelope.release,
      update: (x, y) => {
        updateEffectParam(
          'bassHighSynth',
          'synth',
          'envelope',
          'attack',
          x / 100
        )
        updateEffectParam(
          'bassHighSynth',
          'synth',
          'envelope',
          'release',
          y / 100
        )
      }
    },
    {
      x: tunes.highVoice.synth.envelope.attack,
      y: tunes.highVoice.synth.envelope.release,
      update: (x, y) => {
        updateEffectParam(
          'highVoiceSynth',
          'synth',
          'envelope',
          'attack',
          x / 100
        )
        updateEffectParam(
          'highVoiceSynth',
          'synth',
          'envelope',
          'release',
          y / 100
        )
      }
    },
    {
      x: tunes.bassLow.tremolo.wet,
      y: tunes.bassLow.stereoWidener.wet,
      update: (x, y) => {
        updateEffectParam('bassLowTremolo', 'effect', 'wet', 'value', x / 100)
        updateEffectParam(
          'bassLowStereoWidener',
          'effect',
          'wet',
          'value',
          y / 100
        )
      }
    },
    {
      x: tunes.bassMid.stereoWidener.wet,
      y: tunes.bassMid.jcReverb.wet,
      update: (x, y) => {
        updateEffectParam(
          'bassMidStereoWidener',
          'effect',
          'wet',
          'value',
          x / 100
        )
        updateEffectParam('bassMidJCReverb', 'effect', 'wet', 'value', y / 100)
      }
    },
    {
      x: tunes.bassHigh.vibrato.wet,
      y: tunes.bassHigh.jcReverb.wet,
      update: (x, y) => {
        updateEffectParam('bassHighVibrato', 'effect', 'wet', 'value', x / 100)
        updateEffectParam('bassHighJCReverb', 'effect', 'wet', 'value', y / 100)
      }
    },
    {
      x: tunes.highVoice.jcReverb.wet,
      y: tunes.highVoice.pingPongDelay.wet,
      update: (x, y) => {
        updateEffectParam(
          'highVoiceJCReverb',
          'effect',
          'wet',
          'value',
          x / 100
        )
        updateEffectParam(
          'highVoicePingPongDelay',
          'effect',
          'wet',
          'value',
          y / 100
        )
      }
    }
  ],
  controls: [
    {
      toggleMute: () => {
        toggleMuteChannel('bassLowChannel')
      }
    },
    {
      toggleMute: () => {
        toggleMuteChannel('bassMidChannel')
      }
    },
    {
      toggleMute: () => {
        toggleMuteChannel('bassHighChannel')
      }
    },
    {
      toggleMute: () => {
        toggleMuteChannel('highVoiceChannel')
      }
    }
  ]
}

const root = createRoot(document.getElementById('root'))
root.render(<Container {...props} />)
