// patch-v003-orbit
// Полёт: пустота, запуск, орбита, туманность, горизонт, сингулярность,
// тёмная сторона, возвращение.
//
// Гипнотический трек, 128 BPM, фа минор. Почти всё время — один аккорд,
// а движение дают петли разной длины: acid ходит по 12 шестнадцатых,
// пульсар — по 13, спутники — по 5 нот, бочка и бас — по 16. Они
// расходятся и снова сходятся, поэтому простой рисунок долго не повторяется.
//
// Время — в тактах (bars). Как устроен патч: docs/patch-guide.md

import { definePatch } from '../schema/patch.ts'

export default definePatch({
  format: 2,

  meta: {
    id: 'v003',
    name: 'orbit',
    title: 'Orbit',
    bpm: 128,
    root: 'F',
    scale: 'minor',
    harmonyScale: 'minor',
    seed: 1961
  },

  structure: {
    // 160 тактов при 128 BPM — ровно 5 минут
    cycleBars: 160,
    phraseBars: 16,
    phases: [
      { id: 'void', name: 'Пустота', bars: [0, 16], groove: 'vacuum' },
      { id: 'launch', name: 'Запуск', bars: [16, 32], groove: 'orbit' },
      { id: 'circling', name: 'Орбита', bars: [32, 64], groove: 'orbit' },
      { id: 'nebula', name: 'Туманность', bars: [64, 80], groove: 'cloud' },
      { id: 'horizon', name: 'Горизонт', bars: [80, 112], groove: 'gravity' },
      { id: 'singularity', name: 'Сингулярность', bars: [112, 128], groove: 'gravity' },
      { id: 'farside', name: 'Тёмная сторона', bars: [128, 144], groove: 'orbit' },
      { id: 'reentry', name: 'Возвращение', bars: [144, 160], groove: 'orbit' }
    ]
  },

  modulators: [
    {
      id: 'helios',
      name: 'Цикл энергии',
      label: 'энергия цикла',
      type: 'lfo',
      shape: 'sine',
      period: 160,
      // Вершина на такте 112, у входа в «Сингулярность»: 0.5 − 112 / 160.
      // Минимум — на такте 32
      phase: -0.2
    },
    { id: 'perigee', name: 'LFO 55 тактов', label: 'зонд · срез', type: 'lfo', shape: 'triangle', period: 55 },
    { id: 'apogee', name: 'LFO 34 такта', label: 'спутники, бас, эхо', type: 'lfo', shape: 'sine', period: 34 },
    { id: 'spin', name: 'LFO 7 тактов', label: 'панорама', type: 'lfo', shape: 'sine', period: 7 },
    { id: 'flux', name: 'Плавный рандом', label: 'космос, зал', type: 'smoothRandom', period: 13 },
    { id: 'plasma', name: 'Плазма', label: 'солнечный ветер', type: 'smoothRandom', period: 5 },
    { id: 'jitter', name: 'Аудио-LFO', label: 'помехи', type: 'audioLfo', hz: [40, 80], rate: 0.35 },
    { id: 'course', name: 'S&H 8 тактов', label: 'зонд · спутники', type: 'sampleHold', sources: ['perigee'], interval: 8 },
    { id: 'memory', name: 'Turing-петля', label: 'ноты пульсара', type: 'turing', length: 16, stepsPerBar: 16, chance: 0.015 },
    { id: 'moons', name: 'Евклидов ритм', label: 'ритм пульсара', type: 'euclid', steps: 13, stepsPerBar: 16, pulses: 0.31, rotate: 2 },
    { id: 'contact', name: 'Кубик 1/8', label: 'сигналы', type: 'dice', stepsPerBar: 8, chance: 0.05 }
  ],

  routes: [
    // Модуляторы управляют друг другом: ближе к вершине пульсар свободнее
    { from: 'helios', to: 'memory.chance', amount: 0.05, mode: 'uni' },
    { from: 'apogee', to: 'moons.pulses', amount: 0.09 },
    { from: 'flux', to: 'contact.chance', amount: 0.04 },
    { from: 'flux', to: 'jitter.rate', amount: 0.3 },

    // Медленные круги фильтров — главное движение трека
    { from: 'apogee', to: 'bass.cutoff', amount: 0.06 },
    { from: 'perigee', to: 'probe.cutoff', amount: 0.3 },
    { from: 'helios', to: 'probe.envDecay', amount: 0.15 },
    { from: 'apogee', to: 'probe.resonance', amount: 0.12 },
    { from: 'spin', to: 'probe.pan', amount: 0.2 },
    { from: 'apogee', to: 'satellites.cutoff', amount: 0.28 },
    { from: 'perigee', to: 'satellites.decay', amount: 0.2 },
    { from: 'helios', to: 'theremin.cutoff', amount: 0.12 },
    { from: 'flux', to: 'cosmos.detune', amount: 0.2 },
    { from: 'apogee', to: 'cosmos.cutoff', amount: 0.15 },
    { from: 'flux', to: 'cosmos.width', amount: 0.2 },
    // Пульсар облетает слушателя, хэты — ему навстречу
    { from: 'spin', to: 'pulsar.pan', amount: 0.4 },
    { from: 'spin', to: 'hats.pan', amount: -0.15 },

    { from: 'plasma', to: 'solar.level', amount: 0.3 },
    { from: 'plasma', to: 'solar.cutoff', amount: 0.25 },
    { from: 'jitter', to: 'static.rate', amount: 1, mode: 'uni' },

    { from: 'apogee', to: 'echo.feedback', amount: 0.12 },
    { from: 'flux', to: 'space.roomSize', amount: 0.08 }
  ],

  triggers: [
    // Петля в 13 шагов против такта в 16
    { from: 'moons', to: 'pulsar', velocity: 0.8, note: { source: 'memory', low: 'F4', high: 'F5' } },
    { from: 'contact', to: 'beacon', velocity: 0.7, note: { source: 'contact', low: 'C6', high: 'C7' } }
  ],

  voices: {
    kick: {
      name: 'Бочка',
      type: 'kick',
      channel: { bus: 'drums', volume: -4 },
      // Тело на C2 — квинта к F; щелчок мягче, чем в быстрых треках
      params: { pitch: 65.4, punch: 2.5, pitchDecay: 0.035, decay: 0.17, click: 0.25, clickTone: 2800, drive: 1.2 }
    },
    bass: {
      name: 'Бас',
      type: 'bass',
      channel: { bus: 'bass', volume: -8 },
      params: { cutoff: 180, resonance: 1.6, envAmount: 550, envDecay: 0.08, gate: 0.62, sub: 0.8, saw: 0.4, detune: 5, attack: 0.004 }
    },
    hats: {
      name: 'Хэты',
      type: 'hats',
      channel: { bus: 'drums', volume: -21 },
      params: { tone: 8500, closedDecay: 0.025, openDecay: 0.2, closedLevel: 0.4, openLevel: 0.75 }
    },
    tick: {
      name: 'Метеориты',
      type: 'tick',
      channel: { bus: 'drums', volume: -20, sends: { echo: -14 } },
      params: { tone: 2600, decay: 0.014, body: 0.5 }
    },
    clap: {
      name: 'Клэп',
      type: 'clap',
      channel: { bus: 'drums', volume: -20, sends: { space: -12 } },
      params: { tone: 1200, decay: 0.16, spread: 0.01 }
    },
    pulsar: {
      name: 'Пульсар',
      type: 'wood',
      channel: { bus: 'drums', volume: -15, sends: { echo: -11, space: -16 } },
      // Длинный и негармоничный: не дерево, а металлический колокольчик
      params: { decay: 0.3, hardness: 2.2, pitchDrop: 0.02, pan: 0 }
    },

    probe: {
      name: 'Зонд',
      type: 'acid',
      channel: { bus: 'music', volume: -14, sends: { echo: -14, space: -20 } },
      params: { cutoff: 480, resonance: 10, envAmount: 1500, envDecay: 0.15, accent: 0.55, glide: 0.09, gate: 0.6, drive: 0.2 }
    },
    satellites: {
      name: 'Спутники',
      type: 'arp',
      channel: { bus: 'music', volume: -10, sends: { echo: -9, space: -13 } },
      params: { cutoff: 1400, resonance: 3, envAmount: 2200, decay: 0.14 }
    },
    theremin: {
      name: 'Терменвокс',
      type: 'lead',
      channel: { bus: 'music', volume: -8, sends: { echo: -12, space: -9 } },
      // Мягкий голос: медленная атака, длинные глайды, почти без перегруза
      params: {
        cutoff: 1000,
        resonance: 3,
        envAmount: 500,
        envDecay: 0.6,
        drive: 0.08,
        edge: 0.04,
        glide: 0.2,
        vibrato: 30,
        attack: 0.08,
        release: 0.45
      }
    },
    cosmos: {
      name: 'Космос',
      type: 'pad',
      channel: { bus: 'music', volume: -7, sends: { space: -8 } },
      params: { cutoff: 900, lowCut: 200, detune: 28, width: 0.75, attack: 2.4, release: 3.5 }
    },

    solar: {
      name: 'Солнечный ветер',
      type: 'ocean',
      channel: { bus: 'air', volume: -14 },
      params: { level: 0.4, cutoff: 420, foam: 6000 }
    },
    static: {
      name: 'Помехи',
      type: 'cicadas',
      channel: { bus: 'air', volume: -15 },
      // rate = 40: вся скорость приходит из модулятора jitter
      params: { level: 0.35, rate: 40, tone: 7200 }
    },
    beacon: {
      name: 'Сигналы',
      type: 'birds',
      channel: { bus: 'air', volume: -19, sends: { echo: -8, space: -9 } },
      // Почти без скольжения и с ровными паузами: морзянка, а не птицы
      params: { glide: 1.02, decay: 0.09, spacing: 0.117, brightness: 0.2, chirps: 4, spread: 0.9 }
    },

    riser: {
      name: 'Нарастание',
      type: 'riser',
      manual: { bars: 4 },
      channel: { bus: 'fx', volume: -17, sends: { space: -8 } },
      params: { bars: 4, from: 200, to: 6000 }
    },
    snare: {
      name: 'Малый',
      type: 'snare',
      manual: true,
      channel: { bus: 'fx', volume: -18, sends: { space: -12 } },
      params: { tone: 180, snappy: 0.5, decay: 0.1 }
    }
  },

  grooves: {
    // Пустота: два аккорда по восемь тактов
    vacuum: {
      harmony: { chords: ['F1', 'C#2'], barsPerChord: 8 },
      patterns: {
        cosmos: { chord: [0, 2, 4], steps: 'x' + '-'.repeat(127), octave: 3, velocity: 0.5 }
      }
    },

    // Орбита: один аккорд без смены
    orbit: {
      harmony: { chords: ['F1'] },
      patterns: {
        kick: 'X... X... X... X...',
        bass: {
          phases: {
            // Запуск: бас только между ударами, двигатель ещё не разогнан
            launch: { steps: '..x. ..x. ..x. ..xx', pitches: '. . 0 .   . . 0 .   . . 0 .   . . 0 0' }
          },
          default: {
            // Четыре такта: одно отклонение в конце каждой пары
            steps: '.xxx .xxx .xxx .xxx'.repeat(4),
            pitches:
              '. 0 0 0   . 0 0 0   . 0 0 0   . 0 0 0   ' +
              '. 0 0 0   . 0 0 0   . 0 0 0   . 0 3 0   ' +
              '. 0 0 0   . 0 0 0   . 0 0 0   . 0 0 0   ' +
              '. 0 0 0   . 0 0 0   . 0 0 12   . 0 -2 0'
          }
        },
        // Третья шестнадцатая — открытому: закрытый на том же шаге его заглушит
        'hats.closed': 'o..x o..x o..x o..x',
        'hats.open': '..x. ..x. ..x. ..x.',
        tick: '.... ...x .... .... .... ...x .... .x..',
        // Ступени от корня: 0 F, 1 G, 2 Ab, 4 C, 6 Eb, 7 F.
        // Фраза 12 шагов, четыре раза подряд — три такта
        probe: {
          variants: [
            '0 . 0 7~   0 . . 2   . 0 . . '.repeat(4),
            '0 . . 4~   2 . 0 .   . 7^ . 0 '.repeat(4),
            '0 0 . 6~   7 . 0 .   2~ 0 . . '.repeat(4)
          ],
          select: 'course',
          octave: 3
        },
        cosmos: { chord: [0, 4, 8], steps: 'x' + '-'.repeat(127), octave: 3, velocity: 0.35 }
      }
    },

    // Туманность: ритма нет, по четыре такта на аккорд
    cloud: {
      harmony: { chords: ['C#2', 'G#1', 'D#2', 'F1'], barsPerChord: 4 },
      patterns: {
        // Ступени от F4: 0 F, 1 G, 2 Ab, 3 Bb, 4 C, 5 Db, 6 Eb, 7 F
        theremin: {
          variants: [
            [
              '7 - - - - - - -   - - - - 5 - - -',
              '4~ - - - - - - -   2 - - - - - - -',
              '- - - - . . . .   . . . . . . . .',
              '. . . . . . . .   . . . . 2 - 3 -',
              '4 - - - - - - -   - - - - 3 - - -',
              '2 - - - - - - -   - - - - - - - -',
              '- - - - . . . .   . . . . . . . .',
              '. . . . . . . .   3 - - - 4 - 5 -'
            ].join(' '),
            [
              '6 - - - - - - -   - - - - 5 - - -',
              '3~ - - - - - - -   1 - - - - - - -',
              '- - - - . . . .   . . . . . . . .',
              '. . . . . . . .   . . . . 1 - 2 -',
              '4 - - - - - - -   2 - - - 1~ - - -',
              '0 - - - - - - -   - - - - - - - -',
              '- - - - - - - -   . . . . . . . .',
              '. . . . . . . .   . . . . . . . .'
            ].join(' ')
          ],
          labels: ['зов', 'домой'],
          cycle: true,
          octave: 4,
          transpose: false
        },
        satellites: {
          arp: { steps: 'x... ..x. .... x...', degrees: [0, 2, 4, 6, 8], octave: 4, octaves: 1, modes: ['up'] }
        },
        cosmos: { chord: [0, 2, 4], steps: 'x' + '-'.repeat(63), octave: 3, velocity: 0.55 }
      }
    },

    // Горизонт и Сингулярность: восемь тактов на месте, потом медленный подъём
    gravity: {
      harmony: { chords: ['F1', 'F1', 'C#2', 'D#2'], barsPerChord: 4 },
      patterns: {
        kick: 'X... X... X... X...',
        bass: {
          steps: '.xxx .xxx .xxx .xxx'.repeat(2),
          pitches: '. 0 0 0   . 0 0 0   . 0 0 0   . 0 0 0   ' + '. 0 0 0   . 0 0 12   . 0 0 0   . 0 7 0'
        },
        'hats.closed': 'ox.x ox.x ox.x xx.x',
        'hats.open': '..x. ..x. ..x. ..x.',
        tick: '.... ...x .... .... .... ...x .... .x..',
        clap: '.... x... .... x...',
        probe: {
          variants: ['0 . 0 7~   0 . . 4   . 0 . . '.repeat(4), '0 . 4 .   7~ 4 . 0   . 2^ . 0 '.repeat(4)],
          select: 'course',
          octave: 3
        },
        // Пять нот по кругу против шестнадцати шагов
        satellites: {
          arp: {
            steps: 'x.xx .xx. x.xx .x.x',
            degrees: [0, 2, 4, 6, 8],
            octave: 4,
            octaves: 1,
            modes: ['up', 'updown', 'converge'],
            select: 'course'
          }
        },
        // Фраза кружит на месте, и каждый раз у неё другой конец; потом она
        // падает и поднимается вместе с аккордами
        theremin: {
          variants: [
            [
              '0 - - - 4 - - -   3 - - - 2 - - -',
              '4~ - - - - - - -   - - - - . . . .',
              '0 - - - 4 - - -   3 - - - 2 - - -',
              '1~ - - - - - - -   - - - - . . . .',
              '0 - - - 4 - - -   3 - - - 2 - - -',
              '6~ - - - - - - -   4 - - - . . . .',
              '0 - - - 4 - - -   3 - - - 2 - - -',
              '0~ - - - - - - -   - - - - . . . .'
            ].join(' '),
            [
              '5 - - - 7 - - -   5 - - - 4 - - -',
              '2~ - - - - - - -   - - - - . . . .',
              '5 - - - 7 - - -   5 - - - 4 - - -',
              '7~ - - - - - - -   - - - - . . . .',
              '6 - - - 8 - - -   6 - - - 5 - - -',
              '3~ - - - - - - -   - - - - . . . .',
              '6 - - - 8 - - -   6 - - - 3 - - -',
              '1~ - - - - - - -   . . . . . . . .'
            ].join(' ')
          ],
          labels: ['круг', 'подъём'],
          cycle: true,
          octave: 4,
          transpose: false
        },
        cosmos: { chord: [0, 2, 4], steps: 'x' + '-'.repeat(63), octave: 3, velocity: 0.4 }
      }
    }
  },

  mix: {
    buses: {
      drums: { volume: 0 },
      bass: { volume: 0 },
      music: { volume: 0 },
      air: { volume: 0 },
      fx: { volume: 0 }
    },
    returns: {
      // Длинное эхо: повторы сами становятся частью ритма
      echo: {
        volume: -3,
        chain: [
          { type: 'filter', id: 'hp', mode: 'highpass', frequency: 400 },
          { type: 'pingPongDelay', time: '8n.', feedback: 0.55 },
          { type: 'filter', id: 'lp', mode: 'lowpass', frequency: 2800 }
        ],
        knobs: ['feedback', 'lpFrequency']
      },
      space: {
        volume: -6,
        chain: [
          { type: 'filter', mode: 'highpass', frequency: 280 },
          { type: 'freeverb', roomSize: 0.92, dampening: 3000 }
        ],
        knobs: ['roomSize', 'dampening']
      }
    },
    sidechain: { source: 'kick', buses: ['music', 'air'], depth: 0.4, release: 0.2 },
    master: {
      volume: -2,
      chain: [
        { type: 'compressor', threshold: -6, ratio: 1.6, attack: 0.04, release: 0.35, knee: 10 },
        { type: 'limiter', threshold: -1 }
      ]
    }
  },

  conductor: {
    energy: {
      source: 'helios',
      hysteresis: 0.03,
      gates: {
        // Орбита собирается постепенно: сначала хэты, потом зонд
        'hats.closed': { above: 0.06 },
        probe: { above: 0.14 }
      }
    },

    phases: {
      void: { layers: ['solar', 'static', 'beacon', 'cosmos'], levels: { solar: 2 }, introFade: 8, fade: 4 },
      launch: { layers: ['kick', 'bass', 'hats.open', 'tick', 'pulsar', 'solar', 'static', 'beacon'], levels: { solar: -4, static: -4 }, fade: 4 },
      circling: { layers: ['kick', 'bass', 'hats', 'tick', 'pulsar', 'probe', 'cosmos', 'solar', 'beacon'], levels: { solar: -8, cosmos: -1 }, fade: 4 },
      nebula: { layers: ['solar', 'static', 'beacon', 'cosmos', 'theremin', 'satellites'], levels: { solar: 1, theremin: -2 }, fade: 4 },
      horizon: { layers: ['kick', 'bass', 'hats', 'tick', 'clap', 'pulsar', 'probe', 'satellites', 'cosmos', 'solar'], levels: { solar: -8, cosmos: -1, pulsar: -2 }, fade: 4 },
      singularity: { layers: ['kick', 'bass', 'hats', 'tick', 'clap', 'probe', 'satellites', 'theremin', 'cosmos'], levels: { probe: -3, satellites: -2 }, fade: 4 },
      farside: { layers: ['kick', 'bass', 'hats.open', 'tick', 'pulsar', 'probe', 'solar', 'beacon'], levels: { solar: -6 }, fade: 4 },
      reentry: { layers: ['kick', 'bass', 'pulsar', 'cosmos', 'solar', 'static', 'beacon'], levels: { solar: -3, static: -4, cosmos: -3 }, fade: 8 }
    },

    // Подъёмов мало, дробь одна: гипноз держится на ровном ходе
    builds: [
      { bars: [12, 16], riser: 4 },
      { bars: [72, 80], riser: 8, roll: { voice: 'snare', bars: 2 }, mute: { beats: 2, layers: ['satellites'] } },
      { bars: [108, 112], riser: 4, mute: { beats: 1, layers: ['kick', 'bass'] } }
    ],

    fills: {
      every: 32,
      beats: 1,
      bigEvery: 64,
      bigBeats: 2,
      voice: 'snare',
      start: 0.5,
      mute: ['kick'],
      skip: ['void', 'nebula']
    }
  },

  participation: {
    controls: {
      'perigee.depth': { range: [-0.7, 0], returnBars: 8 },
      'apogee.depth': { range: [-0.7, 0], returnBars: 8 },
      'spin.depth': { range: [-1, 0], returnBars: 8 },
      'plasma.depth': { range: [-0.6, 0], returnBars: 8 },
      'memory.chance': { range: [-0.015, 0.3], returnBars: 16 },
      'moons.pulses': { range: [-0.15, 0.3], returnBars: 8 },
      'contact.chance': { range: [-0.04, 0.3], returnBars: 8 },
      'bass.cutoff': { range: [-0.1, 0.15], returnBars: 8 },
      'probe.cutoff': { range: [-0.2, 0.25], returnBars: 8 },
      'satellites.cutoff': { range: [-0.25, 0.25], returnBars: 8 },
      'theremin.cutoff': { range: [-0.2, 0.2], returnBars: 8 },
      'cosmos.cutoff': { range: [-0.25, 0.25], returnBars: 8 },
      'solar.level': { range: [-0.3, 0.3], returnBars: 8 },
      'static.level': { range: [-0.3, 0.3], returnBars: 8 }
    },
    events: {
      pulsar: { cooldown: 0.5, note: { low: 'F4', high: 'F5' } },
      beacon: { cooldown: 1, note: { low: 'C6', high: 'C7' } }
    }
  },

  layout: {
    cols: 8,
    rows: 9,
    cell: [104, 116],
    gap: 3,
    rowGap: 30,
    rowLabels: ['энергия · дирижёр', 'модуляторы', 'генераторы', 'ритм', 'мелодия', 'эфир · эффекты', 'каналы', 'шины · возвраты', 'выход'],
    modulators: {
      helios: [0, 0, 1, 1],
      perigee: [0, 1, 1, 1],
      apogee: [1, 1, 1, 1],
      spin: [2, 1, 1, 1],
      flux: [3, 1, 1, 1],
      plasma: [4, 1, 1, 1],
      jitter: [5, 1, 1, 1],
      course: [0, 2, 1, 1],
      memory: [1, 2, 1, 1],
      moons: [2, 2, 1, 1],
      contact: [3, 2, 1, 1]
    },
    voices: {
      kick: [0, 3, 1, 1],
      bass: [1, 3, 1, 1],
      hats: [2, 3, 1, 1],
      tick: [3, 3, 1, 1],
      clap: [4, 3, 1, 1],
      snare: [5, 3, 1, 1],
      pulsar: [6, 3, 1, 1],
      probe: [0, 4, 1, 1],
      satellites: [1, 4, 1, 1],
      theremin: [2, 4, 1, 1],
      cosmos: [3, 4, 1, 1],
      solar: [0, 5, 1, 1],
      static: [1, 5, 1, 1],
      beacon: [2, 5, 1, 1],
      riser: [3, 5, 1, 1]
    },
    sequencers: ['kick', 'bass', 'hats', 'tick', 'clap', 'snare', 'probe', 'satellites', 'theremin', 'cosmos'],
    sequencerHeight: 150,
    conductorMapHeight: 280,
    channels: { row: 6 },
    buses: {
      drums: [0, 7, 1, 1],
      bass: [1, 7, 1, 1],
      music: [2, 7, 1, 1],
      air: [3, 7, 1, 1],
      fx: [4, 7, 1, 1]
    },
    system: {
      conductor: [1, 0, 7, 1],
      echo: [5, 7, 1, 1],
      space: [6, 7, 1, 1],
      master: [3, 8, 2, 1]
    }
  }
})
