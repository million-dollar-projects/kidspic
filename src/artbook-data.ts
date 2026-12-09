export const ARTBOOK_PREFIX = 'artbook/'

const imageExtension = /\.(avif|gif|jpe?g|png|webp)$/i
const tones = ['sky', 'sun', 'rain', 'lilac', 'night', 'green']

export type Artwork = {
  no: string
  date: string
  age: string
  title: string
  rotation: number
  src: string
  tone: string
  showCaption: boolean
}

export type ArtbookData = {
  kicker: string
  eyebrow: string
  title: string
  years: string
  description: string
  signature: string
  coverSrc: string
  artworks: Artwork[]
}

type R2HttpMetadata = {
  contentType?: string
  cacheControl?: string
}

export type R2ObjectInfo = {
  key: string
  httpEtag: string
  httpMetadata?: R2HttpMetadata
  customMetadata?: Record<string, string>
  body?: ReadableStream<Uint8Array>
  text?: () => Promise<string>
}

export type R2BucketBinding = {
  get: (key: string) => Promise<R2ObjectInfo | null>
  put: (key: string, value: ReadableStream<Uint8Array> | ArrayBuffer | string | Blob, options?: {
    httpMetadata?: R2HttpMetadata
    customMetadata?: Record<string, string>
    onlyIf?: Headers
  }) => Promise<R2ObjectInfo | null>
  delete: (key: string) => Promise<void>
  list: (options?: {
    prefix?: string
    cursor?: string
    include?: Array<'httpMetadata' | 'customMetadata'>
  }) => Promise<{
    objects: R2ObjectInfo[]
    truncated: boolean
    cursor?: string
  }>
}

export type ManifestArtwork = {
  file: string
  title?: string
  date?: string
  age?: string
}

export type ArtbookManifest = {
  kicker?: string
  eyebrow?: string
  title?: string
  years?: string
  description?: string
  signature?: string
  cover?: string
  artworks?: ManifestArtwork[]
}

export type CloudflareBindings = {
  ARTBOOK_BUCKET?: R2BucketBinding
  ASSETS?: { fetch: (request: Request) => Promise<Response> }
  UPLOAD_PASSWORD?: string
  ADMIN_SETUP_KEY?: string
  IPHONE_SHORTCUT_ICLOUD_URL?: string
  ARTBOOK_KICKER?: string
  ARTBOOK_EYEBROW?: string
  ARTBOOK_TITLE?: string
  ARTBOOK_DESCRIPTION?: string
  ARTBOOK_YEARS?: string
  ARTBOOK_SIGNATURE?: string
}

const fallbackArtbook: ArtbookData = {
  kicker: 'KIDSPIC · THE ARTBOOK',
  eyebrow: '我的第一本',
  title: '我的成长画册',
  years: '从第一幅画开始',
  description: '一个孩子眼里闪闪发光的世界',
  signature: '❀ 珍藏每一次成长',
  coverSrc: '/static/artbook/cover-pea-sprout.png',
  artworks: [],
}

const toObjectKey = (file: string) => file.startsWith(ARTBOOK_PREFIX) ? file : `${ARTBOOK_PREFIX}${file}`

const decodeObjectKey = (key: string) => {
  try {
    return decodeURIComponent(key)
  } catch {
    return key
  }
}

export const toMediaUrl = (key: string) => {
  const relativeKey = key.startsWith(ARTBOOK_PREFIX) ? key.slice(ARTBOOK_PREFIX.length) : key
  return `/artbook/media/${relativeKey.split('/').map(encodeURIComponent).join('/')}`
}

const titleFromFilename = (key: string) => {
  const decodedKey = decodeObjectKey(key)
  const filename = decodedKey.split('/').pop() ?? decodedKey
  const stem = filename.replace(/\.[^.]+$/, '')
  const withoutOrder = stem.replace(/^\d+[._ -]*/, '')
  return withoutOrder.replace(/[_-]+/g, ' ').trim() || '未命名画作'
}

const metadataFromFilename = (key: string) => {
  const decodedKey = decodeObjectKey(key)
  const filename = decodedKey.split('/').pop() ?? decodedKey
  const stem = filename.replace(/\.[^.]+$/, '')
  const parts = stem.split('__')

  if (parts.length >= 4 && /^\d+$/.test(parts[0])) {
    return {
      formatted: true,
      date: parts[1],
      age: parts[2],
      title: parts.slice(3).join(' '),
    }
  }

  return { formatted: false, date: '', age: '', title: titleFromFilename(key) }
}

export const readManifest = async (bucket: R2BucketBinding): Promise<ArtbookManifest> => {
  try {
    const object = await bucket.get(`${ARTBOOK_PREFIX}manifest.json`)
    if (!object?.text) return {}
    return JSON.parse(await object.text()) as ArtbookManifest
  } catch {
    return {}
  }
}

export const listImages = async (bucket: R2BucketBinding) => {
  const objects: R2ObjectInfo[] = []
  const rotations = new Map<string, number>()
  let cursor: string | undefined

  do {
    const page = await bucket.list({
      prefix: ARTBOOK_PREFIX,
      cursor,
      include: ['httpMetadata', 'customMetadata'],
    })
    for (const object of page.objects) {
      if (imageExtension.test(object.key)) objects.push(object)
      else if (object.key.endsWith('.rotation')) {
        rotations.set(object.key.slice(0, -'.rotation'.length), Number(object.customMetadata?.degrees) || 0)
      }
    }
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)

  return objects.map((object) => ({ ...object, rotation: rotations.get(object.key) ?? 0 })).sort((a, b) => a.key.localeCompare(b.key, 'zh-CN', { numeric: true }))
}

const isCoverImage = (object: R2ObjectInfo) => object.customMetadata?.role === 'cover'
  || /^cover(?:[._-]|$)/i.test(object.key.split('/').pop() ?? '')

export const getOrderedArtworkObjects = async (bucket: R2BucketBinding) => {
  const [manifest, images] = await Promise.all([readManifest(bucket), listImages(bucket)])
  const coverKey = manifest.cover ? toObjectKey(manifest.cover) : undefined
  const cover = images.find((object) => object.key === coverKey)
    || images.find((object) => object.customMetadata?.role === 'cover')
    || images.find((object) => /^cover(?:[._-]|$)/i.test(object.key.split('/').pop() ?? ''))
  const available = images.filter((object) => object.key !== cover?.key && !isCoverImage(object))
  const byKey = new Map(available.map((object) => [object.key, object]))
  const ordered: typeof images = []
  for (const item of manifest.artworks ?? []) {
    const object = byKey.get(toObjectKey(item.file))
    if (object) { ordered.push(object); byKey.delete(object.key) }
  }
  return { manifest, objects: [...ordered, ...byKey.values()] }
}

export const getNextArtworkNumber = async (bucket: R2BucketBinding) => {
  const images = await listImages(bucket)
  const highest = images.reduce((max, object) => {
    const filename = decodeObjectKey(object.key).split('/').pop() ?? ''
    const match = filename.match(/^(\d+)/)
    return match ? Math.max(max, Number(match[1])) : max
  }, 0)
  return highest + 1
}

type ArtbookTextDefaults = Pick<ArtbookData, 'kicker' | 'eyebrow' | 'title' | 'years' | 'description' | 'signature'>

export const loadArtbook = async (bucket?: R2BucketBinding, defaults: Partial<ArtbookTextDefaults> = {}): Promise<ArtbookData> => {
  const initialText: ArtbookTextDefaults = {
    kicker: defaults.kicker ?? fallbackArtbook.kicker,
    eyebrow: defaults.eyebrow ?? fallbackArtbook.eyebrow,
    title: defaults.title ?? fallbackArtbook.title,
    years: defaults.years ?? fallbackArtbook.years,
    description: defaults.description ?? fallbackArtbook.description,
    signature: defaults.signature ?? fallbackArtbook.signature,
  }
  const emptyArtbook = { ...fallbackArtbook, ...initialText }
  if (!bucket) return emptyArtbook

  let manifest: ArtbookManifest
  let images: Awaited<ReturnType<typeof listImages>>

  try {
    [manifest, images] = await Promise.all([readManifest(bucket), listImages(bucket)])
  } catch {
    return emptyArtbook
  }
  const imageMap = new Map(images.flatMap((object) => [
    [object.key, object] as const,
    [decodeObjectKey(object.key), object] as const,
  ]))
  const manifestCoverKey = manifest.cover ? toObjectKey(manifest.cover) : undefined
  const cover = (manifestCoverKey && imageMap.get(manifestCoverKey))
    || images.find((object) => object.customMetadata?.role === 'cover')
    || images.find((object) => /^cover(?:[._-]|$)/i.test(object.key.split('/').pop() ?? ''))

  const usedKeys = new Set<string>()
  const orderedImages = manifest.artworks?.length
    ? [...manifest.artworks
      .map((item) => ({ item, object: imageMap.get(toObjectKey(item.file)) }))
      .filter((entry): entry is { item: ManifestArtwork, object: (typeof images)[number] } => {
        if (!entry.object || entry.object.key === cover?.key || isCoverImage(entry.object) || usedKeys.has(entry.object.key)) return false
        usedKeys.add(entry.object.key)
        return true
      }), ...images.filter((object) => object.key !== cover?.key && !isCoverImage(object) && !usedKeys.has(object.key)).map((object) => ({ item: undefined, object }))]
    : images
      .filter((object) => object.key !== cover?.key && !isCoverImage(object))
      .map((object) => ({ item: undefined, object }))

  const artworks = orderedImages.map(({ item, object }, index) => {
    const filenameMetadata = metadataFromFilename(object.key)
    const metadata = object.customMetadata ?? {}
    const no = String(index + 1).padStart(2, '0')

    return {
      no,
      date: item?.date ?? metadata.date ?? (filenameMetadata.formatted ? filenameMetadata.date : ''),
      age: item?.age ?? metadata.age ?? (filenameMetadata.formatted ? filenameMetadata.age : ''),
      title: item?.title !== undefined ? (item.title || '未命名画作') : (metadata.title || (filenameMetadata.formatted ? filenameMetadata.title : `画作 ${no}`)),
      rotation: object.rotation,
      src: toMediaUrl(object.key),
      tone: tones[index % tones.length],
      showCaption: filenameMetadata.formatted || Boolean(item?.title || metadata.title),
    }
  })

  return {
    kicker: manifest.kicker ?? initialText.kicker,
    eyebrow: manifest.eyebrow ?? initialText.eyebrow,
    title: manifest.title ?? initialText.title,
    years: manifest.years ?? initialText.years,
    description: manifest.description ?? initialText.description,
    signature: manifest.signature ?? initialText.signature,
    coverSrc: cover ? toMediaUrl(cover.key) : fallbackArtbook.coverSrc,
    artworks,
  }
}
