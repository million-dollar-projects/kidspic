import { enablePan } from './pan.js'

const canvas = document.querySelector('.flow-canvas')
const reset = document.querySelector('.flow-reset')
const detail = document.querySelector('.flow-detail')
const media = detail.querySelector('.flow-detail-media')
const title = detail.querySelector('h2')
const caption = detail.querySelector('.flow-detail-caption')
const error = detail.querySelector('.flow-detail-error')
const stopGlide = enablePan(canvas)
canvas.classList.add('can-drag')

canvas.addEventListener('scroll', () => {
  reset.hidden = canvas.scrollLeft === 0 && canvas.scrollTop === 0
}, { passive: true })
reset.addEventListener('click', () => {
  stopGlide()
  canvas.scrollTo(0, 0)
  canvas.focus({ preventScroll: true })
})

canvas.addEventListener('click', (event) => {
  const card = event.target.closest('.flow-card')
  if (!card || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !detail.showModal) return
  event.preventDefault()
  stopGlide()
  title.textContent = card.dataset.title
  caption.textContent = card.dataset.caption
  error.hidden = true
  const image = new Image()
  image.alt = card.dataset.title
  image.addEventListener('error', () => {
    if (!image.isConnected) return
    image.remove()
    error.hidden = false
  })
  image.src = card.href
  media.querySelector('img')?.remove()
  media.prepend(image)
  detail.showModal()
})

detail.addEventListener('click', (event) => {
  if (event.target === detail) detail.close()
})
