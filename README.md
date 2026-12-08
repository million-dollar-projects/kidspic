# KidsPic 儿童画册

独立的儿童作品画册，包含公开展示、移动端翻页、密码保护的上传管理、图片压缩、批量上传、排序、说明编辑和删除。使用 Cloudflare Workers + Hono，作品图片保存在每位部署者自己的 R2 bucket。

## 浏览画册

- `/` 是翻页画册。
- `/flow` 是可向四周拖动的无限画布，点击照片可查看大图。画册作品会循环出现，图片随浏览位置加载。两种视图共用后台的作品、顺序和文字设置。

新增展示形式时，可以在 `src/views/` 中建立独立目录，在 `public/static/views/` 中放对应样式和脚本，并在 `src/views/index.tsx` 登记路由。视图接收同一份 `ArtbookData`，切换入口由路由登记表生成。

## 一键部署

> 按钮会将公开 GitHub 仓库克隆到部署者自己的 GitHub 账号，并部署到其 Cloudflare 账号。

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/million-dollar-projects/kidspic)

在一键部署页面：

1. 登录或创建 GitHub 与 Cloudflare 账号，并授权 Cloudflare 读取 GitHub。
2. 选择自己的仓库名和 Worker 名。在 **Select R2 bucket** 下拉框中选择已有存储桶，或用 **+ Create new** 让 Cloudflare 创建存储桶。
3. 填写封面小字、眉题、主标题、副标题、年份和署名。`UPLOAD_PASSWORD` 可选，留空即可在网页设置。
4. 完成部署后打开 Cloudflare 提供的 `workers.dev` 地址并访问 `/admin`。如果后台尚无密码，输入并确认密码后点击「设置密码」。请在分享站点前完成这一步。

首次部署时，Cloudflare 会把项目代码克隆到部署者自己的 GitHub 仓库，并在其账号中部署。每次向该仓库推送更新后会自动构建发布。Cloudflare 的 Deploy to Cloudflare 按钮适用于 Workers 应用；本项目因此使用 Workers，而不是 Pages。

**注意：** Deploy to Cloudflare 按钮要求源仓库公开；将本项目提交并推送到此仓库的 `main` 分支后，按钮即可使用。

如果一键部署提示 `same-name recreation is blocked until`，等报错中的 UTC 时间过后重新进入部署页面。若仍收到同一条错误，全新部署可以先在同一 Cloudflare 账号的 **R2 Object Storage** 中创建一个未使用名称的空桶，再回到部署页面，从 **Select R2 bucket** 下拉框选中这个桶后提交。若要继续使用已有画册，选择原来的画册桶，作品和设置都保存在其中。

### 自动部署时固定使用自己的 R2 桶

仓库只声明 `ARTBOOK_BUCKET` 绑定名。使用 `pnpm run deploy` 时，Wrangler 会沿用目标 Worker 已有的同名 R2 绑定。若当前绑定指向了别的桶，在 Cloudflare 的 **Bindings → Production** 中把 `ARTBOOK_BUCKET` 改到你要使用的桶，再部署此版本。

## 本地开发

```bash
pnpm install
cp .dev.vars.example .dev.vars
# 可选：编辑 .dev.vars 预设 UPLOAD_PASSWORD，也可首次打开 /admin 时设置
pnpm run dev
```

本地图片写入 Wrangler 本地 R2；线上 bucket 不会被本地开发覆盖。

## 手动部署

```bash
pnpm install
pnpm run deploy
```

首次部署按 Wrangler 提示登录 Cloudflare。新 Worker 可由 Wrangler 自动创建 R2 桶。如果首次手动部署时要指定现有桶，可以在自己的部署仓库给 `ARTBOOK_BUCKET` 添加 `bucket_name`。部署后可在 `/admin` 设置密码，也可用以下命令指定密码：

```bash
pnpm exec wrangler secret put UPLOAD_PASSWORD
```

## 上传和管理

- 展示页：`/`
- 管理后台：`/admin`
- 支持 JPG、PNG、WebP、AVIF 和 GIF；单张不超过 30 MB。
- 上传后台可批量选择、预览、旋转和压缩图片，查看进度并重试失败项。
- 支持拖动排序、编辑标题/月份/年龄、删除作品。
- 部署时可填写画册封面文字；后台可继续修改眉题、主标题、副标题、年份、顶部小字和署名，修改保存到 R2，无需重新部署；也可在后台上传或替换封面图。
- 图片和排序信息保存在绑定的 R2 bucket，不需要重新部署。

### iPhone 相册快捷上传

在「iPhone 快捷上传」里可以设置快捷指令名称。清空后保存会恢复默认名「画册快捷上传」。签名文件使用设置的名称。已安装的指令和通过 iCloud 分享链接导入的指令，可在 iPhone 的「快捷指令」App 中重命名。

使用「下载快捷指令」时，先在 Safari 确认下载，再从下载列表打开文件，在「快捷指令」App 中确认添加。

安装二维码从生成时起 5 分钟内有效，每张只能完成一次连接。生成新二维码不会提前作废其他尚未使用的二维码。

在电脑打开 `/admin`，展开「iPhone 快捷上传」，点「生成手机安装二维码」。用 iPhone 相机在 5 分钟内扫码并添加快捷指令。安装页会先校验凭据，首次分享到快捷指令时会自动连接，随后把画册网址和上传凭据保存到 iCloud Drive 的「快捷指令」文件夹。日常使用是在相册选一张图，点「分享 → 画册快捷上传」。安装凭据或上传凭据失效时，回到后台重新下载安装。上传凭据只允许上传图片，可在后台撤销。

如果希望使用 Apple 的 iCloud 安装页，在「快捷指令」App 中打开本项目提供的新版「画册快捷上传」，选择「共享 → 复制 iCloud 链接」，再把链接保存为 Worker 的 `IPHONE_SHORTCUT_ICLOUD_URL` Secret。扫码后就会显示「在 iCloud 添加」入口。未配置链接时，安装页提供 Apple 签名文件下载。升级旧的 iCloud 安装页时，请为新版快捷指令重新生成分享链接。

### 从网页首次设置后台密码

尚无后台密码时，打开 `/admin` 并输入两遍新密码。第一次保存成功后，设置页会关闭，后续访问进入登录页。画册存储桶应保持私有，网站由 Worker 公开展示图片。已有密码的画册可照常登录，也可以通过 Worker 的 `UPLOAD_PASSWORD` Secret 指定生效密码。

## 内容格式

图片存储在 bucket 的 `artbook/` 前缀下。作品顺序及画册标题、年份、说明和封面记录在 `artbook/manifest.json`。详细格式见 [ARTBOOK_R2.md](./ARTBOOK_R2.md)。

## 账号与费用

一键部署需要部署者自己的 GitHub（或 Cloudflare 支持的 GitLab）账号和 Cloudflare 账号。Git 账号用于克隆项目并持续自动部署；Cloudflare 账号用于运行 Worker 和存储图片。每位部署者拥有自己的 Worker 与 R2 数据，不会访问项目作者的 bucket。Cloudflare 服务可能按其当前计划和用量计费。
