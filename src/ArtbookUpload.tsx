import { jsx } from 'hono/jsx'

export const ArtbookUpload = ({ quickUploadUrl }: { quickUploadUrl: string }) => (
  <div class="admin-page">
    <header class="admin-header">
      <a class="admin-brand" href="/admin">
        <span class="admin-brand-mark" aria-hidden="true">❀</span>
        KidsPic
      </a>
      <div class="admin-header-actions">
        <a class="admin-button" href="/artbook">查看画册 <span aria-hidden="true">↗</span></a>
        <form method="post" action="/admin/logout"><button class="admin-logout" type="submit">退出</button></form>
      </div>
    </header>

    <div class="admin-layout">
      <nav class="admin-nav" aria-label="后台导航">
        <a href="#artwork-upload"><span aria-hidden="true">＋</span>上传画作</a>
        <a href="#album-settings"><span aria-hidden="true">⚙</span>画册设置</a>
        <a href="#artwork-library"><span aria-hidden="true">▦</span>画作列表</a>
      </nav>

      <main class="admin-content">
        <div class="admin-title">
          <h1>画册管理</h1>
          <p>上传作品、更新封面和文字，或调整画作在画册中的顺序。</p>
        </div>

        <div class="admin-workspace">
          <section id="artwork-upload" class="admin-panel" aria-labelledby="upload-heading" tabindex="-1">
            <div class="admin-panel-heading">
              <div><h2 id="upload-heading">上传画作</h2><p>可以一次上传多张，选图后再填写作品信息。</p></div>
            </div>

            <label class="photo-picker" for="artwork-files">
              <span class="picker-mark" aria-hidden="true">+</span>
              <strong>选择画作照片</strong>
              <small>每张最大 30 MB，支持 HEIC</small>
              <input id="artwork-files" type="file" accept="image/*,.heic,.heif" multiple />
            </label>

            <div class="upload-batch-options">
              <label><input id="optimize-images" type="checkbox" checked /> 压缩大图，保留清晰度</label>
            </div>

            <div id="upload-list" class="upload-list" aria-live="polite" />

            <div class="upload-actions">
              <p id="upload-summary" role="status">尚未选择照片</p>
              <button id="upload-submit" class="admin-button admin-primary" type="button" disabled>上传到画册 <span aria-hidden="true">→</span></button>
            </div>

            <details id="quick-upload" class="quick-upload">
              <summary>iPhone 快捷上传</summary>
              <p>在 iPhone 相册里分享一张照片，即可直接加入公开画册。</p>
              <div class="quick-upload-actions">
                <button id="quick-upload-generate" class="admin-button admin-primary" type="button" disabled>生成上传令牌</button>
                <button id="quick-upload-revoke" class="admin-button" type="button" hidden>撤销令牌</button>
              </div>
              <p id="quick-upload-status" role="status" />
              <div id="quick-upload-token-row" class="quick-upload-token" hidden>
                <label for="quick-upload-token">上传令牌（仅本次显示）</label>
                <input id="quick-upload-token" type="text" readonly autocomplete="off" spellcheck="false" />
                <button id="quick-upload-copy" class="admin-button" type="button">复制令牌</button>
              </div>
              <ol>
                <li>在 iPhone「快捷指令」中新建「上传到画册」，开启「在共享表单中显示」，接收类型选「图像」。添加「计数」，如果数量不等于 1，提示「请选择一张照片」并停止。</li>
                <li>添加「转换图像」，输入选「快捷指令输入」，格式选 JPEG，并关闭「保留元数据」。</li>
                <li>添加「获取 URL 内容」，填入下方网址，方法选 POST。添加请求头 <code>Authorization</code>，值填 <code>Bearer </code>（保留空格）再接上复制的令牌。请求体选「表单」，新增名为 <code>file</code> 的文件字段，值选上一步转换后的图像。</li>
                <li>添加「获取字典值」，从响应中读取 <code>ok</code>。仅当其为真时显示通知「已加入画册」，否则显示响应的 <code>error</code>。保存后，在相册中分享一张照片试用。</li>
              </ol>
              <p class="quick-upload-url"><span>上传网址</span><code>{quickUploadUrl}</code></p>
            </details>
          </section>

          <section id="album-settings" class="admin-panel" aria-labelledby="album-settings-heading" tabindex="-1">
            <div class="admin-panel-heading">
              <div><h2 id="album-settings-heading">画册设置</h2><p>编辑画册的封面和标题页。</p></div>
            </div>

            <div class="cover-upload-row">
              <img id="cover-preview" src="/static/artbook/cover-pea-sprout.png" alt="当前画册封面预览" />
              <div class="cover-upload-copy">
                <strong>封面图片</strong>
                <span id="cover-upload-message" role="status">JPG、PNG、WebP、AVIF 或 GIF，最大 30 MB。</span>
              </div>
              <label class="admin-button cover-upload-button" for="cover-file">更换封面<input id="cover-file" type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif,.jpg,.jpeg,.png,.webp,.avif,.gif" /></label>
            </div>

            <div class="album-settings-grid">
              <label>画册主标题<input id="album-title" maxlength="50" required placeholder="例如：杨豌豆的画册" /></label>
              <label>标题区眉题<input id="album-eyebrow" maxlength="40" placeholder="例如：我的第一本" /></label>
              <label class="album-settings-wide">副标题<textarea id="album-description" maxlength="100" rows="2" placeholder="例如：一个女孩眼里闪闪发光的世界" /></label>
              <label>顶部小字<input id="album-kicker" maxlength="50" placeholder="例如：KIDSPIC · THE ARTBOOK" /></label>
              <label>年份 / 时间范围<input id="album-years" maxlength="40" placeholder="例如：2020 — 2026" /></label>
              <label class="album-settings-wide">标题页署名<input id="album-signature" maxlength="60" placeholder="例如：爸爸妈妈收集整理" /></label>
            </div>
            <div class="album-settings-save-wrap">
              <span id="album-settings-message" role="status" />
              <button id="album-settings-save" class="admin-button admin-primary" type="button" disabled>保存文字</button>
            </div>
          </section>
        </div>

        <section id="artwork-library" class="order-sheet" aria-labelledby="order-heading" tabindex="-1">
          <div class="order-heading-row">
            <div><span class="order-eyebrow" lang="en">ARTBOOK / COLLECTION</span><h2 id="order-heading">画作列表</h2><p>拖动照片或使用下方箭头调整顺序，点击作品标题编辑信息。</p></div>
            <div class="order-save-wrap"><span id="order-message" role="status" /><button id="order-save" class="admin-button" type="button" disabled>保存顺序</button></div>
          </div>
          <div id="order-grid" class="order-grid" aria-live="polite"><p class="order-empty">正在读取画作…</p></div>
        </section>
      </main>
    </div>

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
    <script src="/static/artbook-quick-upload.js"></script>
  </div>
)
