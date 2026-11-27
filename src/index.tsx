import { Hono } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { Layout } from './layout'
import { Artbook } from './Artbook'
import { ArtbookUpload } from './ArtbookUpload'
import { ArtbookLogin } from './ArtbookLogin'
import { ARTBOOK_PREFIX, CloudflareBindings, getNextArtworkNumber, getOrderedArtworkObjects, listImages, loadArtbook, readManifest, toMediaUrl } from './artbook-data'

const app = new Hono<{ Bindings: CloudflareBindings }>()

app.use('*', Layout)

const uploadCookie = 'kidspic_upload_session'
const uploadSessionSeconds = 7 * 24 * 60 * 60
const encoder = new TextEncoder()

const toBase64Url = (bytes: Uint8Array) => {
  let value = ''
  bytes.forEach((byte) => { value += String.fromCharCode(byte) })
  return btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const signUploadSession = async (password: string, expires: number) => {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(String(expires)))
  return `${expires}.${toBase64Url(new Uint8Array(signature))}`
}

const safeEqual = (left: string, right: string) => {
  const length = Math.max(left.length, right.length)
  let difference = left.length ^ right.length
  for (let index = 0; index < length; index += 1) {
    difference |= (left.charCodeAt(index) || 0) ^ (right.charCodeAt(index) || 0)
  }
  return difference === 0
}

const hasValidUploadSession = async (token: string | undefined, password: string) => {
  if (!token) return false
  const [expiresValue, signature, ...rest] = token.split('.')
  const expires = Number(expiresValue)
  if (rest.length || !signature || !Number.isSafeInteger(expires) || expires <= Math.floor(Date.now() / 1000)) return false
  return safeEqual(token, await signUploadSession(password, expires))
}

const requireUploadAccess = async (c: any, next: () => Promise<void>) => {
  const url = new URL(c.req.url)
  if (url.pathname === '/artbook/upload/login' || url.pathname === '/artbook/upload/logout') return next()

  const password = c.env.UPLOAD_PASSWORD?.trim()
  const isLocal = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
  if (!password) {
    if (isLocal) return next()
    return c.text('Upload password is not configured.', 503)
  }

  if (await hasValidUploadSession(getCookie(c, uploadCookie), password)) return next()
  if (url.pathname.startsWith('/artbook/upload/api/')) return c.json({ error: '登录已过期，请重新验证密码。' }, 401)
  return c.redirect('/artbook/upload/login')
}

app.use('/artbook/upload', requireUploadAccess)
app.use('/artbook/upload/*', requireUploadAccess)

app.get('/artbook/upload/login', (c) => c.render(<ArtbookLogin />))

app.post('/artbook/upload/login', async (c) => {
  const configuredPassword = c.env.UPLOAD_PASSWORD?.trim()
  if (!configuredPassword) return c.render(<ArtbookLogin error="上传密码尚未配置。" />, 503)

  const body = await c.req.parseBody()
  const submittedPassword = String(body.password ?? '')
  if (!safeEqual(submittedPassword, configuredPassword)) {
    return c.render(<ArtbookLogin error="密码不正确，请重新输入。" />, 401)
  }

  const expires = Math.floor(Date.now() / 1000) + uploadSessionSeconds
  setCookie(c, uploadCookie, await signUploadSession(configuredPassword, expires), {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === 'https:',
    sameSite: 'Strict',
    path: '/artbook/upload',
    maxAge: uploadSessionSeconds,
  })
  return c.redirect('/artbook/upload', 303)
})

app.post('/artbook/upload/logout', (c) => {
  deleteCookie(c, uploadCookie, { path: '/artbook/upload' })
  return c.redirect('/artbook/upload/login', 303)
})

app.get('/', async (c) => {
  const artbook = await loadArtbook(c.env.ARTBOOK_BUCKET, { kicker: c.env.ARTBOOK_KICKER, eyebrow: c.env.ARTBOOK_EYEBROW, title: c.env.ARTBOOK_TITLE, description: c.env.ARTBOOK_DESCRIPTION, years: c.env.ARTBOOK_YEARS, signature: c.env.ARTBOOK_SIGNATURE })
  return c.render(<Artbook artbook={artbook} />)
})

app.get('/artbook', (c) => c.redirect('/'))

app.get('/artbook/upload', (c) => c.render(<ArtbookUpload />))

app.get('/artbook/upload/api/status', async (c) => {
  const bucket = c.env.ARTBOOK_BUCKET
  if (!bucket) return c.json({ error: 'R2 bucket binding is unavailable.' }, 503)
  return c.json({ nextNumber: await getNextArtworkNumber(bucket) })
})

const albumTextDefaults = (env: CloudflareBindings) => ({
  kicker: env.ARTBOOK_KICKER || 'KIDSPIC · THE ARTBOOK',
  eyebrow: env.ARTBOOK_EYEBROW || '我的第一本',
  title: env.ARTBOOK_TITLE || '我的成长画册',
  description: env.ARTBOOK_DESCRIPTION || '一个孩子眼里闪闪发光的世界',
  years: env.ARTBOOK_YEARS || '2020 — 2026',
  signature: env.ARTBOOK_SIGNATURE || '❀ 珍藏每一次成长',
})

app.get('/artbook/upload/api/settings', async (c) => {
  const bucket = c.env.ARTBOOK_BUCKET
  if (!bucket) return c.json({ error: 'R2 bucket binding is unavailable.' }, 503)
  const manifest = await readManifest(bucket)
  const defaults = albumTextDefaults(c.env)
  const images = await listImages(bucket)
  const manifestCoverKey = manifest.cover ? (manifest.cover.startsWith(ARTBOOK_PREFIX) ? manifest.cover : `${ARTBOOK_PREFIX}${manifest.cover}`) : undefined
  const cover = images.find((object) => object.key === manifestCoverKey)
    || images.find((object) => object.customMetadata?.role === 'cover')
    || images.find((object) => /^cover(?:[._-]|$)/i.test(object.key.split('/').pop() ?? ''))
  return c.json({
    kicker: manifest.kicker ?? defaults.kicker,
    eyebrow: manifest.eyebrow ?? defaults.eyebrow,
    title: manifest.title ?? defaults.title,
    description: manifest.description ?? defaults.description,
    years: manifest.years ?? defaults.years,
    signature: manifest.signature ?? defaults.signature,
    coverUrl: cover ? toMediaUrl(cover.key) : '/static/artbook/cover-pea-sprout.png',
  })
})

app.patch('/artbook/upload/api/settings', async (c) => {
  const bucket = c.env.ARTBOOK_BUCKET
  if (!bucket) return c.json({ error: 'R2 bucket binding is unavailable.' }, 503)
  let body: any
  try { body = await c.req.json() } catch { return c.json({ error: '画册文字无效。' }, 400) }
  const limits: Record<string, number> = { kicker: 50, eyebrow: 40, title: 50, description: 100, years: 40, signature: 60 }
  for (const [field, max] of Object.entries(limits)) {
    if (typeof body[field] !== 'string' || body[field].trim().length > max) return c.json({ error: '请检查文字内容和长度。' }, 400)
  }
  const settings = Object.fromEntries(Object.keys(limits).map((field) => [field, body[field].trim()]))
  if (!settings.title) return c.json({ error: '画册主标题不能为空。' }, 400)
  const manifest = await readManifest(bucket)
  await bucket.put(`${ARTBOOK_PREFIX}manifest.json`, JSON.stringify({ ...manifest, ...settings }, null, 2), { httpMetadata: { contentType: 'application/json; charset=utf-8' } })
  return c.json({ ok: true })
})

app.get('/artbook/upload/api/order', async (c) => {
  const bucket = c.env.ARTBOOK_BUCKET
  if (!bucket) return c.json({ error: 'R2 bucket binding is unavailable.' }, 503)
  const { manifest, objects } = await getOrderedArtworkObjects(bucket)
  const entries = new Map((manifest.artworks ?? []).map((item) => [item.file.startsWith(ARTBOOK_PREFIX) ? item.file : `${ARTBOOK_PREFIX}${item.file}`, item]))
  return c.json({ artworks: objects.map((object) => ({
    key: object.key,
    url: toMediaUrl(object.key),
    title: entries.get(object.key)?.title !== undefined
      ? (entries.get(object.key)?.title || '未命名画作')
      : (object.customMetadata?.title || object.key.split('/').pop()?.replace(/\.[^.]+$/, '').replace(/^\d+(?:__|[-_. ])?/, '') || '未命名画作'),
    date: entries.get(object.key)?.date || object.customMetadata?.date || '',
    age: entries.get(object.key)?.age || object.customMetadata?.age || '',
  })) })
})

app.post('/artbook/upload/api/order', async (c) => {
  const bucket = c.env.ARTBOOK_BUCKET
  if (!bucket) return c.json({ error: 'R2 bucket binding is unavailable.' }, 503)
  let keys: unknown
  try { keys = (await c.req.json()).keys } catch { return c.json({ error: '排序数据无效。' }, 400) }
  const { manifest, objects } = await getOrderedArtworkObjects(bucket)
  const current = new Set(objects.map((object) => object.key))
  if (!Array.isArray(keys) || keys.length !== current.size || new Set(keys).size !== current.size || !keys.every((key) => typeof key === 'string' && current.has(key))) {
    return c.json({ error: '作品列表已变化，请刷新后重新排序。' }, 409)
  }
  const entries = new Map((manifest.artworks ?? []).map((item) => [item.file.startsWith(ARTBOOK_PREFIX) ? item.file : `${ARTBOOK_PREFIX}${item.file}`, item]))
  await bucket.put(`${ARTBOOK_PREFIX}manifest.json`, JSON.stringify({
    ...manifest,
    artworks: keys.map((key: string) => ({ ...entries.get(key), file: key.slice(ARTBOOK_PREFIX.length) })),
  }, null, 2), { httpMetadata: { contentType: 'application/json; charset=utf-8' } })
  return c.json({ ok: true })
})

app.patch('/artbook/upload/api/images', async (c) => {
  const bucket = c.env.ARTBOOK_BUCKET
  if (!bucket) return c.json({ error: 'R2 bucket binding is unavailable.' }, 503)
  let body: any
  try { body = await c.req.json() } catch { return c.json({ error: '作品信息无效。' }, 400) }
  const { manifest, objects } = await getOrderedArtworkObjects(bucket)
  const object = objects.find((entry) => entry.key === body.key)
  if (!object) return c.json({ error: '作品不存在，请刷新列表。' }, 404)
  if (typeof body.title !== 'string' || typeof body.date !== 'string' || typeof body.age !== 'string') return c.json({ error: '作品信息无效。' }, 400)
  const title = body.title.trim().slice(0, 60)
  const date = body.date.trim()
  const age = body.age.trim().slice(0, 12)
  if (date && !/^\d{4}\.\d{2}$/.test(date)) return c.json({ error: '创作月份格式无效。' }, 400)
  const entries = new Map((manifest.artworks ?? []).map((item) => [item.file.startsWith(ARTBOOK_PREFIX) ? item.file : `${ARTBOOK_PREFIX}${item.file}`, item]))
  const artworks = objects.map((entry) => {
    const previous = entries.get(entry.key)
    return entry.key === object.key
      ? { ...previous, file: entry.key.slice(ARTBOOK_PREFIX.length), title, date, age }
      : { ...previous, file: entry.key.slice(ARTBOOK_PREFIX.length) }
  })
  await bucket.put(`${ARTBOOK_PREFIX}manifest.json`, JSON.stringify({ ...manifest, artworks }, null, 2), { httpMetadata: { contentType: 'application/json; charset=utf-8' } })
  return c.json({ ok: true })
})

app.delete('/artbook/upload/api/images', async (c) => {
  const bucket = c.env.ARTBOOK_BUCKET
  if (!bucket) return c.json({ error: 'R2 bucket binding is unavailable.' }, 503)
  let key: unknown
  try { key = (await c.req.json()).key } catch { return c.json({ error: '作品信息无效。' }, 400) }
  const { manifest, objects } = await getOrderedArtworkObjects(bucket)
  if (typeof key !== 'string' || !objects.some((object) => object.key === key)) return c.json({ error: '作品不存在，请刷新列表。' }, 404)
  await bucket.delete(key)
  const artworks = manifest.artworks?.filter((item) => (item.file.startsWith(ARTBOOK_PREFIX) ? item.file : `${ARTBOOK_PREFIX}${item.file}`) !== key)
  if (artworks) await bucket.put(`${ARTBOOK_PREFIX}manifest.json`, JSON.stringify({ ...manifest, artworks }, null, 2), { httpMetadata: { contentType: 'application/json; charset=utf-8' } })
  return c.json({ ok: true })
})

const uploadContentTypes: Record<string, string> = {
  'image/avif': 'avif',
  'image/gif': 'gif',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

const safeFilenamePart = (value: string, maxLength: number) => value
  .trim()
  .replace(/__/g, '—')
  .replace(/[\\/\0<>:"|?*]/g, '-')
  .replace(/\s+/g, ' ')
  .slice(0, maxLength)

app.post('/artbook/upload/api/cover', async (c) => {
  const bucket = c.env.ARTBOOK_BUCKET
  if (!bucket) return c.json({ error: 'R2 bucket binding is unavailable.' }, 503)
  const body = await c.req.formData()
  const file = body.get('file')
  if (!(file instanceof File)) return c.json({ error: '请选择一张封面图片。' }, 400)
  if (file.size === 0 || file.size > 30 * 1024 * 1024) return c.json({ error: '封面图片必须小于 30MB。' }, 400)
  const extension = uploadContentTypes[file.type]
  if (!extension) return c.json({ error: '仅支持 JPG、PNG、WebP、AVIF 和 GIF。' }, 415)

  const [manifest, images] = await Promise.all([readManifest(bucket), listImages(bucket)])
  const currentCoverKey = manifest.cover
    ? (manifest.cover.startsWith(ARTBOOK_PREFIX) ? manifest.cover : `${ARTBOOK_PREFIX}${manifest.cover}`)
    : undefined
  const previousCover = images.find((object) => object.key === currentCoverKey)
    || images.find((object) => object.customMetadata?.role === 'cover')
    || images.find((object) => /^cover(?:[._-]|$)/i.test(object.key.split('/').pop() ?? ''))

  const filename = `cover-${crypto.randomUUID()}.${extension}`
  const key = `${ARTBOOK_PREFIX}${filename}`
  await bucket.put(key, await file.arrayBuffer(), {
    httpMetadata: { contentType: file.type, cacheControl: 'public, max-age=31536000, immutable' },
    customMetadata: { role: 'cover', uploadedAt: new Date().toISOString(), originalName: safeFilenamePart(file.name, 80) },
  })
  const previousKey = previousCover?.key
  const artworks = manifest.artworks?.filter((item) => {
    const itemKey = item.file.startsWith(ARTBOOK_PREFIX) ? item.file : `${ARTBOOK_PREFIX}${item.file}`
    return itemKey !== previousKey && itemKey !== key
  })
  await bucket.put(`${ARTBOOK_PREFIX}manifest.json`, JSON.stringify({ ...manifest, cover: filename, ...(artworks ? { artworks } : {}) }, null, 2), { httpMetadata: { contentType: 'application/json; charset=utf-8' } })
  if (previousKey && previousKey !== key) await bucket.delete(previousKey)
  return c.json({ ok: true, url: toMediaUrl(key) })
})

app.post('/artbook/upload/api/images', async (c) => {
  const bucket = c.env.ARTBOOK_BUCKET
  if (!bucket) return c.json({ error: 'R2 bucket binding is unavailable.' }, 503)

  const body = await c.req.formData()
  const file = body.get('file')
  if (!(file instanceof File)) return c.json({ error: '请选择一张图片。' }, 400)
  if (file.size === 0 || file.size > 30 * 1024 * 1024) return c.json({ error: '图片必须小于 30MB。' }, 400)

  const extension = uploadContentTypes[file.type]
  if (!extension) return c.json({ error: '仅支持 JPG、PNG、WebP、AVIF 和 GIF。' }, 415)

  const title = safeFilenamePart(String(body.get('title') ?? ''), 60)
  const age = safeFilenamePart(String(body.get('age') ?? ''), 12)
  const dateInput = String(body.get('date') ?? '')
  const date = /^\d{4}-\d{2}$/.test(dateInput) ? dateInput.replace('-', '.') : ''
  if (title && (!date || !age)) return c.json({ error: '填写标题时，也需要填写创作月份和年龄。' }, 400)

  const nextNumber = await getNextArtworkNumber(bucket)
  const order = String(nextNumber).padStart(3, '0')
  const filename = title
    ? `${order}__${date}__${age}__${title}.${extension}`
    : `${order}-${crypto.randomUUID().slice(0, 8)}.${extension}`
  const key = `${ARTBOOK_PREFIX}${filename}`

  await bucket.put(key, await file.arrayBuffer(), {
    httpMetadata: {
      contentType: file.type,
      cacheControl: 'public, max-age=31536000, immutable',
    },
    customMetadata: {
      uploadedAt: new Date().toISOString(),
      originalName: safeFilenamePart(file.name, 80),
      ...(title ? { title, date, age } : {}),
    },
  })

  return c.json({
    ok: true,
    no: order,
    key,
    url: `/artbook/media/${encodeURIComponent(filename)}`,
  })
})

app.get('/artbook/media/*', async (c) => {
  const bucket = c.env.ARTBOOK_BUCKET
  if (!bucket) return c.notFound()

  const encodedPath = new URL(c.req.url).pathname.slice('/artbook/media/'.length)
  let relativeKey: string

  try {
    relativeKey = encodedPath.split('/').map(decodeURIComponent).join('/')
  } catch {
    return c.text('Invalid media path', 400)
  }

  if (!relativeKey || relativeKey.split('/').includes('..')) return c.notFound()

  const object = await bucket.get(`${ARTBOOK_PREFIX}${relativeKey}`)
  if (!object?.body) return c.notFound()

  const headers = new Headers()
  if (object.httpMetadata?.contentType) headers.set('content-type', object.httpMetadata.contentType)
  if (object.httpMetadata?.cacheControl) headers.set('cache-control', object.httpMetadata.cacheControl)
  headers.set('etag', object.httpEtag)
  if (!headers.has('content-type')) {
    const extension = relativeKey.split('.').pop()?.toLowerCase()
    const contentTypes: Record<string, string> = {
      avif: 'image/avif',
      gif: 'image/gif',
      jpeg: 'image/jpeg',
      jpg: 'image/jpeg',
      png: 'image/png',
      webp: 'image/webp',
    }
    headers.set('content-type', contentTypes[extension ?? ''] ?? 'application/octet-stream')
  }
  if (!headers.has('cache-control')) headers.set('cache-control', 'public, max-age=3600, stale-while-revalidate=86400')
  if (c.req.header('if-none-match') === object.httpEtag) return new Response(null, { status: 304, headers })

  return new Response(object.body, { headers })
})

export default app
