export function enablePan(canvas) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let pointer
  let frame = 0
  let suppressClick = false

  const stopGlide = () => cancelAnimationFrame(frame)

  function glide(vx, vy) {
    let lastTime = performance.now()
    function step(now) {
      const elapsed = Math.min(now - lastTime, 32)
      lastTime = now
      const { scrollLeft, scrollTop } = canvas
      canvas.scrollBy(vx * elapsed, vy * elapsed)
      const decay = Math.exp(-0.004 * elapsed)
      vx = canvas.scrollLeft === scrollLeft ? 0 : vx * decay
      vy = canvas.scrollTop === scrollTop ? 0 : vy * decay
      if (Math.hypot(vx, vy) > 0.02) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || pointer) return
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
      pointer.dragging = true
      canvas.setPointerCapture(event.pointerId)
      canvas.classList.add('is-dragging')
    }
    canvas.scrollBy(dx, dy)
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
    pointer = undefined
    if (!dragging) return

    canvas.classList.remove('is-dragging')
    if (event.type === 'pointerup') {
      suppressClick = true
      setTimeout(() => { suppressClick = false }, 0)
      if (!reducedMotion.matches && event.timeStamp - time < 80) glide(vx, vy)
    }
  }

  canvas.addEventListener('pointerup', endDrag)
  canvas.addEventListener('pointercancel', endDrag)
  canvas.addEventListener('lostpointercapture', endDrag)
  canvas.addEventListener('pointerleave', (event) => {
    if (!pointer?.dragging) endDrag(event)
  })
  canvas.addEventListener('click', (event) => {
    if (!suppressClick) return
    event.preventDefault()
    event.stopImmediatePropagation()
  }, true)
  canvas.addEventListener('wheel', stopGlide, { passive: true })
  canvas.addEventListener('keydown', stopGlide)

  return stopGlide
}
