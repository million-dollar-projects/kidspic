function createTile(artworks, tileColumn, tileRow, columns, rows) {
  // Leave room between rows so staggered cards in neighboring columns also differ.
  const rowStride = Math.max(1, Math.min(columns, artworks.length - 2))
  const start = tileColumn * columns + tileRow * rows * rowStride
  const tile = document.createElement('div')
  tile.className = 'flow-panel'
  tile.style.setProperty('--columns', columns)

  for (let column = 0; column < columns; column += 1) {
    const lane = document.createElement('div')
    lane.className = 'flow-column'
    for (let row = 0; row < rows; row += 1) {
      const position = start + row * rowStride + column
      const index = ((position % artworks.length) + artworks.length) % artworks.length
      const card = artworks[index].cloneNode(true)
      if (artworks.length >= 4) card.style.flexGrow = String([1, 0.82, 1.18][(row + column) % 3])
      const image = new Image()
      image.alt = ''
      image.loading = 'lazy'
      image.decoding = 'async'
      image.draggable = false
      image.dataset.rotation = card.dataset.rotation
      image.src = card.href
      card.prepend(image)
      lane.append(card)
    }
    tile.append(lane)
  }
  return tile
}

export function createGallery(canvas) {
  const artworks = [...canvas.querySelector('template').content.children]
  const mounted = new Map()
  let width = 0
  let height = 0
  let x = 0
  let y = 0
  let frame = 0

  function removeTile(tile) {
    if (tile.contains(document.activeElement)) canvas.focus({ preventScroll: true })
    tile.remove()
  }

  function render() {
    frame = 0
    if (!width || !height) return
    const columns = width < 640 ? 2 : width < 1100 ? 3 : 4
    const rows = Math.max(2, Math.min(5, Math.round(height * columns / width)))

    // A tile is the size of the viewport, so at most four tiles intersect it.
    const left = Math.floor(x / width)
    const right = Math.ceil(x / width)
    const top = Math.floor(y / height)
    const bottom = Math.ceil(y / height)
    for (const [key, { tile, column, row }] of mounted) {
      if (column >= left && column <= right && row >= top && row <= bottom) continue
      removeTile(tile)
      mounted.delete(key)
    }

    for (let row = top; row <= bottom; row += 1) {
      for (let column = left; column <= right; column += 1) {
        const key = `${column},${row}`
        let entry = mounted.get(key)
        if (!entry) {
          const tile = createTile(artworks, column, row, columns, rows)
          entry = { tile, column, row }
          mounted.set(key, entry)
          canvas.append(tile)
        }
        const left = column * width - x
        const top = row * height - y
        entry.tile.style.transform = `translate3d(${left}px, ${top}px, 0)`
      }
    }
  }

  function scheduleRender() {
    if (!frame) frame = requestAnimationFrame(render)
  }

  function resize() {
    const nextWidth = canvas.clientWidth
    const nextHeight = canvas.clientHeight
    if (!nextWidth || !nextHeight || (width === nextWidth && height === nextHeight)) return
    if (width && height) {
      x *= nextWidth / width
      y *= nextHeight / height
    }
    width = nextWidth
    height = nextHeight
    for (const { tile } of mounted.values()) removeTile(tile)
    mounted.clear()
    scheduleRender()
  }

  new ResizeObserver(resize).observe(canvas)
  resize()

  return {
    moveBy(dx, dy) {
      x += dx
      y += dy
      scheduleRender()
    },
    returnToStart() {
      x = 0
      y = 0
      scheduleRender()
    },
  }
}
