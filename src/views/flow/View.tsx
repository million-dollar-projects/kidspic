import type { ArtbookViewProps } from '../ViewNavigation'

export const FlowView = ({ artbook }: ArtbookViewProps) => {
  const { artworks, title } = artbook

  return (
    <main class="flow-view" aria-label={title}>
      {artworks.length > 0 ? (
        <>
          <section class="flow-canvas" aria-label="作品画布" tabindex={0}>
            <template class="flow-artworks">
              {artworks.map(({ no, src, title, date, age, rotation }) => (
                <a class="flow-card" key={no} href={src} draggable={false} data-title={title} data-rotation={rotation}
                  data-no={no} data-date={date} data-age={age}
                  aria-label={`作品 ${no}，${title}`}>
                  <span class="flow-card-number" aria-hidden="true">{no}</span>
                </a>
              ))}
            </template>
            <noscript>
              <ul class="flow-image-links">
                {artworks.map(({ no, src, title }) => <li key={no}><a href={src}>{title}</a></li>)}
              </ul>
            </noscript>
          </section>
          <dialog class="flow-detail" aria-labelledby="flow-detail-title">
            <figure>
              <div class="flow-detail-media">
                <p class="flow-detail-error" role="status" hidden>图片暂时无法加载。</p>
              </div>
              <figcaption>
                <div class="flow-inscription">
                  <h2 id="flow-detail-title" aria-live="polite"></h2>
                  <p class="flow-detail-date"></p>
                  <p class="flow-detail-age"></p>
                  <p class="flow-detail-number"></p>
                </div>
                {artworks.length > 1 && <div class="flow-detail-nav">
                  <button type="button" data-step="-1" aria-label="上一张" title="上一张">←</button>
                  <button type="button" data-step="1" aria-label="下一张" title="下一张">→</button>
                </div>}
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
