const mute = false

const drumsBus = {
  tremolo: {
    wet: 0.5,
    frequency: 100,
    type: 'square',
    depth: 0.9,
    spread: 100
  },
  jcReverb: {
    wet: 0.1,
    roomSize: 0.05
  },
  channel: {
    volume: 0,
    pan: 0,
    mute: mute,
    solo: false
  }
}

const drumsKick = {
  name: 'drumsKick',
  sampler: {
    urls: {
      C2: 'BT7A0D0.WAV',
      D2: 'BT7A0D3.WAV',
      E2: 'BT7A0D7.WAV',
      F2: 'BT7A0DA.WAV',
      G2: 'BT7AAD0.WAV',
      A2: 'BT7AADA.WAV'
    },
    baseUrl: 'samples/'
    //
    //
    //
    // TODO
    // Добавить загрузку семлов
    //
    // onload: () => {
    //   sampler.triggerAttackRelease(["C1", "E1", "G1", "B1"], 0.5);
    // }
    //
    //
    //
  },
  channel: {
    volume: -24,
    pan: 0,
    mute: mute,
    solo: false
  },
  sequence: {
    parts: [
      [
        { time: '0:0:0', noteName: 'C2', duration: '4n', velocity: 1 },
        { time: '0:1:0', noteName: 'C2', duration: '4n', velocity: 1 },
        { time: '0:2:0', noteName: 'C2', duration: '4n', velocity: 1 },
        { time: '0:3:0', noteName: 'C2', duration: '4n', velocity: 1 }
      ]
    ],
    loop: '1m'
  }
}

const drumsSnare = {
  name: 'drumsSnare',
  sampler: {
    urls: {
      C2: 'ST0T3S3.WAV',
      D2: 'ST0T3S7.WAV',
      E2: 'ST0T0SA.WAV'
    },
    baseUrl: 'samples/',
    node: null
  },
  channel: {
    volume: -24,
    pan: 0,
    mute: mute,
    solo: false,
    node: null
  },
  sequence: {
    parts: [
      [
        { time: '0:1:0', noteName: 'D2', duration: '2n', velocity: 1 },
        { time: '0:3:0', noteName: 'D2', duration: '2n', velocity: 1 },
        { time: '0:3:3', noteName: 'D2', duration: '2n', velocity: 1 },
        { time: '1:1:0', noteName: 'D2', duration: '2n', velocity: 1 },
        { time: '1:3:0', noteName: 'D2', duration: '2n', velocity: 1 }
      ]
    ],
    loop: '2m',
    node: null
  }
}

const drumsHat = {
  name: 'drumsHat',
  sampler: {
    urls: {
      C2: 'HHCD0.WAV',
      D2: 'HHCD2.WAV',
      E2: 'HHCD4.WAV',
      F2: 'HHCD6.WAV',
      G2: 'HHCD8.WAV',
      A2: 'HHCDA.WAV'
    },
    baseUrl: 'samples/',
    node: null
  },
  channel: {
    volume: -34,
    pan: 0,
    mute: mute,
    solo: false,
    node: null
  },
  sequence: {
    parts: [
      [
        { time: '0:0:0', noteName: 'D2', duration: '4n', velocity: 1 },
        { time: '0:0:1', noteName: 'D2', duration: '4n', velocity: 1 },
        { time: '0:0:2', noteName: 'D2', duration: '4n', velocity: 1 },
        { time: '0:0:3', noteName: 'D2', duration: '4n', velocity: 1 },
        { time: '0:1:0', noteName: 'D2', duration: '4n', velocity: 1 },
        { time: '0:1:1', noteName: 'D2', duration: '4n', velocity: 1 },
        { time: '0:1:2', noteName: 'D2', duration: '4n', velocity: 1 },
        { time: '0:1:3', noteName: 'D2', duration: '4n', velocity: 1 },
        { time: '0:2:0', noteName: 'D2', duration: '4n', velocity: 1 },
        { time: '0:2:1', noteName: 'D2', duration: '4n', velocity: 1 },
        { time: '0:2:2', noteName: 'D2', duration: '4n', velocity: 1 },
        { time: '0:2:3', noteName: 'D2', duration: '4n', velocity: 1 },
        { time: '0:3:0', noteName: 'D2', duration: '4n', velocity: 1 },
        { time: '0:3:1', noteName: 'D2', duration: '4n', velocity: 1 },
        { time: '0:3:2', noteName: 'D2', duration: '4n', velocity: 1 },
        { time: '0:3:3', noteName: 'D2', duration: '4n', velocity: 1 }
      ]
    ],
    loop: '1m',
    node: null
  }
}

const bassLow = {
  synth: {
    volume: 0.8,
    detune: 0.3,
    portamento: 0.05,
    envelope: {
      attack: 0.05,
      attackCurve: 'exponential',
      decay: 0.2,
      decayCurve: 'exponential',
      sustain: 0.2,
      release: 1,
      releaseCurve: 'exponential'
    },
    oscillator: {
      type: 'sawtooth',
      modulationType: 'sine',
      phase: 0,
      harmonicity: 0.5
    }
  },
  tremolo: {
    wet: 1,
    frequency: 30,
    type: 'square',
    depth: 0.9,
    spread: 100
  },
  stereoWidener: {
    wet: 0.8,
    width: 0.9
  },
  channel: {
    // volume: -18,
    volume: -80,
    pan: 0,
    mute: mute,
    solo: false
  },
  sequence: {
    parts: [
      [
        {
          time: '0:0:0',
          noteName: 'C2',
          duration: '2n',
          velocity: 1
        },
        {
          time: '0:2:0',
          noteName: 'F2',
          duration: '2n',
          velocity: 1
        }
      ]
    ]
  },
  loop: '1m'
}

const bassMid = {
  synth: {
    volume: 1,
    detune: 0,
    portamento: 0.01,
    harmonicity: 0.5,
    modulationIndex: 4,
    modulation: {
      type: 'square',
      modulationType: 'triangle',
      phase: 0,
      harmonicity: 0
    },
    modulationEnvelope: {
      attack: 0.5,
      attackCurve: 'exponential',
      decay: 0.8,
      decayCurve: 'exponential',
      sustain: 0.3,
      release: 0.1,
      releaseCurve: 'exponential'
    },
    oscillator: {
      type: 'triangle',
      modulationType: 'sawtooth',
      phase: 0,
      harmonicity: 0
    },
    envelope: {
      attack: 0.1,
      attackCurve: 'exponential',
      decay: 0.9,
      decayCurve: 'exponential',
      sustain: 0.9,
      release: 0.7,
      releaseCurve: 'exponential'
    }
  },
  stereoWidener: {
    wet: 0.8,
    width: 0.9
  },
  jcReverb: {
    wet: 0.4,
    roomSize: 0.1
  },
  channel: {
    volume: -8,
    pan: 0,
    mute: mute,
    solo: false
  },
  sequence: [
    {
      time: '1:2:2',
      noteName: 'D2',
      duration: '4n',
      velocity: 1
    }
  ],
  loop: '8m'
}

const bassHigh = {
  synth: {
    volume: 1,
    detune: 0,
    portamento: 0.01,
    harmonicity: 0.5,
    modulationIndex: 4,
    modulation: {
      type: 'triangle',
      modulationType: 'square',
      phase: 100,
      harmonicity: 100
    },
    modulationEnvelope: {
      attack: 0.9,
      attackCurve: 'linear',
      decay: 0.4,
      decayCurve: 'linear',
      sustain: 0.2,
      release: 0.01,
      releaseCurve: 'linear'
    },
    oscillator: {
      type: 'triangle',
      modulationType: 'sawtooth',
      phase: 0,
      harmonicity: 0
    },
    envelope: {
      attack: 0.9,
      attackCurve: 'linear',
      decay: 0.4,
      decayCurve: 'linear',
      sustain: 0.1,
      release: 0.4,
      releaseCurve: 'linear'
    }
  },
  vibrato: {
    wet: 0.6,
    maxDelay: 0.005,
    frequency: 5,
    depth: 0.1,
    type: 'sine'
  },
  jcReverb: {
    wet: 0.4,
    roomSize: 0.1
  },
  channel: {
    // volume: -24,
    volume: -84,
    pan: 0,
    mute: mute,
    solo: false
  },
  sequence: {
    parts: [
      [
        {
          time: '0:0:0',
          noteName: ['C4', 'E4', 'A4'],
          duration: '1m',
          velocity: 1
        },
        {
          time: '1:0:0',
          noteName: ['C4', 'E4', 'A4'],
          duration: '1m',
          velocity: 1
        },
        {
          time: '2:0:0',
          noteName: ['C4', 'E4', 'A4'],
          duration: '1m',
          velocity: 1
        },
        {
          time: '3:0:0',
          noteName: ['C4', 'E4', 'A4'],
          duration: '1m',
          velocity: 1
        }
      ]
    ]
  },
  loop: '4m'
}

const highVoice = {
  synth: {
    volume: 0.8,
    detune: 4,
    portamento: 0.01,
    harmonicity: 0,
    modulation: {
      type: 'triangle',
      phase: 0,
      harmonicity: 0
    },
    modulationEnvelope: {
      attack: 0.01,
      attackCurve: 'exponential',
      decay: 0.9,
      decayCurve: 'exponential',
      sustain: 0.8,
      release: 0.01,
      releaseCurve: 'exponential'
    },
    oscillator: {
      type: 'sawtooth',
      modulationType: 'sine',
      phase: 0,
      harmonicity: 0
    },
    envelope: {
      attack: 0.01,
      attackCurve: 'exponential',
      decay: 0.9,
      decayCurve: 'exponential',
      sustain: 0.1,
      release: 0.9,
      releaseCurve: 'exponential'
    }
  },
  autoFilter: {
    wet: 1,
    frequency: '1m',
    type: 'sine',
    depth: 0.8,
    baseFrequency: 200,
    octaves: 3.0,
    filter: {
      type: 'lowpass',
      rolloff: -12
    }
  },
  pingPongDelay: {
    wet: 0.2,
    delayTime: 0.25,
    maxDelayTime: 1
  },
  jcReverb: {
    wet: 0.4,
    roomSize: 0.1
  },
  channel: {
    volume: -20,
    pan: 0,
    mute: mute,
    solo: false
  },
  sequence: {
    part: [
      {
        time: '0:0:0',
        noteName: 'A6',
        duration: '16n',
        velocity: 1
      }
    ],
    loop: '2m'
  }
}

const highVoiceNotes = highVoice.sequence.part.map((s) => s.noteName)

const tunes = {
  drumsBus,
  drumsKick,
  drumsSnare,
  drumsHat,
  bassLow,
  bassMid,
  bassHigh,
  highVoice,
  highVoiceNotes
}

export { tunes }
