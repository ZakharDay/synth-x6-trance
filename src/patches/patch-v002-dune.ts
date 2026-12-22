// patch-v002-dune
// Ночной караван: сумерки, караван, мираж, колодец, буря, рассвет, ночь.
//
// Лад — ми фригийский доминантный: E F G# A B C D. Характер держится на
// полутоне E–F и на скачке F–G#. Ударные — psytrance, поверх них два
// барабана: низкий «дум» по записанному рисунку и высокий «тек», который
// играет евклидов ритм. Два пика: «Буря» с мелодией и «Рассвет», где к ней
// добавляются acid и цитра.
//
// Время — в тактах (bars). Как устроен патч: docs/patch-guide.md

import { definePatch } from '../schema/patch.ts'

export default definePatch({
  format: 2,

  meta: {
    id: 'v002',
    name: 'dune',
    title: 'Dune',
    bpm: 142,
    root: 'E',
    scale: 'phrygianDominant',
    harmonyScale: 'phrygianDominant',
    seed: 42
  },

  structure: {
    cycleBars: 144,
    phraseBars: 16,
    phases: [
      { id: 'dusk', name: 'Сумерки', bars: [0, 16], groove: 'sand' },
      { id: 'caravan', name: 'Караван', bars: [16, 32], groove: 'sand' },
      { id: 'mirage', name: 'Мираж', bars: [32, 64], groove: 'sand' },
      { id: 'well', name: 'Колодец', bars: [64, 80], groove: 'halt' },
      { id: 'storm', name: 'Буря', bars: [80, 112], groove: 'storm' },
      { id: 'sunrise', name: 'Рассвет', bars: [112, 128], groove: 'storm' },
      { id: 'night', name: 'Ночь', bars: [128, 144], groove: 'sand' }
    ]
  },

  modulators: [
    {
      id: 'sun',
      name: 'Цикл энергии',
      label: 'энергия цикла',
      type: 'lfo',
      shape: 'sine',
      period: 144,
      // Синус начинается с минимума, вершина — в половине хода. Сдвиг ставит
      // вершину на 96-й такт, в середину «Бури», минимум — на 24-й
      phase: -0.16667
    },
    { id: 'ridge', name: 'LFO 21 такт', label: 'acid · срез', type: 'lfo', shape: 'triangle', period: 21 },
    { id: 'haze', name: 'LFO 11 тактов', label: 'цитра, мелодия, эхо', type: 'lfo', shape: 'sine', period: 11 },
    { id: 'gust', name: 'Порывы', label: 'ветер', type: 'smoothRandom', period: 3 },
    { id: 'heat', name: 'Плавный рандом', label: 'пэд, зал', type: 'smoothRandom', period: 17 },
    { id: 'sway', name: 'LFO 5 тактов', label: 'панорама', type: 'lfo', shape: 'sine', period: 5 },
    { id: 'chirr', name: 'Аудио-LFO', label: 'сверчки', type: 'audioLfo', hz: [40, 80], rate: 0.3 },
    // Источник один: среднее двух тянется к середине, и второй вариант звучал бы чаще других
    { id: 'pick', name: 'S&H 4 такта', label: 'acid · цитра', type: 'sampleHold', sources: ['ridge'], interval: 4 },
    { id: 'turn', name: 'S&H 16 тактов', label: 'прогрессия', type: 'sampleHold', sources: ['haze', 'heat'], interval: 16 },
    { id: 'turingTek', name: 'Turing-петля', label: 'ноты тека', type: 'turing', length: 8, stepsPerBar: 16, chance: 0.03 },
    { id: 'euclidTek', name: 'Евклидов ритм', label: 'ритм тека', type: 'euclid', steps: 16, stepsPerBar: 16, pulses: 0.4375, rotate: 3 }
  ],

  routes: [
    // Модуляторы управляют друг другом: тек гуще и свободнее к пику
    { from: 'sun', to: 'turingTek.chance', amount: 0.1, mode: 'uni' },
    { from: 'haze', to: 'euclidTek.pulses', amount: 0.12 },
    { from: 'heat', to: 'chirr.rate', amount: 0.3 },

    { from: 'ridge', to: 'snake.cutoff', amount: 0.3 },
    { from: 'haze', to: 'snake.resonance', amount: 0.15 },
    { from: 'sway', to: 'snake.pan', amount: 0.25 },
    { from: 'haze', to: 'qanun.cutoff', amount: 0.25 },
    { from: 'heat', to: 'qanun.decay', amount: 0.2 },
    { from: 'sun', to: 'zurna.cutoff', amount: 0.2 },
    { from: 'haze', to: 'zurna.cutoff', amount: 0.08 },
    { from: 'heat', to: 'veil.detune', amount: 0.25 },
    { from: 'sun', to: 'veil.cutoff', amount: 0.15 },
    // Тек и хэты расходятся в разные стороны
    { from: 'sway', to: 'tek.pan', amount: 0.35 },
    { from: 'sway', to: 'hats.pan', amount: -0.2 },

    // Порыв ветра — одновременно громче и ярче
    { from: 'gust', to: 'wind.level', amount: 0.35 },
    { from: 'gust', to: 'wind.cutoff', amount: 0.3 },
    { from: 'chirr', to: 'crickets.rate', amount: 1, mode: 'uni' },

    { from: 'haze', to: 'echo.feedback', amount: 0.15 },
    { from: 'heat', to: 'hall.roomSize', amount: 0.15 }
  ],

  triggers: [
    { from: 'euclidTek', to: 'tek', velocity: 0.8, note: { source: 'turingTek', low: 'E4', high: 'D5' } },
    // Зип — в начале каждой 16-тактовой фразы
    { from: 'turn', to: 'zap', velocity: 0.7 }
  ],

  voices: {
    kick: {
      name: 'Бочка',
      type: 'kick',
      channel: { bus: 'drums', volume: -4 },
      // Тело на B1 — квинта к E: сама E1 ниже, чем успевает прозвучать короткая бочка
      params: { pitch: 61.7, punch: 2.8, pitchDecay: 0.03, decay: 0.15, click: 0.4, drive: 1.3 }
    },
    bass: {
      name: 'Бас',
      type: 'bass',
      channel: { bus: 'bass', volume: -8 },
      // E1 — 41 Гц: пилы громче, чем в v001, чтобы бас читался на маленьких колонках
      params: { cutoff: 190, resonance: 1.5, envAmount: 700, envDecay: 0.06, gate: 0.58, sub: 0.75, saw: 0.45, detune: 5, attack: 0.004 }
    },
    hats: {
      name: 'Хэты',
      type: 'hats',
      channel: { bus: 'drums', volume: -19 },
      params: { tone: 9000, closedDecay: 0.028, openDecay: 0.18, closedLevel: 0.45, openLevel: 0.75 }
    },
    clap: {
      name: 'Клэп',
      type: 'clap',
      channel: { bus: 'drums', volume: -18, sends: { hall: -18 } },
      params: { tone: 1100, decay: 0.12, spread: 0.012 }
    },
    doum: {
      name: 'Дум',
      type: 'wood',
      channel: { bus: 'perc', volume: -11, sends: { hall: -20 } },
      params: { decay: 0.24, hardness: 0.7, pitchDrop: 0.35, pan: 0.1 }
    },
    tek: {
      name: 'Тек',
      type: 'wood',
      channel: { bus: 'perc', volume: -17, sends: { echo: -18 } },
      params: { decay: 0.07, hardness: 2.6, pitchDrop: 0.15, pan: 0 }
    },

    snake: {
      name: 'Змея',
      type: 'acid',
      channel: { bus: 'music', volume: -14, sends: { echo: -18 } },
      params: { cutoff: 420, resonance: 11, envAmount: 1900, envDecay: 0.13, accent: 0.7, glide: 0.08, gate: 0.6, drive: 0.35 }
    },
    zurna: {
      name: 'Зурна',
      type: 'lead',
      channel: { bus: 'music', volume: -11, sends: { echo: -10, hall: -11 } },
      // Протяжнее и гнусавее, чем лид в v001: длинные глайды, заметное вибрато
      params: {
        cutoff: 1100,
        resonance: 7,
        envAmount: 1600,
        envDecay: 0.4,
        drive: 0.25,
        edge: 0.1,
        glide: 0.09,
        vibrato: 24,
        attack: 0.02,
        release: 0.18
      }
    },
    qanun: {
      name: 'Цитра',
      type: 'arp',
      channel: { bus: 'music', volume: -14, sends: { echo: -9, hall: -14 } },
      params: { cutoff: 1800, resonance: 2, envAmount: 3000, decay: 0.16 }
    },
    veil: {
      name: 'Марево',
      type: 'pad',
      channel: { bus: 'music', volume: -9, sends: { hall: -9 } },
      params: { cutoff: 1000, lowCut: 260, detune: 24, width: 0.7, attack: 1.4, release: 2.2 }
    },

    wind: {
      name: 'Ветер',
      type: 'ocean',
      channel: { bus: 'air', volume: -13 },
      params: { level: 0.4, cutoff: 600, foam: 7500 }
    },
    crickets: {
      name: 'Сверчки',
      type: 'cicadas',
      channel: { bus: 'air', volume: -13 },
      // rate = 40: вся скорость приходит из модулятора chirr
      params: { level: 0.4, rate: 40, tone: 4600 }
    },

    riser: {
      name: 'Нарастание',
      type: 'riser',
      manual: { bars: 4 },
      channel: { bus: 'fx', volume: -15, sends: { hall: -10 } },
      params: { bars: 4, from: 250, to: 7500 }
    },
    snare: {
      name: 'Малый',
      type: 'snare',
      manual: true,
      channel: { bus: 'fx', volume: -15, sends: { hall: -15 } },
      params: { tone: 220, snappy: 0.55, decay: 0.09 }
    },
    zap: {
      name: 'Зип',
      type: 'zap',
      manual: true,
      channel: { bus: 'fx', volume: -17, sends: { echo: -8, hall: -14 } },
      params: { from: 2600, to: 55, length: 0.28, growl: 2 }
    }
  },

  grooves: {
    // Песок: бас стоит на E, каждый третий аккорд — F, полутоном выше
    sand: {
      harmony: { chords: ['E1', 'E1', 'F1', 'E1'], barsPerChord: 4 },
      patterns: {
        kick: 'X... X... X... X...',
        bass: {
          phases: {
            // Караван: шаг верблюда — по две ноты через долю
            caravan: {
              steps: '..xx ..x. ..xx ..x.',
              pitches: '. . 0 0   . . 0 .   . . 0 12   . . 0 .'
            }
          },
          default: {
            steps: '.xxx .xxx .xxx .xxx'.repeat(2),
            pitches: '. 0 0 0   . 0 12 0   . 0 0 1   . 0 0 0   ' + '. 0 0 0   . 0 12 0   . 0 0 7   . 4 1 0'
          }
        },
        'hats.closed': '.oxo .oxo .oxo .oxx',
        'hats.open': '..x. ..x. ..x. ..x.',
        clap: '.... x... .... x..o',
        // Дум: три удара 3+3+2 и ответ в конце второго такта
        doum: {
          tokens: '0^ . . 0   . . 0 .   . . . .   0 . . .   ' + '0^ . . 0   . . 0 .   . . 0 .   4 . 0 .',
          octave: 2
        },
        // Ступени от корня: 0 E, 1 F, 2 G#, 3 A, 4 B, 7 — октава
        snake: {
          variants: [
            '0 . 0 1~   0 . 2 1   0 0 . 4~   3 2 1^ 0',
            '0 0 7 0   . 1~ 0 .   0 8~ 7^ 0   . 2 1 0',
            '0 . 1 2~   1 0 . 0   4^ 3~ 2 1   0 . 7 0'
          ],
          select: 'pick',
          octave: 3
        },
        veil: { chord: [0, 2, 4], steps: 'x' + '-'.repeat(63), octave: 3, velocity: 0.45 }
      }
    },

    // Колодец: караван встал. По два такта на аккорд, мелодия — одна и медленно
    halt: {
      harmony: { chords: ['A1', 'F1', 'D2', 'E1'], barsPerChord: 2 },
      patterns: {
        doum: { tokens: '0^ . . .   . . . .   . . 0 .   . . . .   ' + '0 . . .   . . . 0   . . . .   . . . .', octave: 2 },
        qanun: {
          arp: {
            steps: 'x..x ..x. x..x ....',
            degrees: [0, 2, 4],
            octave: 4,
            octaves: 2,
            modes: ['up', 'converge'],
            select: 'pick'
          }
        },
        zurna: {
          tokens: [
            '7 - - - - - - -   5 - - - 4 - - -',
            '3 - - - - - - -   - - - - . . . .',
            '5 - - - - - - -   4 - - - 3 - - -',
            '1 - - - - - - -   - - - - . . . .',
            '3 - - - - - 4 -   5 - - - 6 - - -',
            '5 - - - - - - -   3 - - - - - . .',
            '4 - - - 5 - 4 -   3 - 2 - - - - -',
            '2 - - - 1~ - - -   0 - - - - - . .'
          ].join(' '),
          octave: 4,
          transpose: false
        },
        veil: { chord: [0, 2, 4], steps: 'x' + '-'.repeat(31), octave: 3, velocity: 0.5 }
      }
    },

    // Буря и Рассвет: аккорд на такт, прогрессия меняется раз в 16 тактов
    storm: {
      harmony: {
        // E–A–F–E · E–A–D–E: мелодия ложится на обе
        variants: [
          ['E1', 'A1', 'F1', 'E1'],
          ['E1', 'A1', 'D2', 'E1']
        ],
        select: 'turn',
        barsPerChord: 1
      },
      patterns: {
        kick: 'X... X... X... X...',
        bass: {
          steps: '.xxx .xxx .xxx .xxx',
          pitches: '. 0 0 0   . 0 0 12   . 0 0 0   . 0 7 12'
        },
        'hats.closed': 'oxox oxox oxox oxxx',
        'hats.open': '..x. ..x. ..x. ..x.',
        clap: '.... x... .... x...',
        doum: { tokens: '0^ . . 0   . . 0 .   . . 0 .   0 . . 0', octave: 2 },
        // Ступени от E4: 4 B4, 5 C5, 7 E5, 8 F5, 9 G#5. Круг A–B–A–C — 16 тактов
        zurna: {
          variants: [
            // A — вопрос: вокруг B, спуск к тонике через F
            [
              '4 - - - 5 - 4 -   3 - 2 - - - - -',
              '3 - 4 - 5 - - -   4 - 3 - 2~ - 3 -',
              '5 - - - 6 - 5 -   4 - 5 - 3 - - -',
              '4 - 3 - 2 - 1~ -   0 - - - - - . .'
            ].join(' '),
            // B — ответ октавой выше
            [
              '7 - - - 8 - 7 -   5 - 4 - - - - -',
              '7 - 8 - 7 - - -   5 - 4 - 3 - - -',
              '8 - - - 9 - 8 -   7~ - 8 - 5 - - -',
              '7 - 5 - 4 - 2 -   4 - - - - - . .'
            ].join(' '),
            // C — крик: длинные ноты и возврат в тонику
            [
              '7 - - - - - - -   8 - 7 - 5 - - -',
              '5 - - - - - - -   7 - 5 - 3 - - -',
              '5 - - - - - - -   8 - 7 - 5 - - -',
              '4 - 5 - 4 - 2~ -   0 - - - - - . .'
            ].join(' ')
          ],
          labels: ['вопрос', 'ответ', 'крик'],
          cycle: [0, 1, 0, 2],
          octave: 4,
          transpose: false
        },
        qanun: {
          arp: {
            steps: 'X.xx .xX. xx.x X.xx',
            degrees: [0, 2, 4],
            octave: 4,
            octaves: 2,
            modes: ['updown', 'up', 'converge'],
            select: 'pick'
          }
        },
        snake: {
          // Рассвет короткий, поэтому варианты по порядку: второй — ответ в четвёртом такте
          variants: ['0 . 0 7~   0 . 4 0   0 0 . 7^   4 . 2 0', '0 0 7 0   . 4~ 2 .   0 7~ 0^ 0   . 4 2 0'],
          cycle: [0, 0, 0, 1],
          octave: 3
        },
        veil: { chord: [0, 2, 4], steps: 'x' + '-'.repeat(15), octave: 3, velocity: 0.4 }
      }
    }
  },

  mix: {
    buses: {
      drums: { volume: 0 },
      // Барабаны каравана — без низов: там бочка и бас
      perc: { volume: 0, chain: [{ type: 'filter', mode: 'highpass', frequency: 70 }] },
      bass: { volume: 0 },
      music: { volume: 0 },
      air: { volume: 0 },
      fx: { volume: 0 }
    },
    returns: {
      // Эхо пунктирной восьмой попадает в рисунок дума 3+3+2; верхи срезаны, будто далеко
      echo: {
        volume: -3,
        chain: [
          { type: 'filter', id: 'hp', mode: 'highpass', frequency: 350 },
          { type: 'pingPongDelay', time: '8n.', feedback: 0.45 },
          { type: 'filter', id: 'lp', mode: 'lowpass', frequency: 2600 }
        ],
        knobs: ['feedback', 'lpFrequency']
      },
      hall: {
        volume: -7,
        chain: [
          { type: 'filter', mode: 'highpass', frequency: 280 },
          { type: 'freeverb', roomSize: 0.88, dampening: 2400 }
        ],
        knobs: ['roomSize', 'dampening']
      }
    },
    sidechain: { source: 'kick', buses: ['music', 'air'], depth: 0.35, release: 0.15 },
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
      source: 'sun',
      hysteresis: 0.03,
      gates: {
        // Мираж собирается по ходу секции: сначала хэты, затем клэп
        'hats.closed': { above: 0.12 },
        clap: { above: 0.3 }
      }
    },

    phases: {
      dusk: { layers: ['wind', 'crickets', 'veil', 'doum'], levels: { wind: 2, doum: -6 }, introFade: 8, fade: 4 },
      caravan: { layers: ['kick', 'bass', 'hats.open', 'doum', 'tek', 'wind', 'crickets', 'zap'], levels: { wind: -5, crickets: -4 }, fade: 2 },
      mirage: { layers: ['kick', 'bass', 'hats', 'clap', 'doum', 'tek', 'snake', 'wind', 'zap'], levels: { wind: -9 }, fade: 2 },
      well: { layers: ['wind', 'crickets', 'veil', 'doum', 'qanun', 'zurna'], levels: { zurna: -3, qanun: 4, wind: 1 }, fade: 2 },
      storm: { layers: ['kick', 'bass', 'hats', 'clap', 'doum', 'tek', 'zurna', 'veil', 'wind', 'zap'], levels: { wind: -8, tek: 2 }, fade: 2 },
      sunrise: {
        layers: ['kick', 'bass', 'hats', 'clap', 'doum', 'zurna', 'qanun', 'snake', 'veil', 'zap'],
        levels: { snake: -3 },
        fade: 2
      },
      night: { layers: ['kick', 'bass', 'hats.open', 'doum', 'tek', 'snake', 'wind', 'crickets', 'zap'], levels: { wind: -4, crickets: -4, snake: -2 }, fade: 4 }
    },

    builds: [
      // Сумерки → Караван
      { bars: [12, 16], riser: 4, roll: { voice: 'snare', bars: 2 } },
      // Колодец → Буря: главный подъём трека
      { bars: [72, 80], riser: 8, roll: { voice: 'snare', bars: 4 }, mute: { beats: 2, layers: ['doum', 'qanun'] } },
      // Буря → Рассвет: короткий, бочка и бас выпадают на две доли
      { bars: [110, 112], riser: 2, roll: { voice: 'snare', bars: 1 }, mute: { beats: 2, layers: ['kick', 'bass'] } }
    ],

    fills: {
      every: 16,
      beats: 1,
      bigEvery: 32,
      bigBeats: 2,
      voice: 'snare',
      start: 0.6,
      mute: ['kick', 'hats.open'],
      skip: ['dusk', 'well']
    }
  },

  participation: {
    controls: {
      'ridge.depth': { range: [-0.7, 0], returnBars: 8 },
      'haze.depth': { range: [-0.7, 0], returnBars: 8 },
      'sway.depth': { range: [-1, 0], returnBars: 8 },
      'gust.depth': { range: [-0.6, 0], returnBars: 8 },
      'turingTek.chance': { range: [-0.03, 0.35], returnBars: 16 },
      'euclidTek.pulses': { range: [-0.2, 0.3], returnBars: 8 },
      'bass.cutoff': { range: [-0.1, 0.15], returnBars: 4 },
      'snake.cutoff': { range: [-0.2, 0.25], returnBars: 4 },
      'zurna.cutoff': { range: [-0.25, 0.2], returnBars: 4 },
      'qanun.cutoff': { range: [-0.25, 0.25], returnBars: 4 },
      'veil.cutoff': { range: [-0.25, 0.25], returnBars: 8 },
      'wind.level': { range: [-0.3, 0.3], returnBars: 8 },
      'crickets.level': { range: [-0.3, 0.3], returnBars: 8 }
    },
    events: {
      tek: { cooldown: 0.5, note: { low: 'E4', high: 'D5' } },
      zap: { cooldown: 4 }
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
      sun: [0, 0, 1, 1],
      ridge: [0, 1, 1, 1],
      haze: [1, 1, 1, 1],
      gust: [2, 1, 1, 1],
      heat: [3, 1, 1, 1],
      sway: [4, 1, 1, 1],
      chirr: [5, 1, 1, 1],
      pick: [0, 2, 1, 1],
      turn: [1, 2, 1, 1],
      turingTek: [2, 2, 1, 1],
      euclidTek: [3, 2, 1, 1]
    },
    voices: {
      kick: [0, 3, 1, 1],
      bass: [1, 3, 1, 1],
      hats: [2, 3, 1, 1],
      clap: [3, 3, 1, 1],
      snare: [4, 3, 1, 1],
      doum: [5, 3, 1, 1],
      tek: [6, 3, 1, 1],
      zap: [7, 3, 1, 1],
      snake: [0, 4, 1, 1],
      zurna: [1, 4, 1, 1],
      qanun: [2, 4, 1, 1],
      veil: [3, 4, 1, 1],
      wind: [0, 5, 1, 1],
      crickets: [1, 5, 1, 1],
      riser: [2, 5, 1, 1]
    },
    sequencers: ['kick', 'bass', 'hats', 'clap', 'snare', 'doum', 'snake', 'zurna', 'qanun', 'veil'],
    sequencerHeight: 150,
    conductorMapHeight: 280,
    channels: { row: 6 },
    buses: {
      drums: [0, 7, 1, 1],
      perc: [1, 7, 1, 1],
      bass: [2, 7, 1, 1],
      music: [3, 7, 1, 1],
      air: [4, 7, 1, 1],
      fx: [5, 7, 1, 1]
    },
    system: {
      conductor: [1, 0, 7, 1],
      echo: [6, 7, 1, 1],
      hall: [7, 7, 1, 1],
      master: [3, 8, 2, 1]
    }
  }
})
