import { jsx } from 'hono/jsx'

export const ArtbookUpload = () => (
  <main class="upload-page">
    <div class="upload-grain" aria-hidden="true" />
    <header class="upload-header">
      <a href="/artbook">← 返回画册</a>
      <div class="upload-header-actions">
        <span>PRIVATE UPLOAD · R2</span>
        <form method="post" action="/artbook/upload/logout"><button type="submit">退出</button></form>
      </div>
    </header>

    <section class="album-settings-sheet" aria-labelledby="album-settings-heading">
      <div class="album-settings-heading">
        <div><span class="order-eyebrow">COVER / CUSTOM TEXT</span><h2 id="album-settings-heading">画册文字</h2><p>部署时填写的文字也可以在这里随时修改。</p></div>
        <div class="album-settings-save-wrap"><span id="album-settings-message" role="status" /><button id="album-settings-save" type="button">保存文字</button></div>
      </div>
      <div class="album-settings-grid">
        <label>标题区眉题<input id="album-eyebrow" maxlength="40" placeholder="例如：我的第一本" /></label>
        <label>画册主标题<input id="album-title" maxlength="50" required placeholder="例如：杨豌豆的画册" /></label>
        <label class="album-settings-wide">主标题副文案<textarea id="album-description" maxlength="100" rows="2" placeholder="例如：一个女孩眼里闪闪发光的世界" /></label>
        <label>顶部小字<input id="album-kicker" maxlength="50" placeholder="例如：KIDSPIC · THE ARTBOOK" /></label>
        <label>年份 / 时间范围<input id="album-years" maxlength="40" placeholder="例如：2020 — 2026" /></label>
        <label class="album-settings-wide">标题页署名<input id="album-signature" maxlength="60" placeholder="例如：爸爸妈妈收集整理" /></label>
      </div>
      <div class="cover-upload-row">
        <img id="cover-preview" src="/static/artbook/cover-pea-sprout.png" alt="当前画册封面预览" />
        <div class="cover-upload-copy"><strong>画册封面图</strong><span id="cover-upload-message" role="status">可上传 JPG、PNG、WebP、AVIF 或 GIF，最大 30MB。</span></div>
        <label class="cover-upload-button" for="cover-file">选择并上传封面<input id="cover-file" type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif,.jpg,.jpeg,.png,.webp,.avif,.gif" /></label>
      </div>
    </section>

    <section class="upload-shell">
      <div class="upload-intro">
        <span class="upload-step">01 / ADD TO THE ARTBOOK</span>
        <h1>把今天的画<br />放进画册里</h1>
        <p>从手机相册选择照片，补充说明，然后直接存入 R2。</p>
        <div class="upload-vine" aria-hidden="true"><i /><i /><i /></div>
      </div>

      <div class="upload-workspace">
        <label class="photo-picker" for="artwork-files">
          <span class="picker-mark">＋</span>
          <strong>选择画作照片</strong>
          <small>支持手机相册与多选 · 大图会自动优化</small>
          <input id="artwork-files" type="file" accept="image/*,.heic,.heif" multiple />
        </label>

        <div class="upload-batch-options">
          <label><input id="optimize-images" type="checkbox" checked /> 压缩过大的照片，保留清晰度</label>
        </div>

        <div id="upload-list" class="upload-list" aria-live="polite" />

        <div class="upload-actions">
          <p id="upload-summary">尚未选择照片</p>
          <button id="upload-submit" type="button" disabled>上传到画册 <span>→</span></button>
        </div>
      </div>
    </section>

    <section class="order-sheet" aria-labelledby="order-heading">
      <div class="order-heading-row">
        <div><span class="order-eyebrow">ARTBOOK / COLLECTION</span><h2 id="order-heading">画作列表</h2><p>拖动照片调整画册顺序，也可以使用每张照片下方的箭头。</p></div>
        <div class="order-save-wrap"><span id="order-message" role="status" /><button id="order-save" type="button" disabled>保存顺序</button></div>
      </div>
      <div id="order-grid" class="order-grid" aria-live="polite"><p class="order-empty">正在读取画作…</p></div>
    </section>

    <template id="upload-item-template">
      <article class="upload-item">
        <div class="upload-preview">
          <img alt="待上传画作预览" />
          <div class="upload-rotate" aria-label="调整图片方向">
            <button class="rotate-right" type="button" aria-label="顺时针旋转 90 度">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M20 11a8 8 0 1 0-2.34 5.66" />
                <path d="M20 4v7h-7" />
              </svg>
            </button>
          </div>
        </div>
        <div class="upload-fields">
          <div class="upload-fileline"><strong class="upload-filename" /><span class="upload-state">等待上传</span></div>
          <label>作品标题 <input class="upload-title" type="text" maxlength="60" placeholder="可以留空，不显示说明" /></label>
          <div class="upload-meta-fields">
            <label>创作月份 <input class="upload-date" type="month" /></label>
            <label>当时年龄 <input class="upload-age" type="text" maxlength="12" placeholder="例如：6岁" /></label>
          </div>
          <div class="upload-progress"><i /></div>
          <p class="upload-error" role="alert" />
          <button class="upload-remove" type="button">移除</button>
        </div>
      </article>
    </template>

    <script src="/static/artbook-upload.js"></script>
  </main>
)
