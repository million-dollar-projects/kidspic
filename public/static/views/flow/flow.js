import { enablePan } from './pan.js'
import { createGallery } from './gallery.js'

const canvas = document.querySelector('.flow-canvas')
const detail = document.querySelector('.flow-detail')
const media = detail.querySelector('.flow-detail-media')
const title = detail.querySelector('h2')
const date = detail.querySelector('.flow-detail-date')
const age = detail.querySelector('.flow-detail-age')
const number = detail.querySelector('.flow-detail-number')
const error = detail.querySelector('.flow-detail-error')
const artworks = [...canvas.querySelector('template').content.querySelectorAll('.flow-card')]
const { moveBy, returnToStart } = createGallery(canvas)
const canPan = artworks.length > 1
const stopGlide = canPan ? enablePan(canvas, moveBy, returnToStart) : () => {}
canvas.classList.toggle('can-drag', canPan)
let currentIndex = 0

function showArtwork(index) {
  currentIndex = index
  const card = artworks[index]
  title.textContent = card.dataset.title
  date.textContent = (card.dataset.date || '').replace(/^(\d{4})[.-](\d{1,2})$/, (_, year, month) =>
    `${Array.from(year, digit => '〇一二三四五六七八九'[Number(digit)]).join('')}年${['一','二','三','四','五','六','七','八','九','十','十一','十二'][Number(month) - 1] || month}月`)
  const ageText = card.dataset.age || ''
  age.textContent = /^\d+$/.test(ageText) ? `${ageText}岁` : ageText
  number.textContent = `作品 ${card.dataset.no}`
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
}

function turnPage(step) {
  showArtwork((currentIndex + step + artworks.length) % artworks.length)
}

detail.querySelectorAll('[data-step]').forEach((button) => {
  button.addEventListener('click', () => turnPage(Number(button.dataset.step)))
})

detail.addEventListener('keydown', (event) => {
  if (artworks.length < 2 || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
  event.preventDefault()
  turnPage(event.key === 'ArrowLeft' ? -1 : 1)
})

canvas.addEventListener('click', (event) => {
  const card = event.target.closest('.flow-card')
  if (!card || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !detail.showModal) return
  event.preventDefault()
  stopGlide()
  showArtwork(artworks.findIndex((art) => art.dataset.no === card.dataset.no))
  detail.showModal()
})

detail.addEventListener('click', (event) => {
  if (event.target === detail) detail.close()
})
