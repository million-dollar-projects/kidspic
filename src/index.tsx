import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { csrf } from 'hono/csrf'
import { renderSVG } from 'uqr'
import { Layout } from './layout'
import { artbookViews } from './views'
import { ArtbookUpload } from './ArtbookUpload'
import { defaultIphoneShortcutName, IphoneShortcutSetup } from './IphoneShortcutSetup'
import { adminAuth, safeEqual } from './admin-auth'
import { ARTBOOK_PREFIX, CloudflareBindings, getNextArtworkNumber, getOrderedArtworkObjects, listImages, readManifest, toMediaUrl, type R2BucketBinding } from './artbook-data'

const app = new Hono<{ Bindings: CloudflareBindings }>()

app.use('*', Layout)

app.route('/admin', adminAuth)

app.route('/', artbookViews)

app.get('/artbook', (c) => c.redirect('/'))
app.get('/artbook/upload', (c) => c.redirect('/admin', 301))

const iphoneShortcutLink = (env: CloudflareBindings) => {
  const link = env.IPHONE_SHORTCUT_ICLOUD_URL?.trim()
  return link && /^https:\/\/www\.icloud\.com\/shortcuts\/[a-f0-9]{32}$/i.test(link) ? link : undefined
}

const iphoneShortcutNameKey = 'kidspic-private/iphone-shortcut-name.txt'
const shortcutNameLimit = 40
const invalidShortcutName = /[\x00-\x1f\x7f\\/:*?"<>|]/
const validShortcutName = (name: string) => name.length <= shortcutNameLimit && name.isWellFormed() && !invalidShortcutName.test(name)

const readIphoneShortcutName = async (bucket?: R2BucketBinding) => {
  try {
    const object = await bucket?.get(iphoneShortcutNameKey)
    const name = (await object?.text?.())?.trim()
    if (name && validShortcutName(name)) return name
  } catch {
    return defaultIphoneShortcutName
  }
  return defaultIphoneShortcutName
}

app.get('/admin', async (c) => c.render(<ArtbookUpload shortcutName={await readIphoneShortcutName(c.env.ARTBOOK_BUCKET)} />))

app.patch('/admin/api/quick-upload-name', csrf(), async (c) => {
  const bucket = c.env.ARTBOOK_BUCKET
  if (!bucket) return c.json({ error: '暂时无法连接画册存储。' }, 503)
  const body = await c.req.json().catch(() => null)
  const name = typeof body?.name === 'string' ? body.name.trim() : null
  if (name === null || !validShortcutName(name)) {
    return c.json({ error: '名称最多 40 个字符，且不能包含斜杠等文件名特殊字符。' }, 400)
  }

  if (name) await bucket.put(iphoneShortcutNameKey, name)
  else await bucket.delete(iphoneShortcutNameKey)
  return c.json({ name: name || defaultIphoneShortcutName })
})

app.get('/iphone-upload', async (c) => {
  c.header('Cache-Control', 'no-store')
  c.header('Referrer-Policy', 'no-referrer')
  return c.render(<IphoneShortcutSetup shortcutLink={iphoneShortcutLink(c.env)} shortcutName={await readIphoneShortcutName(c.env.ARTBOOK_BUCKET)} />)
})

app.get('/iphone-upload/download', async (c) => {
  const file = await c.env.ASSETS?.fetch(new Request(new URL('/static/kidspic-upload.shortcut', c.req.url)))
  if (!file?.ok || !file.body) return c.notFound()
  const name = await readIphoneShortcutName(c.env.ARTBOOK_BUCKET)
  const filename = encodeURIComponent(name + '.shortcut').replace(/['()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`)
  return new Response(file.body, { headers: {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/octet-stream',
    'Content-Disposition': `attachment; filename="KidsPic.shortcut"; filename*=UTF-8''${filename}`,
  } })
})

app.get('/admin/api/status', async (c) => {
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

app.get('/admin/api/settings', async (c) => {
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

app.patch('/admin/api/settings', async (c) => {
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

app.get('/admin/api/order', async (c) => {
  const bucket = c.env.ARTBOOK_BUCKET
  if (!bucket) return c.json({ error: 'R2 bucket binding is unavailable.' }, 503)
  const { manifest, objects } = await getOrderedArtworkObjects(bucket)
  const entries = new Map((manifest.artworks ?? []).map((item) => [item.file.startsWith(ARTBOOK_PREFIX) ? item.file : `${ARTBOOK_PREFIX}${item.file}`, item]))
  return c.json({ artworks: objects.map((object) => ({
    key: object.key,
    url: toMediaUrl(object.key),
    rotation: object.rotation,
    title: entries.get(object.key)?.title !== undefined
      ? (entries.get(object.key)?.title || '未命名画作')
      : (object.customMetadata?.source === 'shortcut' ? '未命名画作' : object.customMetadata?.title || object.key.split('/').pop()?.replace(/\.[^.]+$/, '').replace(/^\d+(?:__|[-_. ])?/, '') || '未命名画作'),
    date: entries.get(object.key)?.date || object.customMetadata?.date || '',
    age: entries.get(object.key)?.age || object.customMetadata?.age || '',
  })) })
})

app.post('/admin/api/order', async (c) => {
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

app.put('/admin/api/images/rotation', async (c) => {
  const bucket = c.env.ARTBOOK_BUCKET
  if (!bucket) return c.json({ error: '画册存储暂不可用。' }, 503)
  const body = await c.req.json().catch(() => null)
  if (typeof body?.key !== 'string' || ![0, 90, 180, 270].includes(body.rotation)) return c.json({ error: '旋转参数无效。' }, 400)
  const { objects } = await getOrderedArtworkObjects(bucket)
  if (!objects.some((object) => object.key === body.key)) return c.json({ error: '作品不存在。' }, 404)
  await bucket.put(body.key + '.rotation', '', { customMetadata: { degrees: String(body.rotation) } })
  return c.json({ ok: true })
})

app.patch('/admin/api/images', async (c) => {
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

app.delete('/admin/api/images', async (c) => {
  const bucket = c.env.ARTBOOK_BUCKET
  if (!bucket) return c.json({ error: 'R2 bucket binding is unavailable.' }, 503)
  let key: unknown
  try { key = (await c.req.json()).key } catch { return c.json({ error: '作品信息无效。' }, 400) }
  const { manifest, objects } = await getOrderedArtworkObjects(bucket)
  if (typeof key !== 'string' || !objects.some((object) => object.key === key)) return c.json({ error: '作品不存在，请刷新列表。' }, 404)
  await bucket.delete(key)
  await bucket.delete(key + '.rotation')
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

app.post('/admin/api/cover', async (c) => {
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

const maxArtworkBytes = 30 * 1024 * 1024

const uploadError = (c: Context, message: string, status: 400 | 401 | 409 | 410 | 413 | 415 | 503) => c.json({ error: message, message }, status)

const saveArtworkUpload = async (c: Context, bucket: R2BucketBinding, body: FormData | null, source: 'web' | 'shortcut') => {
  const file = body?.get('file')
  if (!(file instanceof File) || (source === 'shortcut' && body?.getAll('file').length !== 1)) {
    return uploadError(c, '请选择一张图片。', 400)
  }
  if (file.size === 0 || file.size > maxArtworkBytes) return uploadError(c, '图片必须大于 0 且不超过 30 MB。', 400)

  const extension = uploadContentTypes[file.type]
  if (!extension) return uploadError(c, '仅支持 JPG、PNG、WebP、AVIF 和 GIF。', 415)

  const metadata = source === 'web' ? body : null
  const title = safeFilenamePart(String(metadata?.get('title') ?? ''), 60)
  const age = safeFilenamePart(String(metadata?.get('age') ?? ''), 12)
  const dateInput = String(metadata?.get('date') ?? '')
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
      ...(source === 'shortcut' ? { source } : {}),
    },
  })

  return c.json({
    ok: true,
    ...(source === 'shortcut' ? { message: '已加入画册' } : {}),
    no: order,
    key,
    url: `/artbook/media/${encodeURIComponent(filename)}`,
  })
}

app.post('/admin/api/images', async (c) => {
  const bucket = c.env.ARTBOOK_BUCKET
  if (!bucket) return c.json({ error: 'R2 bucket binding is unavailable.' }, 503)
  return saveArtworkUpload(c, bucket, await c.req.formData().catch(() => null), 'web')
})

const quickUploadTokenKey = 'kidspic-private/quick-upload-token.sha256'
const toHex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
const digestToken = async (token: string) => toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))))
const unavailableUpload = '暂时无法连接画册存储，请稍后再试。'
const pairingLifetime = 5 * 60 * 1000
const pairingConflict = '安装二维码状态刚发生变化，请重试。'
const newUploadToken = () => toHex(crypto.getRandomValues(new Uint8Array(32)))
const isUploadToken = (token: unknown): token is string => typeof token === 'string' && /^[a-f0-9]{64}$/.test(token)

type QuickUploadPairing = { digest: string; expires: number; used?: true }
type QuickUploadRecord = { digest?: string; pairing?: QuickUploadPairing; pairings?: QuickUploadPairing[] }

const readQuickUpload = async (bucket: R2BucketBinding) => {
  const object = await bucket.get(quickUploadTokenKey)
  if (!object?.text) return null
  const text = await object.text()
  if (!text) return null
  const record: QuickUploadRecord = isUploadToken(text) ? { digest: text } : JSON.parse(text)
  return {
    etag: object.httpEtag,
    digest: record.digest,
    pairings: record.pairings ?? (record.pairing ? [record.pairing] : []),
  }
}

app.get('/admin/api/quick-upload-token', async (c) => {
  const bucket = c.env.ARTBOOK_BUCKET
  if (!bucket) return c.json({ error: unavailableUpload }, 503)
  return c.json({ active: Boolean((await readQuickUpload(bucket))?.digest) })
})

app.post('/admin/api/quick-upload-token', csrf(), async (c) => {
  const bucket = c.env.ARTBOOK_BUCKET
  if (!bucket) return c.json({ error: unavailableUpload }, 503)
  const token = newUploadToken()
  await bucket.put(quickUploadTokenKey, await digestToken(token))
  return c.json({ active: true, token })
})

app.delete('/admin/api/quick-upload-token', csrf(), async (c) => {
  const bucket = c.env.ARTBOOK_BUCKET
  if (!bucket) return c.json({ error: unavailableUpload }, 503)
  await bucket.delete(quickUploadTokenKey)
  return c.json({ active: false })
})

app.post('/admin/api/quick-upload-pairing', csrf(), async (c) => {
  const bucket = c.env.ARTBOOK_BUCKET
  if (!bucket) return uploadError(c, unavailableUpload, 503)
  try {
    const current = await readQuickUpload(bucket)
    const code = newUploadToken()
    const now = Date.now()
    const pairings = current?.pairings.filter(({ expires }) => expires + pairingLifetime > now) ?? []
    if (pairings.length >= 24) return uploadError(c, '已生成多个安装二维码，请使用其中一个，或稍后再试。', 409)
    const expires = now + pairingLifetime
    pairings.push({ digest: await digestToken(code), expires })
    const saved = await bucket.put(quickUploadTokenKey, JSON.stringify({
      digest: current?.digest,
      pairings,
    }), { onlyIf: current ? new Headers({ 'If-Match': current.etag }) : new Headers({ 'If-None-Match': '*' }) })
    if (!saved) return uploadError(c, pairingConflict, 409)
    const handoffUrl = new URL('/iphone-upload', c.req.url)
    handoffUrl.hash = code
    return c.json({ code, pairingUrl: new URL('/api/quick-upload/pair', c.req.url).href, handoffUrl: handoffUrl.href,
      expiresInMs: Math.max(0, expires - Date.now()),
      qrSvg: renderSVG(handoffUrl.href, { border: 4, ecc: 'M' }) })
  } catch {
    return uploadError(c, unavailableUpload, 503)
  }
})

const checkPairing = (current: Awaited<ReturnType<typeof readQuickUpload>>, digest: string) => {
  const pairing = current?.pairings.find((entry) => safeEqual(entry.digest, digest))
  if (!current || !pairing) return { status: 401, message: '这张安装二维码无效，请回画册后台生成新二维码。' } as const
  if (pairing.used) return { status: 409, message: '这张安装二维码已完成连接。如需重新安装，请回后台生成新二维码。' } as const
  if (pairing.expires <= Date.now()) return { status: 410, message: '这张安装二维码已过期，生成后 5 分钟内有效。请回后台生成新二维码。' } as const
  return { current, pairing } as const
}

const pairingBodyLimit = bodyLimit({
  maxSize: 2048,
  onError: (c) => uploadError(c, '连接请求无效。', 413),
})

app.post('/api/quick-upload/check-pairing', pairingBodyLimit, async (c) => {
  c.header('Cache-Control', 'no-store')
  const body = await c.req.json().catch(() => null)
  const bucket = c.env.ARTBOOK_BUCKET
  if (!bucket) return uploadError(c, unavailableUpload, 503)
  try {
    const digest = isUploadToken(body?.code) ? await digestToken(body.code) : ''
    const result = checkPairing(await readQuickUpload(bucket), digest)
    if ('status' in result) return uploadError(c, result.message, result.status)
    return c.json({ ok: true })
  } catch {
    return uploadError(c, unavailableUpload, 503)
  }
})

app.post('/api/quick-upload/pair', pairingBodyLimit, async (c) => {
  c.header('Cache-Control', 'no-store')
  const body = await c.req.json().catch(() => null)
  // Shortcuts may stop on HTTP errors before it can show a more specific message.
  const failure = (message: string, status: 401 | 409 | 410 | 503) => body?.client === 'ios'
    ? c.text(JSON.stringify({ message })) : uploadError(c, message, status)
  const bucket = c.env.ARTBOOK_BUCKET
  if (!bucket) return failure(unavailableUpload, 503)
  try {
    const digest = isUploadToken(body?.code) ? await digestToken(body.code) : ''
    const token = newUploadToken()
    const tokenDigest = await digestToken(token)
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const result = checkPairing(await readQuickUpload(bucket), digest)
      if ('status' in result) return failure(result.message, result.status)
      const { current, pairing } = result
      const saved = await bucket.put(quickUploadTokenKey, JSON.stringify({
        digest: tokenDigest,
        pairings: current.pairings.map((entry) => entry === pairing ? { ...entry, used: true } : entry),
      }), { onlyIf: new Headers({ 'If-Match': current.etag }) })
      if (saved) return c.text(JSON.stringify({ url: new URL('/api/quick-upload', c.req.url).href, token }))
    }
    return failure(pairingConflict, 409)
  } catch {
    return failure(unavailableUpload, 503)
  }
})

app.post('/api/quick-upload', async (c, next) => {
  c.header('Cache-Control', 'no-store')
  return next()
}, bodyLimit({
  maxSize: maxArtworkBytes + 64 * 1024,
  onError: (c) => uploadError(c, '一次只能上传一张不超过 30 MB 的图片。', 413),
}), async (c) => {
  const authorization = c.req.header('Authorization')
  const body = await c.req.formData().catch(() => null)
  const invalidToken = () => body?.get('client') === 'ios'
    ? c.json({ ok: false, reconnect: true, message: '上传凭据已失效，请回画册后台重新下载安装指令。' })
    : uploadError(c, '上传令牌无效或已撤销，请在画册后台重新生成安装配置。', 401)
  const token = authorization === undefined
    ? body?.get('token')
    : /^Bearer ([a-f0-9]{64})$/i.exec(authorization)?.[1]
  if (!isUploadToken(token)) return invalidToken()
  const bucket = c.env.ARTBOOK_BUCKET
  if (!bucket) return uploadError(c, unavailableUpload, 503)
  try {
    const digest = (await readQuickUpload(bucket))?.digest
    if (!digest || !safeEqual(digest, await digestToken(token))) {
      return invalidToken()
    }
    return await saveArtworkUpload(c, bucket, body, 'shortcut')
  } catch {
    return uploadError(c, unavailableUpload, 503)
  }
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
