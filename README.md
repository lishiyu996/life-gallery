# life-gallery · 摄影师个人作品展陈网站模板

面向中文摄影师的暗调电影感个人作品集与摄影存档网站模板。纯静态构建，无需后端与数据库，本地放入原片即可一键生成多尺寸 WebP 展示图与作品索引，直接部署到 Cloudflare Pages、Vercel 或任意静态主机。

**在线体验：<https://life-gallery-delta.vercel.app>**

![life-gallery 动态预览](./docs/media/demo.gif)

## 核心体验

- **冲印落叠与 3D 螺旋开场**：首次进站照片按节奏落成一叠相纸，点击进入后伴随钢琴落键沿 3D 螺旋轨道发牌展开。
- **无限画布漫游**：瀑布流无裁切呈现原始画幅，带轻微穹顶透视、微透镜悬停响应与随鼠径向暗角聚焦。
- **策展系列叙事页**：保留每组作品完整画幅比例、错落排版节奏、一句话创作阐述与右侧快速缩略图导轨，返回画布时自动回到原浏览位置。
- **跨页不断流背景音乐**：首屏轻量前奏切片秒开起播，后台无感交接至等功率余弦交叉淡化的无缝长循环音轨，左下角声波按钮可随时开关。
- **本地自动化图片管线**：基于 `sharp` 自动修正旋转与 sRGB 色彩空间，一次生成 `640px`（螺旋缩略）、`1200px`（画布高清卡片）、`2200px`（系列精看大图）三级 WebP 与 EXIF 元数据；原图默认不进 Git 仓库。
- **可视化在线调参**：在螺旋页或画布页 URL 后追加 `?tune`（如 `http://localhost:5173/?tune` 或 `http://localhost:5173/?tune#/canvas`）即可呼出实时参数调节面板。

---

## 快速体验（运行官方 Demo）

环境要求：**Node.js 20+** 与 **pnpm**。

```bash
cd web
pnpm install
pnpm gallery:demo
pnpm dev
```

打开终端提示的本地地址（默认 `http://localhost:5173`）即可预览完整交互。

---

## 三步换成你自己的摄影作品

> **AI 一键引导初始化（推荐）**：如果你使用支持 `AGENTS.md` / Skill 的 AI 编程工具（如 Claude Code、Codex、Cursor、Antigravity 等），克隆仓库后直接对 Agent 发送「**开始初始化摄影站**」，Agent 会按「署名与基础设定 → 导入照片与策展 → 背景音乐 → 本地预览与部署」逐轮引导完成全部配置。

如果你使用 AI 编程助手，在助手里打开项目根目录，发送 **「开始初始化摄影站」**。助手会先问你想把网站工程放在哪个文件夹。你可以沿用当前目录，也可以指定新位置。确定位置后，助手会分次询问署名、原图目录和音乐，生成本地预览。看过画面后，你可以停在本地，也可以指定部署平台。中途退出后，发送 **「继续初始化摄影站」** 即可接着做。也可以直接按下面三步手动配置。

### 第一步：修改站点署名与音乐配置

编辑 `web/src/site.config.ts`：

```ts
export const siteConfig: SiteConfig = {
  title: "我的摄影存档",
  brand: {
    primary: "ZHANG SAN",   // 替换为你的名字或品牌主标
    secondary: "PHOTOGRAPHY", // 副标，不需要可设为空字符串 ""
  },
  entryLabel: "点击进入",
  audio: {
    enabled: true,          // 不需要背景音乐可设为 false
    url: "/audio/bgm.mp3",  // 替换音乐时放入 web/public/audio/，并将下方 introUrl 置空 ""、删掉 loop 字段即可自动无缝循环
    introUrl: "/audio/bgm-intro.mp3",
    entryStartOffset: 0.92,
    targetGain: 0.78,
  },
};
```

### 第二步：放入你的摄影系列

在 `02-摄影存档/` 下为每组作品建一个文件夹（可参考或复制 `02-摄影存档/2026-系列名示例/`）：

```text
02-摄影存档/
├── 2026-川西冬日/
│   ├── 系列说明.md
│   └── 原图/
│       ├── 01.jpg
│       ├── 02.jpg
│       └── 03.jpg
├── 2026-海边来信/
│   ├── 系列说明.md
│   └── 原图/
│       └── ...
└── 首页螺旋.txt          # 可选：自定义首页螺旋精选照片与居中层级
```

照片直接放进 `原图/`，不要再套子文件夹。不想分组的话，只建一个文件夹（比如 `作品集/`）把照片全放进去即可。支持 JPG、PNG、WebP、AVIF；iPhone 的 HEIC 照片请先转成 JPG（macOS 可用系统自带命令 `sips -s format jpeg 照片.heic --out 照片.jpg`）。

`系列说明.md` 示例：

```markdown
---
title: 川西冬日
slug: western-sichuan-winter   # 可选，不填默认取文件夹名
year: 2026
location: 甘孜
cover: "01.jpg"                # 可选，不填默认取第一张
draft: false                   # 设为 true 时构建会自动跳过该草稿系列
---

在雪线以上行走三天，记录风停下来的几分钟。
```

**可选：自定义首页螺旋选片（`02-摄影存档/首页螺旋.txt`）**  
如果不建该文件，首页螺旋会自动从各系列轮流抽 20 张，其中 7 张参与开场落叠。清单最多生效 20 张，超出时按 A → B → C 取前 20 张。若想精确指定螺旋上展示哪些代表作及内外圈权重，可新建 `02-摄影存档/首页螺旋.txt`（`[A]` 居最中心并从中随机选封面，`[B]` 次之，`[C]` 居外侧）：

```text
[A]
2026-川西冬日/原图/01.jpg
2026-海边来信/原图/02.jpg

[B]
2026-川西冬日/原图/03.jpg
```

> 安全提示：`02-摄影存档/**/原图/*` 已默认写入 `.gitignore`，你的几百 MB 相机原片只会留在本地硬盘参与切图，不会误传到 Git 仓库。

### 第三步：生成图集并构建上线

```bash
cd web
pnpm gallery:build   # 切图并生成正式作品索引
pnpm build           # 生产构建（若忘记执行上一条仍处于 Demo 索引，构建会自动拦截防误发）
```

构建完成后，将生成的 `web/dist/` 目录上传至任意静态托管平台即可（Hash 路由无需配置服务端伪静态）：

- **Cloudflare Pages / Vercel / Netlify**：构建目录填 `web`，构建命令填 `pnpm build`，输出目录填 `dist`（注意：由于原片不进 Git，若使用云端 CI 构建，需将本地生成的 `web/public/gallery/` 与 `web/src/data/gallery.json` 提交入库；或直接在本地 `pnpm build` 后用 CLI / 网页上传 `web/dist/`）。
- **国内静态托管（热铁盒 / 阿里云 OSS / 腾讯云 COS）**：本地执行 `pnpm gallery:build && pnpm build` 后，直接上传 `web/dist/` 内的全部文件即可。

---

## 许可证与素材版权说明

- **源代码**：采用 [MIT License](./LICENSE) 开源，可自由使用、修改与部署。
- **默认背景音乐**：`web/public/audio/bgm*.mp3` 来自 Freesound（`#868509`），采用 **CC0 1.0 公共领域贡献** 协议，无版权限制。
- **官方 Demo 示例摄影作品**：`02-摄影存档/_demo/` 下的示例摄影图片版权归原作者所有，**不适用 MIT 协议**，仅随本仓库用于模板功能演示与本地运行预览；部署你自己的公开网站前请替换为你本人的摄影作品，禁止将官方示例照片用于商业分发或冒用署名。

### 示例照片致谢

本次选片共 5 组、35 张。[逐张查看原作与作者](./02-摄影存档/_demo/照片来源.md) · [Pexels 许可证](https://www.pexels.com/zh-cn/license/)

| 系列 | 摄影师（按照片顺序） |
| --- | --- |
| 见光的人 | M_pxio、Talha Kuğu、Tuti Isnawati、Jonaorle、OMAR JAMIL、Görkem Cetinkaya、Zura Modebadze |
| 雾里行山 | Gabriel Tovar、eberhard grossgasteiger、Orhan Namlı、Lalu Fatoni、Chia Jung Chang、Jiferson Mondragon、David J. Boozer |
| 潮线边缘 | Bráulio jardim、Egor Kunovsky、Walter Coppola、HONG SON、Chris F、Pratik Jitendra Haldankar、Tim Mossholder |
| 沙脊之间 | Mohamed elamine M'siouri、Stephen Leonardi、Oceano Astral、The Lazy Artist Gallery、Alex Azabache、Marjan Taghipour、Maria Camila Castaño |
| 街上过客 | Nicolò Pais、Ikbal Alahmad、Ammy Singh、Robert Tarona Jr.、Daneswara Eka、Kuldeep Rajora、Erik Mclean |
