function getRectWithoutBorder(element) {
  const rect = element.getBoundingClientRect()

  // clientTop и clientLeft равны толщине верхней и левой рамок в пикселях
  const top = rect.top + element.clientTop
  const left = rect.left + element.clientLeft

  // clientWidth и clientHeight равны ширине и высоте внутри рамок (включая padding)
  const width = element.clientWidth
  const height = element.clientHeight

  return {
    top,
    left,
    width,
    height,
    right: left + width,
    bottom: top + height
  }
}

function shuffle(array) {
  let currentIndex = array.length,
    randomIndex

  // While there remain elements to shuffle.
  while (currentIndex != 0) {
    // Pick a remaining element.
    randomIndex = Math.floor(Math.random() * currentIndex)
    currentIndex--

    // And swap it with the current element.
    // prettier-ignore
    ;[array[currentIndex], array[randomIndex]] = [
      array[randomIndex],
      array[currentIndex]
    ]
  }

  return array
}

function easeInCirc(x) {
  return 1 - Math.sqrt(1 - x ** 2)
}

export { getRectWithoutBorder, shuffle, easeInCirc }
