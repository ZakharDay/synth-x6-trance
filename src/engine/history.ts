// Кольцевой буфер кадров модуляции.
// Движок вычисляет кадры заранее (на величину lookAhead планировщика),
// а интерфейс берёт кадр, который соответствует слышимому моменту.

function createHistory<Frame extends { time: number }>(capacity = 512) {
  const frames = new Array<Frame>(capacity)
  let head = 0
  let size = 0

  function push(frame: Frame) {
    frames[head] = frame
    head = (head + 1) % capacity
    size = Math.min(size + 1, capacity)
  }

  // Последний кадр с frame.time <= time.
  // Если такого нет (момент раньше истории), возвращается самый старый.
  function at(time: number): Frame | null {
    if (size === 0) return null

    for (let i = 1; i <= size; i++) {
      const frame = frames[(head - i + capacity) % capacity]
      if (frame.time <= time) return frame
    }

    return frames[(head - size + capacity) % capacity]
  }

  function latest(): Frame | null {
    return size === 0 ? null : frames[(head - 1 + capacity) % capacity]
  }

  function clear() {
    head = 0
    size = 0
  }

  return { push, at, latest, clear }
}

export { createHistory }
