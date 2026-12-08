import { cloudflare } from '@cloudflare/vite-plugin'
import { defineConfig } from 'vite'

export default defineConfig(({ command }) => {
  const bucketName = command === 'build' ? process.env.ARTBOOK_BUCKET_NAME?.trim() : undefined

  return {
    plugins: [cloudflare({
      config(config) {
        if (!bucketName) return

        const artbookBucket = config.r2_buckets?.find(({ binding }) => binding === 'ARTBOOK_BUCKET')
        if (!artbookBucket) throw new Error('ARTBOOK_BUCKET_NAME requires an ARTBOOK_BUCKET R2 binding.')

        artbookBucket.bucket_name = bucketName
      },
    })],
  }
})
