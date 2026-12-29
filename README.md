# dsh-novel-engine

面向 DeepSeek Harness（DSH）的原生小说创作工作台插件。纯 Node.js 进程内运行，无 Python 桥接、无外部独立服务；提供 16 个侧栏创作视图、21 个 `/` 斜杠命令、9 个原生 Agent 工具、内置与受管 Skill，以及多智能体圆桌讨论。

- 仓库：<https://github.com/SakurajimMai/dsh-novel-engine>
- 当前版本：**2.4.3**
- 支持的 DSH 版本：**`0.3.0-rc.2` 及以上 `0.3.x`**，以及 **`0.4.0-rc.1` 及以上 `0.4.x` 预发布版**（`engines.dsh`: `^0.3.0-rc.2 || ^0.4.0-rc.1`）
- Node.js：`^24.22.3 || >=26.13.1`

## 安装

### 方式一：直接从 GitHub 安装（推荐）

```bash
dsh plugin --profile web add github:SakurajimMai/dsh-novel-engine
```

也可安装指定分支或标签，例如：

```bash
dsh plugin --profile web add github:SakurajimMai/dsh-novel-engine#v2.4.3
```

安装完成后，在 DSH 的 Web 界面**重启一次 `dsh web`**（或重启 DSH 服务）并刷新浏览器页面，使 Host 与客户端插件完整加载。

### 方式二：本地打包安装

```bash
npm pack
dsh plugin --profile web add ./dist/dsh-novel-engine-*.tgz
```

## 主要功能

- **创作与审批**：作品书架、章节编辑、候选稿与多分支试写、手写段落保护与锁定、快照与备份恢复、TXT/Markdown 导出。
- **构思与讨论**：AI 构思/大纲讨论、多智能体圆桌（2–4 位助手）、结构化方案生成与作者确认应用。
- **世界观与结构**：人物档案与关系图、四维世界观、伏笔看板、节奏看板、时间线、逻辑关系图谱、故事画布（多页、区域折叠、多选、右键菜单、只看相关）。
- **写作增强**：剧情变量状态追踪（按章节位置读取）、编辑器内 AI 续写/扩写/润色/审稿（只生成候选稿）、7 步章节写作向导、整书查找替换（预览+原子提交）。
- **插画工坊**：人物立绘、彩绘场景、小说封面与自由创作；支持 OpenAI Images、Gemini 大香蕉（Nano Banana）、NovelAI 以及自定义 Provider。API Key 只存入 DSH 凭据库或环境变量。
- **热门题材雷达**：读取番茄小说、起点中文网、晋江文学城公开榜单页（每榜最多识别 30 条公开元数据），按所选作品生成 AI 市场信号、题材趋势与开书建议。
- **模板与样本**：版本化提示词模板库、内置/自定义题材模板库、跨书角色与世界样本库。
- **斜杠命令**：在对话输入框输入 `/` 调出 `novel-*` 系列命令（如 `/novel`、`/novel-discuss`、`/novel-outline`、`/novel-market`、`/novel-illustrate`）。

## 作者确认与数据安全

- AI 生成正文只进入候选稿；正式正文、设定与记忆写入必须经过作者批准。
- 正式稿、变量快照、整书替换、方案应用等写操作均校验基线与预览摘要，防止覆盖并发编辑或手写保护段落。
- 斜杠命令只做只读查询、讨论与候选方案生成；少数作者显式命令（收藏、开书建议、生成插画）也只写入建议记录或画廊，不会自动改写正文。
- 插画与外部模型 API Key 不会写入配置、响应、日志或导出书包。

## 开发与测试

```bash
npm test
```

默认使用本地 DSH 安装执行隔离宿主集成测试；也可以指定目标 DSH 安装目录以验证特定宿主版本：

```bash
DSH_INSTALL_DIR=/path/to/node_modules/@deepseek-ai/dsh npm test
```

## 许可与说明

仓库内保留早期 Python 核心与 `web/` 静态页面用于历史参考；DSH 插件运行时（`dsh/`）为纯 Node.js 实现，不调用 Python。热门题材雷达依赖公开网页结构，平台页面变更或网络受限时对应来源会返回读取失败并保留其他成功来源；AI 生成与市场信号仍需作者复核。
