import { jsx } from 'hono/jsx'

export const IphoneShortcutSetup = ({ shortcutLink }: { shortcutLink?: string }) => (
  <main class="admin-page iphone-shortcut-page">
    <section class="admin-panel iphone-shortcut-card" id="iphone-shortcut-setup" aria-labelledby="iphone-shortcut-heading">
      <h1 id="iphone-shortcut-heading">在 iPhone 安装画册快捷指令</h1>
      <p>添加后，可以直接从相册分享照片。首次使用时会自动连接画册。</p>
      <div class="quick-upload-actions">
        <a id="iphone-shortcut-install" class="admin-button admin-primary" hidden
           href={shortcutLink || '/static/kidspic-upload.shortcut'} download={shortcutLink ? undefined : '画册快捷上传.shortcut'}>
          {shortcutLink ? '在 iCloud 添加' : '添加快捷指令'}
        </a>
      </div>
      <p id="iphone-shortcut-status" role="status" />
      <p>连接后，在相册选一张照片，点「分享 → 画册快捷上传」。</p>
    </section>
    <script src="/static/artbook-quick-upload.js"></script>
  </main>
)
