import * as Tone from 'tone'

// Грубый цифровой звук старых игр: сигнал перегружается и округляется до
// нескольких ступенек. Чем меньше ступенек, тем больше хруста.
export function createLofi(levels: number, drive: number): Tone.WaveShaper {
  return new Tone.WaveShaper((x: number) => Math.round(Math.tanh(drive * x) * levels) / levels, 4096)
}
