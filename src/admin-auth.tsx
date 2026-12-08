import { Hono, type Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { csrf } from 'hono/csrf'
import { ArtbookLogin, ArtbookSetup } from './ArtbookLogin'
import type { CloudflareBindings } from './artbook-data'

export const adminAuth = new Hono<{ Bindings: CloudflareBindings }>()

const uploadCookie = 'kidspic_upload_session'
const uploadSessionSeconds = 7 * 24 * 60 * 60
// Keep credentials outside artbook/, which is exposed through the public media route.
const credentialKey = 'kidspic-private/admin-password-v1.json'
const encoder = new TextEncoder()
const unavailableMessage = '暂时无法读取后台设置。请确认 Worker 已绑定 R2 存储桶和所需的 Secret，再刷新页面。'

const toBase64Url = (bytes: Uint8Array) => {
  let value = ''
  bytes.forEach((byte) => { value += String.fromCharCode(byte) })
  return btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const hmac = async (secret: string, message: string) => {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(message))
  return toBase64Url(new Uint8Array(signature))
}

const signUploadSession = async (secret: string, expires: number) => `${expires}.${await hmac(secret, String(expires))}`

const safeEqual = (left: string, right: string) => {
  const length = Math.max(left.length, right.length)
  let difference = left.length ^ right.length
  for (let index = 0; index < length; index += 1) {
    difference |= (left.charCodeAt(index) || 0) ^ (right.charCodeAt(index) || 0)
  }
  return difference === 0
}

const hasValidUploadSession = async (token: string | undefined, secret: string) => {
  if (!token) return false
  const [expiresValue, signature, ...rest] = token.split('.')
  const expires = Number(expiresValue)
  if (rest.length || !signature || !Number.isSafeInteger(expires) || expires <= Math.floor(Date.now() / 1000)) return false
  return safeEqual(token, await signUploadSession(secret, expires))
}

const passwordDigest = (setupKey: string, password: string, salt: string) =>
  hmac(setupKey, `kidspic-admin-password:${salt}:${password}`)

const readAdminAccess = async (env: CloudflareBindings) => {
  const configuredPassword = env.UPLOAD_PASSWORD?.trim()
  if (configuredPassword) {
    return { kind: 'password', sessionKey: configuredPassword, verify: (password: string) => safeEqual(password, configuredPassword) } as const
  }

  const setupKey = env.ADMIN_SETUP_KEY?.trim() ?? ''
  const validSetupKey = /^[a-f0-9]{64}$/i.test(setupKey)
  const bucket = env.ARTBOOK_BUCKET
  try {
    const object = await bucket?.get(credentialKey)
    if (!object) return { kind: 'setup', setupKey: bucket && validSetupKey ? setupKey : '', hasBucket: Boolean(bucket) } as const
    if (!object.text || !validSetupKey) return { kind: 'unavailable' } as const
    const { salt, digest } = JSON.parse(await object.text())
    if (typeof salt !== 'string' || !/^[a-z0-9_-]{22}$/i.test(salt) || typeof digest !== 'string' || !/^[a-z0-9_-]{43}$/i.test(digest)) {
      return { kind: 'unavailable' } as const
    }
    return {
      kind: 'password',
      sessionKey: await hmac(setupKey, `kidspic-admin-session:${salt}`),
      verify: async (password: string) => password.length <= 128 && safeEqual(await passwordDigest(setupKey, password, salt), digest),
    } as const
  } catch {
    return { kind: 'unavailable' } as const
  }
}

const renderSetupError = (c: Context, props: Parameters<typeof ArtbookSetup>[0], status: 400 | 403 | 503) => {
  c.status(status)
  return c.render(<ArtbookSetup {...props} />)
}

adminAuth.use('*', async (c, next) => {
  c.header('Cache-Control', 'no-store')
  return next()
})

adminAuth.get('/setup', async (c) => {
  const access = await readAdminAccess(c.env)
  if (access.kind === 'password') return c.redirect('/admin/login')
  if (access.kind === 'unavailable') return renderSetupError(c, { unavailable: unavailableMessage }, 503)
  return c.render(<ArtbookSetup ready={Boolean(access.setupKey)} hasBucket={access.hasBucket} />)
})

adminAuth.post('/setup', csrf(), async (c) => {
  const access = await readAdminAccess(c.env)
  if (access.kind === 'password') return c.redirect('/admin/login', 303)
  if (access.kind === 'unavailable') return renderSetupError(c, { unavailable: unavailableMessage }, 503)
  const bucket = c.env.ARTBOOK_BUCKET
  if (!bucket || !access.setupKey) return renderSetupError(c, { hasBucket: access.hasBucket }, 503)

  const body = await c.req.parseBody()
  const setupKey = String(body.setupKey ?? '').trim()
  if (setupKey.length !== 64 || !safeEqual(setupKey, access.setupKey)) {
    return renderSetupError(c, { ready: true, error: "设置密钥不正确，请核对 Cloudflare 中的 ADMIN_SETUP_KEY。" }, 403)
  }

  const password = String(body.password ?? '')
  if (password.trim().length < 12 || password.length > 128) {
    return renderSetupError(c, { ready: true, error: "请使用 12 至 128 个字符的密码。" }, 400)
  }
  if (password !== body.confirmPassword) return renderSetupError(c, { ready: true, error: "两次输入的密码不一致。" }, 400)

  try {
    const salt = toBase64Url(crypto.getRandomValues(new Uint8Array(16)))
    const digest = await passwordDigest(setupKey, password, salt)
    const saved = await bucket.put(credentialKey, JSON.stringify({ salt, digest }), {
      onlyIf: new Headers({ 'If-None-Match': '*' }),
    })
    return c.redirect(saved ? '/admin/login?setup=complete' : '/admin/login', 303)
  } catch {
    return renderSetupError(c, { ready: true, error: "暂时无法保存密码。请检查 R2 绑定，稍后再试。" }, 503)
  }
})

adminAuth.get('/login', async (c) => {
  const access = await readAdminAccess(c.env)
  if (access.kind === 'setup') return c.redirect('/admin/setup')
  if (access.kind === 'unavailable') return renderSetupError(c, { unavailable: unavailableMessage }, 503)
  return c.render(<ArtbookLogin setupComplete={c.req.query('setup') === 'complete'} />)
})

adminAuth.post('/login', async (c) => {
  const access = await readAdminAccess(c.env)
  if (access.kind === 'setup') return c.redirect('/admin/setup', 303)
  if (access.kind === 'unavailable') return renderSetupError(c, { unavailable: unavailableMessage }, 503)
  const body = await c.req.parseBody()
  if (!await access.verify(String(body.password ?? ''))) {
    c.status(401)
    return c.render(<ArtbookLogin error="密码不正确，请重新输入。" />)
  }

  const expires = Math.floor(Date.now() / 1000) + uploadSessionSeconds
  setCookie(c, uploadCookie, await signUploadSession(access.sessionKey, expires), {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === 'https:',
    sameSite: 'Strict',
    path: '/admin',
    maxAge: uploadSessionSeconds,
  })
  return c.redirect('/admin', 303)
})

adminAuth.post('/logout', (c) => {
  deleteCookie(c, uploadCookie, { path: '/admin' })
  return c.redirect('/admin/login', 303)
})

adminAuth.use('*', async (c, next) => {
  const url = new URL(c.req.url)
  const apiRequest = url.pathname.startsWith('/admin/api/')
  const access = await readAdminAccess(c.env)
  if (access.kind === 'unavailable') {
    return apiRequest ? c.json({ error: unavailableMessage }, 503) : renderSetupError(c, { unavailable: unavailableMessage }, 503)
  }
  if (access.kind === 'setup') {
    const isLocal = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
    if (isLocal && !c.env.ADMIN_SETUP_KEY?.trim()) return next()
    return apiRequest ? c.json({ error: '请先设置后台密码。' }, 503) : c.redirect('/admin/setup')
  }
  if (await hasValidUploadSession(getCookie(c, uploadCookie), access.sessionKey)) return next()
  return apiRequest ? c.json({ error: '登录已过期，请重新验证密码。' }, 401) : c.redirect('/admin/login')
})
