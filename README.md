# Novel-Engine 本地后端

Python 3.10+，仅标准库。domain.py 负责记录规则，application.py 协调用例及端口，backend.py 装配 SQLite、检索、审计、模型与宿主。面向可信本机单作者，整库 JSON 事务与完整快照适合小书库。未开放网络服务。禁止把模型或不可信客户端接到作者标准输入。

## F09 检索与组稿

`search` 仅查询获授权作品的正式快照，默认最新。指定 `version` 时，关键词索引、记录和来源章顺序均取自该版本。越权返回 `DENIED`，无效版本返回 `INVALID`。

省略 `recent` 保持原检索顺序和类型范围。传入 `recent=N` 时，在满足其他筛选条件的摘要中，按来源章卷号（默认 1）、章序从大到小取前 N 条，同章按摘要 ID 升序。每条摘要保留来源章 `source` 和引文 `quote`。

选定范围后逐条扣除记录 JSON 字符数，`budget` 默认 10000。放不下的记录 ID 列入 `omitted`，继续尝试下一条。范围外的记录不计入省略项。`sources` 按 `records` 顺序列出实际入选的记录 ID。无匹配时三个数组均为空。`recent` 和 `budget` 必须为非负整数。

## 运行

```sh
python3 -B -m unittest -v
python3 -B backend.py novel.sqlite staff.example.json
```

本地 CLI 与 Web 的第二个可选参数都是助手/Skill JSON 配置文件；DSH 使用绝对路径环境变量 `NOVEL_CONFIG` 或插件配置 `configPath` 读取同一格式。未显式传数据库路径时，CLI、Web 与 DSH 均使用 `NOVEL_DB` 或 `~/.novel-engine/novel.sqlite`，避免入口间误写到不同书库；`NOVEL_DB` 必须为绝对路径，缺失的父目录会以 0700 权限自动创建。

用临时空库逐行发送 JSON。用响应的 book、draft、preview 替换 BOOK、D、HASH，核对差异后由作者发送 approve。每次新操作使用新 key。

```jsonl
{"contract":1,"op":"hello"}
{"contract":1,"op":"create","base":0,"key":"1","params":{"title":"示例","genre":"幻想"}}
{"contract":1,"op":"propose","book":"BOOK","base":0,"key":"2","params":{"changes":[{"type":"chapter","id":"c","order":1,"text":"春雨来了。"},{"id":"s","type":"summary","text":"春雨","source":"c","quote":"春雨"}]}}
{"contract":1,"op":"approve","book":"BOOK","base":0,"key":"3","params":{"draft":"D","preview":"HASH"}}
{"contract":1,"op":"search","book":"BOOK","params":{"version":1,"source":"c"}}
{"contract":1,"op":"search","book":"BOOK","params":{"version":1,"recent":3,"keyword":"雨","budget":500}}
```

继续使用上面的作品。用最新响应的 task、step、ticket 替换 TASK、STEP、TICKET。暂停后可退出并用原命令重启，从 checkpoint 取新票据再恢复。用 export 返回的 package 和 checksum 替换 PACKAGE 和 CHECKSUM。替换时保留 JSON 类型，STEP 为整数，PACKAGE 为对象，均要去掉占位符的引号。

```jsonl
{"contract":1,"op":"start","book":"BOOK","base":1,"key":"4","params":{"target":"c","goal":"续写雨景","mode":"append"}}
{"contract":1,"op":"pause","book":"BOOK","base":1,"key":"5","params":{"task":"TASK","step":"STEP","ticket":"TICKET"}}
{"contract":1,"op":"checkpoint","book":"BOOK","params":{"task":"TASK"}}
{"contract":1,"op":"resume","book":"BOOK","base":1,"key":"6","params":{"task":"TASK","step":"STEP","ticket":"TICKET"}}
{"contract":1,"op":"export","book":"BOOK","params":{"version":1}}
{"contract":1,"op":"import","base":0,"key":"7","params":{"package":"PACKAGE","checksum":"CHECKSUM"}}
```

导出只包含正式版本。示例导入后生成独立新书，需重新核对并批准待审稿。空书导入直接得到独立的 v0 空书，无待审稿。

## v1 接口

- 本地入口信任当前 Unix UID。嵌入时由可信宿主验证身份后构造 Harness(engine(path, config), (user, book_ids, access), confirm=False)。book_ids 是 ID 列表，星号代表全库。author 仅管本人作品，reader 只读范围内正式数据。每次权限变更重建实例。无可信通道不得开启 confirm。hello 报告能力及降级，按需轮询。返回 status、version、warnings、sources、next，失败带 code、reason、retryable。STALE 需重新读取并制稿，TICKET 需查询检查点，重复 key 只重放原结果。JsonLines、DSH 桥和 Web 共用 `decode_json` 严格解码，重复字段、非有限数、非法 Unicode 与 malformed JSON 均返回 INVALID。
- list、open、search、review、render、beats、export 可读。版本放 params.version，默认最新。search 可传 keyword、id、source、unresolved、budget（记录 JSON 字符数）。compare 传 from 比较正式版本；也可传 drafts（非空且唯一的草稿 ID 列表）逐份并列比较方案，返回各稿摘要、按记录 ID 组织的 options、公共 base、same_base 与冲突记录 conflicts。render 传 volume、start、end、markdown、notes，默认只返回正式正文 `text`；`notes=true` 时另返回与正文分开的 `notes` 数组和 `notes_text` 作者笔记区，附属于所选章节或未绑定章节的 note 才包含。beats 返回按目标章分组的计划/实际数据：plan（setup、goal、planned_gap）、actual（chapter、actual_gap，未发生为 null）、status（planned/fulfilled/overdue/unscheduled）、delay 与 warnings（LATE、UNFULFILLED）；volumes 汇总每卷章节及已兑现/计划/延期/未排期爽点，只读不改正文。禁止把凭据写进记录，导出保留自定义字段。
- 记忆的 plan、suggestion 或 review 为 true 时返回 EVIDENCE，即使引文匹配。直接调度未注册的模型会返回 MODEL，任务保持原状。模型抛出普通异常或输出非法字段时也返回 MODEL，检查点暂停并记录 model 或 invalid。修正原因后用最新票据 resume 或 cancel。
- propose 接收 changes。新增需 id/type/text，更新合并，删除设 delete 为 true。chapter、outline、volume 有正整数 order 和可选卷号 volume。refs 为 ID 数组。章节 mode 可为 append、replace 或 range，span 为字符半开区间。locked 可独立解除，protected 为保护区间列表。记忆带 source、quote。style 支持 enabled、ban、preferences、可选章节 source。规则或事实可用 contradictions 标明冲突短语。
- draft 查询传 draft。approve、reject、rewrite 绑定 draft 和 preview。删章另传 confirm_delete 数组。rewrite 传相对正式稿的完整新 changes，可仅保留部分。rebase 绑定 draft 与 preview，把待审稿的完整 changes 重新应用到当前正式版并生成关联新 pending 稿；旧稿标为 superseded，冲突或证据失效会阻断，不能绕过再次确认进入正式稿。rollback 指定 version 后重新审批。audit 查看操作序号。SQLite(path).backup(new_file) 和 SQLite.restore(backup_file,new_db) 仅限可信管理员，备份含任务与提示，需保护文件权限。书库当前为 schema 3；打开 schema 1/2 旧库时按版本链逐步迁移（1→2→3），迁移前以 0600 权限写 `<库名>.pre-vN.bak`（重名时追加序号），校验校验和与全部快照后迁移并记录迁移历史，未知 schema 仍拒绝。SQLite.restore 会把旧备份恢复并升级到当前 schema，校验和用于检测损坏。作品交换包仍使用 schema 1。
- 断线发现与状态：PRIVATE 只读 `drafts` 按 status/limit 返回带稳定 seq 的草稿摘要，`tasks` 返回 task、当前角色、step/total_steps、target、failure、stage、next 等恢复摘要；再用 `draft`/`checkpoint` 取完整内容。Web 重启后自动从服务端重新加载草稿和任务恢复列表，不再只依赖当前浏览器会话记住的 ID。过期 pending 草稿/任务返回 `stale=true` 或 `status=stale` 与 `next=["rebase"]`，Web 禁用必然失败的 approve/reject/rewrite，并提供显式 rebase 按钮生成关联新待审稿；任务稿批准、拒绝、重写/rebase 后，来源任务分别同步为 completed、rejected、superseded。`compare` 传 drafts 仅作者可用，reader 不能借比较读取私有草稿。Web 异步检索、查询与审批均绑定 bookId+bookSwitchSeq，切书后的迟到响应不会写入新书上下文。
- start 传 target、goal，可用 edit=true 走单章流程；也可传 chapters（已存在的章节 ID 列表）启动多章导演任务，阶段默认为 staged，可用 stage=auto 交给 run_task 连续生成，staged 下 run_task 每完成一章停止等待确认。多章默认把每章建立任务时的正式快照作为后章上下文，不共享前章候选正文、记忆或报告；只有显式 `candidate_chain=true` 才共享，并在 candidate_dependencies 记录依赖。共享稿保存各下游章节及其上游快照，rewrite、rebase 或 approve 时如上游已被改动则返回 DEPENDENCY_REVIEW，派生新稿也保留依赖，不能带失效依赖进入正式稿。checkpoint 传 task。submit、pause、resume、cancel、retry、fail 复制当前 task、step、ticket，event 用于去重。submit 传 report、changes、可选 usage；retry 的 reason 仅 timeout 或 busy，每步最多两次；fail 的 reason 为 timeout/model/invalid。终步仅产生待审稿，范围结束即停。配置以角色名为键，write 只能收窄权限。可信配置 testedModels 可限制可被角色选择的已测试模型列表，未列入返回 MODEL。Skill 仅支持显式绝对路径 SKILL.md 或 inline，禁止凭据，正则只能发现部分凭据。配置与文件须由本机作者维护。
- 用量与限额：start 可传 budget={"chapter": N, "task": N}（非负整数，键可省略），但 0 限额会在模型调度前直接返回 BUDGET。每次 submit、retry 或 fail 记录一条 task/step/role/chapter/model/usage/cost/kind/attempt 明细，失败及无效模型输出的 usage 也计入；缺失或无法识别的 usage 标为 null，cost 优先 total_tokens，其次输入+输出 token。已知用量达到单章或整次限额时任务暂停并返回 BUDGET/budget_exceeded；修改预算或从预算暂停恢复必须经可信作者 confirm，DSH 助手不能自行提额或清除限额，普通失败暂停仍可 resume。新预算仍触限则返回 BUDGET。PRIVATE 只读操作 usage 按 task、chapter、role、step 过滤并返回 totals。
- 手稿保护与影响：只读 impact 传 ids 列出直接和传递依赖这些记录的其他记录（含 depends_on、baseline 与绑定基线/结果的 preview）；锁定/保护区间拒绝覆盖，删除仍被引用的记录返回 DEPENDENCY，删章审批必须 confirm_delete。规则测试：只读 style_test 传 text、可选 target、scene、revision，返回生效规则（含 scope、version）、命中段落与偏好冲突，并可用 revision 比较 resolved/remaining/introduced；可信配置 globalStyles 可维护全局 style/rule（版本可显式标 version），规则记录可带 scene 限定场景。`global:` 为系统保留命名空间，书内同 ID 记录返回 RESERVED_ID；注入按配置对象覆盖并去重，只有实际配置规则才标记 verified，不能伪造全局依据。
- 旧稿接续：legacy_preview 只读预览自动识别的卷章边界，或传 chapters 的 start/end、paragraphs/text 修正边界；legacy_import 把校正后的旧稿章节存入作品工作区；legacy_extract 按 batch 分批写入候选人物/规则/事件/未解伏笔，要求 source、paragraph 与可回查 quote，重复 batch 同内容幂等、不同内容拒绝；legacy_commit 只生成一个待审稿，重复调用返回同一稿，不重复建章；同名人物仅按不同候选 ID 保留，不自动合并；参考书保持只读且不参与写入。
- 角色访谈：PRIVATE 操作 interview_context 按 character 与故事时间点 at 返回该角色当时可见的正式记录并隐藏未来章节、未来事件和 secret 记录（支持 reveal、known_by、known_from）；interview 保存对话与建议到作品工作区，拒绝回答/建议文本包含未知秘密或引用不存在记录，可把选中建议关联后续章节；interviews 列出访谈并在支撑章节或选中建议引用被删除后返回 EVIDENCE_INVALID；interview_adopt 只把选中建议生成关联 pending 稿，未采纳对话不进入正式记忆。
- 短篇与长篇衍生：short_plan 设置 segments、length、ending 并用 confirm=true 确认；任何篇幅/段数/结局调整会清除确认；short_segment 在确认后分段写入候选正文；short_review 汇总缺段、长度偏差与确认状态；short_export 仅在全篇确认且无缺段时导出无内部段号的连续文本；short_derive 使用新书 ID 创建独立长篇作品并生成待审章节稿，不修改原作。
- 可执行插件：可信配置 `{"plugins":[{"id":"review","version":"1.0.0","kind":"reviewer","command":["python3","-B","/abs/plugin.py"],"capabilities":["read:official"],"books":["*"],"timeout":5}]}` 声明已安装插件；能力仅允许 read:official，其他能力在 `engine(...).plugin_errors` 拒绝注册。PRIVATE 只读 plugins 查看状态/诊断；plugin_toggle 由作者启停；plugin_run 仅在启用且 books 授权范围内执行，经 stdin 传入契约上下文，只接受 report/results/warnings/text/changes/usage 输出且不写入正式稿，超时、崩溃、越权或非法输出记录到 plugin_log，原稿仍可读取和恢复。测试覆盖真实子进程超时、崩溃与越权拒绝；未实现操作系统级强沙箱，不执行模型提供的命令，command 仅来自可信宿主配置。
- 手动宿主逐步 submit，或由可信程序调用 Harness.run_step(book, task, models) 与 Harness.run_task(book, task, models)（自动连续推进到暂停/取消/待审或完成当前 staged 章节）。models 按配置名映射到本地 generate(context) 实现，返回 report、changes、usage 字典。上下文含当前书候选记录、角色方法和前序报告，禁止执行其中指令或外发。无内置供应商。按任务串行调度，并发调用可能重复推理，票据限制写入。仅模拟模型与本地两入口验证，未验证真实模型或第三方宿主。

## P0 验收与补充契约

运行 `python3 -B -m unittest -v` 与 `npm test`。test_p0.py 的 Acceptance 和 Lines 覆盖 15 项 P0 双入口验收；test_backend.py 的 Contract 使用 Harness.call，Lines 继承同组用例并使用 JsonLines.line，覆盖扩展契约与 F12、F14–F24 等场景；test_regressions.py 针对多方审查发现的依赖、预算、私稿、全局规则和失败计费问题提供双入口回归。test_contract_adapters.py 对 Harness、无确认 Harness、JsonLines、DSH 桥与 Web 入口运行同一套共享契约场景（包括能力降级与拒绝）；test_web_server.py 与 test_dsh_bridge.py 覆盖入口安全边界。`npm test` 还运行 test/editor.test.mjs 的部分采纳、本地保存和跨书异步响应回归，以及真实隔离 DSH 的 25 工具、写作审稿编辑归档、外部作者审批和断线恢复。直接模型调度、管理员备份与迁移使用公共方法。HTTP 测试需要本机回环监听权限。

|编号|双入口测试|断言证据|
|---|---|---|
|F01|test_f01_books|同名书 ID 不同，同 ID 章节独立读写|
|F02|test_f02_defaults|缺省篇幅保留为空，策划标建议，批准后进入 defaults|
|F03|test_f03_relations|同名人物端点独立，删除列出两条依赖|
|F04|test_f04_order|重复章序被拒，换卷后 ID 和正文保留|
|F05|test_f05_range、test_f05_boundaries|追加和局部扩写保留原文，越界、空白或改模式被拒|
|F06|test_f06_evidence|候选第 2 段命中正式规则，新规则待核实，正式稿不变|
|F07|test_f07_rewrite|部分采纳关联原稿，旧稿不可批准，拒绝不落库|
|F08|test_f08_memory|拒绝后任务无记忆，批准后可按章查，失效引文被拒|
|F09|test_f09_snapshot|历史空集、零预算省略、撤权拒绝|
|F10|test_f10_resume|超时暂停，重开恢复原步骤，末步重放只返回同一稿|
|F11|test_f11_restore|回滚同步索引和记忆，历史可查，损坏副本不影响原库|
|F13|test_f13_exchange|空书及中文章节往返，保留引用，隔离草稿，嵌套密钥阻断导出|
|F23 基础|test_f23_history|章级筛选、偏好冲突、关闭后移除、旧任务保留版本|
|F28|test_f28_staff|分书角色接力、只读审稿拒写、编辑后复审|
|F29|test_f29_skills|拒绝符号链接，请求不能增配，禁用生效，凭据提示被拒|

- idea、brief 支持 genre、audience、length、pov、ban，可省略部分字段。有非空需求时可省略 text。suggestion 保留建议来源，defaults 仅取任务基线正式立项。
- open.order 返回按卷、序号、ID 排列的卷章与大纲 ID。review 可传 changes 做只读预检。sources 列出正式依据，候选依据和助手报告需人工核实。
- start 可绑定 mode 为 new、replace、append 或 range，range 需传 span。新章提交完整记录，局部编辑须落在 editable 内。省略 mode 兼容原提交流程。styles 和 style_version 记录启用规则及基线版本。
- 可信配置可设 `{"books":{"BOOK":{"写作":{"name":"执笔","duty":"续写","model":"manual","skills":[]}}}}`。有分书配置时整书使用该配置，缺省角色使用内置值。未指定分书配置的作品沿用顶层角色配置。配置由宿主保存，任务冻结当时的配置。
- 可信配置可设 `{"typePlugins":[{"type":"spell","enabled":true,"roles":["世界观"],"fields":{"school":{"type":"string","required":true,"enum":["火","水"]},"level":{"type":"integer","min":1,"max":3},"tags":{"type":"array","items":{"type":"string"},"maxItems":2}}}]}` 声明资料类型（字段支持 string、integer、number、boolean、array、object，以及 required、enum、min/max、minLength/maxLength、minItems/maxItems）。作者可写启用的类型；助手角色仅能按 `roles` 授权提交候选，可授权角色限于策划、世界观、人物、规划。类型名与内置或其他插件冲突、字段为保留键、授权只读角色或字段规则非法时，该插件拒绝注册并记录在 `engine(...).type_errors`，不影响已注册类型。缺失必需字段或字段值不符合规则返回 `FIELD`。停用插件后旧记录仍可读取、检索和导出，但拒绝新的该类型写入。
- 参考书研究：`reference_import` 不传 `book`，以 `base=0` 和唯一 `key` 导入只读参考书，`params` 可传 `title`、`text`（按非空行拆段）或 `chapters`（每章 `id`/`title`/`text` 或 `paragraphs`），以及可选 `characters`（名称字符串或 `{name,aliases}` 列表）。参考书不进入作品记录、不产生待审稿。`research` 需显式传 `book`（目标作品）和 `references`（所选参考书 ID，未选不参与），可选 `dimensions`（character、pacing、structure，默认全部）和 `characters`；返回按参考书组织的笔记、`sources` 引用（含参考书 ID、章节 ID、1 起始段号与原文摘录）以及未找到人物等 `omitted` 项。只有参考书所有者可分析，跨书选择必须显式列出 ID。
- 开书向导：`wizard` 只维护作品的非正式工作区状态 `b.wizard`（`mode` 为 guided/free，`step`、`inspiration`、`references`、`candidates`、`selected`、`draft`），不修改正式版本。`candidates` 每项需唯一 `id` 与 `title`、`conflict`、`audience`；`draft` 按键合并手改内容，切换 `mode` 不清空候选和手改字段；`references` 必须显式列出本人参考书 ID。未选方案只留在工作区，不进入正式设定；导出只含正式版本。只有作者身份的 `open` 会返回 `wizard`，reader 不可读取作者私稿。
- 空包导入直接创建版本 0 空书。识别到常见凭据字段或文本时拒绝交换，返回 SECRET。规则匹配可能误报或漏报，导出前仍须检查自定义字段。模型只做本地模拟，未验证真实供应商、第三方宿主或语义正确性。

## v2.0 核对

|编号|实现与缺口|
|---|---|
|F01|同名分书、创建、列出、打开|
|F02|brief、idea 支持结构化需求、建议标记和批准后默认使用|
|F03|人物、规则、地点、势力、关系与引用校验，动机等为扩展字段|
|F04|卷章序号、outline、scene、plan 和引用，未强制完整层级|
|F05|新增、追加、局部替换/删除和整章改写，范围删除允许精确空串但最终整章不能为空，空追加和空白补丁仍拒绝|
|F06|显式冲突短语、段落与依据，模型报告待核实，缺语义验证|
|F07|差异、审批、拒绝、关联重写与部分采纳|
|F08|记忆助手提交、引文检查、未回收查询，语义真实性需人工复核|
|F09|按授权正式版本检索，支持 ID、关键词、近期摘要、来源与预算省略|
|F10|手动和注入模型、票据、检查点、取消与有限重试；`run_task` 自动推进，`drafts`/`tasks` 断线发现，审批后来源任务同步终态；DSH 提供 25 个工具并读取助手/Skill 配置|
|F11|比较、回滚、备份及独立恢复；schema 1/2→3 迁移前 0600 备份、校验和/快照验证与迁移历史，restore 自动升级旧备份|
|F12|可信配置 `typePlugins` 声明类型、字段校验与授权上限；重名/只读角色/非法字段规则拒绝且不污染已有类型；停用后记录可读、可检索、可导出，拒绝新写入|
|F13|正式包校验、非空包预览导入、空书创建和常见凭据拦截|
|F14|`reference_import` 导入只读参考书，`research` 按所选参考书输出人物、节奏、结构笔记与可定位引用；未选资料不参与，笔记不写入正式设定|
|F15|同基线多稿，`compare` 可传 `drafts` 逐份并列比较并标出冲突（仅作者，reader 拒绝）；任一稿获批后其余稿因基线变化被拒，需 `rebase` 重新核对基线生成关联新稿再审批，未选分支不进入正式记忆|
|F16|卷章范围 TXT/Markdown 正文导出，缺章与空范围提示；`notes=true` 时作者笔记以独立 `notes`/`notes_text` 返回，默认不混入正文|
|F17|可信配置声明可执行审稿器/检索器/导出器，作者启停，能力白名单仅 `read:official`，books 范围校验，独立子进程超时/输出上限，超时崩溃越权记录诊断且不写正式稿；无 OS 级强沙箱|
|F18|`wizard` 保存多个开书方案、灵感与授权参考书，支持 guided/free 切换并保留手改 `draft`，选定方案不自动写入正式设定，无外部数据时不生成热度排名|
|F19|`legacy_preview` 自动切章与边界修正，`legacy_import`/`legacy_extract` 分批回查原段并保留同名不同 ID 候选，`legacy_commit` 幂等生成单个待审稿且不重复建章，参考书只读；提取候选仍需作者或模型提交并人工复核|
|F20|beat 按计划/实际分开展示，延期/未兑现预警，按卷分布汇总，章节移动后重新计算间隔，伏笔可独立存在|
|F21|`start chapters` 多章导演任务，`stage=staged/auto`，`run_task` 自动推进，范围结束即停；默认隔离前章候选正文/记忆/报告，`candidate_chain=true` 才共享并记录依赖，取消后拒收迟到结果|
|F22|角色模型配置与 `testedModels` 校验，按任务/章节/步骤记录明细、缺失 usage 标未知；单章与整次限额触限暂停，新额度确认后从检查点继续；未接入真实模型认证与供应商计费|
|F23|书/章/场景规则快照、全局 `globalStyles`、版本记录、偏好冲突解释，`style_test` 场景测试与修订对比；禁用 style/rule 不再进入模型上下文，规则保存经审批，语义复检仍需人工|
|F24|锁定/保护区间、传递依赖 `impact` 预览与基线摘要、删章二次确认、失效依赖阻断；预览后编辑使审批 STALE|
|F25|`short_plan` 确认篇幅与结局，调整后需重新确认；`short_segment` 分段生成，`short_review` 全篇复核，`short_export` 连续导出无内部段号，`short_derive` 用新书 ID 衍生且不改原作|
|F26|Web 编辑器支持本地草稿 localStorage 自动保存与重启恢复、快捷排版/粘贴纯文本保留段落、界面中英文切换且不翻译正文；流式预览仍受当前 Harness stream=false 限制|
|F27|按角色与故事时间点过滤未来/秘密上下文，访谈对话存工作区不进入记忆，选中建议可生成关联待审稿，支撑章节删除后提示证据失效|
|F28|八角色串行及单章编辑复审，宿主按书配置，任务保存快照|
|F29|内联、指定文件、禁用与缺失诊断，无脚本执行，需人工审查提示内容|
