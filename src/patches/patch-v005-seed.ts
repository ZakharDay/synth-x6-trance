// patch-v005-seed
// Ночная дорога: ровный шаг бочки и баса, а над ним — редкий тревожный мотив.
// Путь туда и обратно: из тишины через погоню и замирание к гребню и снова
// в ночь. 160 BPM, бас стоит на ля и в конце фразы шагает на фа.
//
// Время — в тактах (bars). Как устроен патч: docs/patch-guide.md

import { definePatch } from '../schema/patch.ts'

export default definePatch({
  format: 2,

  meta: {
    id: 'v005',
    name: 'seed',
    title: 'Seed',
    bpm: 160,
    root: 'A',
    scale: 'minor',
    harmonyScale: 'minor',
    seed: 326
  },

  // Модуляция вдвое чаще обычного ('64n'), чтобы у гейта были резкие края
  engine: { controlRate: '128n' },

  structure: {
    // 128 тактов при 160 BPM — 3:12, дальше по кругу. Границы кратны восьми:
    // фразы мотива и лида всегда начинаются вместе с секцией
    cycleBars: 128,
    phraseBars: 16,
    phases: [
      { id: 'night', name: 'Ночь', bars: [0, 8], groove: 'main' },
      { id: 'steps', name: 'Шаги', bars: [8, 16], groove: 'main' },
      { id: 'road', name: 'Дорога', bars: [16, 32], groove: 'main' },
      { id: 'chase', name: 'Погоня', bars: [32, 48], groove: 'main' },
      { id: 'main', name: 'Голос', bars: [48, 64], groove: 'main' },
      { id: 'hush', name: 'Замереть', bars: [64, 80], groove: 'main' },
      { id: 'dread', name: 'Страх', bars: [80, 96], groove: 'main' },
      { id: 'crest', name: 'Гребень', bars: [96, 112], groove: 'main' },
      { id: 'away', name: 'Прочь', bars: [112, 120], groove: 'main' },
      { id: 'fade', name: 'Стихает', bars: [120, 128], groove: 'main' }
    ]
  },

  modulators: [
    { id: 'unease', name: 'Плавный рандом', label: 'тревога', type: 'smoothRandom', period: 3 },
    // Нож рубит звук на куски: шестнадцатая слышна, шестнадцатая тихая.
    // Период 8/64 такта. phase — чтобы край не дрожал на границе
    { id: 'chop', name: 'LFO 1/8', label: 'нож', type: 'lfo', shape: 'square', period: 0.125, phase: 0.04 },
    // Время от времени ускоряет нож вдвое: 1/8 → 1/16 и обратно. Три такта
    // против четырёх у фразы, поэтому ноты попадают на разную скорость
    { id: 'pace', name: 'LFO 3 такта', label: 'скорость ножа', type: 'lfo', shape: 'triangle', period: 3 },
    // Открывает и прикрывает лид: темнее всего в 6-м такте, ярче всего в
    // 14-м (вершина на 13.5: 0.5 − 13.5 / 16 = −0.344)
    { id: 'sweep', name: 'LFO 16 тактов', label: 'лид · срез', type: 'lfo', shape: 'sine', period: 16, phase: -0.344 },
    // Один ход на весь трек: темнее всего в «Дороге», ярче всего в «Страхе»
    // и начале «Гребня» (вершина на такте 88: 0.5 − 88 / 128 = −0.1875)
    { id: 'journey', name: 'LFO 128 тактов', label: 'весь путь', type: 'lfo', shape: 'sine', period: 128, phase: -0.1875 },
    // Новое случайное число каждый такт: какая сцена с механизмами выпадет
    { id: 'hazard', name: 'Кубик', label: 'механизмы', type: 'dice', stepsPerBar: 1, chance: 1 }
  ],

  routes: [
    // Мотив то ближе, то глуше, и дрожит каждый раз по-разному
    { from: 'unease', to: 'motif.cutoff', amount: 0.12 },
    { from: 'unease', to: 'motif.vibrato', amount: 0.2 },
    { from: 'unease', to: 'motifHigh.cutoff', amount: 0.12 },

    // Только ускоряет: полтора такта 1/8, полтора такта 1/16
    { from: 'pace', to: 'chop.speed', amount: 0.25, mode: 'uni' },
    // Мотив и эхо скачут между тишиной и +6 дБ; запас на эти 6 дБ — в
    // громкости возвратов
    { from: 'chop', to: 'gate.level', amount: 0.5 },
    { from: 'chop', to: 'echo.level', amount: 0.5 },

    { from: 'sweep', to: 'lead.cutoff', amount: 0.15 },

    // Трек целиком открывается к гребню и закрывается обратно
    { from: 'journey', to: 'bass.cutoff', amount: 0.1 },
    { from: 'journey', to: 'motif.cutoff', amount: 0.08 },
    { from: 'journey', to: 'motifLow.cutoff', amount: 0.1 }
  ],

  voices: {
    kick: {
      name: 'Бочка',
      type: 'kick',
      channel: { bus: 'drums', volume: -4 },
      // Шестнадцатая при 160 BPM — 60 / 160 / 4 = 0.094 с: к ней бочка почти
      // затихла, и вступает бас. Тело на A1 — в тонику с басом. Щелчок тихий:
      // верх выше 6 кГц принадлежит хэтам
      params: { pitch: 55, punch: 2.9, pitchDecay: 0.028, decay: 0.125, click: 0.12, clickTone: 3500, drive: 1.3 }
    },
    kickHat: {
      name: 'Хэт бочки',
      type: 'hats',
      channel: { bus: 'drums', volume: -12 },
      // Верх для бочки: короткий и выше её щелчка (3.5 кГц), сливается с
      // ударом. Отдельный голос, чтобы не глушить открытый хэт
      params: { tone: 9500, closedDecay: 0.03, closedLevel: 0.8 }
    },
    bass: {
      name: 'Бас',
      type: 'bass',
      channel: { bus: 'bass', volume: -10 },
      // Жирный: полный саб, громкие пилы, ноты почти впритык друг к другу.
      // Срез открыт до 330 Гц: обертоны держат бас и на маленьких колонках
      params: { cutoff: 330, resonance: 1.3, envAmount: 1200, envDecay: 0.07, gate: 0.76, sub: 0.82, saw: 0.68, detune: 8, attack: 0.004 }
    },
    snare: {
      name: 'Малый',
      type: 'snare',
      manual: true,
      // В глубине того же зала, что и мотив: удар тихий, а посыл большой
      channel: { bus: 'drums', volume: -12, sends: { night: 9 } },
      params: { tone: 190, snappy: 0.7, decay: 0.13 }
    },
    hats: {
      name: 'Хэт',
      type: 'hats',
      channel: { bus: 'drums', volume: -14.5 },
      params: { tone: 8500, openDecay: 0.13, openLevel: 0.8 }
    },
    // Механизмы: пресс бьёт, привод едет, проводка искрит. Все далеко: прямой
    // звук тихий, слышно в основном зал
    impact: {
      name: 'Пресс',
      type: 'press',
      // Далеко, в глубине цеха: прямой звук тихий, слышно в основном зал
      // night и гул thunder
      channel: { bus: 'drums', volume: -18, sends: { thunder: 7, night: 9 } },
      // Низкий, но звонкий: лязг длинный и громче толчка
      params: { punch: 0.45, metal: 1, decay: 0.5, latch: 0.8, tone: 1000 }
    },
    servo: {
      name: 'Привод',
      type: 'servo',
      channel: { bus: 'drums', volume: -16, pan: -0.35, sends: { night: 8 } },
      // Вязкий: разгоняется тяжело, зубья проворачиваются по одному
      params: { travel: 0.9, drag: 0.85, gear: 13, stop: 0.35, tone: 550 }
    },
    spark: {
      name: 'Разряд',
      type: 'spark',
      // Посыл большой: зал срезает верх, а искры почти целиком из него
      channel: { bus: 'drums', volume: -5, pan: 0.4, sends: { night: 15 } },
      params: { density: 50, buzz: 0.6, tone: 2200 }
    },
    motif: {
      name: 'Мотив',
      type: 'lead',
      // Прямой звук идёт не через шину, а через возврат gate: его громкость
      // можно модулировать. Шина silent заглушена
      channel: { bus: 'silent', volume: -10, sends: { gate: 0, echo: -5, night: -4 } },
      // Ноты те же, что у лида, поэтому резонанс поднят над ним, к 1 кГц и выше.
      // Звонкий и близкий: чёткое начало, короткий хвост, резонанс держит
      // звук в узкой полосе; дрожит и скользит, но не визжит
      params: {
        cutoff: 950,
        resonance: 7,
        envAmount: 1500,
        envDecay: 0.22,
        drive: 0.15,
        edge: 0.1,
        glide: 0.09,
        vibrato: 18,
        attack: 0.008,
        release: 0.3
      }
    },
    motifLow: {
      name: 'Мотив ↓',
      type: 'lead',
      // Корень аккорда, через тот же нож. В эхо уходит меньше
      // остальных, чтобы повторы не мутили низ
      channel: { bus: 'silent', volume: -9, sends: { gate: 0, echo: -12, night: -14 } },
      // Плотный и тёмный: лежит на 98–147 Гц, над басом (55 Гц)
      params: {
        cutoff: 450,
        resonance: 3,
        envAmount: 900,
        envDecay: 0.18,
        drive: 0.25,
        edge: 0.08,
        glide: 0.09,
        vibrato: 6,
        attack: 0.006,
        release: 0.1
      }
    },
    motifHigh: {
      name: 'Мотив ↑',
      type: 'lead',
      // Терция аккорда: те же посылы, что у мотива, поэтому нож и эхо
      // режут их вместе и они слышны как один инструмент
      channel: { bus: 'silent', volume: -11, sends: { gate: 0, echo: -5, night: -3 } },
      // Чище и ровнее мотива. Срез высокий: сами ноты лежат на 1–1.4 кГц
      params: {
        cutoff: 2300,
        resonance: 4,
        envAmount: 2500,
        envDecay: 0.18,
        drive: 0.08,
        edge: 0.03,
        glide: 0.09,
        vibrato: 10,
        attack: 0.008,
        release: 0.3
      }
    },
    lead: {
      name: 'Лид',
      type: 'lead',
      // На переднем плане, мимо ножа. Эхо общее с мотивом, поэтому повторы
      // лида рубятся, а сам он тянется ровно
      channel: { bus: 'music', volume: -7, sends: { echo: -9, night: -9 } },
      // Протяжный и мягкий: верх прикрыт, резонанса и перегруза почти нет,
      // начало ноты выплывает. Нота не глохнет, пока её держат. Хвост — секунда
      params: {
        cutoff: 1000,
        resonance: 1.8,
        envAmount: 400,
        envDecay: 0.9,
        drive: 0.12,
        edge: 0.03,
        glide: 0.12,
        vibrato: 14,
        attack: 0.08,
        release: 1
      }
    }
  },

  grooves: {
    main: {
      // Бас стоит на ля и только в тактах 7–8 (и 15–16) шагает на фа. Аккорд
      // слышит один бас: у мотивов и лида transpose: false
      harmony: { chords: ['A1', 'A1', 'A1', 'F1'], barsPerChord: 2 },
      patterns: {
        kick: 'X... X... X... X...',
        'kickHat.closed': 'X... X... X... X...',
        snare: '.... X... .... X...',
        'hats.open': '..x. ..x. ..x. ..x.',
        // Бас молчит на ударе бочки и заполняет три шестнадцатые после неё
        // На гребне шагает на фа вдвое чаще: ещё и в тактах 3–4 (−4 полутона)
        bass: {
          phases: {
            crest: { steps: '.xxx '.repeat(32), pitches: '0 '.repeat(32) + '-4 '.repeat(32) + '0 '.repeat(64) }
          },
          default: '.xxx .xxx .xxx .xxx'
        },
        // Ступени от A4: -1 G4, 0 A4, 1 B4, 2 C5, 3 D5. Строка — такт.
        // Фраза в четыре такта записана дважды: вторую половину можно
        // менять отдельно
        motif: {
          tokens: [
            '. . 2 -   . . . .   1 - . .   . . 0 -',
            '. . 1 -   . . . .   0 - . .   . . 3 -',
            '. . . .   1 - . .   . . -1 -   . . 0 -',
            '. . . .   . . . .   . . . .   0 - . .',

            '. . 2 -   . . . .   1 - . .   . . 0 -',
            '. . 1 -   . . . .   0 - . .   . . 3 -',
            '. . . .   1 - . .   . . -1 -   . . 0 -',
            '. . . .   . . . .   . . . .   0 - . .'
          ].join(' '),
          octave: 4,
          transpose: false
        },
        // Три мотива вместе — параллельные аккорды: все голоса шагают вместе
        // с мелодией, одна нота — всегда один аккорд. Нижний повторяет
        // мелодию двумя октавами ниже, верхний идёт терцией выше неё (через
        // октаву). В тактах 4 и 8, где мелодия молчит, они отвечают ей сами:
        // сначала ми и соль, потом до и ля. Меняется мотив — менять и здесь.
        // Верхний, ступени от A5: E6 D6 C6 | D6 C6 F6 | D6 B5 C6 | G6 C6,
        // второй раз в конце A5 C6
        motifHigh: {
          tokens: [
            '. . 4 -   . . . .   3 - . .   . . 2 -',
            '. . 3 -   . . . .   2 - . .   . . 5 -',
            '. . . .   3 - . .   . . 1 -   . . 2 -',
            '. . . .   . . 6 -   . . . .   2 - . .',

            '. . 4 -   . . . .   3 - . .   . . 2 -',
            '. . 3 -   . . . .   2 - . .   . . 5 -',
            '. . . .   3 - . .   . . 1 -   . . 2 -',
            '. . . .   . . 0 -   . . . .   2 - . .'
          ].join(' '),
          octave: 5,
          transpose: false
        },
        // Нижний, ступени от A2: C3 B2 A2 | B2 A2 D3 | B2 G2 A2 | E3 A2,
        // второй раз в конце C3 A2
        motifLow: {
          tokens: [
            '. . 2 -   . . . .   1 - . .   . . 0 -',
            '. . 1 -   . . . .   0 - . .   . . 3 -',
            '. . . .   1 - . .   . . -1 -   . . 0 -',
            '. . 4 -   - - - -   - - . .   0 - . .',

            '. . 2 -   . . . .   1 - . .   . . 0 -',
            '. . 1 -   . . . .   0 - . .   . . 3 -',
            '. . . .   1 - . .   . . -1 -   . . 0 -',
            '. . 2 -   - - - -   - - . .   0 - . .'
          ].join(' '),
          octave: 2,
          transpose: false
        },
        // Редкие долгие ноты. Ступени от A4: A4 C5 B4 | A4 | B4 C5
        // Сцены с механизмами. Кубик каждый такт выбирает номер, общий для всех
        // трёх: привод едет, пресс бьёт, сыплются искры. Часть сцен пустая,
        // и всё начинается мимо четвертей. Ступень — размер механизма,
        // ^ — близко, без него — вдалеке. В «Шагах» — три знака поодиночке
        impact: {
          phases: {
            steps: {
              tokens: [
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . -2   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .'
              ].join(' '),
              octave: 1,
              transpose: false
            },
            hush: {
              variants: [
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . -2   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . 0   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .'
              ],
              select: 'hazard',
              octave: 1,
              transpose: false
            },
            dread: {
              variants: [
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . 0^ .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . -2^',
                '. . . 2^   . 4 . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . -2^ .   . . . .',
                '. . . .   . . . .   . . . .   . . 0^ .'
              ],
              select: 'hazard',
              octave: 1,
              transpose: false
            },
            crest: {
              variants: [
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . -2^   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . 0^ . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .'
              ],
              select: 'hazard',
              octave: 1,
              transpose: false
            }
          }
        },
        servo: {
          phases: {
            steps: {
              tokens: [
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . -3 -   - - - -   - - - -',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .'
              ].join(' '),
              octave: 2,
              transpose: false
            },
            hush: {
              variants: [
                '. . . .   . . . .   . . . .   . . . .',
                '. . 0 -   - - - -   - - - -   - - . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . -3 - -   - - - -   - - . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .'
              ],
              select: 'hazard',
              octave: 2,
              transpose: false
            },
            dread: {
              variants: [
                '. . . .   . . . .   . . . .   . . . .',
                '. 0 - -   - - . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . -3^ - -   - - - .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . 2^   - - - -',
                '. . . .   . . . .   . . . .   . . . .'
              ],
              select: 'hazard',
              octave: 2,
              transpose: false
            },
            crest: {
              variants: [
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . 0^ - -   - - . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .'
              ],
              select: 'hazard',
              octave: 2,
              transpose: false
            }
          }
        },
        spark: {
          phases: {
            steps: {
              tokens: [
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . 0 - -   - . . .'
              ].join(' '),
              octave: 4,
              transpose: false
            },
            hush: {
              variants: [
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . 0 -   - . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . 0 - .'
              ],
              select: 'hazard',
              octave: 4,
              transpose: false
            },
            dread: {
              variants: [
                '. . . .   . 0^ - .   . . . .   . . . .',
                '. . . .   . . . 0^   - - . .   . . . .',
                '. . . .   . . . .   . . . 0^   - . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . 0^ -   - - . .   . . . .',
                '. . 0 -   . . . .   . . . .   . 0^ - -',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . 0^ - -   . . . .   . . . .'
              ],
              select: 'hazard',
              octave: 4,
              transpose: false
            },
            crest: {
              variants: [
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . 0^ - -   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . 0^   - . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   . . . .   . . 0^ -'
              ],
              select: 'hazard',
              octave: 4,
              transpose: false
            }
          }
        },
        // На гребне — та же мелодия октавой выше
        lead: {
          phases: {
            crest: {
              tokens: [
                '0 - - -   - - - -   - - - -   - . . .',
                '. . . .   2 - - -   - . . .   1 - - -',
                '- - - -   - - . .   . . . .   . . . .',
                '0 - - -   - - - -   - - - -   - - - -',
                '- . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   1 - - -   - - - -',
                '- . . .   . . . .   2 - - -   - - - -',
                '- - - -   - - - -   - . . .   . . . .'
              ].join(' '),
              octave: 5,
              transpose: false
            }
          },
          default: {
            tokens: [
                '0 - - -   - - - -   - - - -   - . . .',
                '. . . .   2 - - -   - . . .   1 - - -',
                '- - - -   - - . .   . . . .   . . . .',
                '0 - - -   - - - -   - - - -   - - - -',
                '- . . .   . . . .   . . . .   . . . .',
                '. . . .   . . . .   1 - - -   - - - -',
                '- . . .   . . . .   2 - - -   - - - -',
                '- - - -   - - - -   - . . .   . . . .'
              ].join(' '),
            octave: 4,
            transpose: false
          }
        }
      }
    }
  },

  mix: {
    buses: {
      drums: { volume: 0 },
      bass: { volume: 0 },
      music: { volume: 0 },
      silent: { volume: -90 }
    },
    returns: {
      // Гейт: фильтр на 20 Гц ничего не меняет, нужна только громкость
      gate: {
        // Прямой звук синтов тихий: они в глубине, за бочкой и басом
        volume: -12,
        chain: [{ type: 'filter', mode: 'highpass', frequency: 20 }],
        knobs: []
      },
      echo: {
        volume: -12,
        chain: [
          { type: 'filter', id: 'hp', mode: 'highpass', frequency: 400 },
          { type: 'pingPongDelay', time: '8n.', feedback: 0.6 },
          { type: 'filter', id: 'lp', mode: 'lowpass', frequency: 3500 }
        ],
        knobs: ['feedback', 'lpFrequency']
      },
      // Большой зал. Нож его не режет: куски мотива впереди, а за ними
      // тянется сплошной хвост и заполняет паузы. Снизу и сверху подрезан:
      // фон не лезет ни в бас, ни в разборчивость переднего плана
      night: {
        // Хвост слышен не меньше самих нот — от этого они кажутся далёкими
        volume: 0,
        chain: [
          { type: 'filter', mode: 'highpass', frequency: 400 },
          // Не freeverb: на шумном ударе малого он трещит
          { type: 'hall', decay: 3.2 },
          { type: 'filter', id: 'lp', mode: 'lowpass', frequency: 1800 }
        ],
        knobs: ['lpFrequency']
      },
      // Гул после удара пресса: тихие повторы по сторонам, размытые в низком зале. Низ до 80 Гц срезан — там бочка и бас
      thunder: {
        volume: -4,
        chain: [
          { type: 'filter', id: 'hp', mode: 'highpass', frequency: 80 },
          { type: 'pingPongDelay', time: '8n.', feedback: 0.5 },
          { type: 'hall', decay: 1.6 },
          { type: 'filter', id: 'lp', mode: 'lowpass', frequency: 1300 }
        ],
        knobs: ['feedback', 'lpFrequency']
      }
    },
    // Бас под бочкой: на её хвосте он тише и к следующей ноте возвращается
    sidechain: { source: 'kick', buses: ['bass'], depth: 0.5, release: 0.16 },
    master: {
      volume: -2,
      chain: [
        { type: 'compressor', threshold: -6, ratio: 1.6, attack: 0.04, release: 0.35, knee: 10 },
        { type: 'limiter', threshold: -1 }
      ]
    }
  },

  conductor: {
    phases: {
      // Один мотив в зале, ближе обычного: рядом больше никого
      night: { layers: ['motif'], levels: { motif: 3 } },
      // Далёкий малый — шаги за спиной
      steps: { layers: ['motif', 'motifLow', 'snare', 'impact', 'servo', 'spark'], levels: { motif: 2, motifLow: 2 } },
      road: { layers: ['kick', 'bass', 'snare', 'motif', 'motifLow'], fade: 1 },
      chase: { layers: ['kick', 'kickHat.closed', 'snare', 'hats.open', 'bass', 'motif', 'motifHigh', 'motifLow'], fade: 1 },
      // Лид входит впервые, верхний мотив уступает ему место
      main: { layers: ['kick', 'kickHat.closed', 'snare', 'hats.open', 'bass', 'motif', 'motifLow', 'lead'], fade: 1 },
      // Ритм пропал: лид и аккорды висят в зале
      hush: { layers: ['motif', 'motifHigh', 'motifLow', 'lead', 'impact', 'servo', 'spark'], levels: { motif: 2, motifHigh: 1, motifLow: 3 }, fade: 1 },
      dread: { layers: ['kick', 'kickHat.closed', 'snare', 'hats.open', 'bass', 'motif', 'motifHigh', 'motifLow', 'lead', 'impact', 'servo', 'spark'], fade: 0.5 },
      crest: { layers: ['kick', 'kickHat.closed', 'snare', 'hats.open', 'bass', 'motif', 'motifHigh', 'motifLow', 'lead', 'impact', 'servo', 'spark'], levels: { lead: 1.5, impact: -2, servo: -2, spark: -2 }, fade: 1 },
      away: { layers: ['kick', 'kickHat.closed', 'snare', 'bass', 'motif', 'motifLow'], fade: 2 },
      fade: { layers: ['kick', 'snare', 'motif'], levels: { kick: -3, motif: 2 }, fade: 4 }
    },

    // Перед каждой новой ступенью ритм спотыкается; главный подъём — из
    // «Замереть»: дробь четыре такта и две доли тишины
    builds: [
      { bars: [31, 32], mute: { beats: 1, layers: ['kick', 'bass'] } },
      { bars: [47, 48], mute: { beats: 2, layers: ['kick', 'kickHat', 'bass'] } },
      { bars: [72, 80], roll: { voice: 'snare', bars: 4 }, mute: { beats: 2, layers: ['motif', 'motifHigh', 'motifLow', 'impact', 'servo', 'spark'] } },
      { bars: [95, 96], roll: { voice: 'snare', bars: 1 }, mute: { beats: 1, layers: ['kick', 'kickHat', 'bass'] } }
    ]
  },

  layout: {
    cols: 12,
    rows: 5,
    cell: [104, 116],
    gap: 3,
    rowGap: 30,
    rowLabels: ['дирижёр', 'модуляторы', 'голоса', 'каналы', 'шины · возвраты · выход'],
    modulators: {
      unease: [0, 1, 1, 1],
      pace: [1, 1, 1, 1],
      chop: [2, 1, 1, 1],
      sweep: [3, 1, 1, 1],
      journey: [4, 1, 1, 1],
      hazard: [5, 1, 1, 1]
    },
    voices: {
      kick: [0, 2, 1, 1],
      kickHat: [1, 2, 1, 1],
      snare: [2, 2, 1, 1],
      hats: [3, 2, 1, 1],
      impact: [4, 2, 1, 1],
      servo: [5, 2, 1, 1],
      spark: [6, 2, 1, 1],
      bass: [7, 2, 1, 1],
      lead: [8, 2, 1, 1],
      motif: [9, 2, 1, 1],
      motifLow: [10, 2, 1, 1],
      motifHigh: [11, 2, 1, 1]
    },
    sequencers: ['kick', 'kickHat', 'snare', 'hats', 'impact', 'servo', 'spark', 'bass', 'motif', 'motifHigh', 'motifLow', 'lead'],
    sequencerHeight: 150,
    conductorMapHeight: 260,
    channels: { row: 3 },
    buses: {
      drums: [0, 4, 1, 1],
      bass: [1, 4, 1, 1],
      music: [2, 4, 1, 1],
      silent: [3, 4, 1, 1]
    },
    system: {
      conductor: [0, 0, 12, 1],
      gate: [4, 4, 1, 1],
      echo: [5, 4, 1, 1],
      night: [6, 4, 1, 1],
      thunder: [7, 4, 1, 1],
      master: [8, 4, 4, 1]
    }
  }
})
