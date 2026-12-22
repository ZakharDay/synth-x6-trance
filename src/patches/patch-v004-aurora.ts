// patch-v004-aurora
// Полярная ночь: сумерки, лёд, тропа, завеса, тишина, ленты, корона,
// отблеск, рассвет.
//
// Прогрессив-транс, 134 BPM. Почти весь трек стоит на одной ноте — ля, а
// форма растёт слоями: каждые 8 тактов что-то входит или уходит. Терции в
// первой половине нет, созвучия пустые; в «Короне» она появляется, и
// свет становится мажорным.
//
// Лад — ля миксолидийский: A B C# D E F# G. Это те же ноты, что в си миноре,
// поэтому в meta стоит B minor, а гармония держится на A.
//
// Петли разной длины: ток — 10 шестнадцатых, кристаллы — 11, лучи — 5 нот
// на 8 ударов, бочка и бас — 16.
//
// Время — в тактах (bars). Как устроен патч: docs/patch-guide.md

import { definePatch } from '../schema/patch.ts'

export default definePatch({
  format: 2,

  meta: {
    id: 'v004',
    name: 'aurora',
    title: 'Aurora',
    bpm: 134,
    root: 'B',
    scale: 'minor',
    harmonyScale: 'minor',
    seed: 6912
  },

  structure: {
    // 192 такта при 134 BPM — 5:44
    cycleBars: 192,
    phraseBars: 16,
    phases: [
      { id: 'dusk', name: 'Сумерки', bars: [0, 16], groove: 'horizon' },
      { id: 'ice', name: 'Лёд', bars: [16, 32], groove: 'march' },
      { id: 'path', name: 'Тропа', bars: [32, 64], groove: 'march' },
      { id: 'veil', name: 'Завеса', bars: [64, 80], groove: 'march' },
      { id: 'hush', name: 'Тишина', bars: [80, 96], groove: 'still' },
      { id: 'ribbons', name: 'Ленты', bars: [96, 128], groove: 'glow' },
      { id: 'corona', name: 'Корона', bars: [128, 160], groove: 'crown' },
      { id: 'embers', name: 'Отблеск', bars: [160, 176], groove: 'march' },
      { id: 'dawn', name: 'Рассвет', bars: [176, 192], groove: 'march' }
    ]
  },

  modulators: [
    // Энергия растёт ровно весь цикл: такт T — это T / 192. Слои входят по
    // порогам, а уходят по составу секций
    { id: 'ascent', name: 'Подъём', label: 'энергия цикла', type: 'lfo', shape: 'saw', period: 192 },
    { id: 'curtain', name: 'LFO 43 такта', label: 'ток · срез', type: 'lfo', shape: 'triangle', period: 43 },
    { id: 'ribbon', name: 'LFO 29 тактов', label: 'лучи, эхо, бас', type: 'lfo', shape: 'sine', period: 29 },
    { id: 'sway', name: 'LFO 9 тактов', label: 'панорама', type: 'lfo', shape: 'sine', period: 9 },
    { id: 'haze', name: 'Плавный рандом', label: 'завеса, зал', type: 'smoothRandom', period: 17 },
    { id: 'gust', name: 'Порывы', label: 'ветер', type: 'smoothRandom', period: 6 },
    { id: 'shiver', name: 'Аудио-LFO', label: 'иней', type: 'audioLfo', hz: [40, 80], rate: 0.6 },
    { id: 'choice', name: 'S&H 8 тактов', label: 'ток · лучи', type: 'sampleHold', sources: ['curtain'], interval: 8 },
    { id: 'lattice', name: 'Turing-петля', label: 'ноты кристаллов', type: 'turing', length: 11, stepsPerBar: 16, chance: 0.012 },
    { id: 'facets', name: 'Евклидов ритм', label: 'ритм кристаллов', type: 'euclid', steps: 11, stepsPerBar: 16, pulses: 0.28, rotate: 3 },
    { id: 'spark', name: 'Кубик 1/8', label: 'искры', type: 'dice', stepsPerBar: 8, chance: 0.045 }
  ],

  routes: [
    { from: 'ascent', to: 'lattice.chance', amount: 0.04, mode: 'uni' },
    { from: 'ribbon', to: 'facets.pulses', amount: 0.08 },
    { from: 'haze', to: 'spark.chance', amount: 0.035 },
    { from: 'haze', to: 'shiver.rate', amount: 0.3 },

    // Главное движение: фильтры открываются вместе с циклом и дышат сверху
    { from: 'ribbon', to: 'bass.cutoff', amount: 0.05 },
    { from: 'curtain', to: 'current.cutoff', amount: 0.24 },
    { from: 'ascent', to: 'current.envDecay', amount: 0.18, mode: 'uni' },
    { from: 'ribbon', to: 'current.resonance', amount: 0.1 },
    { from: 'sway', to: 'current.pan', amount: 0.2 },
    { from: 'ascent', to: 'rays.cutoff', amount: 0.22, mode: 'uni' },
    { from: 'ribbon', to: 'rays.cutoff', amount: 0.18 },
    { from: 'curtain', to: 'rays.decay', amount: 0.15 },
    { from: 'ribbon', to: 'call.cutoff', amount: 0.1 },
    { from: 'ascent', to: 'curtains.cutoff', amount: 0.18, mode: 'uni' },
    { from: 'haze', to: 'curtains.detune', amount: 0.2 },
    { from: 'haze', to: 'curtains.width', amount: 0.15 },
    { from: 'sway', to: 'crystals.pan', amount: -0.4 },
    { from: 'sway', to: 'hats.pan', amount: 0.12 },

    { from: 'gust', to: 'wind.level', amount: 0.3 },
    { from: 'gust', to: 'wind.cutoff', amount: 0.22 },
    { from: 'shiver', to: 'frost.rate', amount: 1, mode: 'uni' },

    { from: 'ribbon', to: 'echo.feedback', amount: 0.12 },
    { from: 'haze', to: 'sky.roomSize', amount: 0.07 }
  ],

  triggers: [
    // Петля в 11 шагов против такта в 16
    { from: 'facets', to: 'crystals', velocity: 0.75, note: { source: 'lattice', low: 'E4', high: 'E5' } },
    { from: 'spark', to: 'glints', velocity: 0.65, note: { source: 'spark', low: 'E6', high: 'E7' } }
  ],

  voices: {
    kick: {
      name: 'Бочка',
      type: 'kick',
      channel: { bus: 'drums', volume: -4 },
      // Тело на A1 — в тонику с басом; щелчок тихий, удар круглый
      params: { pitch: 55, punch: 2.9, pitchDecay: 0.034, decay: 0.16, click: 0.22, clickTone: 3000, drive: 1.25 }
    },
    bass: {
      name: 'Бас',
      type: 'bass',
      channel: { bus: 'bass', volume: -8 },
      params: { cutoff: 170, resonance: 1.5, envAmount: 480, envDecay: 0.075, gate: 0.66, sub: 0.85, saw: 0.38, detune: 5, attack: 0.004 }
    },
    hats: {
      name: 'Хэты',
      type: 'hats',
      channel: { bus: 'drums', volume: -17 },
      params: { tone: 8800, closedDecay: 0.022, openDecay: 0.17, closedLevel: 0.4, openLevel: 0.75 }
    },
    tick: {
      name: 'Наст',
      type: 'tick',
      channel: { bus: 'drums', volume: -7, sends: { echo: -15 } },
      params: { tone: 3200, decay: 0.012, body: 0.35 }
    },
    clap: {
      name: 'Клэп',
      type: 'clap',
      channel: { bus: 'drums', volume: -12, sends: { sky: -11 } },
      params: { tone: 1500, decay: 0.18, spread: 0.011 }
    },
    crystals: {
      name: 'Кристаллы',
      type: 'wood',
      channel: { bus: 'drums', volume: -14, sends: { echo: -10, sky: -13 } },
      // Стеклянный щипок: длинный, почти без спада высоты
      params: { decay: 0.36, hardness: 1.4, pitchDrop: 0.01, pan: 0 }
    },

    current: {
      name: 'Ток',
      type: 'acid',
      channel: { bus: 'music', volume: -14, sends: { echo: -13, sky: -18 } },
      // Мягче обычного acid: журчит под лучами, а не кричит
      params: { cutoff: 430, resonance: 7, envAmount: 1200, envDecay: 0.12, accent: 0.45, glide: 0.07, gate: 0.65, drive: 0.12 }
    },
    rays: {
      name: 'Лучи',
      type: 'arp',
      channel: { bus: 'music', volume: -8, sends: { echo: -8, sky: -12 } },
      params: { cutoff: 900, resonance: 2.5, envAmount: 1800, decay: 0.16 }
    },
    call: {
      name: 'Зов',
      type: 'lead',
      channel: { bus: 'music', volume: -9, sends: { echo: -11, sky: -8 } },
      params: {
        cutoff: 1100,
        resonance: 2.5,
        envAmount: 700,
        envDecay: 0.5,
        drive: 0.1,
        edge: 0.06,
        glide: 0.13,
        vibrato: 18,
        attack: 0.05,
        release: 0.5
      }
    },
    curtains: {
      name: 'Полотна',
      type: 'pad',
      // В замере широкий пэд кажется тише, чем есть: таблица сводит голоса в моно
      channel: { bus: 'music', volume: -8, sends: { sky: -8 } },
      params: { cutoff: 800, lowCut: 210, detune: 26, width: 0.8, attack: 1.8, release: 3.2 }
    },

    wind: {
      name: 'Ветер',
      type: 'ocean',
      channel: { bus: 'air', volume: -14 },
      params: { level: 0.4, cutoff: 520, foam: 7000 }
    },
    frost: {
      name: 'Иней',
      type: 'cicadas',
      channel: { bus: 'air', volume: -17 },
      // rate = 40: вся скорость приходит из модулятора shiver
      params: { level: 0.3, rate: 40, tone: 8200 }
    },
    glints: {
      name: 'Искры',
      type: 'birds',
      channel: { bus: 'air', volume: -20, sends: { echo: -8, sky: -8 } },
      // Паузы — одна шестнадцатая при 134 BPM: 60 / 134 / 4 = 0.112
      params: { glide: 1.06, decay: 0.06, spacing: 0.112, brightness: 0.35, chirps: 3, spread: 0.9 }
    },

    riser: {
      name: 'Нарастание',
      type: 'riser',
      manual: { bars: 4 },
      channel: { bus: 'fx', volume: -18, sends: { sky: -8 } },
      params: { bars: 4, from: 220, to: 6500 }
    },
    snare: {
      name: 'Малый',
      type: 'snare',
      manual: true,
      channel: { bus: 'fx', volume: -19, sends: { sky: -11 } },
      params: { tone: 190, snappy: 0.5, decay: 0.09 }
    }
  },

  grooves: {
    // Сумерки: пустая квинта и нона, восемь тактов на аккорд
    horizon: {
      harmony: { chords: ['A1', 'G1'], barsPerChord: 8 },
      patterns: {
        curtains: { chord: [0, 4, 8], steps: 'x' + '-'.repeat(127), octave: 3, velocity: 0.5 }
      }
    },

    // Лёд, Тропа, Завеса, Отблеск, Рассвет: одна нота
    march: {
      harmony: { chords: ['A1'] },
      patterns: {
        kick: 'X... X... X... X...',
        bass: {
          phases: {
            // Лёд: ровно, без отклонений
            ice: { steps: '.Xxo .Xxo .Xxo .Xxo', pitches: '. 0 0 0   . 0 0 0   . 0 0 0   . 0 0 0' }
          },
          default: {
            // Четыре такта: октава в конце второго, G — в конце четвёртого
            steps: '.Xxo .Xxo .Xxo .Xxo'.repeat(4),
            pitches:
              '. 0 0 0   . 0 0 0   . 0 0 0   . 0 0 0   ' +
              '. 0 0 0   . 0 0 0   . 0 0 0   . 0 12 0   ' +
              '. 0 0 0   . 0 0 0   . 0 0 0   . 0 0 0   ' +
              '. 0 0 0   . 0 0 0   . 0 7 0   . -2 -2 0'
          }
        },
        'hats.closed': 'oo.o xo.o oo.o xo.x',
        'hats.open': '..x. ..x. ..x. ..x.',
        tick: '.... .... .... ...x .... ..x. .... ...x',
        // Ступени от корня: 0 A, 1 B, 3 D, 4 E, 6 G, 7 A. Терции (2) здесь нет.
        // Фраза 10 шагов, восемь раз подряд — пять тактов
        current: {
          variants: [
            '0 . 0 . 4~   0 . . 6 . '.repeat(8),
            '0 . . 7~ 6   . 0 . 4 . '.repeat(8),
            '0 0 . 3~ 4   . . 0 . 1 '.repeat(8)
          ],
          cycle: true,
          octave: 3
        },
        // Пять нот на восемь ударов в такте: рисунок сдвигается сам
        rays: { arp: { steps: 'x.x. .x.x ..xx .xx.', degrees: [0, 4, 6, 8, 11], octave: 4, octaves: 1, modes: ['up'] } },
        curtains: { chord: [0, 4, 8], steps: 'x' + '-'.repeat(127), octave: 3, velocity: 0.45 }
      }
    },

    // Тишина: D, Em, G, A — по четыре такта, мелодия только намечена
    still: {
      harmony: { chords: ['D2', 'E1', 'G1', 'A1'], barsPerChord: 4 },
      patterns: {
        // Ступени от B3: 6 A4, 7 B4, 8 C#5, 9 D5, 10 E5, 11 F#5, 12 G5, 13 A5
        call: {
          tokens: [
            '11 - - - - - - -   - - - - 9~ - - -',
            '6 - - - - - - -   - - - - - - - -',
            '- - - - . . . .   . . . . . . . .',
            '. . . . . . . .   . . . . 9 - - -',
            '10 - - - - - - -   - - - - 9~ - - -',
            '7 - - - - - - -   - - - - - - - -',
            '- - - - . . . .   . . . . . . . .',
            '. . . . . . . .   . . . . 11 - - -',
            '12 - - - - - - -   - - - - 11~ - - -',
            '9 - - - - - - -   - - - - - - - -',
            '- - - - . . . .   . . . . . . . .',
            '. . . . . . . .   . . . . 9 - - -',
            // Здесь впервые звучит начало темы «Короны»
            '10 - - - - - - -   - - - - 11~ - - -',
            '8 - - - - - - -   - - - - - - - -',
            '- - - - - - - -   . . . . . . . .',
            '. . . . . . . .   . . . . . . . .'
          ].join(' '),
          octave: 3,
          transpose: false
        },
        rays: { arp: { steps: 'x... .x.. ..x. ....', degrees: [0, 4, 7, 9, 11], octave: 4, octaves: 1, modes: ['updown'] } },
        curtains: { chord: [0, 2, 4], steps: 'x' + '-'.repeat(63), octave: 3, velocity: 0.55 }
      }
    },

    // Ленты: двенадцать тактов на месте, четыре — на тон ниже
    glow: {
      harmony: { chords: ['A1', 'A1', 'A1', 'G1'], barsPerChord: 4 },
      patterns: {
        kick: 'X... X... X... X...',
        bass: {
          steps: '.Xxo .Xxo .Xxo .Xxo'.repeat(2),
          pitches: '. 0 0 0   . 0 0 0   . 0 0 0   . 0 0 0   ' + '. 0 0 0   . 0 0 0   . 0 12 0   . 0 7 0'
        },
        'hats.closed': 'oo.o xo.o oo.o xo.x',
        'hats.open': '..x. ..x. ..x. ..x.',
        tick: '.... .... .... ...x .... ..x. .... ...x',
        clap: '.... x... .... x...',
        current: {
          variants: ['0 . 0 . 4~   0 . . 6 . '.repeat(8), '0 . 4 . 7~   6 . 0 4 . '.repeat(8)],
          select: 'choice',
          octave: 3
        },
        rays: {
          arp: {
            steps: 'x.x. .x.x ..xx .xx.',
            degrees: [0, 4, 6, 8, 11],
            octave: 4,
            octaves: 1,
            modes: ['up', 'converge'],
            select: 'choice'
          }
        },
        curtains: { chord: [0, 4, 8], steps: 'x' + '-'.repeat(63), octave: 3, velocity: 0.4 }
      }
    },

    // Корона: появляется терция, тема и три аккорда — A, G, D
    crown: {
      harmony: { chords: ['A1', 'A1', 'G1', 'D2'], barsPerChord: 4 },
      patterns: {
        kick: 'X... X... X... X...',
        bass: {
          steps: '.Xxo .Xxo .Xxo .Xxo'.repeat(2),
          pitches: '. 0 0 0   . 0 0 0   . 0 0 0   . 0 0 0   ' + '. 0 0 0   . 0 0 0   . 0 12 0   . 0 7 0'
        },
        'hats.closed': 'oo.o xo.o oo.o xo.x',
        'hats.open': '..x. ..x. ..x. ..x.',
        tick: '.... .... .... ...x .... ..x. .... ...x',
        clap: '.... x... .... x...',
        current: { tokens: '0 . 0 . 4~   0 . . 7 . '.repeat(8), octave: 3 },
        rays: { arp: { steps: 'x.x. .x.x ..xx .xx.', degrees: [0, 2, 4, 7, 9], octave: 4, octaves: 1, modes: ['up', 'converge'], select: 'choice' } },
        // Ступени от B3: 6 A4, 7 B4, 8 C#5, 9 D5, 10 E5, 11 F#5, 12 G5,
        // 13 A5, 14 B5, 15 C#6
        call: {
          variants: [
            [
              '10 - - - - - - -   - - - - 11~ - - -',
              '8 - - - - - - -   - - - - . . . .',
              '10 - - - - - - -   - - - - 13 - - -',
              '11 - - - 10 - - -   - - - - . . . .',
              '10 - - - - - - -   - - - - 11~ - - -',
              '8 - - - - - - -   - - - - 7 - - -',
              '6 - - - - - - -   - - - - - - - -',
              '. . . . . . . .   . . . . 7 - 8 -',
              '9 - - - - - - -   - - - - 10~ - - -',
              '7 - - - - - - -   - - - - . . . .',
              '9 - - - - - - -   12 - - - 11~ - - -',
              '9 - - - - - - -   - - - - . . . .',
              '11 - - - - - - -   - - - - 13~ - - -',
              '9 - - - - - - -   - - - - 10 - - -',
              '11 - - - 10 - - -   9 - - - 7~ - - -',
              '8 - - - - - - -   - - - - . . . .'
            ].join(' '),
            [
              '13 - - - - - - -   - - - - 11~ - - -',
              '10 - - - - - - -   - - - - . . . .',
              '13 - - - - - - -   - - - - 15 - - -',
              '14 - - - 13 - - -   - - - - . . . .',
              '13 - - - - - - -   - - - - 11~ - - -',
              '10 - - - - - - -   - - - - 8 - - -',
              '10 - - - - - - -   - - - - - - - -',
              '. . . . . . . .   . . . . 10 - 11 -',
              '12 - - - - - - -   - - - - 14~ - - -',
              '9 - - - - - - -   - - - - . . . .',
              '12 - - - 11 - - -   9 - - - 7 - - -',
              '9 - - - - - - -   - - - - . . . .',
              '11 - - - - - - -   - - - - 13~ - - -',
              '11 - - - - - - -   - - - - 9 - - -',
              '10 - - - 9 - - -   7 - - - 9~ - - -',
              '6 - - - - - - -   - - - - . . . .'
            ].join(' ')
          ],
          labels: ['зов', 'ответ'],
          cycle: true,
          octave: 3,
          transpose: false
        },
        curtains: { chord: [0, 2, 4], steps: 'x' + '-'.repeat(63), octave: 3, velocity: 0.45 }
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
      echo: {
        volume: -3,
        chain: [
          { type: 'filter', id: 'hp', mode: 'highpass', frequency: 420 },
          { type: 'pingPongDelay', time: '8n.', feedback: 0.52 },
          { type: 'filter', id: 'lp', mode: 'lowpass', frequency: 3200 }
        ],
        knobs: ['feedback', 'lpFrequency']
      },
      sky: {
        volume: -6,
        chain: [
          { type: 'filter', mode: 'highpass', frequency: 300 },
          { type: 'freeverb', roomSize: 0.9, dampening: 3600 }
        ],
        knobs: ['roomSize', 'dampening']
      }
    },
    sidechain: { source: 'kick', buses: ['music', 'air'], depth: 0.4, release: 0.19 },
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
      source: 'ascent',
      hysteresis: 0.01,
      // Слой входит на такте T, если порог T / 192 − 0.01 − 0.002
      gates: {
        // такт 24
        tick: { above: 0.113 },
        // такт 40
        rays: { above: 0.196 },
        // такт 48
        'hats.closed': { above: 0.238 },
        // такт 56
        current: { above: 0.279 },
        // такт 112
        clap: { above: 0.571 }
      }
    },

    phases: {
      dusk: { layers: ['wind', 'frost', 'glints', 'curtains'], levels: { wind: 2 }, introFade: 8, fade: 4 },
      ice: { layers: ['kick', 'bass', 'tick', 'wind', 'frost', 'glints'], levels: { wind: -4, frost: -3 }, fade: 4 },
      path: { layers: ['kick', 'bass', 'hats', 'tick', 'crystals', 'rays', 'current', 'wind', 'glints'], levels: { wind: -7, rays: -2 }, fade: 4 },
      veil: { layers: ['kick', 'bass', 'hats', 'tick', 'crystals', 'rays', 'current', 'curtains', 'wind'], levels: { wind: -8, crystals: -1 }, fade: 4 },
      hush: { layers: ['curtains', 'call', 'rays', 'wind', 'frost', 'glints'], levels: { wind: 1, call: -2 }, fade: 2 },
      ribbons: { layers: ['kick', 'bass', 'hats', 'tick', 'clap', 'crystals', 'rays', 'current', 'curtains', 'wind'], levels: { wind: -8, crystals: -2 }, fade: 2 },
      corona: { layers: ['kick', 'bass', 'hats', 'tick', 'clap', 'current', 'rays', 'call', 'curtains'], levels: { current: -3, rays: -2 }, fade: 4 },
      embers: { layers: ['kick', 'bass', 'hats.open', 'tick', 'crystals', 'rays', 'curtains', 'wind', 'glints'], levels: { wind: -6, rays: -3 }, fade: 4 },
      dawn: { layers: ['kick', 'bass', 'crystals', 'curtains', 'wind', 'frost', 'glints'], levels: { wind: -3, frost: -3, curtains: -2 }, fade: 8 }
    },

    // Больших дропов нет: главный подъём один, из «Тишины»
    builds: [
      { bars: [12, 16], riser: 4 },
      { bars: [88, 96], riser: 8, roll: { voice: 'snare', bars: 2 }, mute: { beats: 2, layers: ['rays'] } },
      { bars: [124, 128], riser: 4, mute: { beats: 1, layers: ['kick', 'bass'] } }
    ],

    fills: {
      every: 16,
      beats: 1,
      bigEvery: 64,
      bigBeats: 2,
      voice: 'snare',
      start: 0.5,
      mute: ['kick'],
      skip: ['dusk', 'hush']
    }
  },

  participation: {
    controls: {
      'curtain.depth': { range: [-0.7, 0], returnBars: 8 },
      'ribbon.depth': { range: [-0.7, 0], returnBars: 8 },
      'sway.depth': { range: [-1, 0], returnBars: 8 },
      'gust.depth': { range: [-0.6, 0], returnBars: 8 },
      'lattice.chance': { range: [-0.012, 0.3], returnBars: 16 },
      'facets.pulses': { range: [-0.15, 0.3], returnBars: 8 },
      'spark.chance': { range: [-0.04, 0.3], returnBars: 8 },
      'bass.cutoff': { range: [-0.1, 0.15], returnBars: 8 },
      'current.cutoff': { range: [-0.2, 0.25], returnBars: 8 },
      'rays.cutoff': { range: [-0.25, 0.25], returnBars: 8 },
      'call.cutoff': { range: [-0.2, 0.2], returnBars: 8 },
      'curtains.cutoff': { range: [-0.25, 0.25], returnBars: 8 },
      'wind.level': { range: [-0.3, 0.3], returnBars: 8 },
      'frost.level': { range: [-0.3, 0.3], returnBars: 8 }
    },
    events: {
      crystals: { cooldown: 0.5, note: { low: 'E4', high: 'E5' } },
      glints: { cooldown: 1, note: { low: 'E6', high: 'E7' } }
    }
  },

  layout: {
    cols: 8,
    rows: 9,
    cell: [104, 116],
    gap: 3,
    rowGap: 30,
    rowLabels: ['энергия · дирижёр', 'модуляторы', 'генераторы', 'ритм', 'мелодия', 'воздух · эффекты', 'каналы', 'шины · возвраты', 'выход'],
    modulators: {
      ascent: [0, 0, 1, 1],
      curtain: [0, 1, 1, 1],
      ribbon: [1, 1, 1, 1],
      sway: [2, 1, 1, 1],
      haze: [3, 1, 1, 1],
      gust: [4, 1, 1, 1],
      shiver: [5, 1, 1, 1],
      choice: [0, 2, 1, 1],
      lattice: [1, 2, 1, 1],
      facets: [2, 2, 1, 1],
      spark: [3, 2, 1, 1]
    },
    voices: {
      kick: [0, 3, 1, 1],
      bass: [1, 3, 1, 1],
      hats: [2, 3, 1, 1],
      tick: [3, 3, 1, 1],
      clap: [4, 3, 1, 1],
      snare: [5, 3, 1, 1],
      crystals: [6, 3, 1, 1],
      current: [0, 4, 1, 1],
      rays: [1, 4, 1, 1],
      call: [2, 4, 1, 1],
      curtains: [3, 4, 1, 1],
      wind: [0, 5, 1, 1],
      frost: [1, 5, 1, 1],
      glints: [2, 5, 1, 1],
      riser: [3, 5, 1, 1]
    },
    sequencers: ['kick', 'bass', 'hats', 'tick', 'clap', 'snare', 'current', 'rays', 'call', 'curtains'],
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
      sky: [6, 7, 1, 1],
      master: [3, 8, 2, 1]
    }
  }
})
