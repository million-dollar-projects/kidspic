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

export const ArtbookSetup = ({ unavailable = '', error = '' }: {
  unavailable?: string
  error?: string
}) => (
  <main class="upload-login-page">
    <section class="upload-login-card upload-setup-card" aria-labelledby="setup-heading">
      <a class="upload-login-back" href="/artbook">← 返回画册</a>
      <h1 id="setup-heading">{unavailable ? '后台暂不可用' : '设置后台密码'}</h1>
      <p>{unavailable || '首次使用画册后台，请设置一个 12 至 128 个字符的登录密码。'}</p>

      {!unavailable && (
        <form class="upload-login-form upload-setup-form" method="post" action="/admin/setup">
          <label for="setup-password">后台密码</label>
          <input id="setup-password" name="password" type="password" autocomplete="new-password" minlength="12" maxlength="128" required />
          <label for="setup-password-confirmation">确认后台密码</label>
          <input id="setup-password-confirmation" name="confirmPassword" type="password" autocomplete="new-password" minlength="12" maxlength="128" required />
          {error && <p class="upload-login-error" role="alert">{error}</p>}
          <button type="submit">设置密码</button>
        </form>
      )}
    </section>
  </main>
)
