import { enablePan } from './pan.js'
import { createGallery } from './gallery.js'

const canvas = document.querySelector('.flow-canvas')
const detail = document.querySelector('.flow-detail')
const media = detail.querySelector('.flow-detail-media')
const title = detail.querySelector('h2')
const caption = detail.querySelector('.flow-detail-caption')
const error = detail.querySelector('.flow-detail-error')
const { moveBy, returnToStart } = createGallery(canvas)
const stopGlide = enablePan(canvas, moveBy, returnToStart)
canvas.classList.add('can-drag')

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
  image.dataset.rotation = card.dataset.rotation
  image.src = card.href
  media.querySelector('img')?.remove()
  media.prepend(image)
  detail.showModal()
})

detail.addEventListener('click', (event) => {
  if (event.target === detail) detail.close()
})
