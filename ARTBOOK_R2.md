# R2 画册数据

KidsPic 使用 Cloudflare Workers 的 `ARTBOOK_BUCKET` R2 绑定。公共配置不指定 `bucket_name`，Wrangler 会沿用目标 Worker 上已有的同名 R2 绑定。每个部署者可以独立选择自己的桶。

## 对象目录

所有画册文件放在 `artbook/` 前缀下：

```text
artbook/
├── cover.jpg
├── 001__2020.03__2岁__春天的第一颗种子.jpg
├── 002__2021.04__3岁__会走路的小风.jpg
└── manifest.json
```

- `cover.*` 会作为封面，不进入作品页。管理后台可以上传或替换封面图；普通上传的作品默认接在列表末尾。
- 支持 JPG、JPEG、PNG、WebP、AVIF 和 GIF。
- 推荐文件名格式：`序号__日期__年龄__标题.扩展名`；上传后台会自动生成序号与文件名。
- 顺序、标题、月份、年龄和画册文案保存在 `manifest.json`，包括画册眉题、主标题、副标题、时间范围、顶部小字和署名。

## 手动创建 bucket

首次手动部署时，Wrangler 可以自动配置 R2。如果需要预先指定一个桶，可创建它，在自己的部署配置中给 `ARTBOOK_BUCKET` 添加同名的 `bucket_name` 后部署：

```bash
pnpm exec wrangler r2 bucket create <桶名>
pnpm run deploy
```

首次使用一键部署时不需要手工创建 bucket。
