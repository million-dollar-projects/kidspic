import { Hono } from 'hono'
import { loadArtbook, type CloudflareBindings } from '../artbook-data'
import { FlipbookView } from './flipbook/View'
import { FlowView } from './flow/View'

const views = [
  { path: '/', label: '翻页画册', stylesheet: '/static/views/flipbook/flipbook.css', Component: FlipbookView },
  { path: '/flow', label: '作品流', stylesheet: '/static/views/flow/flow.css', Component: FlowView },
]

export const artbookViews = new Hono<{ Bindings: CloudflareBindings }>()

for (const { path, label, stylesheet, Component } of views) {
  const otherViews = views.filter((view) => view.path !== path).map(({ path, label }) => ({ path, label }))
  artbookViews.get(path, async (c) => {
    const env = c.env
    const artbook = await loadArtbook(env.ARTBOOK_BUCKET, {
      kicker: env.ARTBOOK_KICKER,
      eyebrow: env.ARTBOOK_EYEBROW,
      title: env.ARTBOOK_TITLE,
      description: env.ARTBOOK_DESCRIPTION,
      years: env.ARTBOOK_YEARS,
      signature: env.ARTBOOK_SIGNATURE,
    })
    return c.render(<Component artbook={artbook} otherViews={otherViews} />, {
      title: `${artbook.title} · ${label}`,
      stylesheet,
    })
  })
}
