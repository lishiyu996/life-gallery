# life-gallery（摄影师个人展陈网站开源模板）

## 项目目标

面向中文摄影师的暗调电影感个人作品展陈网站开源模板，提供「照片落叠 → 3D 螺旋开场 → 无限画布浏览 → 系列叙事页」完整看片链路与本地自动化切图管线。

## 工作约束

- 目录约定：`02-摄影存档/` 存放摄影系列与选图清单，`03-工具脚本/` 存放图片处理与构建守卫脚本，前端工程代码统一位于 `web/`（Vite + React 18 + TypeScript + Tailwind CSS）。
- 资产隔离：
  - 官方开箱示例素材位于 `02-摄影存档/_demo/`（纳入 Git 版本控制，供克隆后直接预览）。
  - 摄影师正式系列位于 `02-摄影存档/<系列目录>/`，其中 `原图/` 高清母片由 `.gitignore` 忽略不入库；网页端仅消费脚本生成的压缩展示图（`web/public/gallery/`）与索引（`web/src/data/gallery.json`）。
- 站点定制：站点标题、品牌署名、入口按钮文案、可选强调色与背景音乐统一在 `web/src/site.config.ts` 中配置，不在业务组件内硬编码个人信息。

## 摄影站初始化入口

用户说「开始初始化摄影站」或要求用自己的作品初始化模板时，读取并执行项目内的 [.agents/skills/init-gallery/SKILL.md](.agents/skills/init-gallery/SKILL.md)。首次启动先展示当前工程的绝对路径，只问用户希望把网站工程放在哪个文件夹。确定工作目录后，按「署名与基础设定 → 导入照片与策展 → 背景音乐 → 本地预览与部署」逐轮引导。「继续初始化摄影站」时先核对已有配置、系列和对话进度，从尚未确认的步骤继续。
- 子 Agent 与指定模型调用（仅限维护者本地）：若本机可用 `orca` CLI，在本项目开子 Agent 或按用户要求调用其他模型时，统一通过 `orca` CLI（遵循 `orca-cli` 与 `orchestration` 技能，使用 `orca agent launch` 或 `orca worktree create --agent <id> --model <id> [--effort <level>]`）拉起并执行指定模型调用。
- 开源推进进度同步（仅限维护者本地）：若项目根目录存在 `开源进度清单.html`（已被 `.gitignore` 忽略，下游克隆用户无此文件），任何窗口的 Agent 接手任务前先读取该文件内 `<script id="roadmap-data" type="application/json">` 的 JSON 数据对齐当前阶段与待办；每推进或完成其中对应的流程节点后，同步将该节点在 `开源进度清单.html` 中的 `"done"` 更新为 `true`（只改 `#roadmap-data` 数据块，不破坏页面交互脚本）。

## 必要命令

以下均在 `web/` 目录下使用 `pnpm` 执行（或在根目录加 `pnpm --dir web`）：

- 安装依赖：`pnpm install`
- 生成官方 Demo 展示图与索引：`pnpm gallery:demo`（读取 `02-摄影存档/_demo/`）
- 生成正式作品展示图与索引：`pnpm gallery:build`（读取 `02-摄影存档/` 下非草稿正式系列与可选的 `02-摄影存档/首页螺旋.txt`）
- 本地开发预览：`pnpm dev`
- 类型检查：`pnpm typecheck`
- Demo 预览生产构建：`pnpm build:preview`
- 正式站点生产构建：`pnpm build`（内置守卫：若当前索引仍为 `demo` 模式将拒绝构建，防止误将模板示例图发布上线）

## 验收要求

- `pnpm gallery:demo`、`pnpm typecheck`、`pnpm build:preview` 全部零报错通过。
- `demo` 索引状态下执行 `pnpm build` 能被 `check-prod-guard.mjs` 正常拦截。
- 源码与 Git 追踪文件中不包含私人未授权原片、私人部署域名或受版权保护的商业音乐。
