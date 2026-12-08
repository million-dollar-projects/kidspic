import type { ArtbookViewProps } from '../ViewNavigation'

const artworksPerPanel = 12

export const FlowView = ({ artbook }: ArtbookViewProps) => {
  const { artworks, title } = artbook
  const panelCount = Math.ceil(artworks.length / artworksPerPanel)
  const panels = Array.from({ length: panelCount }, (_, index) =>
    artworks.slice(index * artworksPerPanel, (index + 1) * artworksPerPanel))

  return (
    <main class="flow-view" aria-label={title}>
      {artworks.length > 0 ? (
        <>
          <section class="flow-canvas" aria-label="作品画布" tabindex={0}>
            <div class="flow-panels" style={`--panel-columns: ${Math.ceil(Math.sqrt(panelCount))}`}>
              {panels.map((panel) => (
                <div class="flow-panel" key={panel[0].no} style={`--artwork-count: ${panel.length}`}>
                  {panel.map(({ no, src, title, date, age }) => (
                    <a class="flow-card" key={no} href={src} draggable={false} data-title={title}
                      data-caption={[`作品 ${no}`, date, age].filter(Boolean).join(' · ')}
                      aria-label={`作品 ${no}，${title}`}>
                      <img src={src} alt="" loading="lazy" decoding="async" draggable={false} />
                      <span class="flow-card-number" aria-hidden="true">{no}</span>
                    </a>
                  ))}
                </div>
              ))}
            </div>
          </section>
          <dialog class="flow-detail" aria-labelledby="flow-detail-title">
            <figure>
              <div class="flow-detail-media">
                <p class="flow-detail-error" role="status" hidden>图片暂时无法加载。</p>
              </div>
              <figcaption>
                <div>
                  <h2 id="flow-detail-title"></h2>
                  <p class="flow-detail-caption"></p>
                </div>
                <form method="dialog"><button type="submit" autofocus>关闭</button></form>
              </figcaption>
            </figure>
          </dialog>
          <script type="module" src="/static/views/flow/flow.js"></script>
        </>
      ) : <p class="flow-empty">新的画正在路上</p>}
    </main>
  )
}
