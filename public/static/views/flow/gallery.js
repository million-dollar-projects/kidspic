const maxRowOffset = 0.09

// One repeating map per ordered catalog. Viewport dimensions only determine its visible slice.
export function createArtworkMap(artworks) {
  const count = artworks.length
  const stride = Math.max(1, Math.floor(Math.sqrt(count)))
  const cells = artworks.map((artwork, index) => ({
    artwork,
    right: (index + 1) % count,
    below: (index + stride) % count,
    offset: count < 4 ? 0 : [0, -maxRowOffset, maxRowOffset][index % 3],
  }))

  function at(column, row) {
    const index = (column + row * stride) % count
    return cells[(index + count) % count]
  }
  return { cells, at }
}

export function createGallery(canvas) {
  const artworks = [...canvas.querySelector('template').content.children]
  const map = createArtworkMap(artworks)
  const plane = document.createElement('div')
  plane.className = 'flow-plane'
  canvas.append(plane)

  const mounted = new Map()
  let cellWidth = 0
  let cellHeight = 0
  let columns = 1
  let rows = 1
  // Keep the camera in cell coordinates so resizing preserves its position.
  let x = 0
  let y = 0
  let originX = 0
  let originY = 0
  let lastRange = ''
  let pending = []
  let warmFrame = 0

  function positionCard({ card, column, row, offset, height }) {
    card.style.left = `${(column - originX) * cellWidth}px`
    card.style.top = `${(row + offset - originY) * cellHeight}px`
    card.style.height = `calc(${height * cellHeight}px - var(--flow-gap))`
  }

  function mount(column, row, key) {
    const cell = map.at(column, row)
    const below = map.cells[cell.below]
    const card = cell.artwork.cloneNode(true)
    const image = new Image()
    image.alt = ''
    image.decoding = 'async'
    image.draggable = false
    image.dataset.rotation = card.dataset.rotation
    image.src = card.href
    card.prepend(image)
    const entry = { card, column, row, offset: cell.offset, height: 1 + below.offset - cell.offset }
    positionCard(entry)
    mounted.set(key, entry)
    plane.append(card)
  }

  function warmNext() {
    warmFrame = 0
    const next = pending.pop()
    if (next) mount(next.column, next.row, next.key)
    if (pending.length) warmFrame = requestAnimationFrame(warmNext)
  }

  function render() {
    if (!cellWidth || !cellHeight) return
    // Keep compositor coordinates small even after a long pan.
    if (Math.abs(x - originX) > 512 || Math.abs(y - originY) > 512) {
      originX = Math.floor(x)
      originY = Math.floor(y)
      for (const entry of mounted.values()) positionCard(entry)
    }
    plane.style.transform = `translate3d(${(originX - x) * cellWidth}px, ${(originY - y) * cellHeight}px, 0)`

    const single = artworks.length === 1
    const left = single ? 0 : Math.floor(x) - 1
    const right = single ? 0 : Math.ceil(x + columns)
    const top = single ? 0 : Math.floor(y - maxRowOffset) - 1
    const bottom = single ? 0 : Math.ceil(y + rows + maxRowOffset)
    const range = `${left},${right},${top},${bottom}`
    if (range === lastRange) return
    lastRange = range
    pending = []
    for (const [key, { card, column, row }] of mounted) {
      if (column >= left && column <= right && row >= top && row <= bottom) continue
      if (card.contains(document.activeElement)) canvas.focus({ preventScroll: true })
      card.remove()
      mounted.delete(key)
    }
    for (let row = top; row <= bottom; row++) {
      for (let column = left; column <= right; column++) {
        const key = `${column},${row}`
        if (mounted.has(key)) continue
        const inView = column < x + columns && column + 1 > x &&
          row - maxRowOffset < y + rows && row + 1 + maxRowOffset > y
        if (inView) mount(column, row, key)
        else pending.push({ column, row, key })
      }
    }
    if (pending.length && !warmFrame) warmFrame = requestAnimationFrame(warmNext)
  }

  function resize() {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    columns = artworks.length === 1 ? 1 : width < 640 ? 2 : width < 1100 ? 3 : 4
    rows = artworks.length === 1 ? 1 : Math.max(2, Math.min(5, Math.round(height * columns / width)))
    cellWidth = width / columns
    cellHeight = height / rows
    plane.style.setProperty('--cell-width', `${cellWidth}px`)
    for (const entry of mounted.values()) positionCard(entry)
    lastRange = ''
    render()
  }

  new ResizeObserver(resize).observe(canvas)
  resize()

  return {
    moveBy(dx, dy) {
      if (artworks.length === 1 || !cellWidth || !cellHeight) return
      x += dx / cellWidth
      y += dy / cellHeight
      render()
    },
    returnToStart() {
      x = 0
      y = 0
      render()
    },
  }
}
