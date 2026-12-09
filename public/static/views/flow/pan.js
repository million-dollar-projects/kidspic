export function enablePan(canvas, moveBy, returnToStart) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let pointer
  let frame = 0
  let suppressClick = false

  let edgeFrame = 0
  let edgeX = 0
  let edgeY = 0
  let lastEdgeTime = 0

  function stopEdgePan() {
    cancelAnimationFrame(edgeFrame)
    edgeFrame = 0
  }

  const stopMotion = () => {
    stopEdgePan()
    cancelAnimationFrame(frame)
    frame = 0
  }

  function glide(vx, vy) {
    let lastTime = performance.now()
    function step(now) {
      const elapsed = Math.min(now - lastTime, 32)
      lastTime = now
      moveBy(vx * elapsed, vy * elapsed)
      const decay = Math.exp(-0.004 * elapsed)
      vx *= decay
      vy *= decay
      if (Math.hypot(vx, vy) > 0.02) frame = requestAnimationFrame(step)
      else frame = 0
    }
    frame = requestAnimationFrame(step)
  }

  function edgeSpeed(position, size) {
    const band = Math.min(72, size * 0.1)
    if (!band) return 0
    const distance = Math.min(position, size - position)
    const strength = Math.max(0, 1 - Math.max(0, distance) / band)
    return (position < size / 2 ? -1 : 1) * strength * strength
  }

  function panAtEdge(now) {
    const elapsed = Math.min(now - lastEdgeTime, 32)
    lastEdgeTime = now
    const speed = reducedMotion.matches ? 0.045 : 0.15
    const step = speed * elapsed / Math.max(1, Math.hypot(edgeX, edgeY))
    moveBy(edgeX * step, edgeY * step)
    edgeFrame = requestAnimationFrame(panAtEdge)
  }

  function updateEdgePan(event) {
    if (event.pointerType !== 'mouse' || event.buttons || pointer) return
    const bounds = canvas.getBoundingClientRect()
    edgeX = edgeSpeed(event.clientX - bounds.left, bounds.width)
    edgeY = edgeSpeed(event.clientY - bounds.top, bounds.height)
    if (!edgeX && !edgeY) {
      stopEdgePan()
    } else if (!edgeFrame) {
      stopMotion()
      lastEdgeTime = performance.now()
      edgeFrame = requestAnimationFrame(panAtEdge)
    }
  }

  canvas.addEventListener('pointerenter', updateEdgePan)
  canvas.addEventListener('pointermove', updateEdgePan)
  window.addEventListener('blur', stopMotion)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopMotion()
  })

  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || pointer) return
    suppressClick = frame !== 0
    stopMotion()
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp,
      dragging: false, vx: 0, vy: 0 }
  })

  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId !== pointer?.id) return
    const dx = pointer.x - event.clientX
    const dy = pointer.y - event.clientY
    if (!pointer.dragging) {
      if (Math.hypot(dx, dy) < 6) return
      suppressClick = true
      pointer.dragging = true
      canvas.setPointerCapture(event.pointerId)
      canvas.classList.add('is-dragging')
    }
    moveBy(dx, dy)
    const elapsed = Math.max(event.timeStamp - pointer.time, 12)
    pointer.vx = 0.35 * pointer.vx + 0.65 * dx / elapsed
    pointer.vy = 0.35 * pointer.vy + 0.65 * dy / elapsed
    pointer.x = event.clientX
    pointer.y = event.clientY
    pointer.time = event.timeStamp
  })

  function endDrag(event) {
    if (event.pointerId !== pointer?.id) return
    const { dragging, time, vx, vy } = pointer
    if (event.type === 'pointerup' && Math.hypot(pointer.x - event.clientX, pointer.y - event.clientY) >= 6) suppressClick = true
    pointer = undefined
    if (!dragging) return

    canvas.classList.remove('is-dragging')
    if (event.type === 'pointerup') {
      if (!reducedMotion.matches && event.timeStamp - time < 80) glide(vx, vy)
    }
  }

  canvas.addEventListener('pointerup', endDrag)
  canvas.addEventListener('pointercancel', endDrag)
  canvas.addEventListener('lostpointercapture', (event) => {
    // Touch capture moves from the card to the canvas when dragging starts.
    if (event.target === canvas) endDrag(event)
  })
  canvas.addEventListener('pointerleave', (event) => {
    stopEdgePan()
    if (!pointer?.dragging) endDrag(event)
  })
  canvas.addEventListener('click', (event) => {
    if (!suppressClick || event.detail === 0) return
    event.preventDefault()
    event.stopImmediatePropagation()
  }, true)
  canvas.addEventListener('wheel', (event) => {
    if (event.ctrlKey) return
    event.preventDefault()
    stopMotion()
    const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1
    moveBy(event.deltaX * scale, event.deltaY * scale)
  }, { passive: false })

  const directions = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  }
  canvas.addEventListener('keydown', (event) => {
    const direction = directions[event.key]
    if (!direction && event.key !== 'Home') return
    event.preventDefault()
    stopMotion()
    canvas.focus({ preventScroll: true })
    if (direction) moveBy(direction[0] * 120, direction[1] * 120)
    else returnToStart()
  })

  return stopMotion
}
