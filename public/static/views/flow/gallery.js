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

function createTile(map, tileColumn, tileRow, columns, rows) {
  const tile = document.createElement('div')
  tile.className = 'flow-panel'
  tile.style.setProperty('--columns', columns)

  let first = map.at(tileColumn * columns, tileRow * rows)
  for (let column = 0; column < columns; column += 1) {
    const lane = document.createElement('div')
    lane.className = 'flow-column'
    let cell = first
    for (let row = 0; row < rows; row += 1) {
      const below = map.cells[cell.below]
      const card = cell.artwork.cloneNode(true)
      // Adjacent rows share the same boundary, including across tile seams.
      card.style.top = `calc(${(row + cell.offset) * 100 / rows}% + var(--flow-gap) / 2)`
      card.style.height = `calc(${(1 + below.offset - cell.offset) * 100 / rows}% - var(--flow-gap))`
      const image = new Image()
      image.alt = ''
      image.loading = 'lazy'
      image.decoding = 'async'
      image.draggable = false
      image.dataset.rotation = card.dataset.rotation
      image.src = card.href
      card.prepend(image)
      lane.append(card)
      cell = below
    }
    tile.append(lane)
    first = map.cells[first.right]
  }
  return tile
}

export function createGallery(canvas) {
  const artworks = [...canvas.querySelector('template').content.children]
  const map = createArtworkMap(artworks)
  const mounted = new Map()
  let width = 0
  let height = 0
  let columns = 1
  let rows = 1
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
    const left = Math.floor(x / width)
    const right = Math.ceil(x / width)
    // A staggered card can extend slightly beyond its tile.
    const overflow = artworks.length >= 4 ? maxRowOffset / rows : 0
    const top = Math.floor(y / height - overflow)
    const bottom = Math.ceil(y / height + overflow)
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
          const tile = createTile(map, column, row, columns, rows)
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
    const nextColumns = artworks.length === 1 ? 1 : nextWidth < 640 ? 2 : nextWidth < 1100 ? 3 : 4
    const nextRows = artworks.length === 1 ? 1 : Math.max(2, Math.min(5, Math.round(nextHeight * nextColumns / nextWidth)))
    if (width && height) {
      x *= (nextWidth / nextColumns) / (width / columns)
      y *= (nextHeight / nextRows) / (height / rows)
    }
    columns = nextColumns
    rows = nextRows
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
      if (artworks.length === 1) return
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
