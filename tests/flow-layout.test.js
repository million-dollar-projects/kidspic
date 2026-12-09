import assert from 'node:assert/strict'
import test from 'node:test'
import { createArtworkMap } from '../public/static/views/flow/gallery.js'

for (const count of [2, 3, 4, 5, 8, 9, 16, 26, 27, 32, 101]) {
  test(`fixed neighbors for a catalog of ${count} artworks`, () => {
    const catalog = Array.from({ length: count }, (_, index) => index)
    const { at } = createArtworkMap(catalog)
    const reloaded = createArtworkMap(catalog)
    for (let x = -count; x <= count; x++) {
      for (let y = -10; y <= 10; y++) {
        const cell = at(x, y)
        assert.equal(reloaded.at(x, y).artwork, cell.artwork)
        assert.equal(cell.right, at(x + 1, y).artwork)
        assert.equal(cell.below, at(x, y + 1).artwork)
        assert.notEqual(cell.right, cell.artwork)
        assert.notEqual(cell.below, cell.artwork)
        if (count >= 4) {
          assert.notEqual(at(x - 1, y + 1), cell)
          assert.notEqual(at(x + 1, y + 1), cell)
        }
      }
    }
  })
}
