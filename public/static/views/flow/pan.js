export function enablePan(canvas, moveBy, returnToStart) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let pointer
  let frame = 0
  let suppressClick = false

  const stopGlide = () => {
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

  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || pointer) return
    suppressClick = frame !== 0
    stopGlide()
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
    stopGlide()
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
    stopGlide()
    canvas.focus({ preventScroll: true })
    if (direction) moveBy(direction[0] * 120, direction[1] * 120)
    else returnToStart()
  })

  return stopGlide
}
