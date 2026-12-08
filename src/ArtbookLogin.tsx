import { jsx } from 'hono/jsx'

export const ArtbookLogin = ({ error = '', setupComplete = false }: { error?: string; setupComplete?: boolean }) => (
  <main class="upload-login-page">
    <section class="upload-login-card">
      <a class="upload-login-back" href="/artbook">← 返回画册</a>
      <span class="upload-login-kicker">PRIVATE ARTBOOK · ACCESS</span>
      <div class="upload-login-mark" aria-hidden="true">❀</div>
      <h1>进入画册上传</h1>
      <p>{setupComplete ? '后台密码已设置。请使用新密码登录。' : '请输入管理密码，验证后即可添加新的画作。'}</p>

      <form class="upload-login-form" method="post" action="/admin/login">
        <label for="upload-password">管理密码</label>
        <input
          id="upload-password"
          name="password"
          type="password"
          autocomplete="current-password"
          required
          autofocus
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={error ? 'upload-login-error' : undefined}
        />
        <p id="upload-login-error" class="upload-login-error" role="alert">{error}</p>
        <button type="submit">验证并进入 <span>→</span></button>
      </form>
    </section>
  </main>
)

export const ArtbookSetup = ({ ready = false, hasBucket = true, unavailable = '', error = '' }: {
  ready?: boolean
  hasBucket?: boolean
  unavailable?: string
  error?: string
}) => (
  <main class="upload-login-page">
    <section class="upload-login-card upload-setup-card" aria-labelledby="setup-heading">
      <a class="upload-login-back" href="/artbook">← 返回画册</a>
      <h1 id="setup-heading">{unavailable ? '后台暂不可用' : '设置后台密码'}</h1>
      <p>{unavailable || '画册后台尚未设置密码。完成首次设置后，即可登录管理作品。'}</p>

      {!ready && (
        <div class="upload-setup-help">
          {!unavailable && <p>{hasBucket
            ? <>请先在 Cloudflare 的 Worker「设置 → 变量和机密」中新增名为 <code>ADMIN_SETUP_KEY</code> 的 Secret。运行 <code>openssl rand -hex 32</code> 生成设置密钥，保存后回到此页。</>
            : <>请先在 Cloudflare 的 Worker「绑定」中添加名为 <code>ARTBOOK_BUCKET</code> 的 R2 存储桶绑定，再添加 <code>ADMIN_SETUP_KEY</code> Secret。</>}
          </p>}
          <a class="upload-setup-link" href="https://dash.cloudflare.com/?to=/:account/workers-and-pages" target="_blank" rel="noopener noreferrer">打开 Cloudflare ↗</a>
          <a class="upload-setup-link" href="/admin/setup">刷新设置状态</a>
        </div>
      )}

      {!unavailable && (
        <form class="upload-login-form" method="post" action="/admin/setup">
          <fieldset disabled={!ready}>
            <label for="setup-key">设置密钥</label>
            <input id="setup-key" name="setupKey" type="password" autocomplete="off" minlength="64" maxlength="64" required />
            <label for="setup-password">后台密码</label>
            <input id="setup-password" name="password" type="password" autocomplete="new-password" minlength="12" maxlength="128" required aria-describedby="setup-password-hint" />
            <p id="setup-password-hint" class="upload-setup-hint">使用 12 至 128 个字符。这是以后登录时使用的密码。</p>
            <label for="setup-password-confirmation">确认后台密码</label>
            <input id="setup-password-confirmation" name="confirmPassword" type="password" autocomplete="new-password" minlength="12" maxlength="128" required />
            {error && <p class="upload-login-error" role="alert">{error}</p>}
            <button type="submit">设置密码</button>
          </fieldset>
        </form>
      )}
    </section>
  </main>
)
