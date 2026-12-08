import { jsx } from 'hono/jsx'

export const defaultIphoneShortcutName = '画册快捷上传'

export const IphoneShortcutSetup = ({ shortcutLink, shortcutName }: { shortcutLink?: string; shortcutName: string }) => (
  <main class="admin-page iphone-shortcut-page">
    <section class="admin-panel iphone-shortcut-card" id="iphone-shortcut-setup" aria-labelledby="iphone-shortcut-heading">
      <h1 id="iphone-shortcut-heading">在 iPhone 安装画册快捷指令</h1>
      <p>安装名称为「{shortcutName}」。首次从相册分享照片时会自动连接画册。</p>
      <div class="quick-upload-actions">
        <a data-iphone-shortcut-install class={shortcutLink && shortcutName === defaultIphoneShortcutName ? 'admin-button' : 'admin-button admin-primary'} hidden
           href="/iphone-upload/download" download={`${shortcutName}.shortcut`}>
          添加快捷指令
        </a>
        {shortcutLink && <a data-iphone-shortcut-install class={shortcutName === defaultIphoneShortcutName ? 'admin-button admin-primary' : 'admin-button'} hidden href={shortcutLink}>在 iCloud 添加</a>}
      </div>
      <p id="iphone-shortcut-status" role="status" />
      {shortcutLink && <p>iCloud 链接使用发布时的名称。添加后可在「快捷指令」App 重命名。</p>}
      <p>连接后，在相册选一张照片，从「分享」菜单运行已添加的快捷指令。</p>
    </section>
    <script src="/static/artbook-quick-upload.js"></script>
  </main>
)
