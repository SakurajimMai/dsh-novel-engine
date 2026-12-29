# Novel-Engine DSH 原生插件 (v2.4.4)

`dsh-novel-engine` 是 Novel-Engine 的 DeepSeek Harness（DSH）原生纯 Node.js Cordis 插件组合包（`dsh.bundle`）。

v2.4.4 采用**完全纯 Node.js 进程内架构**，完整落地 `AGENTS.md` F01–F42 创作、审稿、治理与扩展能力，并提供 21 个 DSH `/` 斜杠命令（`/novel-discuss` 剧情讨论、`/novel-outline` 小说大纲等）：
- **零 Python 桥接、零外部依赖、零独立 Web 审批服务（不再需要 `:8765`）**。
- 浏览器侧栏工作台（`POST /api/novel-engine`，以人类作者身份执行含作者确认门禁的治理操作）与 **9 个原生 Agent 工具**（以只读/候选受限代理身份执行，越权自动返回 `CONFIRMATION_REQUIRED`）共用同一个进程内纯 Node.js 存储与领域服务。
- 既支持作者高效直写与自动版本历史快照，也支持候选稿多分支试写（正文 + 记忆四列红绿 Diff、部分采纳 `selectedIds`、重写溯源、基线变基）、手写区间保护、删除前影响范围预览（`previewDigest`）、全书快照预览回滚与独立书库备份恢复。

## DSH 原生小说工作台

安装并启用后，可通过以下侧边栏入口打开工作台：
- 左侧全局导航（`sidebar.panellist` → `main`）或会话右侧栏引导页（`sidebarRightTabs` → `sidebar.right.pane.tab`）。

面板为纯 React 组件（无 `<iframe>`、复用 DSH 原生 `--dsw-*` 主题 Token 与 `@container` 响应式布局），左侧可折叠导航栏内置 **16 大分组创作与治理视图**（含 **构思与大纲讨论**、**故事画布**、**插画工坊**、**热门题材雷达**、**逻辑关系图谱**、**状态变量** 与独立 **Skill 管理** 入口，另含书架首页与独立书库备份抽屉）：
0. **构思与大纲讨论（`discussion`）**：从一句想法/画面/台词开始与 AI 多轮对话，不先急着起名；支持故事构思、人物与核心冲突打磨、大纲讨论，并可一键生成结构化**故事构思方案**或**大纲修改建议**（含当前卷章/人物/记录 ID 上下文），审阅确认后新建作品或应用到当前作品。支持历史讨论线程、方案基线校验（过期提案拒绝应用）与模型用量记录。
0b. **故事画布（`canvas`，F32）**：参考催更姬规划画布的多页思路，提供可拖拽卡片、有向连线、便签/批注、区域框/折叠、多选与 Shift 框选、缩放平移、自动排布、正交连线、SVG/JSON 导出、快捷键、右键菜单、「只看相关」与按连线类型筛选、以及「从作品结构导入」；卡片可关联现有记录，画布摘要进入上下文包与 AI 讨论，随作品书包导入导出。
1. **写作与候选稿（`chapters`）**：按卷分组目录树、章序上移/下移、章节锁定、**手写段落区间保护（F24）**、软删除影响预览与回收站恢复、自动保存 + `Ctrl/Cmd+S`、富文本粘贴保留段落（F26）、历史版本四列 Diff 回滚、带预算与来源/省略标注的 **AI 写作上下文包（F09）**，以及完整的**候选稿与多分支试写抽屉（F05/F07/F08/F15）**（提交候选、多分支对比、部分采纳、拒绝、重写与 Rebase）。**F34 编辑器内 AI 写作辅助**：选中文本或章末一键续写/扩写/润色/审稿，使用 DSH 默认模型，结果只进入候选稿，作者批准后才写入正文；**F35 章节写作向导**：检查进度→了解项目→准备章纲→创作→润色→审稿→定稿，缺章纲时阻断并提示；**F36 整书查找替换**：先预览命中章节/片段与跳过项，再原子提交并保留每章旧稿。
2. **伏笔与大纲（`plot`）**：四列伏笔状态看板（Kanban：`已埋设 → 推进中 → 临近揭示 → 已揭示`）、卷章大纲与三段式**爽点与节奏看板（F20）**。
3. **时间线管理（`timeline`）**：按纪元分组的可视化时间轴，联动角色出生年份自动算龄，实时预警出生前矛盾、因果倒置与章节时序倒流。
4. **角色与访谈（`characters`）**：深度角色档案、交互式 SVG 角色关系图谱，以及**时间点与秘密隔离的角色访谈（F27）**（屏蔽未知秘密与未来事件、支持采纳为大纲/场景，并在支撑章节删改后标出证据失效）。
4a. **状态变量（`variables`，F33）**：按作品启用的剧情变量（等级、背包、关系值、任务旗标等），JSON Pointer 操作（set/add/remove）、预览摘要、幂等提交、基线冲突校验、章节位置读取（章首/章末，写前文不会读到后文数值）、变化轨迹、恢复生成新快照、章节改动后待核对标记；变量摘要按章节开始位置进入上下文包，随作品书包导出导入。
4b. **逻辑关系图谱（`logic`，F31）**：跨人物、世界观、卷章、章节、伏笔与时间线展示显式 `relation` 与自动结构连线（引用、来源章、伏笔目标/揭示章、时间线依赖、节奏锚点），支持新建因果/冲突/依赖/伏笔/同盟关系、缺失端点告警与过滤检索；逻辑关系摘要自动进入 AI 上下文包、系统提示与讨论上下文。
5. **世界观构建（`world`）**：规则体系、历史纪元、地理风貌、文化势力四维管理，并动态接入 **F12 声明式自定义类型插件**与动态 Schema 表单。
6. **记忆与文风（`memory`）**：`memory.md` 编辑与版本历史回滚、剧情记忆、创作立项与模型建议作者确认（F02）、作品/章节文风规则，以及 **F23 全局文风规则库与场景文风交互测试器**（冲突解释与修订四列 Diff）。
7. **八助手与 Skill（`agents`）与独立 Skill 管理（`skills`）**：**八助手分工与权限收窄配置（F28）**、**GitHub Skill 导入 / 自定义 Skill / 全局受管 Skill 库 / 白名单 `SKILL.md` 与内联装配（F29）**（未选择作品也可直接进入独立「Skill 管理」；助手卡片提供可勾选 Skill 列表）、**单章与多章导演任务（F10/F21）**（一次性票据、阶段确认、检查点步骤条、暂停/继续/重试/取消），以及**已测模型白名单与用量限额账本（F22）**。
8. **开书与工坊（`workshop`）**：**开书向导与自由/分步切换（F18）**、**旧稿边界预览/断点续导与人物设定分批提取（F19）**、**只读参考书导入/授权撤权清缓存/多书对比研究（F14）**、**短篇分段规划/连续导出与长篇衍生（F25）**，**声明式类型插件（F12）与隔离可执行插件管理（F17）**，以及**模板与样本库**：提示词模板（F38，版本化/回滚/启停，按任务/角色/题材匹配并自动追加到 AI 讨论、圆桌、续写/扩写/润色/审稿）、题材模板与故事模式库（F39，内置 5 套 + 自定义，作为建议写入立项需作者确认）、跨书角色/世界样本库（F40，从记录保存样本并复制到其他作品，生成新 ID 并记录来源）。
9. **一致性与版本（`review`）**：五维一致性检查（支持按章节或待审候选稿范围审稿，无依据 AI 发现自动标 `待核实`）、**全书快照预览与确认回滚 + 独立书库备份恢复（F11）**、带版本与字符预算的全书检索（F09），以及 TXT/Markdown 阅读稿与 JSON 书包交换（F13/F16）。

## AI 构思与大纲讨论（`discussion.*`）

在侧栏 **「构思与大纲讨论」** 或书架首页的 **「开始构思讨论」** 中，作者可以从一句想法开始与 AI 交流，而不是直接填写书名：
- **多智能体圆桌（F30）**：切换「多智能体圆桌」，选择 2–4 位已配置助手；成员按顺序结合各自职责、显示名、模型记录与授权 Skill 发言，后续成员可回应前序观点；圆桌失败不会写入半截记录，圆桌结论同样需作者确认后才能生成/应用方案。
- **故事构思**：AI 先理解作者带来的画面/困境/人物，提出方向与追问，不急着定书名；讨论成熟后生成 `chosenTitle`、`premise`、`coreConflict`、人物、世界观、卷章大纲与伏笔的结构化方案。
- **大纲讨论**：读取当前作品的立项、卷章/章纲、人物、世界观和伏笔记录作为上下文，产出带 `baseRevision` 的修改建议（新增/修改/删除记录）；若作品在方案生成后被改动，应用会被 `STALE_PROPOSAL` 拒绝，需重新生成。
- **作者确认**：方案只有作者确认后才会写入；未选择作品时应用构思方案会新建作品并写入立项、构思、人物、世界观、卷纲、章纲和伏笔记录；Agent 不能绕过作者确认。
- **模型接线**：使用 DSH 当前默认模型（`agentDefaultModel` + `ctx.llm`）进行讨论，不额外保存 API Key；调用失败时不会留下半截对话，错误会明确返回。

## 原生 Agent 工具、系统提示与内置 Skill

### 9 个原生工具（`ctx.tools`）

所有工具自动绑定当前对话的聚焦作品（也可显式传入 `bookId`）并按 `exec.callId` 执行幂等保护；所有作者专属审批/回滚/授权/插件安装操作均强制校验人类作者确认：

| 工具 | 操作 |
|---|---|
| `novel_books` | `list`、`create`、`update`、`focus`、`export`、`import`、`snapshots`、`backup_list` |
| `novel_chapters` | `list`、`get`、`save`（支持 `replace`/`append`/`range` Unicode 偏移、`protectedSpans` 护栏与 `expectedRevision` CAS）、`reorder`、`delete`、`restore`、`history`、`rollback` |
| `novel_outline` | `list`、`save`、`delete`、`beats`、`foreshadow_board`、`timeline_board` |
| `novel_world` | `list`、`save`、`delete`、`history`、`rollback`、`character_graph`、`logic_graph` |
| `novel_memory` | `list`、`save`、`delete`、`get_md`、`save_md` |
| `novel_review` | `search`、`review`、`render`、`context_pack`、`save_findings`、`resolve_finding`、`list_findings` |
| `novel_drafts` | `propose`、`list`、`get`、`compare`（批准/拒绝/重写/变基严格仅限作者在工作台执行） |
| `novel_workflow` | `staff_get`、`skills_list`、`task_start`、`task_list`、`task_checkpoint`、`task_submit`、`task_pause`、`task_resume`、`task_cancel`、`task_retry`、`task_fail`、`usage_query`、`impact_preview` |
| `novel_studio` | `style_test`、`reference_list`、`reference_compare`、`wizard_get`、`wizard_generate`、`legacy_preview`、`legacy_extract`、`short_plan`、`short_review`、`short_export`、`interview_ask`、`interview_list`、`type_plugins`、`plugins_list` |

### 系统提示词注入（`system-prompt/assemble`）

默认启用（可通过配置 `injectPrompt: false` 关闭）。在每次对话装配系统提示词时，自动注入当前会话聚焦作品的元信息、创作立项（未确认的模型推测标注为建议）、生效禁写词、文风规则及 `memory.md` 摘要；**绝不盲目塞入章节正文**，AI 按需通过 `novel_chapters` 获取原文。

### 5 套内置创作 Skill + 受管 Skill 库（`ctx.skills`）

随包注册以下 5 套本地 `SKILL.md`：
- `novel-writing`：直写、续写、局部改写与候选稿提交流程规范
- `novel-planning`：大纲拆分与节奏看板维护
- `novel-world`：世界观与人物关系维护
- `novel-memory`：剧情摘要、状态变化、伏笔、来源章标注与 `memory.md` 维护
- `novel-review`：连贯性审稿（无依据标待核实）、检索与导出核验

### GitHub Skill 导入与自定义 Skill 管理

在小说工作台 **「八助手与导演 → Skill 管理」** 中支持：
- **从 GitHub 导入**：支持 `https://github.com/<owner>/<repo>`、`/tree/<ref>/<dir>`、`/blob/<ref>/<file>` 与 `raw.githubusercontent.com` 直链。仅通过 HTTPS 下载 `SKILL.md` 文本并校验大小（≤512 KiB）、字符合法与凭据扫描（`SECRET` 拦截）；不执行仓库中的脚本。导入后保存到受管目录 `skills/<id>/SKILL.md`，可自动绑定到当前作品，并动态注册到 DSH 的 Skill 目录（`ctx.skills`），同时记录来源 URL、分支与提交 SHA，支持一键从 GitHub 更新。
- **自定义添加**：在界面直接填写名称、描述与提示词正文创建受管 `SKILL.md`，或继续使用白名单本地 `SKILL.md` 绝对路径；自定义 Skill 同样同步到 DSH Skill 目录。
- **全局 Skill 库**：导入/自定义的 Skill 可在全局库中查看、附加到任意作品，或从全局库删除。Agent 工具调用导入/创建/删除等管理动作时须作者确认（`CONFIRMATION_REQUIRED`）。

## 纯 Node.js 书库存储

书库采用可读的分区 JSON / Markdown 文件目录结构，配合进程内按书互斥锁与临时文件原子重命名写入（无外部数据库守护进程）：

- 默认路径：`~/.novel-engine/library`
- 可通过插件配置 `dataDir` 或环境变量 `NOVEL_DATA_DIR` 指定（必须为**绝对路径**）。
- 目录结构：
  - `library.json`（书架索引与分会话聚焦状态）、`discussions.json`（AI 构思/大纲讨论线程与方案）、`global_styles.json`、`models.json`、`type_plugins.json`、`exec_plugins.json`、`skills_library.json`、`skills/<id>/SKILL.md`、`references/`、`backups/`
  - `books/<bookId>/book.json`、`memory.md`、`drafts.json`、`snapshots.json`、`staff.json`、`skills.json`、`tasks.json`、`usage.json`、`wizard.json`、`short.json`、`interviews.json`、`ref_auth.json`、`legacy_jobs.json`、`canvas.json`、`variables.json`、`guide.json`、`illustrations.json` 与 `images/` 图片目录；全局 `prompt_templates.json`、`genre_templates.json`、`world_samples.json`、`image_profiles.json`（仅 provider 配置，不含 API Key）
  - `books/<bookId>/chapters/index.json` + `<chapterId>.json`
  - `books/<bookId>/records/index.json`、`ai_findings.json`
  - `books/<bookId>/history/{chapters,records,memory}/...`

## 打包

在 `/root/code/Novel-Engine` 目录执行（无需构建步骤，零 install hooks）：

```sh
mkdir -p dist && npm pack --pack-destination dist
```

生成 `dist/dsh-novel-engine-2.4.4.tgz`，仅包含纯 Node.js 运行时与前端工作台资源：
- `dsh/index.js`、`dsh/client.js`、`dsh/http.js`、`dsh/tools.js`
- `dsh/core/{domain,store,service,workflow,studio,plugins,skills,discussion,canvas,variables,assist,guide,libraries,images}.js`
- `skills/*/SKILL.md`（5 套）
- `cordis.patch.yml`、`locale/{zh,en}.json`、`docs/`、`icon.svg`、`DSH_PLUGIN.md`、`README.md`

## 安装到 DSH Profile

需要 Node `^24.22.3 || >=26.13.1` 与兼容的 `@deepseek-ai/dsh`（`engines.dsh: "^0.3.0-rc.2 || ^0.4.0-rc.1"`（支持 DSH 0.3.0-rc.2+ 与 0.4.0-rc.1+））：

```sh
# 从打包好的 tarball 安装
dsh plugin --profile web add ./dist/dsh-novel-engine-2.4.4.tgz

# 查看配置与插件 Schema
dsh --profile web --dump-config
dsh --profile web --dump-config-schema
```

卸载：

```sh
dsh plugin --profile web remove dsh-novel-engine
```

### 可选插件配置（`cordis.patch.yml`）

可在 `$DSH_HOME/profiles/<profile>/cordis.patch.yml` 中按 `id: novel-engine` 覆盖配置：

```yaml
- id: novel-engine
  name: dsh-novel-engine
  config:
    dataDir: /absolute/path/to/novel-library
    injectPrompt: true
```

- `dataDir`：可选，绝对路径；留空时读取 `NOVEL_DATA_DIR`，均未设置时默认 `~/.novel-engine/library`。
- `injectPrompt`：可选，布尔值（默认 `true`），控制是否向系统提示词注入当前聚焦作品摘要与写作约束。

## 运行测试

```sh
npm install
npm test
```

测试套件涵盖纯 Node.js 领域/存储/并发锁测试（`test/core-store.test.mjs`）、HTTP 路由与安全边界测试（`test/http.test.mjs`）、DSH 侧栏工作台前端契约与渲染测试（`test/client.test.mjs`）、隔离 DSH `0.3.0-rc.2` / `0.4.0-rc.1` 宿主零 Python 启动验收与 `engines.dsh` 版本兼容测试（`test/dsh-plugin.test.mjs`）、完整的 `AGENTS.md` F01–F42 专项验收测试（`test/agents-spec.test.mjs`），以及 AI 构思与大纲讨论/方案应用/过期基线校验测试（`test/discussion.test.mjs`，含多智能体圆桌与逻辑关系图谱）以及故事画布/导入/上下文/书包往返测试（`test/canvas.test.mjs`）、剧情变量状态追踪测试（`test/variables.test.mjs`）、编辑器 AI 辅助/章节写作向导/整书替换测试（`test/assist-replace.test.mjs`）提示词模板/题材模板/跨书样本库测试（`test/libraries.test.mjs`）斜杠命令测试（`test/commands.test.mjs`）插画/图像模型测试（`test/images.test.mjs`）热门题材雷达测试（`test/market.test.mjs`）以及 Unicode 替换、保护区间漂移、变量章首/章末与雷达范围回归测试，当前共 66 项测试。

## 插画工坊（F41）

入口：侧栏 **「插画工坊」**（`illustrations`）。支持：

- **插画类型**：人物立绘（读取人物的外貌/性格/身份/背景字段）、彩绘场景（选择章节并参考正文片段，或填写场景描述）、小说封面（读取书名/题材/简介与主要人物）、自由创作。
- **内置图像模型提供商**：
  - **OpenAI Images**：默认 `https://api.openai.com/v1`，模型 `gpt-image-1`，Key 环境变量 `OPENAI_API_KEY`。
  - **Gemini 大香蕉 / Nano Banana**：默认 `https://generativelanguage.googleapis.com/v1beta`，模型 `gemini-2.5-flash-image`，Key 环境变量 `GEMINI_API_KEY`，支持画幅比例。
  - **NovelAI（NAI Diffusion）**：默认 `https://image.novelai.net`，模型 `nai-diffusion-4-5-full`，Key 环境变量 `NOVELAI_API_KEY`；使用 `Authorization: Bearer`、负向词独立传入、V4/V4.5 自动附带 `v4_prompt`/`v4_negative_prompt`，兼容 ZIP 压缩包或直接图片二进制响应；尺寸需为 64 的倍数（默认 832x1216 / 1216x832 等）。
- **自定义 Provider**：点击「新增自定义模型」可创建任意新 Provider，自定义名称、类型（OpenAI 兼容中转 / Gemini / NovelAI）、Base URL、模型 ID 与 Key 环境变量名；也可覆盖内置 Provider、设为默认或恢复内置配置。OpenAI 兼容中转的 Base URL 应包含 `/v1`（自动追加 `/images/generations`）；NovelAI 支持完整 Base URL 或直接填写以 `/ai/generate-image` 结尾的地址。
- **画风与画幅**：彩绘厚涂、水彩、国风工笔、日系动漫、写实电影、水墨或不追加；人物构图（半身/胸像/全身）。
- **API Key 安全**：仅保存在 DSH 凭据库（通过 `credentials` 服务）或环境变量；Provider 配置只保存 `apiKeyEnv` 名称，不保存也不回显密钥；密钥保存/清除、Provider 保存/删除/切换默认与图片删除都需要作者确认。
- **生成任务**：后台任务 + 轮询（`image.generate` → `image.job`），不阻塞工作台；图片魔数校验（PNG/JPEG/WebP/GIF）、12 MiB 上限、HTTPS 限制（仅本机允许 HTTP）、超时与安全拦截错误脱敏；错误不会留下图片记录。
- **存储与隐私**：每本书图片保存在 `books/<bookId>/images/`，元数据记录 provider/model/风格/尺寸/目标人物或章节；列表按作品隔离，`image.get` 返回 dataUrl 供画廊显示与下载；不自动修改正文或设定。

## 已知边界

- 故事画布暂缺嵌套区域、共用连接点、PNG 位图导出、逐卡历史与区域/事件引用校验（已列入 `AGENTS.md` 画布待补充）。
- 插画：图像模型能力、尺寸支持与计费以所配置 provider 为准；NovelAI 的 steps/sampler/scale 等采样参数目前使用固定默认值；作品书包暂不携带插画二进制（完整书库备份包含）；生成图片需作者在画廊确认与下载。
- 热门题材雷达：只读取各来源配置的单个公开页面（每榜最多 30 条，非平台全榜/全分页）；平台页面结构变化时对应榜单会失败并提示；扫榜依赖外网可达性；AI 市场信号仅依据所选公开元数据归纳，需作者核对。
- 未实现逐 token 流式预览；未对接供应商计费；可执行插件非 OS 级强沙箱；语义审稿与 AI 生成内容需作者复核。


## 稳定性修复（2.4.4）

- 整书替换改用 Unicode 码点匹配，修复 emoji/组合字符/大小写转换导致的错位；保护区命中不再计入替换数；替换后保护区间随文本长度变化同步平移；写入失败时补偿恢复章节、索引与作品状态。
- 章节保存、草稿批准等编辑会同步平移手写保护区间；章节重排递增受影响章节修订号。
- 剧情变量支持初始位置（显式 `chapterId: null`）、章首/章末按提交时间正确排序与读取；重排章节会标记受影响快照待核对；幂等重试在锚点章节被删除后仍可返回原快照。
- 热门题材雷达的频次/趋势统计只使用本次选中的作品；只有成功榜单组合一致时才比较升温/稳定/降温；并发扫榜在全局锁内合并写入；限制分析最多 80 部作品、收藏/开书建议最多 5 条信号。
- 编辑器执行 AI 辅助、写作向导、审阅、整书替换前会先保存当前草稿；保存冲突/失败/保存中会阻止操作；切换章节时清理异步结果，避免旧章节响应污染当前界面。
- 插画任务轮询修复为持续轮询直到完成/失败；切换作品后忽略旧请求；新建自定义 Provider 默认使用独立环境变量 `NOVEL_IMAGE_CUSTOM_KEY`，切换 Provider 时清空密码输入。
- 修复讨论模块重复函数定义；讨论线程绑定所属作品，跨作品传入 `bookId` 会被拒绝。


## 稳定性与界面修复（2.4.4）

- 切书前保存当前章节；保存失败、保存冲突时停止切书/切章；保存中继续输入会保留新稿并推进基线，避免自动保存覆盖后写内容。
- AI 辅助、写作向导、审稿和替换前复核服务端章节版本；切章时清理旧章节异步结果。
- 插画任务使用持久化日志，插件重载后将无存活任务标为中断；支持超时退出，避免界面永久等待。
- 插画默认提供商回退到已有凭据的配置；修复画廊刷新重复下载、删除缓存不同步与凭据表单切换问题。
- 修复自定义提供商新建、选择、向导响应与雷达报告旧选择提示。
- 界面沿用 DSH 主题 Token，改善卡片层次、正文编辑器可读性、按钮反馈、窄屏排版、键盘焦点与减少动态效果偏好。

## 2.4.4：DSH 0.4.0-rc.1 兼容修复

- `engines.dsh` 调整为 `^0.3.0-rc.2 || ^0.4.0-rc.1`，在 DSH 的 `includePrerelease: true` 语义下覆盖 `0.3.x` 与 `0.4.x`（含预发布），不包含 `0.2.x` 与 `0.5.0+`。
- 更新 `peerDependencies` 对 `@deepseek-ai/cordis`（`~4.2.0 || ~4.3.0`）、`@deepseek-ai/dsh-error`、`@deepseek-ai/dsh-tools`、`@deepseek-ai/schemastery`（`~3.20.0 || ~3.21.0`）的兼容范围。
- 修正 `repository`、`homepage`、`bugs` 指向公开仓库 `SakurajimMai/dsh-novel-engine`，并更新 README 安装说明。

## 2.4.4：`engines.dsh` 放宽为 `>=0.3.0-rc.2`

- 按使用需求将 `engines.dsh` 设置为 `>=0.3.0-rc.2`，只要 DSH 版本大于等于 `0.3.0-rc.2`（含 `0.4.x` 及后续预发布/正式版本）即可安装。
