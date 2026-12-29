window.__ModuleLoader__.load({
  id: 'dsh-novel-engine',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useRef, useState } = React

    const PATH = '/api/novel-engine'
    const NS = 'novelEngine'
    const KIND = 'novel-engine'
    const ID = 'dsh-novel-engine'
    const GENRE_PRESETS_ZH = ['玄幻', '仙侠', '都市', '科幻', '悬疑', '历史', '轻小说']
    const GENRE_PRESETS_EN = ['Fantasy', 'Xianxia', 'Urban', 'Sci-Fi', 'Mystery', 'Historical', 'Light Novel']

    // ─── Studio Icon Set (Full 0.6.0 Icon Set + v2 Studio Icons) ──────

    const STUDIO_ICON_PATHS = {
      pen: [['path', { d: 'M12 20h9' }], ['path', { d: 'M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z' }]],
      book: [['path', { d: 'M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20' }]],
      search: [['circle', { cx: 11, cy: 11, r: 7 }], ['path', { d: 'm21 21-4.3-4.3' }]],
      shieldCheck: [['path', { d: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z' }], ['path', { d: 'm9 12 2 2 4-4' }]],
      gitDiff: [['circle', { cx: 6, cy: 6, r: 2.5 }], ['circle', { cx: 18, cy: 18, r: 2.5 }], ['path', { d: 'M6 8.5v7a2 2 0 0 0 2 2h3.5' }], ['path', { d: 'M18 15.5v-7a2 2 0 0 0-2-2h-3.5' }]],
      bot: [['rect', { x: 3, y: 8, width: 18, height: 12, rx: 3 }], ['path', { d: 'M12 4v4' }], ['circle', { cx: 9, cy: 14, r: 1 }], ['circle', { cx: 15, cy: 14, r: 1 }]],
      layers: [['path', { d: 'm12 2 9 4.5-9 4.5-9-4.5Z' }], ['path', { d: 'm3 12 9 4.5 9-4.5' }], ['path', { d: 'm3 17.5 9 4.5 9-4.5' }]],
      compass: [['circle', { cx: 12, cy: 12, r: 9 }], ['polygon', { points: '16 8 14 14 8 16 10 10 16 8' }]],
      lock: [['rect', { x: 4, y: 11, width: 16, height: 10, rx: 2 }], ['path', { d: 'M8 11V7a4 4 0 0 1 8 0v4' }]],
      unlock: [['rect', { x: 4, y: 11, width: 16, height: 10, rx: 2 }], ['path', { d: 'M8 11V7a4 4 0 0 1 7.6-1.7' }]],
      shield: [['path', { d: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z' }]],
      plus: [['path', { d: 'M12 5v14' }], ['path', { d: 'M5 12h14' }]],
      refresh: [['path', { d: 'M21 12a9 9 0 1 1-2.64-6.36' }], ['path', { d: 'M21 3v6h-6' }]],
      copy: [['rect', { x: 9, y: 9, width: 11, height: 11, rx: 2 }], ['path', { d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' }]],
      check: [['path', { d: 'M20 6 9 17l-5-5' }]],
      external: [['path', { d: 'M15 3h6v6' }], ['path', { d: 'M10 14 21 3' }], ['path', { d: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6' }]],
      sparkles: [['path', { d: 'm12 3 1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8Z' }], ['path', { d: 'M19 15v4' }], ['path', { d: 'M17 17h4' }]],
      alert: [['path', { d: 'm10.3 3.9-8 14A1.8 1.8 0 0 0 3.9 20.5h16.2a1.8 1.8 0 0 0 1.6-2.6l-8-14a1.8 1.8 0 0 0-3.4 0Z' }], ['path', { d: 'M12 9v4' }], ['path', { d: 'M12 17h.01' }]],
      clock: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M12 7v5l3 2' }]],
      chevronLeft: [['path', { d: 'm15 18-6-6 6-6' }]],
      chevronRight: [['path', { d: 'm9 18 6-6-6-6' }]],
      chevronUp: [['path', { d: 'm18 15-6-6-6 6' }]],
      chevronDown: [['path', { d: 'm6 9 6 6 6-6' }]],
      fileText: [['path', { d: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z' }], ['path', { d: 'M14 2v6h6' }], ['path', { d: 'M8 13h8' }], ['path', { d: 'M8 17h6' }]],
      users: [['circle', { cx: 9, cy: 7, r: 3.5 }], ['path', { d: 'M2 20a6 6 0 0 1 12 0' }], ['circle', { cx: 17, cy: 8.5, r: 2.5 }], ['path', { d: 'M16 20a5 5 0 0 1 6-4.8' }]],
      link: [['path', { d: 'M10 13a5 5 0 0 0 7.1 0l2.8-2.8a5 5 0 0 0-7.1-7.1L11 4.9' }], ['path', { d: 'M14 11a5 5 0 0 0-7.1 0L4.1 13.8a5 5 0 0 0 7.1 7.1L13 19.1' }]],
      bookmark: [['path', { d: 'm19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2Z' }]],
      sliders: [['path', { d: 'M4 21v-7' }], ['path', { d: 'M4 10V3' }], ['path', { d: 'M12 21v-9' }], ['path', { d: 'M12 8V3' }], ['path', { d: 'M20 21v-5' }], ['path', { d: 'M20 12V3' }], ['path', { d: 'M2 14h4' }], ['path', { d: 'M10 8h4' }], ['path', { d: 'M18 16h4' }]],
      activity: [['path', { d: 'M22 12h-4l-3 9L9 3l-3 9H2' }]],
      download: [['path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }], ['path', { d: 'm7 10 5 5 5-5' }], ['path', { d: 'M12 15V3' }]],
      upload: [['path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }], ['path', { d: 'm17 8-5-5-5 5' }], ['path', { d: 'M12 3v12' }]],
      history: [['path', { d: 'M3 12a9 9 0 1 0 3-6.7L3 8' }], ['path', { d: 'M3 3v5h5' }], ['path', { d: 'M12 7v5l3 2' }]],
      inbox: [['path', { d: 'M22 12h-6l-2 3h-4l-2-3H2' }], ['path', { d: 'M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11Z' }]],
      x: [['path', { d: 'M18 6 6 18' }], ['path', { d: 'm6 6 12 12' }]],
      eye: [['path', { d: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z' }], ['circle', { cx: 12, cy: 12, r: 3 }]],
      panelLeft: [['rect', { x: 3, y: 3, width: 18, height: 18, rx: 2 }], ['path', { d: 'M9 3v18' }]],
      panelLeftClose: [['rect', { x: 3, y: 3, width: 18, height: 18, rx: 2 }], ['path', { d: 'M9 3v18' }], ['path', { d: 'm16 15-3-3 3-3' }]],
      panelLeftOpen: [['rect', { x: 3, y: 3, width: 18, height: 18, rx: 2 }], ['path', { d: 'M9 3v18' }], ['path', { d: 'm14 9 3 3-3 3' }]],
      menu: [['path', { d: 'M4 7h16' }], ['path', { d: 'M4 12h16' }], ['path', { d: 'M4 17h16' }]],
      home: [['path', { d: 'M3 10.5 12 3l9 7.5' }], ['path', { d: 'M5 9.5V20h5v-6h4v6h5V9.5' }]],
      trash: [['path', { d: 'M3 6h18' }], ['path', { d: 'M8 6V4h8v2' }], ['path', { d: 'M19 6l-1 14H6L5 6' }]],
      rotateCcw: [['path', { d: 'M3 12a9 9 0 1 0 3-6.7L3 8' }], ['path', { d: 'M3 3v5h5' }]],
      target: [['circle', { cx: 12, cy: 12, r: 9 }], ['circle', { cx: 12, cy: 12, r: 5 }], ['circle', { cx: 12, cy: 12, r: 1.5 }]],
      save: [['path', { d: 'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z' }], ['path', { d: 'M17 21v-8H7v8' }], ['path', { d: 'M7 3v5h8' }]],
      alignLeft: [['path', { d: 'M21 6H3' }], ['path', { d: 'M15 12H3' }], ['path', { d: 'M18 18H3' }]],
      globe: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M3 12h18' }], ['path', { d: 'M12 3a14 14 0 0 1 0 18' }], ['path', { d: 'M12 3a14 14 0 0 0 0 18' }]],
      gitBranch: [['circle', { cx: 6, cy: 6, r: 2.5 }], ['circle', { cx: 18, cy: 6, r: 2.5 }], ['circle', { cx: 6, cy: 18, r: 2.5 }], ['path', { d: 'M6 8.5v7' }], ['path', { d: 'M18 8.5a6 6 0 0 1-6 6H6' }]],
      checkCircle: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'm9 12 2 2 4-4' }]],
      messageSquare: [['path', { d: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z' }]],
      play: [['polygon', { points: '6 4 20 12 6 20 6 4' }]],
      pause: [['rect', { x: 6, y: 4, width: 4, height: 16 }], ['rect', { x: 14, y: 4, width: 4, height: 16 }]],
      puzzle: [['path', { d: 'M19.4 12.6a2 2 0 0 0 0-3.2l-1.4-1.4V5a1 1 0 0 0-1-1h-3l-1.4-1.4a2 2 0 0 0-3.2 0L8 4H5a1 1 0 0 0-1 1v3l1.4 1.4a2 2 0 0 1 0 3.2L4 14v5a1 1 0 0 0 1 1h5l1.4-1.4a2 2 0 0 1 3.2 0L16 20h3a1 1 0 0 0 1-1v-5Z' }]],
      image: [['rect', { x: 3, y: 3, width: 18, height: 18, rx: 2 }], ['circle', { cx: 8.5, cy: 8.5, r: 1.5 }], ['path', { d: 'm21 15-5-5L5 21' }]],
      radar: [['circle', { cx: 12, cy: 12, r: 9 }], ['circle', { cx: 12, cy: 12, r: 5 }], ['path', { d: 'M12 12 19 5' }], ['path', { d: 'M12 3v2' }]],
    }

    function StudioIcon({ name, size = 15, className = '' }) {
      const shapes = STUDIO_ICON_PATHS[name]
      if (!shapes) return null
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.75,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        className: className ? `novel-svg ${className}` : 'novel-svg',
      }, shapes.map(([tag, attrs], index) => h(tag, { key: index, ...attrs })))
    }

    function NovelIcon({ size = 20 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M12 5.5C9.8 4.1 7.1 3.7 4 4.2v14c3.1-.5 5.8-.1 8 1.3 2.2-1.4 4.9-1.8 8-1.3v-14c-3.1-.5-5.8-.1-8 1.3Zm0 0v14', stroke: 'currentColor', strokeWidth: 1.8, strokeLinejoin: 'round' }),
        h('path', { d: 'M6.5 8.2c1.2-.1 2.2.1 3.2.5M6.5 11.2c1.2-.1 2.2.1 3.2.5M14.3 8.7c1-.4 2-.6 3.2-.5M14.3 11.7c1-.4 2-.6 3.2-.5', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }))
    }

    // ─── Dictionaries (100% ZH / EN Key Parity) ──────────────────────

    const zh = {
      title: '小说工作台',
      guideDesc: '边聊边写：书架、直写正文、AI 辅助写作、角色关系图谱、世界观、伏笔看板、时间线与一致审稿',
      studioBadge: 'DSH 原生直写 · AI 实时同步',
      sidebarNavLabel: '工作台导航',
      collapseSidebar: '收起侧栏',
      expandSidebar: '展开侧栏',
      toggleDrawer: '打开导航抽屉',
      closeDrawer: '关闭导航抽屉',
      navHome: '书架',
      navGroupCreate: '创作',
      navGroupLore: '设定',
      navGroupTools: '协作与工具',
      navChapters: '写作与候选稿',
      navCharacters: '角色与访谈',
      navWorld: '世界观构建',
      navPlot: '伏笔与大纲',
      navTimeline: '时间线管理',
      navMemory: '记忆与文风',
      navAgents: '八助手与 Skill',
      navSkills: 'Skill 管理',
      navDiscussion: '构思与大纲讨论',
      welcomeModDiscussion: '从一句想法开始与 AI 交流，聊出故事方向、人物与大纲，再生成初稿',
      welcomeModCanvas: '用可拖拽卡片、连线、便签和多页画布推演情节走向，并与人物、设定和 AI 讨论联动',
      welcomeDiscussionCtaTitle: '先和 AI 聊一聊你的故事想法',
      welcomeDiscussionCtaHint: '不用先起书名。从一个画面、一句台词或一个困境开始，多轮交流后再整理成书名、人物、世界观和卷章大纲。',
      welcomeDiscussionCtaBtn: '开始构思讨论',
      discussionTitle: '构思与大纲讨论室',
      discussionHint: '从想法开始和 AI 对话，不急着起名；谈清楚后再生成故事构思方案或大纲修改建议，由你确认后写入作品。',
      discussionDesc: '从一句想法开始与 AI 交流，聊出故事方向、人物、世界观和卷章大纲；也可讨论并修订已有大纲。',
      discussionKindIdeation: '故事构思',
      discussionKindOutline: '大纲讨论',
      discussionNewThread: '新建讨论',
      discussionThreadsTitle: '讨论记录',
      discussionThreadsEmpty: '还没有讨论记录，写下第一句想法开始吧。',
      discussionEmptyTitle: '你想写一个什么故事？',
      discussionEmptyHint: '可以只写一个画面、一句台词、一个人物或一个困境；不必先想好书名。先告诉 AI 你此刻最想写的东西。',
      discussionIdeaPlaceholder: '例如：一个能听见死者最后一句话的殡仪馆化妆师，发现自己的名字出现在一具无名尸的记忆里……',
      discussionMessagePlaceholder: '继续和 AI 聊你的想法、人物、冲突或大纲…',
      discussionSendBtn: '发送给 AI',
      discussionSending: 'AI 正在思考…',
      discussionStarter1: '我只有一个画面或一句台词',
      discussionStarter1Prompt: '我有一个画面/一句台词，但还没有完整故事。先别急着起名，请先问我 3 个关键问题，帮我把这个画面展开成一个有冲突的故事方向。',
      discussionStarter2: '帮我想两个反差很大的方向',
      discussionStarter2Prompt: '我还没有想好具体故事。请先根据我接下来给的感觉，给我两个差异很大的故事方向，并比较它们的卖点和风险。',
      discussionStarter3: '打磨主角动机与核心冲突',
      discussionStarter3Prompt: '请帮我打磨主角的欲望、缺陷、秘密和核心冲突。不要急着起书名，先给我几种不同的人物动机和冲突组合。',
      discussionStarter4: '讨论我的大纲问题',
      discussionStarter4Prompt: '请结合当前作品的卷章大纲，和我讨论目前最需要调整的地方，并给出具体可执行的修改建议。',
      discussionProposalBtn: '根据讨论生成方案',
      discussionProposalBusy: 'AI 正在整理方案…',
      discussionProposalIdeationBtn: '整理成故事构思大纲',
      discussionProposalOutlineBtn: '生成大纲修改建议',
      discussionProposalReady: '方案已生成，请审阅后决定是否采纳。',
      discussionProposalTitle: '可审阅方案',
      discussionProposalPremise: '故事梗概',
      discussionProposalConflict: '核心冲突',
      discussionProposalGenre: '题材',
      discussionProposalAudience: '目标读者',
      discussionProposalThemes: '主题',
      discussionProposalCharacters: '人物',
      discussionProposalWorld: '世界观',
      discussionProposalVolumes: '卷章大纲',
      discussionProposalForeshadow: '伏笔与回收',
      discussionProposalChanges: '修改建议',
      discussionProposalNoChanges: '这次方案没有结构性修改建议。',
      discussionApplyCreateBookBtn: '采纳并新建作品',
      discussionApplyToBookBtn: '写入当前作品',
      discussionApplyOutlineBtn: '应用修改到当前作品',
      discussionApplyNeedBook: '大纲修改建议需要先打开一个作品后才能应用。',
      discussionAppliedNewBook: '已采纳方案并新建作品',
      discussionAppliedOk: '已应用方案到当前作品',
      discussionDeleteThread: '删除讨论',
      discussionDeleteConfirm: '确认删除这条讨论记录？',
      discussionTitleLabel: '作品名 / 方案标题',
      discussionMessagesEmpty: '发送第一句话，开始和 AI 构思故事。',
      discussionRoleUser: '你',
      discussionRoleAi: 'AI 共创助手',
      discussionProposalPendingBadge: '待审阅',
      discussionProposalAppliedBadge: '已采纳',
      discussionChangeAdd: '新增',
      discussionChangeUpdate: '修改',
      discussionChangeDelete: '删除',
      discussionAppliedChanges: '已应用到作品',
      discussionThreadProposalBadge: '方案',
      discussionOutlineNeedBook: '当前未选择作品：打开或新建作品后，可以在这里讨论并修订它的卷章大纲。',
      navLogic: '逻辑关系',
      navCanvas: '故事画布',
      canvasTitle: '故事画布',
      canvasHint: '把想法、情节、人物、设定、伏笔和待定问题摊开在画布上：拖动卡片、连线推演、写便签和批注；一个主画布不够时可以新建页面。',
      canvasDesc: '用可拖拽卡片、连线、便签和多页画布推演情节、人物与世界关系。',
      canvasPageLabel: '当前画布',
      canvasNewPage: '新建画布',
      canvasDeletePage: '删除当前画布',
      canvasDeleteConfirm: '确认删除当前画布？',
      canvasPageTitlePlaceholder: '例如：主线规划 / 决战推演',
      canvasAddCard: '新建卡片',
      canvasAddNote: '新建便签',
      canvasImportBtn: '从作品结构导入',
      canvasAutoLayout: '自动排布',
      canvasSave: '保存画布',
      canvasSaved: '已保存',
      canvasSaving: '保存中…',
      canvasUnsaved: '有未保存修改',
      canvasSelectTool: '选择/拖动',
      canvasLinkTool: '连线模式',
      canvasLinkHint: '依次点击起点和终点卡片创建连线',
      canvasLinkSelectTarget: '已选择起点，请点击终点卡片（再点起点取消）',
      canvasLinkCreated: '已创建连线',
      canvasLinkNeedTwo: '请选择起点和终点卡片',
      canvasZoomIn: '放大',
      canvasZoomOut: '缩小',
      canvasResetView: '重置视图',
      canvasLoading: '正在读取画布…',
      canvasEmpty: '画布还是空的。新建一张卡片或便签，开始推演故事。',
      canvasInspectorTitle: '卡片详情',
      canvasInspectorHint: '选中卡片或连线以编辑；拖动卡片调整位置，拖动空白平移画布，滚轮缩放。',
      canvasNodeKind: '卡片类型',
      canvasNodeTitle: '标题',
      canvasNodeText: '内容',
      canvasNodeTags: '标签（逗号分隔）',
      canvasNodeColor: '颜色',
      canvasNodeRecord: '关联作品记录（可选）',
      canvasNodeRecordNone: '不关联记录',
      canvasDeleteNode: '删除卡片',
      canvasDeleteNodeConfirm: '确认删除这张卡片及其连线？',
      canvasLinkLabel: '连线名称',
      canvasLinkKind: '连线类型',
      canvasDeleteLink: '删除连线',
      canvasLinkInspectorTitle: '连线详情',
      canvasStats: '{nodes} 卡片 · {links} 连线',
      canvasPageCount: '{n} 页',
      canvasKindIdea: '想法',
      canvasKindPlot: '情节',
      canvasKindCharacter: '人物',
      canvasKindWorld: '设定',
      canvasKindForeshadow: '伏笔',
      canvasKindNote: '便签',
      canvasKindDecision: '决定',
      canvasKindQuestion: '待定',
      canvasKindChapter: '章节',
      canvasKindTimeline: '时间线',
      canvasColorBlue: '蓝色',
      canvasColorGreen: '绿色',
      canvasColorPurple: '紫色',
      canvasColorAmber: '琥珀',
      canvasColorRose: '玫红',
      canvasColorSlate: '石板灰',
      canvasColorTeal: '青绿',
      canvasColorPink: '粉色',
      canvasLinkKindCausal: '因果',
      canvasLinkKindConflict: '冲突',
      canvasLinkKindDependency: '依赖',
      canvasLinkKindForeshadow: '伏笔',
      canvasLinkKindReference: '引用',
      canvasLinkKindSequence: '顺序',
      canvasLinkKindOther: '其他',
      canvasNewCardDefaultTitle: '新想法',
      canvasNewNoteDefaultTitle: '便签',
      canvasImportDone: '已从作品结构导入 {nodes} 张卡片、{links} 条连线',
      canvasImportEmpty: '作品里还没有可导入的结构记录',
      canvasNodeTextPlaceholder: '写下想法、情节冲突、角色动机或设定细节…',
      canvasRecordLinked: '已关联记录',
      canvasInvalidSave: '画布保存失败',
      canvasNewFrame: '新区域',
      canvasGroupSelection: '收纳为区域',
      canvasGroupNeedSelection: '请先选择至少一张卡片',
      canvasFrameMembers: '{n} 项',
      canvasCollapseFrame: '折叠',
      canvasExpandFrame: '展开',
      canvasDissolveFrame: '解散区域（保留卡片）',
      canvasFrameTitle: '区域标题',
      canvasFrameColor: '区域颜色',
      canvasFrameCollapsed: '折叠区域',
      canvasLassoHint: 'Shift + 拖动空白框选；Ctrl/Cmd+S 保存；Delete 删除选中；Esc 取消',
      canvasExportJson: '导出 JSON',
      canvasExportSvg: '导出 SVG',
      canvasExported: '画布已导出',
      canvasDeleteSelected: '删除选中卡片',
      canvasMultiSelected: '已选择 {n} 张卡片',
      canvasFrameEmpty: '区域为空，可拖动卡片进来或折叠',
      canvasFocusOnly: '只看相关',
      canvasShowAll: '显示全部',
      canvasLinkFilterAll: '全部连线',
      canvasFocusHint: '已开启只看相关：仅显示选中卡片及其直接关联节点与连线（不改变数据）',
      canvasMenuDuplicate: '复制卡片',
      canvasMenuDelete: '删除',
      canvasMenuGroup: '收纳为区域',
      canvasMenuDeleteLink: '断开连线',
      canvasMenuAddIdea: '在空白处新建想法卡片',
      canvasMenuAddNote: '在空白处新建便签',
      logicTitle: '逻辑关系图谱',
      logicHint: '记录并核对人物、世界观、卷章、伏笔和时间线之间的因果、冲突、依赖与引用关系；这些关系会用于上下文提示、审稿与 AI 讨论。',
      logicDesc: '跨人物、设定、卷章、伏笔与时间线记录因果、冲突、依赖和引用关系。',
      logicAddBtn: '新建逻辑关系',
      logicRefresh: '刷新',
      logicFromLabel: '起点（原因 / 主体）',
      logicToLabel: '终点（结果 / 对象）',
      logicRelationLabel: '关系名称',
      logicRelationLabelPlaceholder: '例如：主角的执念导致…',
      logicCategoryLabel: '关系类型',
      logicCategoryCausal: '因果',
      logicCategoryConflict: '冲突',
      logicCategoryDependency: '依赖',
      logicCategoryForeshadow: '伏笔',
      logicCategoryAlignment: '同盟',
      logicCategoryOther: '其他',
      logicNoteLabel: '补充说明（可选）',
      logicSaveBtn: '保存关系',
      logicSavedOk: '已保存逻辑关系',
      logicDeletedOk: '已删除逻辑关系',
      logicDeleteConfirm: '确认删除这条逻辑关系？',
      logicEmpty: '还没有逻辑关系。先连接两个节点，记录一条因果或冲突关系吧。',
      logicNoMatch: '没有匹配的关系。',
      logicNodes: '节点',
      logicEdges: '关系',
      logicRelations: '显式关系',
      logicMissingEndpoints: '失效端点',
      logicMissingBadge: '端点缺失',
      logicEdgeRelation: '显式关系',
      logicEdgeReference: '引用',
      logicEdgeSource: '来源章',
      logicEdgeTarget: '目标章',
      logicEdgeReveal: '揭示章',
      logicEdgeDependsOn: '依赖',
      logicEdgeSetup: '铺垫章',
      logicEdgeGoal: '目标章',
      logicEdgeActual: '实际章',
      logicGroupAll: '全部',
      logicGroupCharacter: '人物',
      logicGroupWorld: '设定',
      logicGroupStory: '故事结构',
      logicGroupTimeline: '时间线',
      logicGroupThread: '伏笔',
      logicGroupNote: '记录',
      logicNodeDegree: '关联数',
      logicFilterPlaceholder: '搜索节点、关系名称或说明…',
      logicAddNeedNodes: '至少需要两个节点（例如两位角色或两条设定/章节）才能建立关系。',
      logicFromToSame: '起点和终点不能相同。',
      logicNeedLabel: '请填写关系名称。',
      logicTarget: '目标',
      discussionModeSingle: '单 AI 讨论',
      discussionModeRoundtable: '多智能体圆桌',
      discussionRoundtableHint: '选择 2–4 位已配置助手，依次从各自职责发言；他们会结合作品设定、授权 Skill 与前面的发言补充或反驳。',
      discussionRoundtableRoles: '参与圆桌的助手（2–4 位）',
      discussionRoundtableSendBtn: '发起多智能体讨论',
      discussionRoundtableSending: '多智能体讨论中…',
      discussionRoundtableNeedRoles: '多智能体圆桌至少需要选择 2 位助手。',
      discussionRoundtableMaxRoles: '最多选择 4 位助手。',
      discussionRoundtableBadge: '圆桌',
      navWorkshop: '开书与工坊',
      navReview: '一致性与版本',
      refresh: '刷新',
      loading: '加载中…',
      noBooks: '还没有作品，在上方快速创建你的第一部小说吧。',
      selectBookPlaceholder: '选择作品…',
      copyBookId: '复制作品 ID',
      bookIdCopied: '已复制 ID',
      copyFailed: '无法访问剪贴板，请手动选中下方文本框复制。',
      aiFocused: 'AI 聚焦中',
      setFocus: '设为对话目标',
      focusSuccess: '已将当前作品设为 AI 对话目标',
      bookshelfTitle: '作品书架',
      booksCount: '部作品',
      newBook: '新建作品',
      createDrawerTitle: '新建作品',
      importBook: '导入 JSON 书包',
      importPasteTitle: '导入作品 JSON 书包',
      importPastePlaceholder: '粘贴导出的 JSON 书包内容，或选择本地 JSON 文件…',
      importChooseFile: '选择文件',
      importConfirm: '确认导入',
      importSuccess: '作品导入成功',
      bookTitle: '作品名称',
      bookTitlePlaceholder: '例如：灰海编年史',
      bookGenre: '题材分类',
      bookGenrePlaceholder: '输入或点选下方题材',
      welcomeGenrePick: '常用题材快捷填入',
      bookSummary: '一句话简介',
      bookSummaryPlaceholder: '核心卖点、主角困境与世界观一句话概括…',
      focusOnCreate: '创建后设为 AI 对话目标',
      createBtn: '立即创建',
      cancel: '取消',
      openWriting: '进入写作',
      editBook: '编辑信息',
      exportJson: '导出 JSON',
      delete: '删除',
      confirmDelete: '确认删除',
      welcomeHeadline: '开启你的下一部长篇创作',
      welcomeSub: '集 AI 辅助正文直写、角色关系图谱、四维世界观、四列伏笔看板、自动算龄时间线、创作记忆与多维一致性审查于一体。所有编辑自动留痕、随时与 AI 同步并支持一键历史回滚。',
      welcomeQuickCreate: '已定好书名？直接创建',
      welcomeModulesTitle: '从一句想法开始的创作工坊（F01–F29 全覆盖）',
      welcomeModChapters: '直写正文编辑器、AI 组稿预算/出处、富文本粘贴保段、手写保护与候选稿多分支审批',
      welcomeModCharacters: '深度角色档案、交互式 SVG 关系图谱、删除影响预览与时间点保密角色访谈',
      welcomeModWorld: '规则体系、历史纪元、地理风貌、文化势力四维构建、影响预览与自定义类型插件',
      welcomeModPlot: '四列伏笔状态看板（已埋设→推进→临近→已揭示）与卷章大纲、爽点节奏进度条',
      welcomeModTimeline: '按纪元分组的可视化时间轴、参与角色实时算龄、出生前矛盾与因果倒置预警',
      welcomeModMemory: 'memory.md 历史回滚、立项 AI 建议确认、全局文风规则库与场景测试红绿对照',
      welcomeModAgents: '八助手角色权限分工、GitHub/自定义 Skill 管理与白名单装配、多章导演检查点恢复与模型用量账本',
      welcomeModWorkshop: '开书向导、旧稿边界接续抽取、只读参考书对比研究、短篇衍生与类型/可执行插件',
      welcomeModReview: '全书/章节/候选稿一致性审查（待核实标注）、全书快照预览回滚、独立书库备份与检索导出',
      welcomeBackupShortcut: '独立书库备份与恢复',
      kpiWordsShort: '字数',
      kpiRecordsShort: '设定',
      kpiThreadsShort: '未回收伏笔',
      railChapters: '卷章目录',
      filterChapters: '筛选章节…',
      newChapter: '新建章节',
      newRecord: '新建资料',
      chaptersStat: '章',
      wordsStat: '字',
      recordsStat: '条资料',
      threadsStat: '未回收伏笔',
      volumeLabel: '第',
      volumeUnit: '卷',
      chapterUnit: '章',
      volumeTitleFmt: '第 {n} 卷',
      recycleBin: '回收站',
      restore: '恢复',
      emptyChapters: '本章列表为空，点击“新建章节”开始创作。',
      selectChapterHint: '从左侧卷章目录选择一章开始写作，或点击“新建章节”。',
      switchChapter: '切换章节',
      prevChapter: '上一章',
      nextChapter: '下一章',
      chapterTitlePlaceholder: '输入章节标题…',
      prosePlaceholder: '在这里直接写作，输入自动保存，选中段落可触发 AI 扩写/润色，随时查看历史对比与一键回滚…',
      statusSaved: '已保存',
      statusSaving: '保存中…',
      statusUnsaved: '未保存',
      statusConflict: '冲突',
      statusLocked: '已锁定',
      localDraftSaveFailed: '浏览器本地存储写入失败（配额不足或受限），请及时点击“保存”以免丢失未提交内容。',
      localDraftFound: '发现本地未同步草稿',
      localDraftStaleNote: '提示：该本地草稿基于较旧版本，恢复后请核对最新正文。',
      localDraftRestore: '恢复本地草稿',
      localDraftDiscard: '丢弃',
      saveNow: '保存',
      autoFormat: '一键排版',
      formatApplied: '已完成段首尾空格与空行规范化，原文文字未作改动。',
      findReplace: '查找替换',
      navVariables: '状态变量',
      navIllustrations: '插画工坊',
      navIllustrations: '插画工坊',
      illusTitle: '插画工坊 · 人物立绘与彩绘场景',
      illusHint: '选择人物或章节，用 OpenAI Images 或 Gemini 大香蕉（Nano Banana）生成人物立绘、彩绘场景与封面；图片按作品保存。',
      illusProvider: '图像模型',
      illusProviderName: '显示名称',
      illusProviderKind: '接口类型',
      illusProviderBaseUrl: 'API Base URL',
      illusProviderModel: '模型 ID',
      illusProviderKeyEnv: 'API Key 环境变量名',
      illusProviderSave: '保存配置',
      illusProviderDefault: '设为默认',
      illusProviderReset: '恢复内置配置',
      illusProviderNew: '新增自定义模型',
      illusProviderNewName: '自定义图像模型',
      illusNovelaiHint: 'NovelAI 建议在画面描述/补充要求中使用英文标签或英文自然语言（如 1girl, solo, cinematic lighting）；提示词会自动带上 NovelAI 负向词。',
      illusProviderSaved: '图像模型配置已保存',
      illusKey: 'API Key',
      illusKeyPlaceholder: '输入新的 API Key（仅保存到 DSH 凭据库，不回显）',
      illusKeySave: '保存 Key',
      illusKeyClear: '清除 Key',
      illusKeySaved: 'API Key 已保存',
      illusKeyCleared: 'API Key 已清除',
      illusKeyConfigured: 'Key 已配置',
      illusKeyMissing: 'Key 未配置',
      illusGenerateTitle: '生成插画',
      illusKind: '插画类型',
      illusKindCharacter: '人物立绘',
      illusKindScene: '彩绘场景',
      illusKindCover: '小说封面',
      illusKindCustom: '自由创作',
      illusTargetCharacter: '人物',
      illusTargetChapter: '参考章节',
      illusTargetNone: '不指定（按描述生成）',
      illusPrompt: '画面描述 / 补充要求',
      illusPromptPlaceholder: '例如：雨夜，冷色调，人物回头看向画面外；或描述一个具体场景…',
      illusStyle: '画风',
      illusFraming: '构图',
      illusFramingPortrait: '半身肖像',
      illusFramingBust: '胸像特写',
      illusFramingFull: '全身立绘',
      illusSize: '尺寸（OpenAI）',
      illusAspectRatio: '画幅比例（Gemini）',
      illusTitleLabel: '插画标题（可选）',
      illusGenerateBtn: '生成插画',
      illusGenerating: '生成中…',
      illusJobRunning: '模型正在绘制，请稍候…',
      illusGenerateOk: '插画已生成并保存到本作品',
      illusGenerateFailed: '插画生成失败',
      illusNeedPrompt: '请选择人物/章节，或填写画面描述',
      illusGallery: '插画画廊',
      illusGalleryEmpty: '还没有插画。选择人物或场景，点击「生成插画」开始。',
      illusLoadingImage: '加载图片…',
      illusDelete: '删除',
      illusDeleteConfirm: '确认删除这张插画？',
      illusDownload: '下载',
      illusNeedBook: '请先打开或创建一部作品。',
      illusCharacter: '人物',
      illusScene: '场景',
      illusCover: '封面',
      illusCustom: '自由',
      illusProviderSavedDefault: '默认图像模型已切换',
      illusTarget: '对象',
      navMarket: '热门题材雷达',
      marketTitle: '热门题材雷达 · 公榜选题跟踪',
      marketHint: '读取番茄、起点、晋江公开榜单页（每榜最多识别 30 条，不代表完整榜单），按你勾选的作品让 AI 提炼市场信号；仅作开书参考，不复制榜单作品。',
      marketScanBtn: '扫榜 / 重新扫榜',
      marketScanning: '正在读取公开榜单…',
      marketEmptyTitle: '还没有榜单快照',
      marketEmptyHint: '点击「扫榜 / 重新扫榜」读取公开榜单。扫榜只读取公开元数据，不会调用 AI。',
      marketNoBook: '当前没有聚焦作品；仍可扫榜和分析，但生成开书建议前需要先打开作品。',
      marketSelectedCount: '已选 {n} 部作品',
      marketSelectNew: '默认新书优先',
      marketClearSelection: '清空选择',
      marketAnalyzeBtn: '开始 AI 分析',
      marketAnalyzing: 'AI 正在分析已选作品…',
      marketAnalyzeNeedSelection: '请先选择至少一部作品',
      marketAnalyzeDone: 'AI 市场分析完成',
      marketScanDone: '扫榜完成',
      marketScanEmptyPartial: '本次扫榜未获取到任何公开榜单数据，请稍后重试或检查网络。',
      marketSourcesTitle: '公开榜单',
      marketSourceFailed: '读取失败',
      marketSourceOk: '成功识别 {n} 条',
      marketOpenSource: '来源',
      marketTrendTitle: '题材趋势跟踪',
      marketTrendNoHistory: '首次扫榜只显示「当前高频」；再次扫榜后才会出现「升温 / 稳定 / 降温 / 新出现」比较。',
      marketTrendHistory: '已与上一次扫榜比较（当前：{now}，上次：{prev}）',
      marketReportTitle: 'AI 市场信号报告',
      marketReportEmpty: '选择作品并点击「开始 AI 分析」后，这里会展示热门题材、主角身份、核心优势、开局爆点、关系卖点、标题句式、差异化机会与拥挤套路。',
      marketSignalHeat: '热度',
      marketSignalCrowding: '拥挤度',
      marketSignalEvidence: '证据',
      marketSignalUnverified: '待核实（无已选作品证据）',
      marketSignalSelectHint: '选择 1–5 项信号用于收藏或开书建议（默认：差异化机会 + 最多 3 项支撑信号）',
      marketSaveTopics: '保存选题收藏',
      marketSaveTopicsDone: '已保存选题收藏',
      marketSaving: '保存中…',
      marketCreateBrief: '生成开书建议',
      marketCreateBriefDone: '已生成立项建议（需作者在立项/记录中确认后才会进入默认约束）',
      marketCreateBriefNeedBook: '需要先打开作品',
      marketSavedTitle: '已收藏的热门题材',
      marketSavedEmpty: '还没有收藏的市场信号。',
      marketDeleteTopic: '删除',
      marketDeleteConfirm: '确认删除这条收藏？',
      marketProductionFoundation: '开书基础建议',
      marketSelectedSignals: '已选 {n}/5 项信号',
      marketEmptyScanSources: '公开榜单来源：番茄小说、起点中文网、晋江文学城',
      marketSelectAllList: '全选此榜',
      marketSelectList: '选择此榜',
      marketRank: '排名',
      marketHeatHigh: '高',
      marketHeatMedium: '中',
      marketHeatLow: '低',
      marketNoSignalSelected: '请先勾选信号',
      marketTooManySignals: '最多选择 5 项信号',
      marketBriefNeedBook: '请先在侧栏打开一部作品，再生成开书建议',
      marketSavedOn: '收藏于',
      marketSourceTime: '扫榜时间',
      marketTooManyWorks: '最多选择 80 部作品用于 AI 分析',
      marketReportSelectionChanged: '当前勾选范围已变化，下方报告对应的是上一次选择',
      marketReportOldScan: '该报告基于更早的扫榜快照',
      variablesTitle: '剧情变量与状态追踪',
      variablesHint: '记录人物等级、背包、关系值、任务旗标等随情节变化的状态。写前文时只读取该章开始前的值，不会读到后文数值。',
      variablesEnable: '启用剧情变量',
      variablesDisabled: '剧情变量未启用。启用后可按章节记录变化轨迹，并自动进入写作上下文。',
      variablesAnchor: '查看位置',
      variablesStart: '章首',
      variablesEnd: '章末',
      variablesState: '当前状态',
      variablesEmptyState: '该位置还没有状态快照。',
      variablesOpLabel: '操作',
      variablesOpSet: '设置 set',
      variablesOpAdd: '增减/追加 add',
      variablesOpRemove: '删除 remove',
      variablesPathLabel: 'JSON Pointer 路径',
      variablesPathPlaceholder: '例如 /人物/主角/等级 或 /背包',
      variablesValueLabel: '值（JSON，文本需加双引号）',
      variablesValuePlaceholder: '例如 1、true、["木剑"] 或 "青铜钥匙"',
      variablesPreviewBtn: '预览变更',
      variablesCommitBtn: '确认写入',
      variablesReasonLabel: '变更原因（可选）',
      variablesChangesTitle: '变更预览',
      variablesHistoryTitle: '变化轨迹',
      variablesHistoryEmpty: '还没有状态快照。',
      variablesRestoreBtn: '恢复此快照',
      variablesRestoreConfirm: '确认把这个快照恢复到所选位置？历史不会被删除。',
      variablesReviewBtn: '标记已核对',
      variablesNeedsReview: '待核对',
      variablesReviewed: '已核对',
      variablesSavedOk: '已写入变量快照',
      variablesPreviewOk: '预览已生成，请确认后写入',
      variablesRestoreOk: '已恢复为新的快照',
      variablesReviewOk: '已标记核对',
      variablesEnableOk: '已更新剧情变量开关',
      variablesNoChange: '这些操作不会改变任何变量',
      assistTitle: 'AI 写作辅助',
      assistContinue: 'AI 续写',
      assistExpand: 'AI 扩写',
      assistPolish: 'AI 润色',
      assistReview: 'AI 审稿',
      assistBusy: 'AI 处理中…',
      assistInstructionPlaceholder: '可选：补充本次写作要求，例如“让气氛更冷一些”“只改对白”',
      assistDraftReady: '已生成候选稿，请在候选稿抽屉中审阅并决定是否批准',
      assistReviewReady: 'AI 审稿报告已生成',
      assistNeedSelection: '请先在正文中选中要处理的片段',
      illusJobTimeout: '图片任务等待超时，请稍后重试；已生成的图片会保留在画廊中。',
      illusJobInterrupted: '图片任务在插件重载后已中断，请重新发起生成。',
      marketTooManyWorks: '最多选择 80 部作品用于 AI 分析',
      marketReportSelectionChanged: '当前勾选范围已变化，下方报告对应的是上一次选择',
      marketReportOldScan: '该报告基于更早的扫榜快照',
      assistFailed: 'AI 写作辅助失败',
      guideTitle: '章节写作向导',
      guideHint: '按「检查进度 → 了解项目 → 准备章纲 → 创作 → 润色 → 审稿 → 定稿」逐步推进；每步只产生候选或报告，定稿需作者确认。',
      guideRefresh: '刷新向导',
      guideRunStep: '执行此步',
      guideReset: '重置向导',
      guideResetConfirm: '确认重置本章写作向导状态？',
      guideFinalize: '确认定稿',
      guideStepDone: '已完成',
      guideStepTodo: '待完成',
      guideCurrent: '当前步骤',
      guideOutlineMissing: '本章还没有关联的卷章大纲/场景记录，请先补充大纲',
      guideNoChapter: '请先选择一章开始写作向导',
      guideReportLabel: '审稿报告',
      guideFinalizedOk: '已标记本章定稿',
      errSaveBeforeAction: '请先解决章节保存冲突或保存失败，再执行此操作',
      errSaveBusy: '章节正在保存中，请稍候再试',
      errResolveConflictFirst: '章节存在未解决的保存冲突，请先处理冲突',
      errSaveFailedFirst: '章节保存失败，请先解决保存问题再执行此操作',
      replaceWholeBook: '整书查找替换',
      replaceCurrentChapter: '当前章',
      replaceWholeBookScope: '整本书',
      replaceCaseSensitive: '区分大小写',
      replacePreviewBtn: '预览替换',
      replaceCommitBtn: '确认替换',
      replacePreviewTitle: '替换预览',
      replaceChapters: '命中章节',
      replaceHits: '命中 {n} 处',
      replaceSkipped: '跳过',
      replaceSkippedLocked: '已锁定章节',
      replaceSkippedProtected: '受保护片段',
      replaceNoHits: '没有找到匹配文本',
      replaceDone: '替换完成：更新 {chapters} 章，共 {hits} 处',
      replacePreviewStale: '替换预览已失效，请重新预览',
      replaceNeedFind: '请输入要查找的文本',
      replaceNeedPreview: '请先预览替换结果，再确认替换',
      replaceCommitConfirm: '确认执行替换？预览后若章节有改动将要求重新预览。',
      findPlaceholder: '查找文本…',
      replacePlaceholder: '替换为…',
      matchCount: '处匹配',
      replaceOne: '替换下一处',
      replaceAll: '全部替换',
      notesToggle: '笔记/摘要',
      chapterSummaryLabel: '本章摘要',
      chapterSummaryPlaceholder: '一句话或要点概括本章核心事件…',
      chapterNotesLabel: '作者笔记（不计入正文导出）',
      chapterNotesPlaceholder: '记录灵感、待修细节或下章预告…',
      contextDrawerTitle: '关联上下文侧卡',
      linkedOutline: '关联章纲',
      linkedMemories: '本章记忆与伏笔',
      noLinkedOutline: '暂无匹配本章卷序或引用的章纲记录。',
      noLinkedMemories: '暂无以本章为来源的记忆或伏笔记录。',
      openInRecords: '前往查看',
      historyDiff: '历史与对比',
      reviewChapter: '审稿本章',
      lockChapter: '锁定章节',
      unlockChapter: '解锁章节',
      lockedNotice: '该章节已锁定，解锁后可继续编辑。',
      moveUp: '上移',
      moveDown: '下移',
      charsUnit: '字',
      parasUnit: '段',
      conflictTitle: '你与 AI 修改了同一章节，双方内容均已保留',
      conflictCompare: '查看红绿对比 Diff',
      conflictHideDiff: '收起对比',
      conflictKeepMine: '保留我的覆盖保存',
      conflictReload: '重新加载最新版',
      historyTitle: '历史版本与对比',
      historyEmpty: '暂无历史快照。每次保存或 AI 修改都会自动留痕。',
      historyVersion: '版本',
      historyRollback: '恢复此版',
      historyRolling: '恢复中…',
      historyRestored: '已恢复所选历史版本（原版已自动快照）',
      diffOldCol: '历史 / 远端版本',
      diffNewCol: '当前版本',
      diffNoChanges: '两份文本完全一致。',
      actorAuthor: '作者',
      actorAi: 'AI',
      // AI Assisted Writing & Context Pack
      aiWritingLabel: 'AI 辅助写作',
      aiTask_continue: 'AI 续写',
      aiTask_expand: 'AI 扩写',
      aiTask_polish: 'AI 润色',
      aiTask_draft: '按纲起草',
      aiTask_check: 'AI 审章',
      aiSelectionBadge: '已选片段 {n} 字',
      aiPackTitle: 'AI 写作上下文包',
      aiPackCopy: '一键复制给对话 AI',
      aiPackCopied: '已复制提示词',
      aiPackManualHint: '剪贴板不可用：请在下方提示词框中全选 (Ctrl+A) 后手动复制。',
      aiPackSyncNote: '粘贴发送到 DSH 对话 AI 后，AI 通过 novel_* 工具写回的正文或审查发现将在 5 秒内自动同步到工作台。',
      aiPackOutline: '关联章纲',
      aiPackCharacters: '登场角色',
      aiPackWorld: '世界规则',
      aiPackForeshadow: '未回收伏笔',
      aiPackTimeline: '近期时间线',
      aiPackStyles: '文风约束',
      aiPackMemory: '创作记忆',
      // Character Studio & Interactive Graph
      charSubProfiles: '角色档案',
      charSubGraph: '关系图谱',
      newCharacter: '新建角色',
      newRelation: '新增关系',
      charEmpty: '暂无角色档案，点击“新建角色”塑造第一位核心人物。',
      graphEmpty: '至少添加一位角色后即可生成交互式角色关系图谱。',
      graphHint: '点击节点高亮关联脉络并查看完整角色档案，点击连线可快速编辑关系。',
      graphAddRelFor: '为此角色新增关系',
      graphSelectedTitle: '角色详情透视',
      graphAllAffinities: '全部倾向',
      graphAllCategories: '全部分类',
      affinity_ally: '盟友',
      affinity_rival: '敌对/竞争',
      affinity_family: '亲属',
      affinity_romance: '情感',
      affinity_neutral: '中立',
      charBornYear: '生于 {y} 年',
      charAgeUnit: '岁',
      charRelationsCount: '{n} 条关系',
      relationsListTitle: '角色关系列表',
      linkedRelations: '关联人物关系',
      // World Building 4-Pillar
      worldTitle: '世界观构建',
      worldPillarAll: '全部设定',
      worldPillarSystems: '规则体系',
      worldPillarHistory: '历史纪元',
      worldPillarGeography: '地理风貌',
      worldPillarCulture: '文化与势力',
      worldCheckBtn: '检视世界观一致性',
      worldAiCheckBtn: 'AI 深度设定检视',
      worldCheckClean: '世界观设定暂无检测到禁用冲突或断裂引用。',
      worldCheckTitle: '世界观一致性检视结果',
      worldEmpty: '当前维度暂无世界观条目，点击“新建设定”构建你的故事宇宙。',
      newWorldItem: '新建设定',
      contradictionsLabel: '互斥/矛盾词',
      // Foreshadowing Kanban & Plot Outline
      plotSubKanban: '伏笔看板 (Kanban)',
      plotSubOutline: '卷章大纲与节奏',
      newForeshadow: '新建伏笔',
      foreshadowEmpty: '此阶段暂无伏笔卡片',
      foreshadowCol_planted: '已埋设',
      foreshadowCol_developing: '推进中',
      foreshadowCol_hinted: '临近揭示',
      foreshadowCol_resolved: '已揭示',
      foreshadowImp_core: '核心',
      foreshadowImp_major: '重要',
      foreshadowImp_minor: '细节',
      foreshadowOverdue: '已逾期',
      foreshadowTotal: '总伏笔',
      foreshadowMovePrev: '退回上一阶段',
      foreshadowMoveNext: '推进至下一阶段',
      foreshadowQuickResolve: '✓ 揭示',
      foreshadowTarget: '预计揭示',
      foreshadowReveal: '实际揭示',
      // Visual Timeline
      timelineTitle: '时间线管理',
      newTimelineEvent: '新增时间线事件',
      timelineEmpty: '暂无时间线事件。添加带有年份和参与角色的事件，即可自动计算角色实时年龄并排查时间悖论。',
      timelineEraCount: '纪元',
      timelineEventCount: '事件',
      timelineWarnCount: '时间异常',
      timelineDefaultEra: '未分纪元',
      timelineYearFmt: '{y} 年',
      timelineFlashback: '闪回',
      timelineDependsOn: '前置因果',
      timelineParticipants: '参与角色',
      timelinePreBirthAlert: '出生前矛盾!',
      timelineFilterAllEras: '全部纪元',
      timelineWarningsTitle: '时间线逻辑异常预警',
      timelineNoChars: '暂无角色可选（请先在角色管理中创建角色）。',
      timelineNoEvents: '暂无其他时间线事件可作为前置因果。',
      // Records, Quote Picker, Outline & Beats
      recordsQuotePicker: '从来源章节选取原文引文',
      recordsQuotePickHelp: '在下方章节正文中拖选一段逐字原文，点击“填入所选原文”快速引用。',
      recordsQuoteApply: '填入所选原文',
      recordsQuotePreview: '已选片段',
      recordsQuoteNone: '尚未在来源章节中选中文本。',
      recordsQuoteLoading: '正在加载来源章节正文…',
      recordsQuoteEmptyChapter: '所选章节暂无正文内容。',
      all: '全部',
      newItem: '新建',
      editItem: '编辑',
      saveItem: '保存',
      searchPlaceholder: '按 ID、标题或内容筛选…',
      beatsBoardTitle: '爽点与节奏看板',
      beatsPerVolume: '分卷节奏分布',
      beatsChapterCount: '章',
      beatsBeatCount: '节点',
      beatsEmpty: '暂无节奏节点。新建 beat 节点追踪铺垫章 → 计划章 → 实际发生章。',
      beatSetup: '铺垫',
      beatGoal: '计划',
      beatActual: '实际',
      beatDone: '已兑现',
      beatPlanned: '规划中',
      beatOverdue: '已延期',
      beatLate: '滞后兑现',
      beatUnscheduled: '未排期',
      beatPlanGap: '计划间隔',
      beatDelay: '兑现偏差',
      outlineEmpty: '暂无大纲记录，点击“新建”添加卷纲、章纲、场景或节奏节点。',
      // Memory & Style
      memoryMdTitle: '创作记忆 (memory.md)',
      memoryMdHint: '此处内容会自动同步至 AI 系统提示词，适合记录核心设定、写作铁律、近期节奏与伏笔决策。',
      memoryMdPlaceholder: '# 创作记忆\n- 叙事视角：\n- 核心规则：\n- 近期伏笔与注意点：',
      memorySubBrief: '创作立项',
      memorySubStyle: '文风规则',
      memorySubStory: '剧情记忆',
      onlyUnresolved: '仅未回收伏笔',
      markResolved: '标记已回收',
      reopenThread: '重开伏笔',
      enabled: '已启用',
      disabled: '已停用',
      enableRule: '启用',
      disableRule: '停用',
      resolved: '已回收',
      unresolved: '未回收',
      bookWide: '全书生效',
      sourceChapter: '来源章节',
      quoteLabel: '原文引文',
      suggestionBadge: 'AI 建议',
      bannedWords: '禁用',
      preferencesLabel: '文风偏好',
      // Search
      searchTitle: '全书检索',
      searchRun: '检索',
      searchClear: '清空',
      searchInputPlaceholder: '输入关键词检索全书正文、人物、世界观、时间线与记忆…',
      searchIdPlaceholder: '按精确 ID 定位（可选）',
      searchEmpty: '输入关键词或记录 ID 点击“检索”，支持一键跳转至对应章节或设定卡片。',
      searchNoHits: '未找到匹配结果。',
      searchResultsCount: '条匹配结果',
      searchTypeAll: '全部类型',
      searchTypeChapter: '章节正文',
      // Review, AI Findings & Publishing
      reviewTitle: '一致性检查与出版',
      reviewSubCheck: '一致性检查',
      reviewSubSearch: '全书检索',
      reviewSubExport: '导出与备份',
      reviewSection: 'AI 驱动一致性检查中心',
      reviewScopeAll: '全部章节',
      reviewRun: '运行全面一致性检查',
      reviewRunAi: '启动 AI 深度一致性审查',
      reviewClean: '全书一致性检查通过，未发现设定矛盾、角色偏差、时间异常、伏笔漏洞或文风违规。',
      reviewWarningsCount: '项问题',
      reviewStatChapters: '检查章节',
      reviewStatWarnings: '提醒总数',
      reviewStatErrors: '严重错误',
      reviewParagraph: '第 {n} 段',
      reviewKpiTotal: '总问题',
      reviewKpiWorld: '设定矛盾',
      reviewKpiCharacter: '角色偏差',
      reviewKpiTimeline: '时间逻辑',
      reviewKpiPlot: '伏笔漏洞',
      reviewKpiStyle: '文风规则',
      reviewKpiAi: 'AI 深度发现',
      reviewCatAll: '全部',
      reviewCat_world: '世界观',
      reviewCat_character: '角色',
      reviewCat_timeline: '时间线',
      reviewCat_plot: '伏笔情节',
      reviewCat_style: '文风',
      reviewCatAi: 'AI 深度发现',
      reviewAiBadge: 'AI',
      reviewSuggestion: '修改建议',
      reviewMarkResolved: '标记已解决',
      reviewReopenFinding: '重新打开',
      reviewFindingResolved: '已解决',
      reviewFindingOpen: '待处理',
      reviewNoMatches: '当前分类下暂无问题。',
      jumpTo: '定位',
      exportSection: '阅读稿与备份导出',
      exportFormatTxt: 'TXT 纯文本',
      exportFormatMd: 'Markdown',
      exportIncludeNotes: '同时导出作者笔记',
      exportPreviewBtn: '生成预览',
      exportDownloadText: '下载正文',
      exportDownloadNotes: '下载笔记',
      exportBackupJson: '导出 JSON 书包备份',
      exportAllVolumes: '全部卷',
      exportStartOrder: '起始章',
      exportEndOrder: '结束章',
      exportEmptyPreview: '点击“生成预览”检查导出效果，或直接导出 JSON 书包。',
      // Fields
      fieldType: '类型',
      fieldTitle: '标题 / 名称',
      fieldText: '内容详情',
      fieldVolume: '卷号',
      fieldOrder: '顺序',
      fieldGoal: '目标',
      fieldConflict: '冲突',
      fieldTurn: '转折',
      fieldHook: '章末悬念',
      fieldSetup: '铺垫章',
      fieldBeatGoal: '计划兑现章',
      fieldActual: '实际发生章',
      fieldAlias: '别名 / 称号',
      fieldRole: '身份 / 阵营',
      fieldAge: '年龄描述',
      fieldBirthYear: '出生年份（数字，联动时间线自动算龄）',
      fieldAppearance: '外貌描写',
      fieldPersonality: '性格特征',
      fieldBackstory: '背景故事',
      fieldMotivation: '核心动机',
      fieldGrowth: '成长弧线',
      fieldTags: '标签（逗号或换行分隔）',
      fieldEndpoint1: '人物 A',
      fieldEndpoint2: '人物 B',
      fieldRelCategory: '关系分类（如 师徒/同门/血缘）',
      fieldAffinity: '关系倾向',
      fieldEra: '纪元 / 时代',
      fieldRegion: '地域 / 位置',
      fieldScope: '适用范围 / 边界',
      fieldContradictions: '矛盾关键词 / 互斥设定（每行一项）',
      fieldForeshadowStatus: '伏笔阶段',
      fieldImportance: '重要程度',
      fieldTargetChapter: '预计揭示章',
      fieldRevealChapter: '实际揭示章',
      fieldYear: '年份（整数）',
      fieldDateLabel: '日期 / 节气标注',
      fieldLocation: '发生地点',
      fieldFlashback: '标记为闪回 / 插叙事件（不触发章节倒序警报）',
      fieldParticipants: '参与角色（多选，自动计算实时年龄）',
      fieldDependsOn: '前置因果事件（多选，自动检测因果倒置）',
      fieldRefs: '关联记录 ID（逗号或换行分隔）',
      fieldGenre: '题材',
      fieldAudience: '目标读者',
      fieldLength: '目标篇幅',
      fieldPov: '叙事视角',
      fieldBan: '禁用表达 / 禁写项（每行一项）',
      fieldPreferences: '偏好设置（JSON，如 {"pov":"第一人称"}）',
      fieldSource: '来源章节 / 作用章节',
      fieldQuote: '原文引文',
      fieldEnabled: '启用该规则',
      fieldResolved: '已回收',
      fieldSuggestion: '标记为 AI 建议',
      noneOption: '不限定 / 无',
      // Record Types (23 + chapter)
      type_volume: '卷纲',
      type_outline: '章纲',
      type_scene: '场景',
      type_plan: '计划',
      type_beat: '节奏节点',
      type_character: '人物',
      type_relation: '关系',
      type_rule: '世界规则',
      type_place: '地理风貌',
      type_faction: '势力组织',
      type_ability: '能力体系',
      type_history: '历史纪元',
      type_culture: '文化风俗',
      type_timeline: '时间线事件',
      type_brief: '创作立项',
      type_idea: '创意灵感',
      type_style: '文风规则',
      type_summary: '剧情摘要',
      type_event: '关键事件',
      type_fact: '事实设定',
      type_state: '人物状态',
      type_thread: '伏笔',
      type_note: '笔记',
      type_chapter: '章节正文',
      errNetwork: '无法连接到小说引擎服务，请稍后重试。',
      errTitleRequired: '请填写标题。',
      errBadJson: 'JSON 格式无效，请检查内容。',
      noBookOpen: '请先在书架选择或创建一部作品。',
      close: '关闭',
      // F02/F05/F07/F09/F10/F11/F12/F14/F15/F17/F18/F19/F21/F22/F23/F24/F25/F26/F27/F28/F29
      packBudgetPlaceholder: '预算字数（可选）',
      packSourcesLabel: '来源清单',
      packOmittedLabel: '超预算省略',
      packVersionLabel: '版本',
      // Protected Spans (F24) & Impact Preview
      protectBtn: '手写保护',
      protectTitle: '手写段落保护区间',
      protectEmpty: '当前章节暂无手写保护区间。拖选正文后点击“保护当前选区”可防止批量覆盖。',
      protectCurrentSel: '当前选区',
      protectAddSel: '保护当前选区',
      protectAddRange: '添加区间',
      protectStartLabel: '起始字位',
      protectEndLabel: '结束字位',
      protectLabelPlaceholder: '备注标签（如：核心独白）',
      protectSaved: '已更新手写保护区间',
      protectBadge: '{n} 处手写保护',
      impactTitle: '变更影响预览',
      impactDesc: '删除或修改前已计算受影响的章纲、正文、关系、时间线与记忆，请核对后确认。',
      impactAffectedCount: '受影响记录 {n} 项',
      impactNoAffected: '未检测到引用该项的其他章节或设定记录。',
      impactDigestLabel: '预览摘要',
      impactConfirmDelete: '确认删除',
      // Candidate Drafts & Multi-Branch Trials (F05/F07/F08/F15)
      draftsBtn: '候选稿与分支',
      draftsTitle: '候选稿与多分支试写',
      draftProposeBtn: '提交当前正文为候选稿',
      draftTitlePlaceholder: '候选稿标题（如：第1章 方案A）',
      draftBranchPlaceholder: '分支标签（如：热血版/悬疑版）',
      draftFilterAll: '全部状态',
      draftStatus_pending: '待审',
      draftStatus_approved: '已批准',
      draftStatus_rejected: '已拒绝',
      draftStatus_superseded: '已替代',
      draftEmpty: '暂无候选草稿。可将当前正文提交为候选稿，或由八助手任务生成候选成果。',
      draftCompareBtn: '对比所选分支 ({n})',
      draftCompareTitle: '多分支方案对比',
      draftSameBase: '同基线对比',
      draftDiffBase: '基线不同（请先变基）',
      draftConflictsTitle: '分支冲突项',
      draftNoConflicts: '所选分支无目标冲突。',
      draftStaleBadge: '基线已变化 · 需变基',
      draftBaselineLabel: '基线版本',
      draftParentLabel: '关联原稿',
      draftDepsLabel: '上游依赖',
      draftProseDiffs: '正文差异',
      draftMemoryDiffs: '记忆与设定差异',
      draftApproveAll: '批准整稿',
      draftApproveSelected: '仅采纳勾选 ({n})',
      draftRejectBtn: '拒绝',
      draftRejectReasonPlaceholder: '拒绝或重写原因（可选）',
      draftRewriteBtn: '要求重写',
      draftRewriteTextPlaceholder: '输入重写后的候选正文，提交后将生成关联新稿并保留原稿留痕…',
      draftRewriteSubmit: '生成关联新稿',
      draftRebaseBtn: '重新变基',
      draftDropDepsLabel: '解除失效上游依赖',
      draftProposedOk: '已生成候选草稿',
      draftApprovedOk: '候选稿已批准并原子写入正式版本',
      draftRejectedOk: '已拒绝候选稿（正式版本未改变）',
      draftRewrittenOk: '已生成关联新稿，原稿保留且不可误批',
      draftRebasedOk: '候选稿已完成变基并重算差异',
      // Character Interview (F27)
      charSubInterview: '角色访谈',
      interviewTitle: '时间点与保密隔离角色访谈',
      interviewSelectChar: '选择访谈角色',
      interviewTimeChapter: '截止章节时间点',
      interviewTimeYear: '截止年份（可选）',
      interviewQuestionPlaceholder: '向角色提问（系统将自动屏蔽该时间点之后的剧情与角色未知的秘密）…',
      interviewCustomAnswerPlaceholder: '自定义角色回应（可选，留空由引擎基于已知上下文生成）',
      interviewAskBtn: '发起访谈',
      interviewKnownBadge: '已知线索 {n} 条',
      interviewExcludedBadge: '已屏蔽秘密/未来信息 {n} 条',
      interviewEvidenceBroken: '支撑证据已失效',
      interviewAdoptedBadge: '已采纳',
      interviewAdoptBtn: '采纳到情节',
      interviewAdoptSuccess: '已将访谈建议采纳为情节记录',
      interviewEmpty: '暂无访谈记录。选择角色与故事时间点即可开始安全访谈。',
      // World Custom Type Plugins (F12)
      worldPillarCustom: '自定义类型',
      customTypeDisabledBadge: '插件已停用（仅保留读取）',
      // Memory History, F02 Confirm, F23 Global Style & Scenario Test
      memoryHistoryBtn: '历史与回滚',
      memorySubGlobalStyle: '全局文风规则',
      memorySubStyleTest: '场景规则测试',
      confirmSuggestionBtn: '确认采纳为正式默认',
      confirmSuggestionOk: '已确认为正式默认立项设定',
      modelSuggestionBadge: '模型建议',
      globalStyleTitle: '全局文风规则库',
      globalStyleNew: '新建全局规则',
      globalStyleEmpty: '暂无全局文风规则。全局规则将跨作品生效并参与场景冲突检测。',
      globalStyleSceneLabel: '适用场景标签（如：战斗/对白/心理，留空全局）',
      globalStyleReplacementsLabel: '替换建议映射（JSON，如 {"突然":"骤然"}）',
      globalStyleContradictionsLabel: '互斥规则 ID（每行一项）',
      styleTestTitle: '交互式场景文风规则测试',
      styleTestSamplePlaceholder: '粘贴或输入测试片段，查看生效规则、规则版本、冲突解释、命中定位与修订红绿对比…',
      styleTestScenePlaceholder: '测试场景标签（可选，如：战斗）',
      styleTestRunBtn: '运行场景规则测试',
      styleTestRuleVersion: '规则版本',
      styleTestActiveRules: '生效规则',
      styleTestConflicts: '规则冲突',
      styleTestHits: '命中定位',
      styleTestNoHits: '测试文本未命中任何禁用表达。',
      styleTestDiffTitle: '建议修订对比',
      // Module 7: Agents, Skills, Director, Models & Usage (F10/F21/F22/F28/F29)
      agentsSubStaff: '八助手分工',
      agentsSubSkills: 'Skill 管理',
      agentsSubDirector: '任务与多章导演',
      agentsSubModels: '模型路由与用量',
      staffTitle: '八助手分工与权限配置',
      staffHint: '配置只能收窄权限：总编剧与审稿始终为只读报告角色，所有写入角色仅提交候选成果，无审批权。',
      staffReadOnlyBadge: '只读报告',
      staffCandidateWriteBadge: '候选写入',
      staffReadOnlyCeiling: '只读角色不可放宽写权限',
      staffNameLabel: '助手显示名称',
      staffModelLabel: '绑定已测模型',
      staffSkillsLabel: '挂载 Skill ID（逗号分隔，可直接勾选下方列表）',
      staffSkillPickerLabel: '可用 Skill 选择（勾选即挂载到该助手）',
      staffSkillPickerEmpty: '当前作品与全局库暂无 Skill，请先到「Skill 管理」添加或从 GitHub 导入。',
      staffAllowWriteLabel: '允许提交候选变更',
      staffSavedOk: '已保存助手配置',
      skillsTitle: '显式白名单 Skill 管理',
      skillsHint: '仅加载作者显式允许的本地 SKILL.md、GitHub 导入的 SKILL.md 或内联提示，不执行脚本，不扩大数据权限。',
      skillsAddBtn: '添加 Skill',
      skillsSaveAllBtn: '保存全部 Skill',
      skillsAssembleTitle: '预览角色提示装配',
      skillsAssembleBtn: '预览装配结果',
      skillsIdLabel: 'Skill ID',
      skillsNameLabel: '名称',
      skillsModePath: '本地 SKILL.md 路径',
      skillsModeInline: '内联提示词',
      skillsPathPlaceholder: '/abs/path/to/SKILL.md',
      skillsInlinePlaceholder: '输入写作方法与输出格式要求（禁止包含凭据）…',
      skillsRolesLabel: '绑定角色（留空则全角色可用）',
      skillsStatusOk: '就绪',
      skillsStatusMissing: '缺失',
      skillsStatusError: '异常',
      skillsSavedOk: '已保存 Skill 列表',
      skillsEmpty: '暂无已配置的 Skill。',
      skillsNoBookHint: '当前未选择作品：可直接从 GitHub 导入或创建自定义 Skill 到全局库；打开或新建作品后可一键绑定。',
      skillsConfiguredTitle: '当前作品的 Skill 列表',
      skillsGithubTitle: '从 GitHub 导入 Skill',
      skillsGithubHint: '支持 github.com/owner/repo、/tree/<ref>/<dir>、/blob/<ref>/<file> 或 raw.githubusercontent.com 地址；仅下载 SKILL.md 文本保存到本地受管目录，不执行仓库内脚本。导入后自动绑定到当前作品并同步到 DSH Skill 目录。',
      skillsGithubUrlLabel: 'GitHub 仓库或 SKILL.md 地址',
      skillsGithubUrlPlaceholder: 'https://github.com/ExplosiveCoderflome/ani-book-skill',
      skillsGithubIdLabel: '自定义 Skill ID（可选）',
      skillsGithubNameLabel: '显示名称（可选，默认读取 SKILL.md）',
      skillsGithubRefLabel: '分支 / Tag / Commit（可选）',
      skillsGithubSubpathLabel: '子目录或文件路径（可选）',
      skillsGithubImportBtn: '从 GitHub 导入',
      skillsGithubImporting: '正在下载 SKILL.md…',
      skillsGithubImported: '已导入 Skill',
      skillsGithubFailed: '导入失败',
      skillsGithubSourceLabel: '来源',
      skillsGithubCommitLabel: '提交',
      skillsGithubUpdateBtn: '从 GitHub 更新',
      skillsCustomTitle: '自定义添加 Skill',
      skillsCustomHint: '自定义填写名称与提示词内容，或指定本地 SKILL.md 绝对路径。内联内容会保存为受管 SKILL.md 并同步到 DSH Skill 目录。',
      skillsCreateCustomBtn: '创建自定义 Skill',
      skillsDescriptionLabel: '描述（可选）',
      skillsLibraryTitle: '全局 Skill 库',
      skillsLibraryHint: '已导入或自定义的 Skill 保存在本地受管目录，可附加到任意作品，并自动同步到 DSH Skill 目录。',
      skillsLibraryEmpty: '暂无受管的全局 Skill。',
      skillsAttachBtn: '添加到当前作品',
      skillsAttachedBadge: '已绑定当前作品',
      skillsRemoveManagedBtn: '从全局库删除',
      skillsRemoveManagedConfirm: '确认从全局库删除？',
      skillsLibraryDeleteOk: '已从全局库删除',
      skillsAttachOk: '已添加到当前作品',
      skillsSourceGithub: 'GitHub',
      skillsSourceCustom: '自定义',
      directorStartTitle: '启动创作任务 / 多章导演',
      directorSingleMode: '单章任务',
      directorMultiMode: '多章导演任务',
      directorTargetChapter: '目标章节',
      directorWriteMode: '写作模式',
      directorModeDraft: '新写起草',
      directorModeContinue: '续写',
      directorModeExpand: '扩写',
      directorModePolish: '润色改写',
      directorEditFlow: '启用编辑润色复审链路（写作→审稿→编辑→审稿→记忆管理）',
      directorSelectChapters: '选择章节范围（按序冻结）',
      directorStageMode: '执行节奏',
      directorStageStaged: '逐阶段确认 (staged)',
      directorStageAuto: '自动生成候选稿 (auto)',
      directorCandidateChain: '作者明确允许：同批试写引用前章候选稿（记录依赖）',
      directorGoalPlaceholder: '本轮创作目标、冲突要求或修改要点…',
      directorBudgetChapter: '单章用量限额',
      directorBudgetTask: '整次任务限额',
      directorStartBtn: '启动任务',
      directorTaskListTitle: '创作任务列表',
      directorNoTasks: '暂无创作任务。在上方配置单章或多章范围后启动。',
      directorInspectBtn: '检查点',
      directorPauseBtn: '暂停',
      directorResumeBtn: '恢复继续',
      directorStageConfirmBtn: '阶段确认并继续',
      directorBudgetResumeTitle: '触发用量限额，请确认新额度后从检查点继续',
      directorBudgetResumeBtn: '确认新额度并恢复',
      directorRetryBtn: '重试当前步',
      directorCancelBtn: '取消任务',
      directorCopyPromptBtn: '复制步骤提示给对话 AI',
      directorPromptCopied: '已复制当前步骤协作提示',
      directorCheckpointTitle: '任务检查点与流水线',
      directorNextStep: '下一待执行步骤',
      directorTicketLabel: '一次性票据',
      directorDraftsProduced: '产出候选稿',
      directorStartedOk: '任务已启动',
      modelsTitle: '已测试模型白名单',
      modelsHint: '配置通过测试的可用模型，八助手路由将校验所选模型是否在已测列表中。',
      modelsAddPlaceholder: '输入模型名称（如 deepseek-chat）',
      modelsAddBtn: '添加模型',
      modelsSaveBtn: '保存已测模型',
      modelsSavedOk: '已保存模型列表',
      usageTitle: '调用用量与限额账本',
      usageFilterTask: '按任务 ID 筛选',
      usageFilterRole: '按角色筛选',
      usageQueryBtn: '查询用量',
      usageKnownTotal: '已知总用量',
      usageKnownCost: '已知总费用',
      usageUnknownCount: '缺失/未知条目',
      usageEntryCount: '调用总次数',
      usageEmpty: '当前筛选条件下暂无调用记录。',
      // Module 8: Workshop (Wizard F18, Legacy F19, Reference F14, Short F25, Plugins F12/F17)
      workshopSubWizard: '开书向导',
      workshopSubLegacy: '旧稿接续',
      workshopSubReference: '参考书研究',
      workshopSubShort: '短篇与衍生',
      workshopSubPlugins: '类型与可执行插件',
      workshopSubLibraries: '模板与样本库',
      libTitle: '提示词模板 · 题材模板 · 跨书样本库',
      libHint: '管理 AI 任务的提示词模板（版本化/可回滚/启停）、可选题材故事模式，以及可跨书复用的角色/设定样本。',
      libTabPrompts: '提示词模板',
      libTabGenres: '题材模板',
      libTabSamples: '跨书样本',
      libPromptsEmpty: '还没有提示词模板。新建一个后，对应任务的 AI 调用会追加此模板内容。',
      libPromptName: '模板名称',
      libPromptTask: '适用任务',
      libPromptRole: '适用角色（可选，留空适用全部）',
      libPromptGenre: '适用题材（可选）',
      libPromptContent: '模板内容（支持 {{task}} {{role}} {{agentName}} {{description}} {{genre}} {{instruction}} {{context}} {{selection}} {{chapterTitle}} {{bookTitle}} 等占位符）',
      libPromptSave: '保存模板',
      libPromptToggle: '启用/停用',
      libPromptRollback: '回滚到上一版本',
      libPromptDelete: '删除模板',
      libPromptSaved: '提示词模板已保存',
      libPromptDeleted: '提示词模板已删除',
      libPromptRolledBack: '已回滚为新版本',
      libPromptEdit: '编辑',
      libPromptVersions: '版本',
      libTaskContinue: '续写',
      libTaskExpand: '扩写',
      libTaskPolish: '润色',
      libTaskReview: '审稿',
      libTaskDiscussion: 'AI 讨论',
      libTaskRoundtable: '多智能体圆桌',
      libTaskProposal: '方案生成',
      libGenresEmpty: '暂无题材模板。',
      libGenreName: '题材模板名称',
      libGenreTag: '题材',
      libGenreSummary: '故事模式概要',
      libGenreStructure: '结构阶段（每行一项）',
      libGenreTropes: '常见桥段（每行一项）',
      libGenreArchetypes: '人物原型（每行一项）',
      libGenrePacing: '节奏建议',
      libGenreSave: '保存自定义题材模板',
      libGenreApply: '作为建议写入立项',
      libGenreApplied: '已作为建议写入立项，需在「同意」后才会进入默认约束',
      libGenreDelete: '删除',
      libGenreBuiltinBadge: '内置',
      libGenreCustomBadge: '自定义',
      libSampleKind: '样本类型',
      libSampleRecord: '从当前作品记录保存为样本',
      libSampleSave: '保存为样本',
      libSampleSaved: '已保存到跨书样本库',
      libSampleCopy: '复制到当前作品',
      libSampleCopied: '已复制到当前作品（生成新 ID）',
      libSampleDelete: '删除样本',
      libSamplesEmpty: '还没有跨书样本。可从当前作品的角色/设定记录保存，或之后在下方管理。',
      libNeedBook: '需要先打开或创建一部作品。',
      libConfirmDelete: '确认删除？',
      wizardTitle: '开书向导与自由协作',
      wizardModeGuided: '分步引导',
      wizardModeFree: '自由协作',
      wizardInspirationPlaceholder: '输入你的核心灵感、世界设想或一句话脑洞…',
      wizardAuthRefsLabel: '引用已授权参考书（可选）',
      wizardGenerateBtn: '生成 3 套开书方案',
      wizardSaveManualBtn: '保存手改内容',
      wizardApplyBtn: '应用选中方案',
      wizardNoTrendNotice: '无外部平台数据时不编造热度排名，以下方案仅基于你的灵感与授权研究笔记生成。',
      wizardManualTitleLabel: '手改书名',
      wizardManualConflictLabel: '手改核心冲突',
      wizardManualAudienceLabel: '手改读者定位',
      wizardManualHookLabel: '手改开篇卖点',
      wizardSavedOk: '已保存手改与模式（切换不丢失）',
      wizardAppliedOk: '已将选中方案写入立项草稿',
      legacyTitle: '本人旧稿导入与分批抽取',
      legacyRawPlaceholder: '粘贴旧稿全文（支持“第一卷 / 第一章”或“Volume 1 / Chapter 1”自动识别卷章边界）…',
      legacyPreviewBtn: '预览卷章切分',
      legacyJobIdPlaceholder: '导入作业 ID（可选，中断续跑防重复建章）',
      legacyImportBtn: '确认导入章节',
      legacyExtractBtn: '分批抽取人物/规则/事件/伏笔',
      legacyNoAutoMergeHint: '同名人物永不自动合并，每条候选均可回查来源章节与原文片段。',
      legacySaveCandidateBtn: '保存为设定',
      legacyImportedSummary: '已导入 {imp} 章，跳过重复 {skip} 章（作业 {job}）',
      legacyCandidateSaved: '已将候选资料保存至正式设定',
      refTitle: '只读参考书研究库',
      refImportTitle: '导入只读参考书',
      refTitlePlaceholder: '参考书名',
      refAuthorPlaceholder: '作者（可选）',
      refSourcePlaceholder: '出处说明（可选）',
      refContentPlaceholder: '粘贴参考文本（导入后默认保持只读）…',
      refImportBtn: '导入参考书',
      refReadOnlyBadge: '只读参考书',
      refAuthorizedBadge: '已授权本书',
      refUnauthorizedBadge: '未授权',
      refAuthorizeBtn: '授权本书研究',
      refRevokeBtn: '撤权并清缓存',
      refCompareTitle: '多参考书对比研究（笔记与正式设定分离）',
      refFocus_characters: '人物塑造',
      refFocus_pacing: '节奏推进',
      refFocus_structure: '叙事结构',
      refKeywordPlaceholder: '聚焦关键词（可选）',
      refCompareBtn: '运行对比分析',
      refSeparatedBadge: '独立研究笔记 · 不污染正式设定',
      refEmpty: '暂无参考书资料。',
      shortTitle: '短篇分段创作与长篇衍生',
      shortTargetWordsLabel: '目标总字数',
      shortSegCountLabel: '分段数',
      shortEndingLabel: '预定结局',
      shortEndingPlaceholder: '描述短篇最终收束与反转结局…',
      shortSavePlanBtn: '保存计划草稿',
      shortConfirmPlanBtn: '确认短篇计划',
      shortConfirmedBadge: '计划已确认',
      shortUnconfirmedBadge: '待确认（改篇幅需重新确认）',
      shortSaveSegBtn: '保存本段',
      shortReviewBtn: '全篇复核',
      shortExportBtn: '连续导出（无内部段号）',
      shortDeriveTitle: '由此短篇衍生新建长篇（不改动原短篇）',
      shortDeriveTitlePlaceholder: '新长篇书名',
      shortDeriveBtn: '衍生新建长篇',
      shortDeriveOpenBtn: '打开新长篇',
      shortReadyExport: '已就绪可连续导出',
      shortNotReadyExport: '仍有未完成段落或计划未确认',
      pluginsTypeTitle: '声明式自定义类型插件 (F12)',
      pluginsTypeSlugLabel: '类型标识 (如 artifact)',
      pluginsTypeLabelField: '显示名称 (如 法宝神器)',
      pluginsTypeFieldsLabel: '字段 Schema JSON（如 {"grade":{"type":"string","required":true}}）',
      pluginsTypeRolesLabel: '允许提交的助手角色',
      pluginsTypeRegisterBtn: '注册类型插件',
      pluginsExecTitle: '受控可执行插件 (F17)',
      pluginsExecIdLabel: '插件 ID',
      pluginsExecVerLabel: '版本',
      pluginsExecKindLabel: '扩展点',
      pluginsExecCmdLabel: '可执行命令',
      pluginsExecArgsLabel: '参数（空格分隔）',
      pluginsExecTimeoutLabel: '超时 (ms)',
      pluginsExecInstallBtn: '授权安装插件',
      pluginsExecRunBtn: '运行只读插件',
      pluginsExecOutputTitle: '插件隔离执行结果与诊断',
      pluginsEmpty: '暂无已注册插件。',
      // Module 9: Review Upgrades, Snapshots & Backups (F09/F11)
      reviewSubSnapshots: '全书快照与回滚',
      reviewScopeDraftPrefix: '候选稿',
      reviewUnverified: '待核实',
      snapshotsTitle: '全书版本快照与预览回滚',
      snapshotLabelPlaceholder: '快照备注（如：第一卷定稿前）',
      snapshotCreateBtn: '创建全书快照',
      snapshotPreviewBtn: '预览回滚差异',
      snapshotConfirmRollbackBtn: '确认执行回滚',
      snapshotRollbackDone: '已完成全书回滚（回滚前状态已自动快照保留）',
      snapshotsEmpty: '暂无全书快照。点击“创建全书快照”留存可回滚版本。',
      backupsTitle: '整库备份与独立书库恢复',
      backupLabelPlaceholder: '备份标签（可选）',
      backupCreateBtn: '创建整库备份',
      backupTargetDirPlaceholder: '独立恢复目录绝对路径（留空则恢复为当前库内新书）',
      backupRestoreBtn: '恢复到独立书库',
      backupRestoredOk: '已安全恢复备份（{n} 部作品，未覆盖原书）',
      backupsEmpty: '暂无整库备份。',
      searchBudgetPlaceholder: '预算字数（可选）',
      searchVersionPlaceholder: '版本（official 或快照号）',
      createFirstBookCta: '新建第一本作品',
      openBookshelfCta: '打开书架',
      noBookSelectedEmptyHint: '当前书库还没有作品。点击下方新建你的第一部小说，即可在本模块开始创作；你也可以直接使用开书向导、参考书库、插件、全局文风或整库备份等跨作品工具。',
      noBookSelectedPickHint: '当前尚未打开作品。请从下方或左侧下拉菜单选择一部作品，或新建作品以进入该模块。',
      noBookQuickOpen: '直接打开已有作品',
      openGlobalStyleCta: '前往全局文风规则',
      openBackupsCta: '前往整库备份与恢复',
      bookRequiredForAction: '提示：当前未打开作品，书内授权与对比操作需先打开或新建一部作品。',
      wizardCreateFromPitchBtn: '据此新建作品',
    }

    const en = {
      title: 'Novel Workbench',
      guideDesc: 'Write alongside chat: bookshelf, direct chapters, AI writing, character graph, world building, foreshadow kanban, timeline & consistency check',
      studioBadge: 'Direct Write · Live AI Sync',
      sidebarNavLabel: 'Studio navigation',
      collapseSidebar: 'Collapse sidebar',
      expandSidebar: 'Expand sidebar',
      toggleDrawer: 'Open navigation drawer',
      closeDrawer: 'Close navigation drawer',
      navHome: 'Bookshelf',
      navGroupCreate: 'Create',
      navGroupLore: 'World & Lore',
      navGroupTools: 'Agents & Tools',
      navChapters: 'Writing & Drafts',
      navCharacters: 'Characters & Interview',
      navWorld: 'World Building',
      navPlot: 'Foreshadow & Plot',
      navTimeline: 'Timeline',
      navMemory: 'Memory & Style',
      navAgents: 'Assistants & Skills',
      navSkills: 'Skill Management',
      navDiscussion: 'Ideation & Outline',
      welcomeModDiscussion: 'Chat with AI from a single idea, shape story directions, characters and outline, then generate a first draft',
      welcomeModCanvas: 'Draft plot direction with draggable cards, links, notes and multi-page canvases linked to characters, settings and AI discussion',
      welcomeDiscussionCtaTitle: 'Talk through your story idea with AI first',
      welcomeDiscussionCtaHint: 'No need to name the book yet. Start from an image, a line of dialogue, or a dilemma; after a few rounds, turn it into a title, characters, worldbuilding and volume/chapter outline.',
      welcomeDiscussionCtaBtn: 'Start ideation chat',
      discussionTitle: 'Ideation & Outline Discussion Room',
      discussionHint: 'Start from an idea and talk with AI without rushing to name the book; when ready, generate a structured ideation proposal or outline revision suggestions and apply them only after your confirmation.',
      discussionDesc: 'Start from a single idea and chat with AI to shape story directions, characters, worldbuilding and volume/chapter outlines; also discuss and revise an existing outline.',
      discussionKindIdeation: 'Story Ideation',
      discussionKindOutline: 'Outline Discussion',
      discussionNewThread: 'New Discussion',
      discussionThreadsTitle: 'Discussion History',
      discussionThreadsEmpty: 'No discussions yet. Write your first idea to begin.',
      discussionEmptyTitle: 'What story do you want to write?',
      discussionEmptyHint: 'Start with just an image, a line of dialogue, a person or a dilemma; you do not need a book title yet. Tell AI what you most want to write right now.',
      discussionIdeaPlaceholder: 'e.g. A funeral makeup artist who can hear the last words of the dead finds her own name in the memory of an unidentified body…',
      discussionMessagePlaceholder: 'Keep talking with AI about your idea, characters, conflict or outline…',
      discussionSendBtn: 'Send to AI',
      discussionSending: 'AI is thinking…',
      discussionStarter1: 'I only have an image or a line',
      discussionStarter1Prompt: 'I have an image or a line of dialogue but no complete story yet. Do not name it yet; first ask me 3 key questions and help me expand this image into a story direction with conflict.',
      discussionStarter2: 'Give me two contrasting directions',
      discussionStarter2Prompt: 'I have not decided on a specific story yet. Based on the feeling I give you next, offer two very different story directions and compare their appeal and risks.',
      discussionStarter3: 'Sharpen the protagonist & conflict',
      discussionStarter3Prompt: 'Help me sharpen the protagonist’s desire, flaw, secret and core conflict. Do not rush to name the book; first offer several different motivation/conflict combinations.',
      discussionStarter4: 'Discuss problems in my outline',
      discussionStarter4Prompt: 'Using the current volume/chapter outline of this work, discuss what most needs adjustment and give concrete, actionable revision suggestions.',
      discussionProposalBtn: 'Generate proposal from discussion',
      discussionProposalBusy: 'AI is organizing the proposal…',
      discussionProposalIdeationBtn: 'Organize into story ideation outline',
      discussionProposalOutlineBtn: 'Generate outline revision suggestions',
      discussionProposalReady: 'Proposal generated. Review it before deciding whether to apply.',
      discussionProposalTitle: 'Reviewable Proposal',
      discussionProposalPremise: 'Premise',
      discussionProposalConflict: 'Core Conflict',
      discussionProposalGenre: 'Genre',
      discussionProposalAudience: 'Target Audience',
      discussionProposalThemes: 'Themes',
      discussionProposalCharacters: 'Characters',
      discussionProposalWorld: 'Worldbuilding',
      discussionProposalVolumes: 'Volume & Chapter Outline',
      discussionProposalForeshadow: 'Foreshadowing & Payoff',
      discussionProposalChanges: 'Suggested Changes',
      discussionProposalNoChanges: 'This proposal contains no structural changes.',
      discussionApplyCreateBookBtn: 'Apply & Create New Book',
      discussionApplyToBookBtn: 'Write to Current Book',
      discussionApplyOutlineBtn: 'Apply Changes to Current Book',
      discussionApplyNeedBook: 'Open or create a book first to apply outline revision suggestions.',
      discussionAppliedNewBook: 'Proposal applied and a new book was created',
      discussionAppliedOk: 'Proposal applied to the current book',
      discussionDeleteThread: 'Delete Discussion',
      discussionDeleteConfirm: 'Delete this discussion thread?',
      discussionTitleLabel: 'Book Title / Proposal Title',
      discussionMessagesEmpty: 'Send the first message to start ideating with AI.',
      discussionRoleUser: 'You',
      discussionRoleAi: 'AI Co-writer',
      discussionProposalPendingBadge: 'Pending Review',
      discussionProposalAppliedBadge: 'Applied',
      discussionChangeAdd: 'Add',
      discussionChangeUpdate: 'Update',
      discussionChangeDelete: 'Delete',
      discussionAppliedChanges: 'Applied to book',
      discussionThreadProposalBadge: 'Proposal',
      discussionOutlineNeedBook: 'No book selected: open or create a book to discuss and revise its volume/chapter outline here.',
      navLogic: 'Logic Relations',
      navCanvas: 'Story Canvas',
      canvasTitle: 'Story Canvas',
      canvasHint: 'Lay out ideas, plot, characters, settings, foreshadowing and open questions: drag cards, connect links, write sticky notes and annotations, and create more pages when one is not enough.',
      canvasDesc: 'Draft plot, characters and world relationships on draggable cards, links, notes and multi-page canvases.',
      canvasPageLabel: 'Current Canvas',
      canvasNewPage: 'New Canvas',
      canvasDeletePage: 'Delete Canvas',
      canvasDeleteConfirm: 'Delete the current canvas page?',
      canvasPageTitlePlaceholder: 'e.g. Main Plot / Finale Simulation',
      canvasAddCard: 'New Card',
      canvasAddNote: 'New Note',
      canvasImportBtn: 'Import from Book',
      canvasAutoLayout: 'Auto Layout',
      canvasSave: 'Save Canvas',
      canvasSaved: 'Saved',
      canvasSaving: 'Saving…',
      canvasUnsaved: 'Unsaved changes',
      canvasSelectTool: 'Select / Drag',
      canvasLinkTool: 'Link Mode',
      canvasLinkHint: 'Click a source card and then a target card to create a link',
      canvasLinkSelectTarget: 'Source selected. Click a target card (click the source again to cancel).',
      canvasLinkCreated: 'Link created',
      canvasLinkNeedTwo: 'Select a source and target card first',
      canvasZoomIn: 'Zoom In',
      canvasZoomOut: 'Zoom Out',
      canvasResetView: 'Reset View',
      canvasLoading: 'Loading canvas…',
      canvasEmpty: 'The canvas is empty. Create a card or sticky note to start plotting.',
      canvasInspectorTitle: 'Card Details',
      canvasInspectorHint: 'Select a card or link to edit. Drag cards to move them, drag empty space to pan, use the wheel to zoom.',
      canvasNodeKind: 'Card Type',
      canvasNodeTitle: 'Title',
      canvasNodeText: 'Content',
      canvasNodeTags: 'Tags (comma separated)',
      canvasNodeColor: 'Color',
      canvasNodeRecord: 'Linked Book Record (optional)',
      canvasNodeRecordNone: 'No linked record',
      canvasDeleteNode: 'Delete Card',
      canvasDeleteNodeConfirm: 'Delete this card and its links?',
      canvasLinkLabel: 'Link Label',
      canvasLinkKind: 'Link Type',
      canvasDeleteLink: 'Delete Link',
      canvasLinkInspectorTitle: 'Link Details',
      canvasStats: '{nodes} cards · {links} links',
      canvasPageCount: '{n} pages',
      canvasKindIdea: 'Idea',
      canvasKindPlot: 'Plot',
      canvasKindCharacter: 'Character',
      canvasKindWorld: 'World',
      canvasKindForeshadow: 'Foreshadow',
      canvasKindNote: 'Note',
      canvasKindDecision: 'Decision',
      canvasKindQuestion: 'Question',
      canvasKindChapter: 'Chapter',
      canvasKindTimeline: 'Timeline',
      canvasColorBlue: 'Blue',
      canvasColorGreen: 'Green',
      canvasColorPurple: 'Purple',
      canvasColorAmber: 'Amber',
      canvasColorRose: 'Rose',
      canvasColorSlate: 'Slate',
      canvasColorTeal: 'Teal',
      canvasColorPink: 'Pink',
      canvasLinkKindCausal: 'Causal',
      canvasLinkKindConflict: 'Conflict',
      canvasLinkKindDependency: 'Dependency',
      canvasLinkKindForeshadow: 'Foreshadow',
      canvasLinkKindReference: 'Reference',
      canvasLinkKindSequence: 'Sequence',
      canvasLinkKindOther: 'Other',
      canvasNewCardDefaultTitle: 'New Idea',
      canvasNewNoteDefaultTitle: 'Note',
      canvasImportDone: 'Imported {nodes} cards and {links} links from book structure',
      canvasImportEmpty: 'No structural records are available to import yet',
      canvasNodeTextPlaceholder: 'Write an idea, plot conflict, character motivation or setting detail…',
      canvasRecordLinked: 'Linked record',
      canvasInvalidSave: 'Canvas save failed',
      canvasNewFrame: 'New Frame',
      canvasGroupSelection: 'Group into Frame',
      canvasGroupNeedSelection: 'Select at least one card first',
      canvasFrameMembers: '{n} items',
      canvasCollapseFrame: 'Collapse',
      canvasExpandFrame: 'Expand',
      canvasDissolveFrame: 'Dissolve Frame (keep cards)',
      canvasFrameTitle: 'Frame Title',
      canvasFrameColor: 'Frame Color',
      canvasFrameCollapsed: 'Collapse Frame',
      canvasLassoHint: 'Shift+drag empty space to box-select; Ctrl/Cmd+S saves; Delete removes selection; Esc cancels',
      canvasExportJson: 'Export JSON',
      canvasExportSvg: 'Export SVG',
      canvasExported: 'Canvas exported',
      canvasDeleteSelected: 'Delete Selected Cards',
      canvasMultiSelected: '{n} cards selected',
      canvasFrameEmpty: 'Frame is empty; drag cards in or collapse it',
      canvasFocusOnly: 'Focus Related',
      canvasShowAll: 'Show All',
      canvasLinkFilterAll: 'All Links',
      canvasFocusHint: 'Focus mode: only the selected card, its direct neighbors and their links are shown (data unchanged)',
      canvasMenuDuplicate: 'Duplicate Card',
      canvasMenuDelete: 'Delete',
      canvasMenuGroup: 'Group into Frame',
      canvasMenuDeleteLink: 'Disconnect Link',
      canvasMenuAddIdea: 'Add Idea Card Here',
      canvasMenuAddNote: 'Add Note Here',
      logicTitle: 'Logic & Relationship Graph',
      logicHint: 'Record and audit causal, conflict, dependency and reference relations across characters, worldbuilding, outline, foreshadowing and timeline; these relations feed context prompts, reviews and AI discussions.',
      logicDesc: 'Record causal, conflict, dependency and reference relations across characters, settings, outline, foreshadowing and timeline.',
      logicAddBtn: 'New Logic Relation',
      logicRefresh: 'Refresh',
      logicFromLabel: 'Source (cause / subject)',
      logicToLabel: 'Target (effect / object)',
      logicRelationLabel: 'Relation Label',
      logicRelationLabelPlaceholder: 'e.g. The protagonist’s obsession causes…',
      logicCategoryLabel: 'Relation Type',
      logicCategoryCausal: 'Causal',
      logicCategoryConflict: 'Conflict',
      logicCategoryDependency: 'Dependency',
      logicCategoryForeshadow: 'Foreshadow',
      logicCategoryAlignment: 'Alignment',
      logicCategoryOther: 'Other',
      logicNoteLabel: 'Notes (optional)',
      logicSaveBtn: 'Save Relation',
      logicSavedOk: 'Logic relation saved',
      logicDeletedOk: 'Logic relation deleted',
      logicDeleteConfirm: 'Delete this logic relation?',
      logicEmpty: 'No logic relations yet. Connect two nodes to record a causal or conflict link.',
      logicNoMatch: 'No matching relations.',
      logicNodes: 'Nodes',
      logicEdges: 'Relations',
      logicRelations: 'Explicit Relations',
      logicMissingEndpoints: 'Missing Endpoints',
      logicMissingBadge: 'Missing Endpoint',
      logicEdgeRelation: 'Explicit Relation',
      logicEdgeReference: 'Reference',
      logicEdgeSource: 'Source Chapter',
      logicEdgeTarget: 'Target Chapter',
      logicEdgeReveal: 'Reveal Chapter',
      logicEdgeDependsOn: 'Depends On',
      logicEdgeSetup: 'Setup Chapter',
      logicEdgeGoal: 'Goal Chapter',
      logicEdgeActual: 'Actual Chapter',
      logicGroupAll: 'All',
      logicGroupCharacter: 'Characters',
      logicGroupWorld: 'World',
      logicGroupStory: 'Story Structure',
      logicGroupTimeline: 'Timeline',
      logicGroupThread: 'Foreshadow',
      logicGroupNote: 'Notes',
      logicNodeDegree: 'Links',
      logicFilterPlaceholder: 'Search nodes, relation labels or notes…',
      logicAddNeedNodes: 'At least two nodes (for example two characters or two settings/chapters) are needed to create a relation.',
      logicFromToSame: 'Source and target cannot be the same.',
      logicNeedLabel: 'Enter a relation label.',
      logicTarget: 'Target',
      discussionModeSingle: 'Single AI',
      discussionModeRoundtable: 'Multi-agent Roundtable',
      discussionRoundtableHint: 'Choose 2–4 configured assistants to speak in turn from their own responsibilities; they use the book context, authorized Skills and previous speakers to add or challenge ideas.',
      discussionRoundtableRoles: 'Roundtable Assistants (2–4)',
      discussionRoundtableSendBtn: 'Start Multi-agent Discussion',
      discussionRoundtableSending: 'Multi-agent discussion in progress…',
      discussionRoundtableNeedRoles: 'Select at least 2 assistants for a roundtable.',
      discussionRoundtableMaxRoles: 'Select at most 4 assistants.',
      discussionRoundtableBadge: 'Roundtable',
      navWorkshop: 'Studio Workshop',
      navReview: 'Review & Versions',
      refresh: 'Refresh',
      loading: 'Loading…',
      noBooks: 'No books yet. Create your first novel above to start writing.',
      selectBookPlaceholder: 'Select book…',
      copyBookId: 'Copy book ID',
      bookIdCopied: 'Copied ID',
      copyFailed: 'Clipboard unavailable. Select and copy the prompt manually below.',
      aiFocused: 'AI Focused',
      setFocus: 'Focus for Chat',
      focusSuccess: 'Bound active chat session to this book',
      bookshelfTitle: 'Bookshelf',
      booksCount: 'books',
      newBook: 'New Book',
      createDrawerTitle: 'Create New Book',
      importBook: 'Import JSON Package',
      importPasteTitle: 'Import Novel JSON Package',
      importPastePlaceholder: 'Paste exported JSON package or pick a local .json file…',
      importChooseFile: 'Choose File',
      importConfirm: 'Import',
      importSuccess: 'Book imported successfully',
      bookTitle: 'Book Title',
      bookTitlePlaceholder: 'e.g. Chronicles of the Ash Sea',
      bookGenre: 'Genre',
      bookGenrePlaceholder: 'Type or pick a genre below',
      welcomeGenrePick: 'Quick genre pick',
      bookSummary: 'Logline / Summary',
      bookSummaryPlaceholder: 'Core hook, protagonist dilemma, and world premise…',
      focusOnCreate: 'Set as active AI chat target after creating',
      createBtn: 'Create Book',
      cancel: 'Cancel',
      openWriting: 'Open Studio',
      editBook: 'Edit Info',
      exportJson: 'Export JSON',
      delete: 'Delete',
      confirmDelete: 'Confirm Delete',
      welcomeHeadline: 'Start writing your next novel',
      welcomeSub: 'AI-assisted prose editing, interactive character relationship graph, 4-pillar world building, 4-column foreshadowing kanban, auto-aging visual timeline, creative memory, and AI consistency auditing — synced live with 1-click rollback.',
      welcomeQuickCreate: 'Already have a title? Create directly',
      welcomeModulesTitle: 'Idea-first studio (Full F01–F29)',
      welcomeModChapters: 'Direct prose editor, budgeted AI context pack, rich-text paste, handwritten protection & multi-branch candidate drafts',
      welcomeModCharacters: 'Deep character dossiers, interactive SVG relationship graph, delete impact preview & timepoint-gated character interviews',
      welcomeModWorld: 'Rules & magic, history eras, geography, culture & factions, impact preview & custom declarative type plugins',
      welcomeModPlot: '4-column foreshadowing Kanban board (Planted -> Developing -> Hinted -> Resolved) plus volume outlines & pacing tracks',
      welcomeModTimeline: 'Era-grouped visual timeline spine with automatic character age calculation, pre-birth & causal paradox alerts',
      welcomeModMemory: 'memory.md revision rollback, brief AI-suggestion confirmation, global style rules & interactive scenario style tester',
      welcomeModAgents: '8-assistant role governance, GitHub/custom Skill management & allowlisted assembly, multi-chapter director checkpoints & model routing/usage ledger',
      welcomeModWorkshop: 'Opening wizard, legacy manuscript boundary import & extraction, read-only reference research, short-story derivation & plugins',
      welcomeModReview: 'Full/chapter/draft consistency audit (unverified tagging), full-book snapshot preview/rollback, library backups & budgeted search',
      welcomeBackupShortcut: 'Library Backup & Restore',
      kpiWordsShort: 'Words',
      kpiRecordsShort: 'Records',
      kpiThreadsShort: 'Open threads',
      railChapters: 'Volume & chapters',
      filterChapters: 'Filter chapters…',
      newChapter: 'New Chapter',
      newRecord: 'New Record',
      chaptersStat: 'ch',
      wordsStat: 'chars',
      recordsStat: 'records',
      threadsStat: 'open threads',
      volumeLabel: 'Vol.',
      volumeUnit: '',
      chapterUnit: 'Ch.',
      volumeTitleFmt: 'Volume {n}',
      recycleBin: 'Recycle Bin',
      restore: 'Restore',
      emptyChapters: 'No chapters yet. Click New Chapter to start writing.',
      selectChapterHint: 'Pick a chapter from the sidebar tree or click New Chapter.',
      switchChapter: 'Switch chapter',
      prevChapter: 'Previous',
      nextChapter: 'Next',
      chapterTitlePlaceholder: 'Chapter title…',
      prosePlaceholder: 'Write directly here — auto-saved with full revision history; highlight text to trigger AI expand/polish…',
      statusSaved: 'Saved',
      statusSaving: 'Saving…',
      statusUnsaved: 'Unsaved',
      statusConflict: 'Conflict',
      statusLocked: 'Locked',
      localDraftSaveFailed: 'Browser storage save failed (quota or restricted). Save explicitly so edits are not lost.',
      localDraftFound: 'Unsynced local draft found',
      localDraftStaleNote: 'Note: this local draft was based on an older revision. Review carefully after restoring.',
      localDraftRestore: 'Restore Draft',
      localDraftDiscard: 'Discard',
      saveNow: 'Save',
      autoFormat: 'Auto-Format',
      formatApplied: 'Trimmed whitespace and normalized blank lines without altering prose.',
      findReplace: 'Find & Replace',
      navVariables: 'Plot Variables',
      navIllustrations: 'Illustration Studio',
      navIllustrations: 'Illustration Studio',
      illusTitle: 'Illustration Studio · Character Portraits & Painted Scenes',
      illusHint: 'Generate character portraits, painted scenes and covers with OpenAI Images or Gemini Nano Banana. Images are stored per book.',
      illusProvider: 'Image Model',
      illusProviderName: 'Display Name',
      illusProviderKind: 'API Type',
      illusProviderBaseUrl: 'API Base URL',
      illusProviderModel: 'Model ID',
      illusProviderKeyEnv: 'API Key Env Var Name',
      illusProviderSave: 'Save Config',
      illusProviderDefault: 'Set Default',
      illusProviderReset: 'Reset Built-in',
      illusProviderNew: 'New Custom Model',
      illusProviderNewName: 'Custom Image Model',
      illusNovelaiHint: 'NovelAI works best with English tags or English natural language in the prompt (e.g. 1girl, solo, cinematic lighting). Negative prompts are sent separately.',
      illusProviderSaved: 'Image provider config saved',
      illusKey: 'API Key',
      illusKeyPlaceholder: 'Enter a new API key (saved to the DSH credential store, never echoed)',
      illusKeySave: 'Save Key',
      illusKeyClear: 'Clear Key',
      illusKeySaved: 'API key saved',
      illusKeyCleared: 'API key cleared',
      illusKeyConfigured: 'Key configured',
      illusKeyMissing: 'Key missing',
      illusGenerateTitle: 'Generate Illustration',
      illusKind: 'Illustration Type',
      illusKindCharacter: 'Character Portrait',
      illusKindScene: 'Painted Scene',
      illusKindCover: 'Book Cover',
      illusKindCustom: 'Freeform',
      illusTargetCharacter: 'Character',
      illusTargetChapter: 'Reference Chapter',
      illusTargetNone: 'None (use description only)',
      illusPrompt: 'Scene Description / Extra Requirements',
      illusPromptPlaceholder: 'e.g. rainy night, cool palette, character looking back; or describe a specific scene…',
      illusStyle: 'Art Style',
      illusFraming: 'Framing',
      illusFramingPortrait: 'Half-body Portrait',
      illusFramingBust: 'Bust Close-up',
      illusFramingFull: 'Full-body Character Sheet',
      illusSize: 'Size (OpenAI)',
      illusAspectRatio: 'Aspect Ratio (Gemini)',
      illusTitleLabel: 'Illustration Title (optional)',
      illusGenerateBtn: 'Generate Illustration',
      illusGenerating: 'Generating…',
      illusJobRunning: 'The model is painting, please wait…',
      illusGenerateOk: 'Illustration generated and saved to this book',
      illusGenerateFailed: 'Illustration generation failed',
      illusNeedPrompt: 'Select a character/chapter or enter a description',
      illusGallery: 'Illustration Gallery',
      illusGalleryEmpty: 'No illustrations yet. Pick a character or scene and click “Generate Illustration”.',
      illusLoadingImage: 'Loading image…',
      illusDelete: 'Delete',
      illusDeleteConfirm: 'Delete this illustration?',
      illusDownload: 'Download',
      illusNeedBook: 'Open or create a book first.',
      illusCharacter: 'Character',
      illusScene: 'Scene',
      illusCover: 'Cover',
      illusCustom: 'Freeform',
      illusProviderSavedDefault: 'Default image model switched',
      illusTarget: 'Target',
      navMarket: 'Market Radar',
      marketTitle: 'Market Radar · Public Ranking Trend Tracker',
      marketHint: 'Reads public ranking pages from Fanqie, Qidian and Jinjiang (up to 30 items per list, not the full ranking) and lets AI extract market signals from selected works. For ideation reference only; do not copy ranked works.',
      marketScanBtn: 'Scan / Rescan',
      marketScanning: 'Reading public rankings…',
      marketEmptyTitle: 'No ranking snapshot yet',
      marketEmptyHint: 'Click “Scan / Rescan” to read public rankings. Scanning only fetches public metadata and never calls AI.',
      marketNoBook: 'No book is focused; you can still scan and analyze, but open a book before creating a writing brief.',
      marketSelectedCount: '{n} works selected',
      marketSelectNew: 'Default: new books first',
      marketClearSelection: 'Clear Selection',
      marketAnalyzeBtn: 'Start AI Analysis',
      marketAnalyzing: 'AI is analyzing selected works…',
      marketAnalyzeNeedSelection: 'Select at least one work first',
      marketAnalyzeDone: 'AI market analysis complete',
      marketScanDone: 'Scan complete',
      marketScanEmptyPartial: 'No public ranking data could be read; try again later or check the network.',
      marketSourcesTitle: 'Public Rankings',
      marketSourceFailed: 'Read failed',
      marketSourceOk: '{n} items recognized',
      marketOpenSource: 'Source',
      marketTrendTitle: 'Genre Trend Tracking',
      marketTrendNoHistory: 'The first scan shows only “currently frequent”; comparing rise/stable/cooling/new requires another scan.',
      marketTrendHistory: 'Compared with previous scan (current: {now}, previous: {prev})',
      marketReportTitle: 'AI Market Signal Report',
      marketReportEmpty: 'Select works and click “Start AI Analysis” to see hot genres, protagonist roles, core advantages, opening hooks, relationship selling points, title patterns, differentiation opportunities and crowded tropes.',
      marketSignalHeat: 'Heat',
      marketSignalCrowding: 'Crowding',
      marketSignalEvidence: 'Evidence',
      marketSignalUnverified: 'Unverified (no selected-work evidence)',
      marketSignalSelectHint: 'Select 1–5 signals for favorites or a writing brief (default: one differentiation + up to three supporting signals)',
      marketSaveTopics: 'Save Favorites',
      marketSaveTopicsDone: 'Market favorites saved',
      marketSaving: 'Saving…',
      marketCreateBrief: 'Create Writing Brief',
      marketCreateBriefDone: 'Brief suggestion created (confirm it in briefs/records before it joins default constraints)',
      marketCreateBriefNeedBook: 'Open a book first',
      marketSavedTitle: 'Saved Market Topics',
      marketSavedEmpty: 'No saved market signals yet.',
      marketDeleteTopic: 'Delete',
      marketDeleteConfirm: 'Delete this saved topic?',
      marketProductionFoundation: 'Production Foundation Suggestions',
      marketSelectedSignals: '{n}/5 signals selected',
      marketEmptyScanSources: 'Public sources: Fanqie, Qidian, Jinjiang',
      marketSelectAllList: 'Select List',
      marketSelectList: 'Select List',
      marketRank: 'Rank',
      marketHeatHigh: 'High',
      marketHeatMedium: 'Medium',
      marketHeatLow: 'Low',
      marketNoSignalSelected: 'Select a signal first',
      marketTooManySignals: 'Select at most 5 signals',
      marketBriefNeedBook: 'Open a book in the sidebar before creating a writing brief',
      marketSavedOn: 'Saved at',
      marketSourceTime: 'Scan time',
      marketTooManyWorks: 'Select at most 80 works for AI analysis',
      marketReportSelectionChanged: 'Selection changed; the report below is from the previous selection',
      marketReportOldScan: 'This report is based on an older scan snapshot',
      variablesTitle: 'Plot Variables & State Tracking',
      variablesHint: 'Track levels, inventory, relationship values and quest flags as the story progresses. Earlier chapters only read the state before their start.',
      variablesEnable: 'Enable plot variables',
      variablesDisabled: 'Plot variables are disabled. Enable them to record snapshots per chapter and include state in writing context.',
      variablesAnchor: 'Read Position',
      variablesStart: 'Chapter Start',
      variablesEnd: 'Chapter End',
      variablesState: 'Current State',
      variablesEmptyState: 'No state snapshot at this position yet.',
      variablesOpLabel: 'Operation',
      variablesOpSet: 'set',
      variablesOpAdd: 'add',
      variablesOpRemove: 'remove',
      variablesPathLabel: 'JSON Pointer Path',
      variablesPathPlaceholder: 'e.g. /character/protagonist/level or /inventory',
      variablesValueLabel: 'Value (JSON; text needs quotes)',
      variablesValuePlaceholder: 'e.g. 1, true, ["sword"] or "bronze key"',
      variablesPreviewBtn: 'Preview Changes',
      variablesCommitBtn: 'Commit',
      variablesReasonLabel: 'Reason (optional)',
      variablesChangesTitle: 'Change Preview',
      variablesHistoryTitle: 'Change History',
      variablesHistoryEmpty: 'No snapshots yet.',
      variablesRestoreBtn: 'Restore Snapshot',
      variablesRestoreConfirm: 'Restore this snapshot at the selected position? History is kept.',
      variablesReviewBtn: 'Mark Reviewed',
      variablesNeedsReview: 'Needs Review',
      variablesReviewed: 'Reviewed',
      variablesSavedOk: 'Variable snapshot saved',
      variablesPreviewOk: 'Preview generated; confirm to commit',
      variablesRestoreOk: 'Restored as a new snapshot',
      variablesReviewOk: 'Marked as reviewed',
      variablesEnableOk: 'Plot variables setting updated',
      variablesNoChange: 'These operations change nothing',
      assistTitle: 'AI Writing Assist',
      assistContinue: 'AI Continue',
      assistExpand: 'AI Expand',
      assistPolish: 'AI Polish',
      assistReview: 'AI Review',
      assistBusy: 'AI is working…',
      assistInstructionPlaceholder: 'Optional: extra instruction, e.g. “make the mood colder” or “dialogue only”',
      assistDraftReady: 'Candidate draft generated. Review it in the drafts drawer before approving.',
      assistReviewReady: 'AI review report is ready',
      assistNeedSelection: 'Select text in the chapter first',
      illusJobTimeout: 'The image job timed out; please retry. Completed images remain in the gallery.',
      illusJobInterrupted: 'The image job was interrupted by a plugin reload. Please start generation again.',
      marketTooManyWorks: 'Select at most 80 works for AI analysis',
      marketReportSelectionChanged: 'Selection changed; the report below is from the previous selection',
      marketReportOldScan: 'This report is based on an older scan snapshot',
      assistFailed: 'AI writing assist failed',
      guideTitle: 'Chapter Writing Wizard',
      guideHint: 'Move step by step: Check Progress → Understand Project → Prepare Outline → Draft → Polish → Review → Finalize. Each step only produces candidates or reports; finalizing needs author confirmation.',
      guideRefresh: 'Refresh Wizard',
      guideRunStep: 'Run Step',
      guideReset: 'Reset Wizard',
      guideResetConfirm: 'Reset the writing wizard for this chapter?',
      guideFinalize: 'Confirm Finalize',
      guideStepDone: 'Done',
      guideStepTodo: 'Pending',
      guideCurrent: 'Current Step',
      guideOutlineMissing: 'No linked volume/chapter outline or scene yet. Please add an outline first.',
      guideNoChapter: 'Select a chapter to start the writing wizard',
      guideReportLabel: 'Review Report',
      guideFinalizedOk: 'Chapter marked as finalized',
      errSaveBeforeAction: 'Resolve the chapter save conflict or error before this action',
      errSaveBusy: 'Chapter is saving; please try again shortly',
      errResolveConflictFirst: 'The chapter has an unresolved save conflict; resolve it first',
      errSaveFailedFirst: 'Chapter save failed; fix the save problem before this action',
      replaceWholeBook: 'Whole-book Find & Replace',
      replaceCurrentChapter: 'Current Chapter',
      replaceWholeBookScope: 'Whole Book',
      replaceCaseSensitive: 'Case sensitive',
      replacePreviewBtn: 'Preview Replace',
      replaceCommitBtn: 'Confirm Replace',
      replacePreviewTitle: 'Replace Preview',
      replaceChapters: 'Matched Chapters',
      replaceHits: '{n} hits',
      replaceSkipped: 'Skipped',
      replaceSkippedLocked: 'Locked chapters',
      replaceSkippedProtected: 'Protected spans',
      replaceNoHits: 'No matches found',
      replaceDone: 'Replace complete: {chapters} chapters updated, {hits} hits',
      replacePreviewStale: 'Replace preview is stale; preview again',
      replaceNeedFind: 'Enter text to find',
      replaceNeedPreview: 'Preview the replacement before committing',
      replaceCommitConfirm: 'Run the replacement? If chapters changed after preview, you will need to preview again.',
      findPlaceholder: 'Find text…',
      replacePlaceholder: 'Replace with…',
      matchCount: 'matches',
      replaceOne: 'Replace Next',
      replaceAll: 'Replace All',
      notesToggle: 'Notes / Summary',
      chapterSummaryLabel: 'Chapter Summary',
      chapterSummaryPlaceholder: 'Concise summary of key events in this chapter…',
      chapterNotesLabel: 'Author Notes (excluded from plain manuscript export)',
      chapterNotesPlaceholder: 'Ideas, polish reminders, or next-chapter hooks…',
      contextDrawerTitle: 'Linked Context Panel',
      linkedOutline: 'Linked Outlines',
      linkedMemories: 'Chapter Memories & Threads',
      noLinkedOutline: 'No outline matches this chapter yet.',
      noLinkedMemories: 'No memory or thread cites this chapter yet.',
      openInRecords: 'Inspect',
      historyDiff: 'History & Diff',
      reviewChapter: 'Review Chapter',
      lockChapter: 'Lock Chapter',
      unlockChapter: 'Unlock Chapter',
      lockedNotice: 'This chapter is locked. Unlock it to continue editing.',
      moveUp: 'Move Up',
      moveDown: 'Move Down',
      charsUnit: 'chars',
      parasUnit: 'paras',
      conflictTitle: 'You and the AI edited the same chapter — both versions are preserved',
      conflictCompare: 'Inspect Red/Green Diff',
      conflictHideDiff: 'Hide Diff',
      conflictKeepMine: 'Keep Mine & Overwrite',
      conflictReload: 'Reload Latest',
      historyTitle: 'Revision History & Diff',
      historyEmpty: 'No history snapshots yet. Every author or AI edit is snapshotted automatically.',
      historyVersion: 'Rev',
      historyRollback: 'Restore Revision',
      historyRolling: 'Restoring…',
      historyRestored: 'Revision restored (current version was snapshotted automatically)',
      diffOldCol: 'History / Remote',
      diffNewCol: 'Current',
      diffNoChanges: 'Both versions are identical.',
      actorAuthor: 'Author',
      actorAi: 'AI',
      // AI Assisted Writing & Context Pack
      aiWritingLabel: 'AI Writing',
      aiTask_continue: 'AI Continue',
      aiTask_expand: 'AI Expand',
      aiTask_polish: 'AI Polish',
      aiTask_draft: 'Draft from Outline',
      aiTask_check: 'AI Audit Chapter',
      aiSelectionBadge: '{n} chars selected',
      aiPackTitle: 'AI Writing Context Pack',
      aiPackCopy: 'Copy Prompt for Chat AI',
      aiPackCopied: 'Prompt Copied',
      aiPackManualHint: 'Clipboard unavailable: select all (Ctrl+A) in the prompt box below and copy manually.',
      aiPackSyncNote: 'Paste this into DSH Chat AI — edits written via novel_* tools sync live back here within 5 seconds.',
      aiPackOutline: 'Outline',
      aiPackCharacters: 'Characters',
      aiPackWorld: 'World Rules',
      aiPackForeshadow: 'Open Threads',
      aiPackTimeline: 'Timeline',
      aiPackStyles: 'Style Rules',
      aiPackMemory: 'Memory',
      // Character Studio & Interactive Graph
      charSubProfiles: 'Character Dossiers',
      charSubGraph: 'Relationship Graph',
      newCharacter: 'New Character',
      newRelation: 'Add Relation',
      charEmpty: 'No characters yet. Click New Character to create your first cast member.',
      graphEmpty: 'Add at least one character to render the interactive relationship graph.',
      graphHint: 'Click any node to highlight connections and inspect its dossier; click an edge to edit the relation.',
      graphAddRelFor: 'Add Relation for Character',
      graphSelectedTitle: 'Character Inspector',
      graphAllAffinities: 'All Affinities',
      graphAllCategories: 'All Categories',
      affinity_ally: 'Ally',
      affinity_rival: 'Rival',
      affinity_family: 'Family',
      affinity_romance: 'Romance',
      affinity_neutral: 'Neutral',
      charBornYear: 'Born Year {y}',
      charAgeUnit: 'y/o',
      charRelationsCount: '{n} links',
      relationsListTitle: 'Character Relations',
      linkedRelations: 'Character Relationships',
      // World Building 4-Pillar
      worldTitle: 'World Building',
      worldPillarAll: 'All World',
      worldPillarSystems: 'Rules & Magic',
      worldPillarHistory: 'History & Eras',
      worldPillarGeography: 'Geography',
      worldPillarCulture: 'Culture & Factions',
      worldCheckBtn: 'Check World Consistency',
      worldAiCheckBtn: 'AI Deep World Audit',
      worldCheckClean: 'No world contradictions, banned-word hits, or broken world refs detected.',
      worldCheckTitle: 'World Consistency Findings',
      worldEmpty: 'No world-building entries in this pillar yet. Click New Lore to start.',
      newWorldItem: 'New Lore',
      contradictionsLabel: 'Contradictions',
      // Foreshadowing Kanban & Plot Outline
      plotSubKanban: 'Foreshadowing Kanban',
      plotSubOutline: 'Outlines & Pacing',
      newForeshadow: 'New Foreshadow',
      foreshadowEmpty: 'No threads in this stage',
      foreshadowCol_planted: 'Planted',
      foreshadowCol_developing: 'Developing',
      foreshadowCol_hinted: 'Hinted',
      foreshadowCol_resolved: 'Resolved',
      foreshadowImp_core: 'Core',
      foreshadowImp_major: 'Major',
      foreshadowImp_minor: 'Minor',
      foreshadowOverdue: 'Overdue',
      foreshadowTotal: 'Total',
      foreshadowMovePrev: 'Move to previous stage',
      foreshadowMoveNext: 'Advance to next stage',
      foreshadowQuickResolve: '✓ Resolve',
      foreshadowTarget: 'Target',
      foreshadowReveal: 'Revealed',
      // Visual Timeline
      timelineTitle: 'Timeline Management',
      newTimelineEvent: 'New Timeline Event',
      timelineEmpty: 'No timeline events yet. Add events with years and character participants to auto-calculate ages and detect paradoxes.',
      timelineEraCount: 'Eras',
      timelineEventCount: 'Events',
      timelineWarnCount: 'Warnings',
      timelineDefaultEra: 'Unassigned Era',
      timelineYearFmt: 'Year {y}',
      timelineFlashback: 'Flashback',
      timelineDependsOn: 'Depends On',
      timelineParticipants: 'Participants',
      timelinePreBirthAlert: 'Pre-Birth Paradox!',
      timelineFilterAllEras: 'All Eras',
      timelineWarningsTitle: 'Timeline Logic Warnings',
      timelineNoChars: 'No characters available yet (create characters first).',
      timelineNoEvents: 'No other timeline events available as prerequisites.',
      // Records, Quote Picker, Outline & Beats
      recordsQuotePicker: 'Select verbatim quote from source chapter',
      recordsQuotePickHelp: 'Highlight a passage in the chapter text below, then click Apply Selection to populate the quote verbatim.',
      recordsQuoteApply: 'Apply Selection',
      recordsQuotePreview: 'Selected excerpt',
      recordsQuoteNone: 'Highlight text in the source chapter first.',
      recordsQuoteLoading: 'Loading source chapter prose…',
      recordsQuoteEmptyChapter: 'Selected source chapter has no prose yet.',
      all: 'All',
      newItem: 'New',
      editItem: 'Edit',
      saveItem: 'Save',
      searchPlaceholder: 'Filter by ID, title, or text…',
      beatsBoardTitle: 'Pacing & Payoff Board',
      beatsPerVolume: 'Per-volume pacing distribution',
      beatsChapterCount: 'ch',
      beatsBeatCount: 'beats',
      beatsEmpty: 'No pacing beats yet. Create a beat to track Setup -> Plan -> Actual chapters.',
      beatSetup: 'Setup',
      beatGoal: 'Plan',
      beatActual: 'Actual',
      beatDone: 'Fulfilled',
      beatPlanned: 'Planned',
      beatOverdue: 'Overdue',
      beatLate: 'Late',
      beatUnscheduled: 'Unscheduled',
      beatPlanGap: 'Planned gap',
      beatDelay: 'Delay',
      outlineEmpty: 'No outline entries yet. Click New to add volumes, chapter outlines, scenes, or beats.',
      // Memory & Style
      memoryMdTitle: 'Creative Memory (memory.md)',
      memoryMdHint: 'Synced into the AI system prompt. Store core lore, writing constraints, pacing notes, and foreshadowing.',
      memoryMdPlaceholder: '# Creative Memory\n- POV:\n- Core rules:\n- Active foreshadowing:',
      memorySubBrief: 'Project Brief',
      memorySubStyle: 'Style Rules',
      memorySubStory: 'Story Memory',
      onlyUnresolved: 'Unresolved threads only',
      markResolved: 'Mark Resolved',
      reopenThread: 'Reopen Thread',
      enabled: 'Enabled',
      disabled: 'Disabled',
      enableRule: 'Enable',
      disableRule: 'Disable',
      resolved: 'Resolved',
      unresolved: 'Open',
      bookWide: 'Book-wide',
      sourceChapter: 'Source Chapter',
      quoteLabel: 'Verbatim Quote',
      suggestionBadge: 'AI Suggestion',
      bannedWords: 'Ban',
      preferencesLabel: 'Preferences',
      // Search
      searchTitle: 'Book Search',
      searchRun: 'Search',
      searchClear: 'Clear',
      searchInputPlaceholder: 'Search by keyword across chapters, characters, world, timeline, and memory…',
      searchIdPlaceholder: 'Exact ID (optional)',
      searchEmpty: 'Enter a keyword or exact ID and click Search to jump straight to any chapter or record.',
      searchNoHits: 'No matching results found.',
      searchResultsCount: 'results',
      searchTypeAll: 'All Types',
      searchTypeChapter: 'Chapters',
      // Review, AI Findings & Publishing
      reviewTitle: 'Consistency & Export',
      reviewSubCheck: 'Consistency Check',
      reviewSubSearch: 'Book Search',
      reviewSubExport: 'Export & Backup',
      reviewSection: 'AI-Driven Consistency Center',
      reviewScopeAll: 'All Chapters',
      reviewRun: 'Run Full Consistency Check',
      reviewRunAi: 'Launch AI Deep Audit',
      reviewClean: 'Consistency check passed with zero world, character, timeline, plot, or style issues.',
      reviewWarningsCount: 'issues',
      reviewStatChapters: 'Chapters Checked',
      reviewStatWarnings: 'Total Warnings',
      reviewStatErrors: 'Errors',
      reviewParagraph: 'Para {n}',
      reviewKpiTotal: 'Total',
      reviewKpiWorld: 'World',
      reviewKpiCharacter: 'Character',
      reviewKpiTimeline: 'Timeline',
      reviewKpiPlot: 'Plot / Threads',
      reviewKpiStyle: 'Style',
      reviewKpiAi: 'AI Findings',
      reviewCatAll: 'All',
      reviewCat_world: 'World',
      reviewCat_character: 'Character',
      reviewCat_timeline: 'Timeline',
      reviewCat_plot: 'Plot & Threads',
      reviewCat_style: 'Style',
      reviewCatAi: 'AI Findings',
      reviewAiBadge: 'AI',
      reviewSuggestion: 'Suggestion',
      reviewMarkResolved: 'Mark Resolved',
      reviewReopenFinding: 'Reopen',
      reviewFindingResolved: 'Resolved',
      reviewFindingOpen: 'Open',
      reviewNoMatches: 'No issues in this category.',
      jumpTo: 'Open',
      exportSection: 'Manuscript & Backup Export',
      exportFormatTxt: 'Plain TXT',
      exportFormatMd: 'Markdown',
      exportIncludeNotes: 'Include author notes',
      exportPreviewBtn: 'Generate Preview',
      exportDownloadText: 'Download Text',
      exportDownloadNotes: 'Download Notes',
      exportBackupJson: 'Download JSON Backup',
      exportAllVolumes: 'All Volumes',
      exportStartOrder: 'Start Ch',
      exportEndOrder: 'End Ch',
      exportEmptyPreview: 'Click Generate Preview to inspect rendered output, or export a JSON backup.',
      // Fields
      fieldType: 'Type',
      fieldTitle: 'Title / Name',
      fieldText: 'Details',
      fieldVolume: 'Volume',
      fieldOrder: 'Order',
      fieldGoal: 'Goal',
      fieldConflict: 'Conflict',
      fieldTurn: 'Turning Point',
      fieldHook: 'Chapter Hook',
      fieldSetup: 'Setup Chapter',
      fieldBeatGoal: 'Planned Chapter',
      fieldActual: 'Actual Chapter',
      fieldAlias: 'Alias / Epithet',
      fieldRole: 'Role / Faction',
      fieldAge: 'Age Description',
      fieldBirthYear: 'Birth Year (integer, auto-calculates timeline age)',
      fieldAppearance: 'Appearance',
      fieldPersonality: 'Personality',
      fieldBackstory: 'Backstory',
      fieldMotivation: 'Core Motivation',
      fieldGrowth: 'Growth Arc',
      fieldTags: 'Tags (comma or newline separated)',
      fieldEndpoint1: 'Character A',
      fieldEndpoint2: 'Character B',
      fieldRelCategory: 'Category (e.g. Mentor, Clan, Guild)',
      fieldAffinity: 'Affinity',
      fieldEra: 'Era / Epoch',
      fieldRegion: 'Region / Location',
      fieldScope: 'Scope / Boundaries',
      fieldContradictions: 'Contradiction Terms (one per line)',
      fieldForeshadowStatus: 'Foreshadowing Stage',
      fieldImportance: 'Importance',
      fieldTargetChapter: 'Target Reveal Chapter',
      fieldRevealChapter: 'Actual Reveal Chapter',
      fieldYear: 'Year (integer)',
      fieldDateLabel: 'Date / Season Label',
      fieldLocation: 'Location',
      fieldFlashback: 'Flashback / non-linear event (skips chapter chronology alert)',
      fieldParticipants: 'Participating Characters (auto-calculates live age)',
      fieldDependsOn: 'Causal Prerequisites (detects causal inversion)',
      fieldRefs: 'Linked Record IDs (comma or newline separated)',
      fieldGenre: 'Genre',
      fieldAudience: 'Target Readers',
      fieldLength: 'Target Length',
      fieldPov: 'Point of View',
      fieldBan: 'Banned Expressions / Constraints (one per line)',
      fieldPreferences: 'Style Preferences (JSON, e.g. {"pov":"first person"})',
      fieldSource: 'Source / Scope Chapter',
      fieldQuote: 'Verbatim Quote',
      fieldEnabled: 'Enable Rule',
      fieldResolved: 'Resolved',
      fieldSuggestion: 'Mark as AI suggestion',
      noneOption: 'None / Any',
      // Record Types (23 + chapter)
      type_volume: 'Volume',
      type_outline: 'Outline',
      type_scene: 'Scene',
      type_plan: 'Plan',
      type_beat: 'Beat',
      type_character: 'Character',
      type_relation: 'Relation',
      type_rule: 'World Rule',
      type_place: 'Geography',
      type_faction: 'Faction',
      type_ability: 'Ability',
      type_history: 'History Era',
      type_culture: 'Culture',
      type_timeline: 'Timeline Event',
      type_brief: 'Brief',
      type_idea: 'Idea',
      type_style: 'Style Rule',
      type_summary: 'Summary',
      type_event: 'Key Event',
      type_fact: 'Fact',
      type_state: 'State',
      type_thread: 'Foreshadow',
      type_note: 'Note',
      type_chapter: 'Chapter',
      errNetwork: 'Could not reach Novel Engine service. Please try again.',
      errTitleRequired: 'Title is required.',
      errBadJson: 'Invalid JSON format.',
      noBookOpen: 'Select or create a book from the Bookshelf first.',
      close: 'Close',
      // F02/F05/F07/F09/F10/F11/F12/F14/F15/F17/F18/F19/F21/F22/F23/F24/F25/F26/F27/F28/F29
      packBudgetPlaceholder: 'Budget chars (optional)',
      packSourcesLabel: 'Sources',
      packOmittedLabel: 'Omitted',
      packVersionLabel: 'Version',
      // Protected Spans (F24) & Impact Preview
      protectBtn: 'Protect Spans',
      protectTitle: 'Protected Handwritten Spans',
      protectEmpty: 'No protected spans yet. Highlight prose and click Protect Selection to prevent batch overwrites.',
      protectCurrentSel: 'Current Selection',
      protectAddSel: 'Protect Selection',
      protectAddRange: 'Add Span',
      protectStartLabel: 'Start Offset',
      protectEndLabel: 'End Offset',
      protectLabelPlaceholder: 'Span label (e.g. Core Monologue)',
      protectSaved: 'Protected handwritten spans updated',
      protectBadge: '{n} protected',
      impactTitle: 'Impact Preview',
      impactDesc: 'Computed dependent outlines, chapters, relations, timelines, and memories before applying this change.',
      impactAffectedCount: '{n} affected items',
      impactNoAffected: 'No dependent chapters or records reference this item.',
      impactDigestLabel: 'Preview Digest',
      impactConfirmDelete: 'Confirm Delete',
      // Candidate Drafts & Multi-Branch Trials (F05/F07/F08/F15)
      draftsBtn: 'Drafts & Branches',
      draftsTitle: 'Candidate Drafts & Multi-Branch Trials',
      draftProposeBtn: 'Propose Editor as Draft',
      draftTitlePlaceholder: 'Draft title (e.g. Ch.1 Option A)',
      draftBranchPlaceholder: 'Branch label (e.g. Action / Mystery)',
      draftFilterAll: 'All Statuses',
      draftStatus_pending: 'Pending',
      draftStatus_approved: 'Approved',
      draftStatus_rejected: 'Rejected',
      draftStatus_superseded: 'Superseded',
      draftEmpty: 'No candidate drafts yet. Propose current prose or run an assistant task to create candidates.',
      draftCompareBtn: 'Compare Branches ({n})',
      draftCompareTitle: 'Multi-Branch Comparison',
      draftSameBase: 'Same Baseline',
      draftDiffBase: 'Different Baselines (Rebase Needed)',
      draftConflictsTitle: 'Branch Conflicts',
      draftNoConflicts: 'No target conflicts across selected branches.',
      draftStaleBadge: 'Stale Baseline · Rebase Required',
      draftBaselineLabel: 'Baseline Rev',
      draftParentLabel: 'Parent Draft',
      draftDepsLabel: 'Dependencies',
      draftProseDiffs: 'Prose Diffs',
      draftMemoryDiffs: 'Memory & Record Diffs',
      draftApproveAll: 'Approve All',
      draftApproveSelected: 'Adopt Selected ({n})',
      draftRejectBtn: 'Reject',
      draftRejectReasonPlaceholder: 'Reject or rewrite reason (optional)',
      draftRewriteBtn: 'Request Rewrite',
      draftRewriteTextPlaceholder: 'Enter rewritten prose to create a linked successor draft while preserving the original…',
      draftRewriteSubmit: 'Create Linked Rewrite',
      draftRebaseBtn: 'Rebase Draft',
      draftDropDepsLabel: 'Drop rejected upstream dependencies',
      draftProposedOk: 'Candidate draft created',
      draftApprovedOk: 'Draft approved and committed atomically',
      draftRejectedOk: 'Draft rejected (official manuscript unchanged)',
      draftRewrittenOk: 'Linked rewrite draft created; original preserved as superseded',
      draftRebasedOk: 'Draft rebased and diffs recomputed',
      // Character Interview (F27)
      charSubInterview: 'Character Interview',
      interviewTitle: 'Timepoint & Secret-Gated Character Interview',
      interviewSelectChar: 'Select Character',
      interviewTimeChapter: 'Cutoff Chapter',
      interviewTimeYear: 'Cutoff Year (optional)',
      interviewQuestionPlaceholder: 'Ask the character a question (future plot & unknown secrets are automatically hidden)…',
      interviewCustomAnswerPlaceholder: 'Optional custom response (leave empty to generate from known context)',
      interviewAskBtn: 'Ask Character',
      interviewKnownBadge: '{n} known records',
      interviewExcludedBadge: '{n} secrets/future hidden',
      interviewEvidenceBroken: 'Supporting Evidence Broken',
      interviewAdoptedBadge: 'Adopted',
      interviewAdoptBtn: 'Adopt into Plot',
      interviewAdoptSuccess: 'Interview turn adopted into plot record',
      interviewEmpty: 'No interview turns yet. Pick a character and story timepoint to start.',
      // World Custom Type Plugins (F12)
      worldPillarCustom: 'Custom Types',
      customTypeDisabledBadge: 'Plugin Disabled (Read-only)',
      // Memory History, F02 Confirm, F23 Global Style & Scenario Test
      memoryHistoryBtn: 'History & Rollback',
      memorySubGlobalStyle: 'Global Style Rules',
      memorySubStyleTest: 'Scenario Style Test',
      confirmSuggestionBtn: 'Confirm as Official Default',
      confirmSuggestionOk: 'Confirmed as official default constraint',
      modelSuggestionBadge: 'Model Suggestion',
      globalStyleTitle: 'Global Style Rules Library',
      globalStyleNew: 'New Global Rule',
      globalStyleEmpty: 'No global style rules yet. Global rules apply across books and participate in conflict checks.',
      globalStyleSceneLabel: 'Scene Tag (e.g. combat/dialogue, blank = all scenes)',
      globalStyleReplacementsLabel: 'Replacements JSON (e.g. {"suddenly":"abruptly"})',
      globalStyleContradictionsLabel: 'Contradicting Rule IDs (one per line)',
      styleTestTitle: 'Interactive Scenario Style Rule Tester',
      styleTestSamplePlaceholder: 'Paste sample text to inspect active rules, rule version, conflicts, hits, and red/green revision diff…',
      styleTestScenePlaceholder: 'Scene tag (optional, e.g. combat)',
      styleTestRunBtn: 'Run Style Test',
      styleTestRuleVersion: 'Rule Version',
      styleTestActiveRules: 'Active Rules',
      styleTestConflicts: 'Rule Conflicts',
      styleTestHits: 'Rule Hits',
      styleTestNoHits: 'No banned expressions hit in sample text.',
      styleTestDiffTitle: 'Suggested Revision Diff',
      // Module 7: Agents, Skills, Director, Models & Usage (F10/F21/F22/F28/F29)
      agentsSubStaff: '8 Assistants',
      agentsSubSkills: 'Skills',
      agentsSubDirector: 'Tasks & Director',
      agentsSubModels: 'Models & Usage',
      staffTitle: '8-Assistant Roles & Permission Governance',
      staffHint: 'Configs may only narrow permissions: Showrunner & Reviewer are permanently read-only; writers submit candidates only.',
      staffReadOnlyBadge: 'Read-Only Report',
      staffCandidateWriteBadge: 'Candidate Write',
      staffReadOnlyCeiling: 'Read-only role ceiling enforced',
      staffNameLabel: 'Display Name',
      staffModelLabel: 'Tested Model',
      staffSkillsLabel: 'Assigned Skill IDs (comma-separated or pick below)',
      staffSkillPickerLabel: 'Available Skills (check to assign to this assistant)',
      staffSkillPickerEmpty: 'No skills in this book or global library yet. Add or import one in Skill Management first.',
      staffAllowWriteLabel: 'Allow candidate writes',
      staffSavedOk: 'Assistant role config saved',
      skillsTitle: 'Allowlisted Skill Management',
      skillsHint: 'Loads only explicitly allowlisted local SKILL.md files, GitHub-imported SKILL.md text, or inline prompts — no scripts, no extra permissions.',
      skillsAddBtn: 'Add Skill',
      skillsSaveAllBtn: 'Save All Skills',
      skillsAssembleTitle: 'Preview Role Prompt Assembly',
      skillsAssembleBtn: 'Assemble Prompt',
      skillsIdLabel: 'Skill ID',
      skillsNameLabel: 'Name',
      skillsModePath: 'Local SKILL.md Path',
      skillsModeInline: 'Inline Prompt',
      skillsPathPlaceholder: '/abs/path/to/SKILL.md',
      skillsInlinePlaceholder: 'Enter writing guidelines & output format (no credentials allowed)…',
      skillsRolesLabel: 'Target Roles (blank = all roles)',
      skillsStatusOk: 'Ready',
      skillsStatusMissing: 'Missing',
      skillsStatusError: 'Error',
      skillsSavedOk: 'Skill allowlist saved',
      skillsEmpty: 'No skills configured yet.',
      skillsNoBookHint: 'No book selected: you can still import from GitHub or create custom skills into the global library, then attach them after opening or creating a book.',
      skillsConfiguredTitle: 'Skills for Current Book',
      skillsGithubTitle: 'Import Skill from GitHub',
      skillsGithubHint: 'Supports github.com/owner/repo, /tree/<ref>/<dir>, /blob/<ref>/<file>, or raw.githubusercontent.com URLs. Only SKILL.md text is downloaded into local managed storage; repository scripts are never executed. Imported skills are attached to the current book and registered in the DSH Skill catalog.',
      skillsGithubUrlLabel: 'GitHub repository or SKILL.md URL',
      skillsGithubUrlPlaceholder: 'https://github.com/ExplosiveCoderflome/ani-book-skill',
      skillsGithubIdLabel: 'Custom Skill ID (optional)',
      skillsGithubNameLabel: 'Display Name (optional, read from SKILL.md by default)',
      skillsGithubRefLabel: 'Branch / Tag / Commit (optional)',
      skillsGithubSubpathLabel: 'Subdirectory or file path (optional)',
      skillsGithubImportBtn: 'Import from GitHub',
      skillsGithubImporting: 'Downloading SKILL.md…',
      skillsGithubImported: 'Imported skill',
      skillsGithubFailed: 'Import failed',
      skillsGithubSourceLabel: 'Source',
      skillsGithubCommitLabel: 'Commit',
      skillsGithubUpdateBtn: 'Update from GitHub',
      skillsCustomTitle: 'Add Custom Skill',
      skillsCustomHint: 'Create a skill with a name and prompt content, or provide an absolute local SKILL.md path. Inline content is saved as a managed SKILL.md and registered in the DSH Skill catalog.',
      skillsCreateCustomBtn: 'Create Custom Skill',
      skillsDescriptionLabel: 'Description (optional)',
      skillsLibraryTitle: 'Global Skill Library',
      skillsLibraryHint: 'Imported or custom skills are stored in local managed storage, can be attached to any book, and sync to the DSH Skill catalog.',
      skillsLibraryEmpty: 'No managed global skills yet.',
      skillsAttachBtn: 'Attach to Current Book',
      skillsAttachedBadge: 'Attached to Current Book',
      skillsRemoveManagedBtn: 'Delete from Global Library',
      skillsRemoveManagedConfirm: 'Remove from global library?',
      skillsLibraryDeleteOk: 'Removed from global library',
      skillsAttachOk: 'Added to current book',
      skillsSourceGithub: 'GitHub',
      skillsSourceCustom: 'Custom',
      directorStartTitle: 'Start Writing Task / Multi-Chapter Director',
      directorSingleMode: 'Single Chapter',
      directorMultiMode: 'Multi-Chapter Director',
      directorTargetChapter: 'Target Chapter',
      directorWriteMode: 'Write Mode',
      directorModeDraft: 'Draft',
      directorModeContinue: 'Continue',
      directorModeExpand: 'Expand',
      directorModePolish: 'Polish',
      directorEditFlow: 'Include edit-polish re-review chain (Write -> Review -> Edit -> Review -> Memory)',
      directorSelectChapters: 'Freeze Chapter Range',
      directorStageMode: 'Execution Stage',
      directorStageStaged: 'Stage Confirm (staged)',
      directorStageAuto: 'Auto Candidates (auto)',
      directorCandidateChain: 'Author consent: chain prior chapter candidate inside this batch',
      directorGoalPlaceholder: 'Task goal, scene beat, or revision focus…',
      directorBudgetChapter: 'Per-Chapter Budget',
      directorBudgetTask: 'Total Task Budget',
      directorStartBtn: 'Start Task',
      directorTaskListTitle: 'Active & Past Tasks',
      directorNoTasks: 'No tasks yet. Configure a single-chapter or multi-chapter director run above.',
      directorInspectBtn: 'Checkpoint',
      directorPauseBtn: 'Pause',
      directorResumeBtn: 'Resume',
      directorStageConfirmBtn: 'Confirm Stage & Continue',
      directorBudgetResumeTitle: 'Budget limit reached — confirm higher budget to resume from checkpoint',
      directorBudgetResumeBtn: 'Confirm Budget & Resume',
      directorRetryBtn: 'Retry Step',
      directorCancelBtn: 'Cancel Task',
      directorCopyPromptBtn: 'Copy Step Prompt for Chat AI',
      directorPromptCopied: 'Step collaboration prompt copied',
      directorCheckpointTitle: 'Task Checkpoint & Role Pipeline',
      directorNextStep: 'Next Pending Step',
      directorTicketLabel: 'One-Time Ticket',
      directorDraftsProduced: 'Candidate Drafts',
      directorStartedOk: 'Task started',
      modelsTitle: 'Tested Model Allowlist',
      modelsHint: 'Manage verified models; assistant routing validates selections against tested models.',
      modelsAddPlaceholder: 'Enter model ID (e.g. deepseek-chat)',
      modelsAddBtn: 'Add Model',
      modelsSaveBtn: 'Save Models',
      modelsSavedOk: 'Tested models saved',
      usageTitle: 'Model Usage & Budget Ledger',
      usageFilterTask: 'Filter Task ID',
      usageFilterRole: 'Filter Role',
      usageQueryBtn: 'Query Usage',
      usageKnownTotal: 'Known Tokens',
      usageKnownCost: 'Known Cost',
      usageUnknownCount: 'Unknown Entries',
      usageEntryCount: 'Total Calls',
      usageEmpty: 'No usage records match this filter.',
      // Module 8: Workshop (Wizard F18, Legacy F19, Reference F14, Short F25, Plugins F12/F17)
      workshopSubWizard: 'Opening Wizard',
      workshopSubLegacy: 'Legacy Import',
      workshopSubReference: 'Reference Research',
      workshopSubShort: 'Short & Derive',
      workshopSubPlugins: 'Type & Exec Plugins',
      workshopSubLibraries: 'Templates & Samples',
      libTitle: 'Prompt Templates · Genre Templates · Cross-book Samples',
      libHint: 'Manage versioned prompt templates for AI tasks, optional genre story modes, and reusable character/setting samples across books.',
      libTabPrompts: 'Prompt Templates',
      libTabGenres: 'Genre Templates',
      libTabSamples: 'Cross-book Samples',
      libPromptsEmpty: 'No prompt templates yet. New AI tasks of the matching type will append the enabled template.',
      libPromptName: 'Template Name',
      libPromptTask: 'Task',
      libPromptRole: 'Assistant Role (optional)',
      libPromptGenre: 'Genre (optional)',
      libPromptContent: 'Template content (supports {{task}} {{role}} {{agentName}} {{description}} {{genre}} {{instruction}} {{context}} {{selection}} {{chapterTitle}} {{bookTitle}} placeholders)',
      libPromptSave: 'Save Template',
      libPromptToggle: 'Toggle',
      libPromptRollback: 'Rollback to Previous Version',
      libPromptDelete: 'Delete Template',
      libPromptSaved: 'Prompt template saved',
      libPromptDeleted: 'Prompt template deleted',
      libPromptRolledBack: 'Rolled back as a new version',
      libPromptEdit: 'Edit',
      libPromptVersions: 'Versions',
      libTaskContinue: 'Continue',
      libTaskExpand: 'Expand',
      libTaskPolish: 'Polish',
      libTaskReview: 'Review',
      libTaskDiscussion: 'AI Discussion',
      libTaskRoundtable: 'Roundtable',
      libTaskProposal: 'Proposal',
      libGenresEmpty: 'No genre templates.',
      libGenreName: 'Genre Template Name',
      libGenreTag: 'Genre',
      libGenreSummary: 'Story Mode Summary',
      libGenreStructure: 'Structure Stages (one per line)',
      libGenreTropes: 'Common Tropes (one per line)',
      libGenreArchetypes: 'Character Archetypes (one per line)',
      libGenrePacing: 'Pacing Advice',
      libGenreSave: 'Save Custom Genre Template',
      libGenreApply: 'Write as Project Suggestion',
      libGenreApplied: 'Written as a suggestion brief; confirm it before it joins default constraints',
      libGenreDelete: 'Delete',
      libGenreBuiltinBadge: 'Built-in',
      libGenreCustomBadge: 'Custom',
      libSampleKind: 'Sample Kind',
      libSampleRecord: 'Save a record of this book as a sample',
      libSampleSave: 'Save Sample',
      libSampleSaved: 'Saved to cross-book sample library',
      libSampleCopy: 'Copy to Current Book',
      libSampleCopied: 'Copied to current book with a new ID',
      libSampleDelete: 'Delete Sample',
      libSamplesEmpty: 'No cross-book samples yet. Save one from a character/setting record in the current book.',
      libNeedBook: 'Open or create a book first.',
      libConfirmDelete: 'Delete this item?',
      wizardTitle: 'Opening Wizard & Free Collaboration',
      wizardModeGuided: 'Guided Mode',
      wizardModeFree: 'Free Collab',
      wizardInspirationPlaceholder: 'Enter your premise, world hook, or story spark…',
      wizardAuthRefsLabel: 'Authorized Reference Books (optional)',
      wizardGenerateBtn: 'Generate 3 Pitches',
      wizardSaveManualBtn: 'Save Manual Edits',
      wizardApplyBtn: 'Apply Selected Pitch',
      wizardNoTrendNotice: 'No external trend data connected — pitches never fabricate popularity rankings.',
      wizardManualTitleLabel: 'Manual Title',
      wizardManualConflictLabel: 'Manual Conflict',
      wizardManualAudienceLabel: 'Manual Audience',
      wizardManualHookLabel: 'Manual Hook',
      wizardSavedOk: 'Manual edits & mode saved',
      wizardAppliedOk: 'Selected pitch applied to project brief',
      legacyTitle: 'Legacy Manuscript Import & Batch Extraction',
      legacyRawPlaceholder: 'Paste legacy manuscript (auto-detects Volume/Chapter boundaries)…',
      legacyPreviewBtn: 'Preview Boundaries',
      legacyJobIdPlaceholder: 'Job ID (optional, idempotent resume)',
      legacyImportBtn: 'Import Chapters',
      legacyExtractBtn: 'Extract Characters / Rules / Events / Threads',
      legacyNoAutoMergeHint: 'Same-name characters are never auto-merged; every candidate cites its source chapter & quote.',
      legacySaveCandidateBtn: 'Save Record',
      legacyImportedSummary: 'Imported {imp} chapters, skipped {skip} duplicates (Job {job})',
      legacyCandidateSaved: 'Candidate saved as record',
      refTitle: 'Read-Only Reference Library',
      refImportTitle: 'Import Read-Only Reference',
      refTitlePlaceholder: 'Reference title',
      refAuthorPlaceholder: 'Author (optional)',
      refSourcePlaceholder: 'Source note (optional)',
      refContentPlaceholder: 'Paste reference prose (remains strictly read-only)…',
      refImportBtn: 'Import Reference',
      refReadOnlyBadge: 'Read-Only',
      refAuthorizedBadge: 'Authorized',
      refUnauthorizedBadge: 'Unauthorized',
      refAuthorizeBtn: 'Authorize for Book',
      refRevokeBtn: 'Revoke & Clear Cache',
      refCompareTitle: 'Multi-Reference Comparison (Separated from Official Lore)',
      refFocus_characters: 'Characters',
      refFocus_pacing: 'Pacing',
      refFocus_structure: 'Structure',
      refKeywordPlaceholder: 'Focus keyword (optional)',
      refCompareBtn: 'Run Comparison',
      refSeparatedBadge: 'Separated Notes · Official Lore Untouched',
      refEmpty: 'No reference materials imported yet.',
      shortTitle: 'Short Story Studio & Long-Novel Derivation',
      shortTargetWordsLabel: 'Target Words',
      shortSegCountLabel: 'Segments',
      shortEndingLabel: 'Planned Ending',
      shortEndingPlaceholder: 'Outline the closing twist or resolution…',
      shortSavePlanBtn: 'Save Draft Plan',
      shortConfirmPlanBtn: 'Confirm Plan',
      shortConfirmedBadge: 'Plan Confirmed',
      shortUnconfirmedBadge: 'Unconfirmed (re-confirm after resizing)',
      shortSaveSegBtn: 'Save Segment',
      shortReviewBtn: 'Full-Story Review',
      shortExportBtn: 'Continuous Export (No Segment Numbers)',
      shortDeriveTitle: 'Derive New Long Novel (Original Short Untouched)',
      shortDeriveTitlePlaceholder: 'New long-novel title',
      shortDeriveBtn: 'Derive Long Novel',
      shortDeriveOpenBtn: 'Open Derived Book',
      shortReadyExport: 'Ready for Continuous Export',
      shortNotReadyExport: 'Missing segments or plan unconfirmed',
      pluginsTypeTitle: 'Declarative Type Plugins (F12)',
      pluginsTypeSlugLabel: 'Type Slug (e.g. artifact)',
      pluginsTypeLabelField: 'Display Label (e.g. Artifact)',
      pluginsTypeFieldsLabel: 'Fields Schema JSON (e.g. {"grade":{"type":"string","required":true}})',
      pluginsTypeRolesLabel: 'Allowed Roles',
      pluginsTypeRegisterBtn: 'Register Type Plugin',
      pluginsExecTitle: 'Isolated Executable Plugins (F17)',
      pluginsExecIdLabel: 'Plugin ID',
      pluginsExecVerLabel: 'Version',
      pluginsExecKindLabel: 'Extension Kind',
      pluginsExecCmdLabel: 'Command',
      pluginsExecArgsLabel: 'Args (space-separated)',
      pluginsExecTimeoutLabel: 'Timeout (ms)',
      pluginsExecInstallBtn: 'Install Plugin',
      pluginsExecRunBtn: 'Run Read-Only Plugin',
      pluginsExecOutputTitle: 'Isolated Plugin Output & Diagnostics',
      pluginsEmpty: 'No plugins registered yet.',
      // Module 9: Review Upgrades, Snapshots & Backups (F09/F11)
      reviewSubSnapshots: 'Snapshots & Rollback',
      reviewScopeDraftPrefix: 'Draft',
      reviewUnverified: 'Unverified',
      snapshotsTitle: 'Book Snapshots & Preview-Confirmed Rollback',
      snapshotLabelPlaceholder: 'Snapshot label (e.g. Pre-Vol1 Final)',
      snapshotCreateBtn: 'Create Snapshot',
      snapshotPreviewBtn: 'Preview Rollback Diff',
      snapshotConfirmRollbackBtn: 'Confirm Rollback',
      snapshotRollbackDone: 'Book rolled back (prior state preserved as snapshot)',
      snapshotsEmpty: 'No snapshots yet. Create a snapshot to enable full-book preview & rollback.',
      backupsTitle: 'Library Backup & Independent Restore',
      backupLabelPlaceholder: 'Backup label (optional)',
      backupCreateBtn: 'Create Library Backup',
      backupTargetDirPlaceholder: 'Independent absolute targetDir (blank = restore as new books here)',
      backupRestoreBtn: 'Restore Backup',
      backupRestoredOk: 'Backup restored safely ({n} books; originals untouched)',
      backupsEmpty: 'No library backups yet.',
      searchBudgetPlaceholder: 'Budget chars (optional)',
      searchVersionPlaceholder: 'Version (official or snapshot #)',
      createFirstBookCta: 'Create First Book',
      openBookshelfCta: 'Open Bookshelf',
      noBookSelectedEmptyHint: 'Your library has no books yet. Create your first novel below to start using this module, or explore cross-book tools like Opening Wizard, Reference Library, Plugins, Global Style Rules, and Library Backups.',
      noBookSelectedPickHint: 'No book is currently open. Pick an existing book below or from the sidebar switcher, or create a new novel.',
      noBookQuickOpen: 'Open an existing book',
      openGlobalStyleCta: 'Open Global Style Rules',
      openBackupsCta: 'Open Library Backups',
      bookRequiredForAction: 'Tip: Open or create a book first to authorize or compare references inside a specific book.',
      wizardCreateFromPitchBtn: 'Create Book from Pitch',
    }

    // ─── Pure Utilities & Graph/Board Helpers ────────────────────────

    function countCodepoints(text) {
      if (!text) return 0
      return Array.from(String(text)).length
    }

    function codepointOffset(text, utf16Index) {
      const s = String(text || '')
      const clamped = Math.max(0, Math.min(s.length, utf16Index | 0))
      return Array.from(s.slice(0, clamped)).length
    }

    function countParagraphs(text) {
      const s = String(text || '').trim()
      if (!s) return 0
      return s.split(/\r?\n\s*\r?\n+/).map(p => p.trim()).filter(Boolean).length
    }

    function formatProseParagraphs(text) {
      const normalized = String(text || '').replace(/\r\n?/g, '\n')
      const lines = normalized.split('\n').map(line => line.replace(/[ \t]+$/g, ''))
      const out = []
      let blank = false
      for (const line of lines) {
        if (!line.trim()) {
          if (out.length > 0 && !blank) {
            out.push('')
            blank = true
          }
        } else {
          out.push(line.replace(/^[ \t]+/, ''))
          blank = false
        }
      }
      while (out.length && out[out.length - 1] === '') out.pop()
      return out.join('\n')
    }

    function normalizePastedHtmlToText(html, plainText = '') {
      const rawHtml = typeof html === 'string' ? html : ''
      if (!rawHtml.trim()) {
        return formatProseParagraphs(plainText || '')
      }
      let s = rawHtml
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/<(script|style|head)[^>]*>[\s\S]*?<\/\1>/gi, '')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|li|h[1-6]|blockquote|section|article|tr)>/gi, '\n\n')
        .replace(/<(p|div|li|h[1-6]|blockquote|section|article)\b[^>]*>/gi, '')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
      return formatProseParagraphs(s)
    }

    function recordExtractSelection(text, start, end) {
      if (typeof text !== 'string' || !Number.isInteger(start) || !Number.isInteger(end)) return ''
      const lo = Math.max(0, Math.min(start, end))
      const hi = Math.min(text.length, Math.max(start, end))
      return hi > lo ? text.slice(lo, hi) : ''
    }

    function groupChaptersByVolume(chapters) {
      const list = Array.isArray(chapters) ? [...chapters] : []
      list.sort((a, b) => {
        const va = Number(a?.volume) || 1
        const vb = Number(b?.volume) || 1
        if (va !== vb) return va - vb
        const oa = Number(a?.order) || 0
        const ob = Number(b?.order) || 0
        if (oa !== ob) return oa - ob
        return String(a?.id || '').localeCompare(String(b?.id || ''))
      })
      const map = new Map()
      for (const ch of list) {
        const vol = Number(ch?.volume) || 1
        if (!map.has(vol)) map.set(vol, { volume: vol, chapters: [] })
        map.get(vol).chapters.push(ch)
      }
      return Array.from(map.values())
    }

    function computeChapterReorder(allChapters, volumeChapters, fromIdx, toIdx) {
      if (!Array.isArray(volumeChapters) || toIdx < 0 || toIdx >= volumeChapters.length || fromIdx === toIdx) return null
      const a = volumeChapters[fromIdx]
      const b = volumeChapters[toIdx]
      if (!a || !b || a.locked || b.locked) return null
      const swapped = [...volumeChapters]
      swapped[fromIdx] = b
      swapped[toIdx] = a
      const orderById = new Map()
      swapped.forEach((ch, idx) => {
        orderById.set(ch.id, { id: ch.id, volume: Number(ch.volume) || 1, order: idx + 1 })
      })
      return (allChapters || []).map((ch) => {
        if (orderById.has(ch.id)) return orderById.get(ch.id)
        return { id: ch.id, volume: Number(ch.volume) || 1, order: Number(ch.order) || 1 }
      })
    }

    function computeLineDiff(beforeText, afterText) {
      const a = String(beforeText || '').replace(/\r\n?/g, '\n').split('\n')
      const b = String(afterText || '').replace(/\r\n?/g, '\n').split('\n')
      if (a.length === 1 && a[0] === '' && b.length === 1 && b[0] === '') return []
      const rows = []
      if (a.length * b.length > 250000) {
        const max = Math.max(a.length, b.length)
        for (let i = 0; i < max; i++) {
          const oldLine = i < a.length ? a[i] : null
          const newLine = i < b.length ? b[i] : null
          if (oldLine === newLine) rows.push({ kind: 'same', oldNum: i + 1, oldText: oldLine, newNum: i + 1, newText: newLine })
          else if (oldLine === null) rows.push({ kind: 'add', oldNum: '', oldText: '', newNum: i + 1, newText: newLine })
          else if (newLine === null) rows.push({ kind: 'del', oldNum: i + 1, oldText: oldLine, newNum: '', newText: '' })
          else rows.push({ kind: 'mod', oldNum: i + 1, oldText: oldLine, newNum: i + 1, newText: newLine })
        }
        return rows
      }
      const m = a.length
      const n = b.length
      const dp = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1))
      for (let i = m - 1; i >= 0; i--) {
        for (let j = n - 1; j >= 0; j--) {
          dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
        }
      }
      let i = 0
      let j = 0
      const ops = []
      while (i < m && j < n) {
        if (a[i] === b[j]) {
          ops.push({ kind: 'same', oldNum: i + 1, oldText: a[i], newNum: j + 1, newText: b[j] })
          i++
          j++
        } else if (dp[i + 1][j] >= dp[i][j + 1]) {
          ops.push({ kind: 'del', oldNum: i + 1, oldText: a[i], newNum: '', newText: '' })
          i++
        } else {
          ops.push({ kind: 'add', oldNum: '', oldText: '', newNum: j + 1, newText: b[j] })
          j++
        }
      }
      while (i < m) { ops.push({ kind: 'del', oldNum: i + 1, oldText: a[i], newNum: '', newText: '' }); i++ }
      while (j < n) { ops.push({ kind: 'add', oldNum: '', oldText: '', newNum: j + 1, newText: b[j] }); j++ }

      for (let k = 0; k < ops.length; k++) {
        if (ops[k].kind === 'del') {
          const dels = []
          while (k < ops.length && ops[k].kind === 'del') dels.push(ops[k++])
          const adds = []
          while (k < ops.length && ops[k].kind === 'add') adds.push(ops[k++])
          k--
          const pairCount = Math.max(dels.length, adds.length)
          for (let p = 0; p < pairCount; p++) {
            const d = dels[p]
            const ad = adds[p]
            if (d && ad) rows.push({ kind: 'mod', oldNum: d.oldNum, oldText: d.oldText, newNum: ad.newNum, newText: ad.newText })
            else if (d) rows.push(d)
            else if (ad) rows.push(ad)
          }
        } else {
          rows.push(ops[k])
        }
      }
      return rows
    }

    function reconstructTextsFromDiff(diff) {
      if (!diff || typeof diff !== 'object') return { beforeText: '', afterText: '' }
      if (Array.isArray(diff.hunks)) {
        const before = []
        const after = []
        for (const hunk of diff.hunks) {
          if (!hunk || typeof hunk !== 'object') continue
          if (hunk.type === 'equal') {
            before.push(hunk.text ?? '')
            after.push(hunk.text ?? '')
          } else if (hunk.type === 'remove') {
            before.push(hunk.text ?? '')
          } else if (hunk.type === 'add') {
            after.push(hunk.text ?? '')
          }
        }
        return { beforeText: before.join('\n'), afterText: after.join('\n') }
      }
      return { beforeText: diff.before ?? '', afterText: diff.after ?? '' }
    }

    function draftStorageKey(bookId, chapterId) {
      return `dsh-novel-engine:draft:${encodeURIComponent(String(bookId || ''))}:${encodeURIComponent(String(chapterId || ''))}`
    }

    function readLocalDraft(bookId, chapterId) {
      if (!bookId || !chapterId || typeof localStorage === 'undefined') return { ok: true, value: null }
      try {
        const raw = localStorage.getItem(draftStorageKey(bookId, chapterId))
        return { ok: true, value: raw ? JSON.parse(raw) : null }
      } catch {
        return { ok: false, value: null }
      }
    }

    function writeLocalDraft(bookId, chapterId, draft) {
      if (!bookId || !chapterId || typeof localStorage === 'undefined') return { ok: false }
      try {
        localStorage.setItem(draftStorageKey(bookId, chapterId), JSON.stringify(draft))
        return { ok: true }
      } catch {
        return { ok: false }
      }
    }

    function clearLocalDraft(bookId, chapterId) {
      if (!bookId || !chapterId || typeof localStorage === 'undefined') return { ok: true }
      try {
        localStorage.removeItem(draftStorageKey(bookId, chapterId))
        return { ok: true }
      } catch {
        return { ok: false }
      }
    }

    function recField(record, key) {
      if (!record || typeof record !== 'object') return undefined
      if (record[key] !== undefined) return record[key]
      if (record.fields && record.fields[key] !== undefined) return record.fields[key]
      return undefined
    }

    function formatActor(actor, t) {
      const kind = typeof actor === 'string' ? actor : (actor?.kind || '')
      if (kind === 'agent' || kind === 'ai' || kind === 'assistant') return t('actorAi')
      return t('actorAuthor')
    }

    function formatTime(value) {
      if (!value) return ''
      try {
        const d = new Date(value)
        if (Number.isNaN(d.getTime())) return String(value)
        const pad = (n) => String(n).padStart(2, '0')
        return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
      } catch {
        return String(value)
      }
    }

    function parseFiniteNumber(value) {
      if (value === null || value === undefined || value === '') return null
      const num = Number(value)
      return Number.isFinite(num) ? num : null
    }

    function normalizeStringList(value) {
      if (Array.isArray(value)) return value.map(s => String(s || '').trim()).filter(Boolean)
      if (typeof value === 'string' && value.trim()) return value.split(/[\n,，]+/).map(s => s.trim()).filter(Boolean)
      return []
    }

    const FORESHADOW_STAGES = ['planted', 'developing', 'hinted', 'resolved']

    function getNextForeshadowStage(status, delta) {
      const idx = FORESHADOW_STAGES.indexOf(status)
      if (idx < 0) return null
      const next = idx + delta
      return next >= 0 && next < FORESHADOW_STAGES.length ? FORESHADOW_STAGES[next] : null
    }

    function computeGraphLayout(nodes, width = 680, height = 420) {
      const list = Array.isArray(nodes) ? nodes : []
      const cx = width / 2
      const cy = height / 2
      const count = list.length
      if (!count) return { positioned: [], posById: new Map() }
      const rx = count <= 2 ? 150 : Math.min(235, 130 + count * 16)
      const ry = count <= 2 ? 0 : Math.min(148, 92 + count * 10)
      const positioned = list.map((node, index) => {
        if (count === 1) return { ...node, x: cx, y: cy }
        if (count === 2) return { ...node, x: index === 0 ? cx - 155 : cx + 155, y: cy }
        const angle = -Math.PI / 2 + (2 * Math.PI * index) / count
        return {
          ...node,
          x: Math.round(cx + rx * Math.cos(angle)),
          y: Math.round(cy + ry * Math.sin(angle)),
        }
      })
      const posById = new Map(positioned.map(n => [n.id, n]))
      return { positioned, posById }
    }

    function deriveFallbackCharacterGraph(records) {
      const list = Array.isArray(records) ? records : []
      const rels = list.filter(r => r.type === 'relation')
      const relCounts = new Map()
      const edges = rels.map((r) => {
        const from = recField(r, 'endpoint1') || r.refs?.[0] || ''
        const to = recField(r, 'endpoint2') || r.refs?.[1] || ''
        if (from) relCounts.set(from, (relCounts.get(from) || 0) + 1)
        if (to) relCounts.set(to, (relCounts.get(to) || 0) + 1)
        return {
          id: r.id,
          from,
          to,
          label: r.title || recField(r, 'label') || '',
          category: recField(r, 'category') || '',
          affinity: recField(r, 'affinity') || 'neutral',
          text: r.text || '',
          revision: r.revision,
        }
      })
      const nodes = list.filter(r => r.type === 'character').map((c) => ({
        id: c.id,
        name: c.title || c.id,
        alias: recField(c, 'alias') || '',
        role: recField(c, 'role') || '',
        age: recField(c, 'age') || '',
        birthYear: parseFiniteNumber(recField(c, 'birthYear')),
        appearance: recField(c, 'appearance') || '',
        personality: recField(c, 'personality') || '',
        backstory: recField(c, 'backstory') || '',
        motivation: recField(c, 'motivation') || '',
        growth: recField(c, 'growth') || '',
        tags: normalizeStringList(recField(c, 'tags')),
        text: c.text || '',
        relationCount: relCounts.get(c.id) || 0,
        revision: c.revision,
      }))
      return { nodes, edges }
    }

    function deriveFallbackForeshadowBoard(records, chapters) {
      const chMap = new Map((chapters || []).map(c => [c.id, c]))
      const columns = { planted: [], developing: [], hinted: [], resolved: [] }
      const items = (records || []).filter(r => r.type === 'thread').map((r) => {
        const rawStatus = recField(r, 'status')
        const status = (r.resolved === true || rawStatus === 'resolved')
          ? 'resolved'
          : (['planted', 'developing', 'hinted'].includes(rawStatus) ? rawStatus : 'planted')
        const source = r.source || recField(r, 'source') || null
        const targetChapter = recField(r, 'targetChapter') || null
        const revealChapter = recField(r, 'revealChapter') || null
        const item = {
          id: r.id,
          title: r.title || r.id,
          text: r.text || '',
          status,
          importance: recField(r, 'importance') || 'major',
          source,
          sourceTitle: source ? (chMap.get(source)?.title || source) : null,
          quote: r.quote || recField(r, 'quote') || null,
          targetChapter,
          targetTitle: targetChapter ? (chMap.get(targetChapter)?.title || targetChapter) : null,
          revealChapter,
          revealTitle: revealChapter ? (chMap.get(revealChapter)?.title || revealChapter) : null,
          refs: Array.isArray(r.refs) ? r.refs : [],
          overdue: false,
          revision: r.revision,
          updatedAt: r.updatedAt,
        }
        columns[status].push(item)
        return item
      })
      return {
        columns,
        items,
        stats: {
          total: items.length,
          planted: columns.planted.length,
          developing: columns.developing.length,
          hinted: columns.hinted.length,
          resolved: columns.resolved.length,
          overdue: items.filter(i => i.overdue).length,
        },
        warnings: [],
      }
    }

    function deriveFallbackTimelineBoard(records, chapters, defaultEra = '未分纪元') {
      const chMap = new Map((chapters || []).map(c => [c.id, c]))
      const charMap = new Map((records || []).filter(r => r.type === 'character').map(c => [c.id, c]))
      const rawEvents = (records || []).filter(r => r.type === 'timeline' || r.type === 'event')
      const events = rawEvents.map((r) => {
        const year = parseFiniteNumber(recField(r, 'year'))
        const era = String(recField(r, 'era') || '').trim() || defaultEra
        const rawParticipants = Array.isArray(recField(r, 'participants'))
          ? recField(r, 'participants')
          : (Array.isArray(r.refs) ? r.refs.filter(id => charMap.has(id)) : [])
        const participants = rawParticipants.map((pid) => {
          const ch = charMap.get(pid)
          const birthYear = ch ? parseFiniteNumber(recField(ch, 'birthYear')) : null
          const age = (year !== null && birthYear !== null) ? year - birthYear : null
          return {
            id: pid,
            name: ch?.title || pid,
            birthYear,
            age,
            paradox: age !== null && age < 0,
          }
        })
        const source = r.source || recField(r, 'source') || null
        return {
          id: r.id,
          type: r.type,
          title: r.title || r.id,
          text: r.text || '',
          era,
          year,
          dateLabel: recField(r, 'dateLabel') || '',
          order: parseFiniteNumber(r.order ?? recField(r, 'order')) ?? 0,
          location: recField(r, 'location') || '',
          flashback: Boolean(recField(r, 'flashback')),
          source,
          sourceTitle: source ? (chMap.get(source)?.title || source) : null,
          participants,
          dependsOn: Array.isArray(recField(r, 'dependsOn')) ? recField(r, 'dependsOn') : [],
          revision: r.revision,
        }
      }).sort((a, b) => {
        const ya = a.year === null ? Infinity : a.year
        const yb = b.year === null ? Infinity : b.year
        if (ya !== yb) return ya - yb
        if (a.order !== b.order) return a.order - b.order
        return String(a.id).localeCompare(String(b.id))
      })
      const eraMap = new Map()
      for (const ev of events) {
        if (!eraMap.has(ev.era)) eraMap.set(ev.era, { era: ev.era, events: [] })
        eraMap.get(ev.era).events.push(ev)
      }
      return { eras: Array.from(eraMap.values()), events, warnings: [] }
    }

    function downloadTextFile(filename, content, mime = 'text/plain;charset=utf-8') {
      if (typeof Blob === 'undefined' || typeof URL === 'undefined' || typeof document === 'undefined') return false
      try {
        const blob = new Blob([content], { type: mime })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = filename
        link.click()
        setTimeout(() => { try { URL.revokeObjectURL(url) } catch {} }, 1500)
        return true
      } catch {
        return false
      }
    }

    async function apiCall(action, args = {}, sessionId, signal) {
      const payload = sessionId ? { action, args, sessionId } : { action, args }
      const reqInit = {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        ...(signal ? { signal } : {}),
      }
      try {
        const response = (typeof globalThis !== 'undefined' && typeof globalThis.__DSH_TRANSPORT__?.fetch === 'function')
          ? await globalThis.__DSH_TRANSPORT__.fetch(PATH, reqInit)
          : await fetch(PATH, reqInit)
        let data = null
        try {
          data = await response.json()
        } catch {
          return { ok: false, code: 'BAD_RESPONSE', message: `HTTP ${response.status}` }
        }
        if (data && typeof data === 'object' && 'ok' in data) return data
        if (!response.ok) return { ok: false, code: `HTTP_${response.status}`, message: data?.message || `HTTP ${response.status}` }
        return { ok: true, data }
      } catch (err) {
        if (err?.name === 'AbortError') return { ok: false, code: 'ABORTED', message: 'aborted' }
        return { ok: false, code: 'NETWORK', message: err instanceof Error ? err.message : String(err) }
      }
    }

    // ─── Restored 0.6.0 Novel Studio CSS + v2 Deep Studio Modules ────

    const WORKBENCH_CSS = `
.novel-panel{position:relative;height:100%;width:100%;display:flex;flex-direction:row;overflow:hidden;container:novel-studio / inline-size;box-sizing:border-box;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);font:inherit}
.novel-panel *{box-sizing:border-box;scrollbar-width:thin;scrollbar-color:var(--dsw-alias-border-l2) transparent}
.novel-panel button,.novel-panel input,.novel-panel textarea,.novel-panel select{font:inherit}
.novel-svg{display:inline-block;flex-shrink:0;vertical-align:middle}
.novel-inline{display:inline-flex;align-items:center;gap:6px;min-width:0}
.novel-num{font-variant-numeric:tabular-nums}

/* Left Collapsible Studio Sidebar (256px <-> 56px) */
.novel-sidebar{flex:0 0 256px;width:256px;height:100%;display:flex;flex-direction:column;overflow:hidden;background:var(--dsw-specific-sidebar-fill,var(--dsw-alias-bg-layer-1));border-right:1px solid var(--dsw-alias-border-l2);transition:width .18s ease,flex-basis .18s ease,transform .18s ease;min-width:0;z-index:20}
.novel-sidebar-head{flex-shrink:0;display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:50px;padding:9px 10px 9px 12px;border-bottom:1px solid var(--dsw-alias-border-l2)}
[data-platform=darwin] .novel-panel .novel-sidebar-head{padding-top:calc(10px + var(--dsh-frame-top-clearance,0px))}
.novel-sidebar-head button,.novel-stage-head button,.novel-stage-head a,.novel-stage-head select{-webkit-app-region:no-drag}
.novel-brand{display:flex;align-items:center;gap:8px;color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));min-width:0;cursor:pointer;background:transparent;border:none;padding:0}
.novel-brand-mark{width:28px;height:28px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 14%,var(--dsw-alias-bg-base));color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));border:1px solid color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 24%,transparent)}
.novel-brand strong{color:var(--dsw-alias-label-primary);font-size:14.5px;font-weight:700;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.novel-panel .novel-sidebar-toggle{width:28px;height:28px;padding:0;border-color:transparent;background:transparent;color:var(--dsw-alias-label-primary);border-radius:7px;flex-shrink:0}
.novel-panel .novel-sidebar-toggle:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-2));border-color:transparent;color:var(--dsw-alias-state-business-primary,var(--dsw-alias-label-primary))}
.novel-drawer-close,.novel-drawer-trigger,.novel-narrow-bar,.novel-sidebar-backdrop{display:none}
.novel-sidebar-book{flex-shrink:0;display:grid;gap:8px;padding:10px 10px 10px;border-bottom:1px solid var(--dsw-alias-border-l2)}
.novel-sidebar-book select{padding:6px 9px;font-size:12.5px;font-weight:500;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l2)}
.novel-sidebar-book-actions{display:flex;align-items:center;gap:6px}
.novel-panel .novel-sb-create{flex:1;justify-content:center;padding:5px 9px;font-size:12px;font-weight:600;border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 34%,var(--dsw-alias-border-l2));background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 12%,var(--dsw-alias-bg-base));color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary))}
.novel-panel .novel-sb-create:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 20%,var(--dsw-alias-bg-base));border-color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary))}
.novel-panel .novel-sb-icon-btn{width:28px;height:28px;padding:0;flex-shrink:0;border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}
.novel-panel .novel-sb-icon-btn:hover:not(:disabled){border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 45%,var(--dsw-alias-border-l2));color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 10%,var(--dsw-alias-bg-base))}
.novel-sidebar-id-row{display:flex;align-items:center;justify-content:space-between;gap:5px;min-width:0}
.novel-panel .novel-id-chip{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;padding:3px 7px;white-space:nowrap;border-radius:6px;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;justify-content:flex-start;color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base)}
.novel-panel .novel-focus-chip{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:99px;font-size:11px;font-weight:500;white-space:nowrap;flex-shrink:0;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}
.novel-panel .novel-focus-chip.is-focused{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 42%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 12%,var(--dsw-alias-bg-base));color:var(--dsw-alias-state-success-primary);font-weight:600}

/* Sidebar Scroll Area + Vertical Nav + Collapsible Chapter Tree */
.novel-sidebar-scroll{flex:1;min-height:0;overflow-y:auto;padding:8px 8px 12px;display:flex;flex-direction:column;gap:14px}
.novel-nav{display:grid;gap:3px;width:100%}
.novel-panel .novel-nav-item{position:relative;width:100%;display:flex;align-items:center;gap:9px;padding:6px 9px;border:1px solid transparent;border-radius:9px;background:transparent;color:var(--dsw-alias-label-primary);font-size:13px;font-weight:500;text-align:left;justify-content:flex-start;opacity:1}
.novel-panel .novel-nav-item:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l1)}
.novel-panel .novel-nav-item.active{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 14%,var(--dsw-specific-sidebar-nav-item-active,var(--dsw-alias-bg-layer-2)));color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));font-weight:600;border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 30%,transparent)}
.novel-panel .novel-nav-item.active::before{content:"";position:absolute;left:0;top:7px;bottom:7px;width:3px;border-radius:99px;background:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary))}
.novel-nav-icon{width:24px;height:24px;border-radius:7px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;transition:background .16s ease,color .16s ease}
.novel-nav-icon.is-create{color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 13%,var(--dsw-alias-bg-base))}
.novel-nav-icon.is-lore{color:var(--dsw-alias-state-success-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 13%,var(--dsw-alias-bg-base))}
.novel-nav-icon.is-tools{color:var(--dsw-alias-state-warn-label,var(--dsw-alias-state-warn-primary));background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 14%,var(--dsw-alias-bg-base))}
.novel-nav-item.active .novel-nav-icon{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 22%,var(--dsw-alias-bg-base));color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary))}
.novel-nav-label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.novel-nav-end{display:inline-flex;align-items:center;gap:5px;flex-shrink:0;margin-left:auto}
.novel-nav-dot{width:6px;height:6px;border-radius:99px;background:var(--dsw-alias-state-warn-primary);flex-shrink:0}
.novel-nav-badge{font-size:11px;padding:1px 6px;border-radius:99px;background:var(--dsw-specific-sidebar-nav-item-active,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l1);font-variant-numeric:tabular-nums;line-height:1.45}
.novel-nav-item.active .novel-nav-badge{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 18%,var(--dsw-alias-bg-base));color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 28%,transparent)}
.novel-nav-badge.is-warn{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 16%,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-state-warn-primary);font-weight:600}
.novel-sidebar-chapters{display:grid;gap:6px;border-top:1px solid var(--dsw-alias-border-l2);padding-top:10px}
.novel-sidebar-chapters > summary{list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:6px;padding:4px 5px;border-radius:7px;font-size:11.5px;font-weight:600;color:var(--dsw-alias-label-primary);user-select:none}
.novel-sidebar-chapters > summary::-webkit-details-marker{display:none}
.novel-sidebar-chapters > summary:hover{color:var(--dsw-alias-state-business-primary,var(--dsw-alias-label-primary));background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-2))}
.novel-sidebar-chapters-body{display:grid;gap:8px;padding-top:2px}
.novel-sidebar-filter{padding:5px 8px!important;font-size:12px!important}
.novel-rail-vol{display:grid;gap:2px}
.novel-rail-vol-title{font-size:10.5px;font-weight:600;color:var(--dsw-alias-label-secondary);text-transform:uppercase;letter-spacing:.05em;padding:4px 6px 2px}
.novel-tree-row{display:flex;align-items:center;gap:2px;min-width:0;border-radius:7px}
.novel-panel .novel-tree-btn{flex:1;min-width:0;display:flex;align-items:center;justify-content:space-between;gap:6px;padding:5px 7px;text-align:left;border-radius:7px;background:transparent;border:1px solid transparent;color:var(--dsw-alias-label-primary)}
.novel-panel .novel-tree-btn:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-label-primary);border-color:transparent}
.novel-panel .novel-tree-btn.active{background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 13%,var(--dsw-specific-sidebar-nav-item-active,var(--dsw-alias-bg-layer-2)));border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 26%,transparent);color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));font-weight:600}
.novel-tree-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12.5px}
.novel-tree-meta{display:inline-flex;align-items:center;gap:3px;font-size:10.5px;color:var(--dsw-alias-label-secondary);white-space:nowrap;flex-shrink:0}
.novel-tree-order{display:flex;gap:1px;flex-shrink:0;opacity:.7;transition:opacity .14s ease}
.novel-tree-row:hover .novel-tree-order,.novel-tree-row:focus-within .novel-tree-order{opacity:1}
.novel-panel .novel-icon-btn{padding:2px 4px;font-size:11px;line-height:1;border-radius:5px;border-color:transparent;background:transparent;color:var(--dsw-alias-label-secondary)}
.novel-panel .novel-icon-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-2));border-color:transparent;color:var(--dsw-alias-label-primary)}
.novel-sidebar-recycle{margin-top:4px;border-top:1px dashed var(--dsw-alias-border-l2);padding-top:6px;display:grid;gap:5px}
.novel-sidebar-recycle > summary{list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:6px;padding:3px 5px;border-radius:6px;font-size:11.5px;color:var(--dsw-alias-label-secondary);user-select:none}
.novel-sidebar-recycle > summary::-webkit-details-marker{display:none}
.novel-sidebar-recycle > summary:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-label-primary)}
.novel-recycle-row{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:3px 5px;font-size:11.5px;color:var(--dsw-alias-label-secondary)}

/* Sticky Sidebar Footer */
.novel-sidebar-foot{flex-shrink:0;display:grid;gap:7px;padding:9px 10px;border-top:1px solid var(--dsw-alias-border-l2);background:var(--dsw-specific-sidebar-fill,var(--dsw-alias-bg-layer-1))}
.novel-sidebar-foot-meta{display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0}
.novel-panel .novel-version-chip{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:99px;font-size:11px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.novel-cap-dot{width:8px;height:8px;border-radius:99px;background:var(--dsw-alias-label-tertiary);flex-shrink:0}
.novel-cap-dot.is-ready{background:var(--dsw-alias-state-success-primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-state-success-primary) 22%,transparent)}
.novel-panel .novel-foot-action{display:inline-flex;align-items:center;justify-content:center;gap:6px;width:100%;padding:6px 10px;border-radius:8px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 35%,var(--dsw-alias-border-l2));background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 10%,var(--dsw-alias-bg-base));color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));font-size:12px;font-weight:600}
.novel-panel .novel-foot-action:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 18%,var(--dsw-alias-bg-base));border-color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary))}

/* Right Main Stage & Contextual Stage Header */
.novel-stage{flex:1;min-width:0;height:100%;display:flex;flex-direction:column;overflow:hidden;background:var(--dsw-alias-bg-base)}
.novel-stage-head{flex-shrink:0;min-height:50px;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 20px;border-bottom:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base)}
[data-platform=darwin] .novel-panel .novel-stage-head{padding-top:calc(10px + var(--dsh-frame-top-clearance,0px))}
.novel-stage-title-group{display:flex;align-items:center;gap:8px;min-width:0}
.novel-stage-section-icon{color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));display:inline-flex;align-items:center;flex-shrink:0}
.novel-stage-title{margin:0;font-size:15px;font-weight:600;letter-spacing:-.01em;color:var(--dsw-alias-label-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.novel-stage-book-pill{font-size:11.5px;padding:2px 9px;border-radius:99px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:220px}
.novel-stage-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end;min-width:0}
.novel-panel .novel-kpi-pill{display:inline-flex;align-items:center;gap:5px;padding:4px 9px;border-radius:99px;font-size:11.5px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);white-space:nowrap}
.novel-panel .novel-kpi-pill strong{color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums}
.novel-panel .novel-kpi-pill.is-warn{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 42%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 10%,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-state-warn-primary)}
.novel-panel .novel-kpi-pill.is-warn strong{color:var(--dsw-alias-state-warn-primary)}
.novel-panel .novel-kpi-pill.is-ok{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 42%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 10%,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-state-success-primary);font-weight:600}
.novel-stage-body{flex:1;min-height:0;overflow-y:auto;padding:16px 20px;display:flex;flex-direction:column;gap:12px}

/* Shared Buttons, Controls, Badges & Cards */
.novel-chapter-select{width:auto!important;max-width:240px;padding:4px 8px!important;font-size:12.5px}
.novel-cap-pill{font-size:11px;padding:2px 9px;border-radius:99px;border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 22%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-label-secondary);white-space:nowrap}
.novel-actions{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.novel-panel button{display:inline-flex;align-items:center;justify-content:center;gap:5px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);border-radius:8px;padding:6px 11px;cursor:pointer;transition:border-color .16s ease,background .16s ease,color .16s ease,transform .12s ease}
.novel-panel button:hover:not(:disabled){border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 65%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,var(--dsw-alias-bg-layer-1))}
.novel-panel button:focus-visible,.novel-panel input:focus-visible,.novel-panel textarea:focus-visible,.novel-panel select:focus-visible,.novel-panel a:focus-visible{outline:2px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 55%,transparent);outline-offset:1px}
.novel-panel button:disabled{opacity:.48;cursor:default}
.novel-panel .novel-btn-sm{padding:4px 8px;font-size:12px;border-radius:7px}
.novel-panel .novel-btn-accent{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 45%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-brand-primary);font-weight:500}
.novel-panel .novel-btn-accent:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-brand-primary) 20%,var(--dsw-alias-bg-layer-1))}
.novel-panel .novel-danger-btn{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 50%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-state-error-primary);font-weight:500}
.novel-panel .novel-primary{background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base);border-color:var(--dsw-alias-brand-primary);font-weight:600;padding:7px 14px}
.novel-panel .novel-primary:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-brand-primary) 86%,var(--dsw-alias-label-primary));border-color:var(--dsw-alias-brand-primary)}
.novel-banner-bar{flex-shrink:0;padding:10px 20px 0;display:grid;gap:8px}
.novel-create-drawer{display:grid;gap:12px;padding:14px 16px;border-radius:12px;border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 35%,var(--dsw-alias-border-l1));background:var(--dsw-alias-bg-layer-1);box-shadow:0 8px 24px color-mix(in srgb,var(--dsw-alias-bg-base) 65%,transparent)}
.novel-genre-picks{display:grid;gap:6px}

/* WelcomeStudio Hero & Bookshelf Cards */
.novel-welcome{flex:1;padding:6px 2px 28px}
.novel-welcome-inner{max-width:960px;margin:0 auto;display:grid;gap:18px}
.novel-welcome-hero{display:grid;gap:14px;padding:22px;border-radius:14px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);box-shadow:0 10px 28px color-mix(in srgb,var(--dsw-alias-bg-base) 55%,transparent)}
.novel-welcome-badge{display:flex;align-items:center;gap:8px;flex-wrap:wrap;color:var(--dsw-alias-brand-primary);font-weight:600;font-size:13px}
.novel-welcome-title{margin:0;font-size:21px;line-height:1.3;letter-spacing:-.02em;color:var(--dsw-alias-label-primary)}
.novel-welcome-sub{margin:0;font-size:13.5px;line-height:1.65;color:var(--dsw-alias-label-secondary);max-width:70ch}
.novel-welcome-form{display:grid;gap:11px;padding:14px;border-radius:11px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base)}
.novel-section-label{font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:var(--dsw-alias-label-secondary)}
.novel-welcome-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px}
.novel-welcome-card{display:grid;gap:6px;padding:12px 13px;border-radius:10px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);text-align:left;transition:border-color .15s ease,transform .12s ease}
.novel-welcome-card.is-clickable{cursor:pointer}
.novel-welcome-card.is-clickable:hover{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 55%,var(--dsw-alias-border-l1))}
.novel-welcome-card p{margin:0;line-height:1.5;font-size:12.5px}
.novel-welcome-card-head{display:flex;align-items:center;gap:8px}
.novel-icon-badge{width:28px;height:28px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 13%,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-brand-primary)}
.novel-books-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:12px}
.novel-book-card{padding:14px 15px;border-radius:12px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);display:grid;gap:9px;transition:border-color .15s ease}
.novel-book-card:hover{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 45%,var(--dsw-alias-border-l1))}
.novel-book-card.is-focused{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 45%,var(--dsw-alias-border-l1))}

/* Layout Helpers, Cards, Pills & Forms */
.novel-count{margin-left:2px;font-size:11px;padding:1px 6px;border-radius:99px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary)}
.novel-split{display:grid;grid-template-columns:minmax(256px,340px) minmax(0,1fr);gap:14px;align-items:start;min-width:0}
.novel-split-list,.novel-split-detail{display:grid;gap:10px;min-width:0}
.novel-stack{display:grid;gap:12px;min-width:0}.novel-stack-sm{display:grid;gap:7px;min-width:0}
.novel-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}
.novel-head-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}
.novel-group-bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.novel-panel .novel-pill{border-radius:99px;padding:4px 11px;font-size:12px;background:var(--dsw-alias-bg-layer-1)}
.novel-panel .novel-pill.active{border-color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-brand-primary);font-weight:600}
.novel-card-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:11px;min-width:0}
.novel-list{display:grid;gap:9px;min-width:0}
.novel-record-item,.novel-card{padding:12px 14px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);display:grid;gap:8px;min-width:0;transition:border-color .15s ease,background .15s ease}
.novel-record-item:hover,.novel-card:hover{border-color:var(--dsw-alias-border-l2)}
.novel-record-item.active,.novel-card.active{border-color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 7%,var(--dsw-alias-bg-layer-1))}
.novel-record-title{font-size:13.5px;color:var(--dsw-alias-label-primary)}
.novel-id-inline{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:var(--dsw-alias-label-secondary);padding:1px 5px;border-radius:5px;background:var(--dsw-alias-bg-layer-2)}
.novel-type-pill{display:inline-flex;align-items:center;padding:2px 7px;border-radius:6px;font-size:11px;font-weight:600;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-brand-primary);white-space:nowrap}
.novel-meta-tag{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:6px;font-size:11.5px;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);max-width:100%;word-break:break-word}
.novel-meta-tag.is-accent{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 35%,var(--dsw-alias-border-l1));color:var(--dsw-alias-brand-primary)}
.novel-relation-bar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:6px 8px;border-radius:8px;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l1)}
.novel-beat-mini{display:flex;align-items:center;gap:5px;flex-wrap:wrap}
.novel-beat-pill{font-size:11px;padding:2px 7px;border-radius:6px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-secondary)}
.novel-beat-pill.is-set{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 35%,var(--dsw-alias-border-l1));color:var(--dsw-alias-label-primary)}
.novel-beat-pill.is-done{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 45%,var(--dsw-alias-border-l1));color:var(--dsw-alias-state-success-primary)}
.novel-subcard{padding:10px 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-base);display:grid;gap:7px;min-width:0}
.novel-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;min-width:0}
.novel-card p,.novel-record-item p{margin:0;color:var(--dsw-alias-label-secondary);line-height:1.58;white-space:pre-wrap;word-break:break-word}
.novel-excerpt{font-size:12.5px}
.novel-muted{color:var(--dsw-alias-label-secondary);font-size:12px}
.novel-form,.novel-editor{display:grid;gap:11px;padding:14px 16px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:11px;min-width:0}
.novel-field,.novel-panel label{display:grid;gap:4px;color:var(--dsw-alias-label-secondary);font-size:12px;min-width:0}
.novel-panel .novel-check,.novel-panel .novel-check-item{display:flex;align-items:center;gap:6px;font-size:12.5px;color:var(--dsw-alias-label-primary);cursor:pointer}
.novel-panel .novel-check input,.novel-panel .novel-check-item input{width:auto;margin:0;flex-shrink:0}
.novel-panel input,.novel-panel textarea,.novel-panel select{width:100%;min-width:0;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:7px 10px;transition:border-color .15s ease}
.novel-panel input:hover,.novel-panel textarea:hover,.novel-panel select:hover{border-color:var(--dsw-alias-border-l2)}
.novel-panel textarea{resize:vertical;line-height:1.65;min-height:76px}
.novel-panel .novel-editor-textarea{min-height:360px;font-family:ui-serif,Georgia,Cambria,"Songti SC","Noto Serif SC",serif;font-size:15.5px;line-height:1.95;padding:18px 20px}
.novel-panel .novel-prose-select{min-height:120px;background:var(--dsw-alias-bg-base);font-family:ui-serif,Georgia,Cambria,"Songti SC","Noto Serif SC",serif;line-height:1.75}
.novel-panel .novel-num-input{width:64px!important;text-align:center;padding:5px 6px!important}
.novel-editor-shell{display:grid;gap:10px;padding:16px 18px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}
.novel-editor-meta-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.novel-editor-title-input{flex:1;min-width:160px;font-size:15px!important;font-weight:600}
.novel-toolbar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:6px 0;border-top:1px solid var(--dsw-alias-border-l1);border-bottom:1px solid var(--dsw-alias-border-l1)}
.novel-find-bar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:8px 10px;border-radius:9px;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l1)}
.novel-find-bar input{width:160px!important;padding:5px 8px!important;font-size:12.5px}
.novel-context-drawer{border:1px solid var(--dsw-alias-border-l1);border-radius:10px;padding:10px 12px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 35%,var(--dsw-alias-bg-base));display:grid;gap:10px}
.novel-context-drawer > summary{cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:8px;font-weight:600;font-size:13px;color:var(--dsw-alias-label-primary)}
.novel-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.novel-segmented{display:inline-flex;gap:4px;flex-wrap:wrap;padding:3px;border-radius:9px;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l1);width:fit-content}
.novel-segmented button{border-color:transparent;background:transparent;padding:5px 11px;font-size:12.5px}
.novel-segmented .active{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 45%,var(--dsw-alias-border-l1));color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 13%,var(--dsw-alias-bg-layer-1));font-weight:600}
.novel-meta{display:flex;gap:7px;align-items:center;flex-wrap:wrap;color:var(--dsw-alias-label-secondary);font-size:12px}
.novel-chips{display:flex;gap:5px;align-items:center;flex-wrap:wrap;min-width:0}
.novel-panel .novel-chip{padding:3px 9px;border-radius:99px;font-size:11.5px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1)}
.novel-chip-sep{color:var(--dsw-alias-label-secondary);font-size:12px}
.novel-badge{display:inline-flex;align-items:center;gap:4px;border-radius:99px;padding:2px 8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:11px;white-space:nowrap}
.novel-pending,.novel-running,.novel-warn{color:var(--dsw-alias-state-warn-primary);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 13%,var(--dsw-alias-bg-layer-2))}
.novel-approved,.novel-completed,.novel-ok{color:var(--dsw-alias-state-success-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 13%,var(--dsw-alias-bg-layer-2))}
.novel-info{color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 13%,var(--dsw-alias-bg-layer-2))}
.novel-error,.novel-rejected,.novel-cancelled,.novel-stale{color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 13%,var(--dsw-alias-bg-layer-2))}
.novel-notice{padding:8px 12px;border-radius:9px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.55;display:flex;align-items:center;justify-content:space-between;gap:8px}
.novel-notice.novel-error{color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,var(--dsw-alias-bg-layer-2))}
.novel-notice.novel-ok{color:var(--dsw-alias-state-success-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 10%,var(--dsw-alias-bg-layer-2))}
.novel-accent-card{padding:12px 14px;border-radius:11px;border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 42%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 6%,var(--dsw-alias-bg-layer-1));display:grid;gap:8px}
.novel-conflict{padding:11px 13px;border-radius:10px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-warn-primary) 45%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 10%,var(--dsw-alias-bg-base));display:grid;gap:9px}
.novel-conflict-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-weight:600;color:var(--dsw-alias-state-warn-primary)}

/* AI Writing Toolbar & Context Pack Drawer */
.novel-ai-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:7px 11px;border-radius:9px;border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 26%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 6%,var(--dsw-alias-bg-base))}
.novel-ai-toolbar-label{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:var(--dsw-alias-brand-primary)}
.novel-ai-pack{display:grid;gap:10px;padding:13px 15px;border-radius:11px;border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 42%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 5%,var(--dsw-alias-bg-layer-1))}
.novel-ai-prompt{width:100%;min-height:130px;max-height:260px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:1.6;background:var(--dsw-alias-bg-base)}

/* Character Studio & Interactive SVG Relationship Graph */
.novel-char-avatar{width:34px;height:34px;border-radius:99px;display:inline-flex;align-items:center;justify-content:center;font-weight:700;font-size:14px;flex-shrink:0;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 16%,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-brand-primary);border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 32%,var(--dsw-alias-border-l1))}
.novel-char-dossier{display:grid;gap:6px;font-size:12.5px}
.novel-char-field{display:grid;gap:2px;padding:6px 8px;border-radius:7px;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l1)}
.novel-char-field small{font-size:10.5px;font-weight:600;color:var(--dsw-alias-label-tertiary)}
.novel-char-field span{color:var(--dsw-alias-label-primary);line-height:1.5;white-space:pre-wrap;word-break:break-word}
.novel-graph-layout{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(260px,1fr);gap:12px;align-items:start}
.novel-graph-canvas{border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);padding:10px;display:grid;gap:8px;overflow:hidden}
.novel-rel-svg{width:100%;height:auto;min-height:340px;display:block;border-radius:9px;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l1)}
.novel-rel-node{cursor:pointer}
.novel-rel-edge{cursor:pointer}

/* Foreshadowing 4-Column Kanban Board */
.novel-kanban-grid{display:grid;grid-template-columns:repeat(4,minmax(215px,1fr));gap:10px;align-items:start;overflow-x:auto;padding-bottom:4px}
.novel-kanban-col{display:grid;gap:8px;padding:10px;border-radius:11px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);min-width:215px}
.novel-kanban-col.is-planted{border-top:3px solid var(--dsw-alias-label-secondary)}
.novel-kanban-col.is-developing{border-top:3px solid var(--dsw-alias-brand-primary)}
.novel-kanban-col.is-hinted{border-top:3px solid var(--dsw-alias-state-warn-primary)}
.novel-kanban-col.is-resolved{border-top:3px solid var(--dsw-alias-state-success-primary)}
.novel-kanban-col-head{display:flex;align-items:center;justify-content:space-between;gap:6px;padding-bottom:4px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.novel-kanban-card{padding:10px 11px;border-radius:9px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);display:grid;gap:7px;transition:border-color .15s ease}
.novel-kanban-card:hover{border-color:var(--dsw-alias-border-l2)}
.novel-kanban-card.is-overdue{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 55%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 4%,var(--dsw-alias-bg-base))}
.novel-kanban-stage-bar{display:flex;align-items:center;justify-content:space-between;gap:4px;padding-top:4px;border-top:1px dashed var(--dsw-alias-border-l1)}

/* Visual Story Timeline Spine */
.novel-timeline-era{display:grid;gap:10px}
.novel-timeline-era-head{display:flex;align-items:center;gap:8px;padding:6px 12px;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,var(--dsw-alias-bg-layer-1));border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 26%,var(--dsw-alias-border-l1));width:fit-content}
.novel-timeline-spine{position:relative;display:grid;gap:11px;margin-left:12px;padding-left:20px;border-left:2px solid var(--dsw-alias-border-l2)}
.novel-timeline-item{position:relative}
.novel-timeline-dot{position:absolute;left:-27px;top:16px;width:12px;height:12px;border-radius:99px;background:var(--dsw-alias-brand-primary);border:2px solid var(--dsw-alias-bg-base);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-brand-primary) 28%,transparent)}
.novel-timeline-dot.is-paradox{background:var(--dsw-alias-state-error-primary);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-error-primary) 28%,transparent)}
.novel-timeline-dot.is-flashback{background:var(--dsw-alias-state-warn-primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-state-warn-primary) 28%,transparent)}
.novel-age-chip{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:99px;font-size:11.5px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}
.novel-age-chip.is-paradox{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 55%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,var(--dsw-alias-bg-base));color:var(--dsw-alias-state-error-primary);font-weight:600}
.novel-multiselect-box{display:flex;flex-wrap:wrap;gap:6px;padding:8px 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);max-height:140px;overflow-y:auto}
.novel-multiselect-pill{display:inline-flex!important;align-items:center;gap:5px;padding:3px 9px;border-radius:99px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);font-size:12px;color:var(--dsw-alias-label-primary);cursor:pointer}
.novel-multiselect-pill input{width:auto!important;margin:0}

/* Consistency Check Multi-Category KPIs & AI Finding Cards */
.novel-review-kpis{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:8px}
.novel-review-kpi{padding:9px 11px;border-radius:9px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);display:grid;gap:2px;text-align:left;justify-items:start}
.novel-review-kpi small{font-size:11px;color:var(--dsw-alias-label-secondary)}
.novel-review-kpi strong{font-size:17px;font-variant-numeric:tabular-nums}
.novel-review-kpi.is-active{border-color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,var(--dsw-alias-bg-base))}
.novel-review-kpi.is-alert strong{color:var(--dsw-alias-state-error-primary)}
.novel-finding-card.is-ai{border-left:3px solid var(--dsw-alias-brand-primary)}
.novel-finding-card.is-resolved{opacity:.66}
.novel-suggestion-box{padding:7px 10px;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 7%,var(--dsw-alias-bg-base));border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 22%,var(--dsw-alias-border-l1));font-size:12px;color:var(--dsw-alias-label-primary);line-height:1.55}

/* 4-Column Red/Green Diff & History Drawer */
.novel-diff-wrap{border:1px solid var(--dsw-alias-border-l1);border-radius:9px;overflow:auto;max-height:320px;background:var(--dsw-alias-bg-base);font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:11.5px}
.novel-diff-table{width:100%;border-collapse:collapse;table-layout:fixed}
.novel-diff-table th{position:sticky;top:0;background:var(--dsw-alias-bg-layer-1);border-bottom:1px solid var(--dsw-alias-border-l1);padding:5px 8px;text-align:left;font-weight:600;font-size:11px;color:var(--dsw-alias-label-secondary)}
.novel-diff-num{width:38px;padding:2px 6px;text-align:right;user-select:none;color:var(--dsw-alias-label-tertiary);border-right:1px solid var(--dsw-alias-border-l1);vertical-align:top;font-variant-numeric:tabular-nums}
.novel-diff-cell{padding:2px 8px;white-space:pre-wrap;word-break:break-word;vertical-align:top;border-right:1px solid var(--dsw-alias-border-l1)}
.novel-diff-del-num{background:var(--dsw-alias-file-diff-deleted-gutter,rgba(217,48,37,.14));color:var(--dsw-alias-file-diff-deleted-marker,#c5221f)}
.novel-diff-del{background:var(--dsw-alias-file-diff-deleted-bg,rgba(217,48,37,.1))}
.novel-diff-add-num{background:var(--dsw-alias-file-diff-added-gutter,rgba(24,128,56,.14));color:var(--dsw-alias-file-diff-added-marker,#137333)}
.novel-diff-add{background:var(--dsw-alias-file-diff-added-bg,rgba(24,128,56,.1))}
.novel-history-drawer{padding:12px 14px;border-radius:11px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);display:grid;gap:10px}
.novel-history-list{display:flex;gap:7px;overflow-x:auto;padding-bottom:4px}
.novel-panel .novel-rev-chip{display:grid;gap:3px;padding:7px 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);min-width:142px;text-align:left;justify-items:stretch;font-size:11.5px;flex-shrink:0}
.novel-panel .novel-rev-chip.active{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-brand-primary) 40%,transparent)}

/* Verbatim Quote Picker, Empty Cards & Search Bar */
.novel-quote-picker{display:grid;gap:7px;padding:10px;border-radius:9px;border:1px dashed var(--dsw-alias-border-l2);background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 45%,var(--dsw-alias-bg-base))}
.novel-quote-picker > summary{cursor:pointer;font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary)}
.novel-quote-block{margin:2px 0;padding:7px 11px;border-left:3px solid var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-base);border-radius:0 7px 7px 0;color:var(--dsw-alias-label-primary);font-size:12.5px;line-height:1.6}
.novel-quote-sm{font-size:12px;padding:5px 9px}
.novel-empty,.novel-empty-card{padding:26px 14px;text-align:center;color:var(--dsw-alias-label-secondary);line-height:1.6;display:grid;place-items:center;gap:8px}
.novel-empty-card{border:1px dashed var(--dsw-alias-border-l1);border-radius:11px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 50%,transparent)}
.novel-empty-card p{margin:0;max-width:46ch}
.novel-empty-icon{color:var(--dsw-alias-label-tertiary);opacity:.85}
.novel-empty-icon.is-ok{color:var(--dsw-alias-state-success-primary);opacity:1}
.novel-search{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr) minmax(120px,.8fr) auto auto;gap:8px;align-items:center}

/* Visual Pacing Board (0.6.0 Progress Bars & 3-Node Arrow Track) */
.novel-volume-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px}
.novel-volume-card{padding:12px 13px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);display:grid;gap:8px}
.novel-progress-bar{display:flex;height:8px;border-radius:99px;overflow:hidden;background:var(--dsw-alias-bg-layer-2)}
.novel-progress-seg.is-fulfilled{background:var(--dsw-alias-state-success-primary)}
.novel-progress-seg.is-planned{background:var(--dsw-alias-brand-primary)}
.novel-progress-seg.is-late{background:var(--dsw-alias-state-warn-primary)}
.novel-progress-seg.is-overdue{background:var(--dsw-alias-state-error-primary)}
.novel-progress-seg.is-unscheduled{background:var(--dsw-alias-label-secondary);opacity:.4}
.novel-beat-track{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:6px;padding:8px;border-radius:9px;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l1)}
.novel-beat-node{display:grid;gap:2px;padding:6px 9px;border-radius:7px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);min-width:0;text-align:left}
.novel-beat-node.is-clickable{cursor:pointer}
.novel-beat-node.is-clickable:hover{border-color:var(--dsw-alias-brand-primary)}
.novel-beat-node small{font-size:10.5px;color:var(--dsw-alias-label-secondary)}
.novel-beat-node strong{font-size:12px;color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.novel-beat-node.is-filled{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 40%,var(--dsw-alias-border-l1))}
.novel-beat-node.is-planned{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 45%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 8%,var(--dsw-alias-bg-layer-1))}
.novel-beat-node.is-done{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 45%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 9%,var(--dsw-alias-bg-layer-1))}
.novel-beat-node.is-overdue{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 50%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 9%,var(--dsw-alias-bg-layer-1))}
.novel-beat-arrow{color:var(--dsw-alias-label-tertiary);font-size:13px;font-weight:600;text-align:center}
.novel-kpi-mini{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.novel-kpi-card{padding:9px 11px;border-radius:9px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);display:grid;gap:2px}
.novel-kpi-card small{font-size:11px;color:var(--dsw-alias-label-secondary)}
.novel-kpi-card strong{font-size:16px}
.novel-export-preview{width:100%;min-height:150px;max-height:280px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;white-space:pre-wrap}

/* Grouped Sidebar Section Labels, Steppers, Tables & Drawers */
.novel-nav-group-label{font-size:11px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--dsw-alias-label-secondary);padding:9px 10px 4px;user-select:none}
.novel-nav-group-label:first-child{padding-top:2px}
.novel-empty-book-card{max-width:640px;margin:18px auto;padding:24px 22px;border-radius:14px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);display:grid;gap:14px;justify-items:center;text-align:center}
.novel-empty-book-card h2{margin:0;font-size:17px;color:var(--dsw-alias-label-primary)}
.novel-empty-book-card p{margin:0;font-size:13px;line-height:1.65;color:var(--dsw-alias-label-secondary);max-width:52ch}
.novel-empty-book-icon{width:46px;height:46px;border-radius:12px;display:inline-flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 14%,var(--dsw-alias-bg-base));color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));border:1px solid color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 26%,transparent)}
.novel-stepper{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:8px 10px;border-radius:9px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base)}
.novel-step-chip{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:99px;font-size:11.5px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary)}
.novel-step-chip.is-done{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 45%,var(--dsw-alias-border-l1));color:var(--dsw-alias-state-success-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 9%,var(--dsw-alias-bg-base))}
.novel-step-chip.is-current{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 13%,var(--dsw-alias-bg-base));font-weight:600}
.novel-table-wrap{overflow-x:auto;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-base)}
.novel-table{width:100%;border-collapse:collapse;font-size:12px}
.novel-table th,.novel-table td{padding:7px 9px;text-align:left;border-bottom:1px solid var(--dsw-alias-border-l1);vertical-align:top}
.novel-table th{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font-weight:600;white-space:nowrap}
.novel-table tr:last-child td{border-bottom:none}
.novel-draft-drawer,.novel-protect-panel{padding:13px 14px;border-radius:11px;border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 32%,var(--dsw-alias-border-l1));background:var(--dsw-alias-bg-layer-1);display:grid;gap:11px}

/* Wide Collapsed 56px Icon Rail */
@container novel-studio (min-width: 760px){
  .novel-panel.is-sidebar-collapsed .novel-sidebar{flex:0 0 56px;width:56px}
  .novel-panel.is-sidebar-collapsed .novel-nav-group-label{display:none}
  .novel-panel.is-sidebar-collapsed .novel-sidebar-head{justify-content:center;padding:9px 6px}
  .novel-panel.is-sidebar-collapsed .novel-brand-text{display:none}
  .novel-panel.is-sidebar-collapsed .novel-sidebar-book{padding:8px 6px;justify-items:center}
  .novel-panel.is-sidebar-collapsed .novel-sidebar-book select,.novel-panel.is-sidebar-collapsed .novel-sidebar-id-row,.novel-panel.is-sidebar-collapsed .novel-sb-label{display:none}
  .novel-panel.is-sidebar-collapsed .novel-sidebar-book-actions{flex-direction:column;gap:6px;width:100%;align-items:center}
  .novel-panel.is-sidebar-collapsed .novel-sb-create,.novel-panel.is-sidebar-collapsed .novel-sb-icon-btn{width:34px;height:34px;padding:0;flex:none}
  .novel-panel.is-sidebar-collapsed .novel-sidebar-scroll{padding:8px 6px;align-items:center}
  .novel-panel.is-sidebar-collapsed .novel-nav-item{width:38px;height:38px;padding:0;justify-content:center;margin:0 auto}
  .novel-panel.is-sidebar-collapsed .novel-nav-label,.novel-panel.is-sidebar-collapsed .novel-nav-end{display:none}
  .novel-panel.is-sidebar-collapsed .novel-nav-item.has-alert::after{content:"";position:absolute;top:7px;right:7px;width:6px;height:6px;border-radius:99px;background:var(--dsw-alias-state-warn-primary)}
  .novel-panel.is-sidebar-collapsed .novel-sidebar-chapters{display:none}
  .novel-panel.is-sidebar-collapsed .novel-sidebar-foot{padding:8px 6px;justify-items:center}
  .novel-panel.is-sidebar-collapsed .novel-sidebar-foot-meta,.novel-panel.is-sidebar-collapsed .novel-foot-action-text{display:none}
  .novel-panel.is-sidebar-collapsed .novel-foot-action{width:36px;height:36px;padding:0}
}

/* Narrow Right-Sidebar Pane (max-width: 759px): Slide-out Drawer + Narrow Bar */
@container novel-studio (max-width: 759px){
  .novel-sidebar{position:absolute;inset:0 auto 0 0;width:min(272px,86cqi);flex:none;transform:translateX(-105%);box-shadow:8px 0 28px rgba(0,0,0,.22)}
  .novel-panel.is-drawer-open .novel-sidebar{transform:translateX(0)}
  .novel-panel.is-drawer-open .novel-sidebar-backdrop{display:block;position:absolute;inset:0;background:rgba(0,0,0,.35);z-index:15}
  .novel-collapse-btn,.novel-expand-btn{display:none!important}
  .novel-drawer-trigger,.novel-drawer-close{display:inline-flex!important}
  .novel-narrow-bar{display:grid;gap:7px;flex-shrink:0;padding:8px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);background:var(--dsw-specific-sidebar-fill,var(--dsw-alias-bg-layer-1))}
  .novel-narrow-book-row{display:flex;align-items:center;gap:6px;min-width:0}
  .novel-narrow-book-row select{flex:1;min-width:0;padding:5px 8px;font-size:12.5px}
  .novel-narrow-nav{display:flex;flex-wrap:nowrap;overflow-x:auto;gap:5px;padding-bottom:2px;scrollbar-width:thin}
  .novel-panel .novel-narrow-pill{flex:0 0 auto;display:inline-flex;align-items:center;gap:5px;padding:5px 9px;border-radius:99px;font-size:12px;font-weight:500;white-space:nowrap;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}
  .novel-panel .novel-narrow-pill.active{border-color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));background:color-mix(in srgb,var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary)) 13%,var(--dsw-alias-bg-base));color:var(--dsw-alias-state-business-primary,var(--dsw-alias-brand-primary));font-weight:600}
  .novel-stage-head{padding:8px 12px}
  .novel-stage-book-pill,.novel-kpi-pill.is-secondary{display:none}
  .novel-banner-bar{padding:8px 12px 0}
  .novel-stage-body{padding:12px}
  .novel-split,.novel-graph-layout{grid-template-columns:minmax(0,1fr)}
  .novel-search{grid-template-columns:minmax(0,1fr)}
  .novel-welcome-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
  .novel-beat-track{grid-template-columns:minmax(0,1fr);gap:4px}
  .novel-beat-arrow{display:none}
  .novel-cap-pill{display:none}
  .novel-editor-shell{padding:12px}
  .novel-panel .novel-editor-textarea{padding:12px;font-size:14.5px;min-height:260px}
}
@container novel-studio (max-width: 460px){
  .novel-grid,.novel-kpi-mini,.novel-welcome-grid,.novel-card-grid,.novel-books-grid{grid-template-columns:minmax(0,1fr)}
  .novel-kpi-pill{display:none}
}

/* Visual refinement: keep the established DSH token palette, improve hierarchy and readability. */
.novel-stage-body{padding:18px 20px;gap:14px;background:color-mix(in srgb,var(--dsw-alias-bg-base) 97%,var(--dsw-alias-label-primary) 3%)}
.novel-card-grid{grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr));gap:12px}
.novel-record-item,.novel-card{box-shadow:0 1px 2px color-mix(in srgb,var(--dsw-alias-bg-base) 70%,transparent)}
.novel-record-item:hover,.novel-card:hover{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 28%,var(--dsw-alias-border-l2));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 3%,var(--dsw-alias-bg-layer-1))}
.novel-card > strong,.novel-record-title{overflow-wrap:anywhere;line-height:1.45}
.novel-card-head > :first-child{min-width:0}
.novel-card-head > .novel-chips{max-width:100%;row-gap:6px}
.novel-panel .novel-icon-btn{min-width:28px;min-height:28px;justify-content:center;align-items:center}
.novel-panel button:active:not(:disabled){transform:translateY(1px)}
.novel-panel button,.novel-panel a{touch-action:manipulation}
.novel-panel input[type=checkbox]{width:15px;height:15px;accent-color:var(--dsw-alias-brand-primary);flex-shrink:0}
.novel-panel input::placeholder,.novel-panel textarea::placeholder{color:var(--dsw-alias-label-tertiary);opacity:1}
.novel-panel textarea{tab-size:2}
.novel-panel .novel-editor-textarea{font-size:16px;line-height:1.9;letter-spacing:.012em;min-height:390px;caret-color:var(--dsw-alias-brand-primary)}
.novel-toolbar{padding:8px 0;row-gap:7px}
.novel-notice{border:1px solid var(--dsw-alias-border-l1);box-shadow:0 1px 2px color-mix(in srgb,var(--dsw-alias-bg-base) 65%,transparent)}
.novel-notice.novel-error{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 30%,var(--dsw-alias-border-l1))}
.novel-notice.novel-ok{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 30%,var(--dsw-alias-border-l1))}
.novel-segmented button{min-height:30px}
.novel-panel :focus-visible{scroll-margin-block:70px}
@container novel-studio (max-width: 759px){
  .novel-stage-body{padding:12px 14px;gap:12px}
  .novel-stage-head{align-items:flex-start;gap:8px;flex-wrap:wrap}
  .novel-stage-actions{max-width:100%;justify-content:flex-start}
  .novel-card-grid{grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr))}
  .novel-panel .novel-editor-textarea{min-height:280px;font-size:16px}
  .novel-find-bar input{width:min(100%,210px)!important}
  .novel-chat-msg{max-width:96%}
}
@container novel-studio (max-width: 460px){
  .novel-card-head{align-items:flex-start}
  .novel-card-head > .novel-actions{width:100%}
  .novel-toolbar > button,.novel-toolbar > .novel-actions{flex-shrink:0}
  .novel-stage-title-group{width:100%}
  .novel-panel .novel-editor-textarea{padding:14px;min-height:240px}
}
@media (prefers-reduced-motion: reduce){
  .novel-panel *,.novel-panel *::before,.novel-panel *::after{animation-duration:.01ms!important;transition-duration:.01ms!important;scroll-behavior:auto!important}
}

/* Ideation & Outline Discussion Room */
.novel-discussion-layout{display:grid;grid-template-columns:minmax(180px,230px) minmax(0,1fr);gap:12px;align-items:start}
.novel-discussion-sidebar{display:grid;gap:8px;padding:10px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);min-width:0}
.novel-thread-list{display:grid;gap:6px;max-height:480px;overflow-y:auto}
.novel-thread-item{display:grid;gap:4px;padding:8px 9px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);text-align:left;cursor:pointer;min-width:0;justify-items:stretch}
.novel-thread-item:hover{border-color:var(--dsw-alias-border-l2)}
.novel-thread-item.is-active{border-color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 9%,var(--dsw-alias-bg-base))}
.novel-thread-item strong{font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.novel-thread-item small{font-size:11px;color:var(--dsw-alias-label-secondary);line-height:1.45}
.novel-chat-scroll{display:grid;gap:10px;max-height:520px;overflow-y:auto;padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-base)}
.novel-chat-msg{display:grid;gap:3px;max-width:90%;min-width:0}
.novel-chat-msg.is-user{justify-self:end;justify-items:end}
.novel-chat-msg.is-ai{justify-self:start;justify-items:start}
.novel-chat-bubble{padding:9px 12px;border-radius:11px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.65;font-size:13px;color:var(--dsw-alias-label-primary);text-align:left}
.novel-chat-msg.is-user .novel-chat-bubble{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,var(--dsw-alias-bg-base));border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 30%,var(--dsw-alias-border-l1))}
.novel-chat-msg.is-ai .novel-chat-bubble{background:var(--dsw-alias-bg-layer-1)}
.novel-chat-msg.is-roundtable .novel-chat-bubble{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 32%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 5%,var(--dsw-alias-bg-layer-1))}
.novel-chat-meta{font-size:11px;color:var(--dsw-alias-label-secondary)}
.novel-chat-composer{display:grid;gap:8px;padding:10px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.novel-chat-starters{display:flex;flex-wrap:wrap;gap:6px}
.novel-chat-starter{font-size:11.5px;padding:4px 9px;border-radius:99px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);cursor:pointer}
.novel-chat-starter:hover{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}
.novel-discussion-empty{display:grid;gap:8px;padding:16px;border:1px dashed var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-base);text-align:center;justify-items:center}
.novel-discussion-empty h3{margin:0;font-size:15px;color:var(--dsw-alias-label-primary)}
.novel-discussion-empty p{margin:0;font-size:12.5px;line-height:1.6;color:var(--dsw-alias-label-secondary);max-width:60ch}
.novel-discussion-proposal{display:grid;gap:10px;padding:12px 14px;border-radius:11px;border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 36%,var(--dsw-alias-border-l1));background:var(--dsw-alias-bg-layer-1)}
.novel-discussion-change{display:grid;gap:4px;padding:8px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-base)}
.novel-discussion-change p{margin:0;font-size:12px;line-height:1.55;color:var(--dsw-alias-label-primary);white-space:pre-wrap;overflow-wrap:anywhere}
@media (max-width: 760px){.novel-discussion-layout{grid-template-columns:minmax(0,1fr)}.novel-chat-scroll{max-height:420px}}

/* Story Canvas (cards, links, notes, multi-page) */
.novel-canvas-layout{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:12px;align-items:start}
.novel-canvas-shell{position:relative;height:640px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;overflow:hidden;background:radial-gradient(circle at 1px 1px,var(--dsw-alias-border-l1) 1px,transparent 0) 0 0/24px 24px,var(--dsw-alias-bg-base);touch-action:none;cursor:grab;user-select:none}
.novel-canvas-shell.is-linking{cursor:crosshair}
.novel-canvas-world{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform}
.novel-canvas-card{position:absolute;z-index:3;display:grid;gap:6px;padding:10px 12px;border-radius:10px;border:1px solid var(--dsw-alias-border-l1);border-left:4px solid var(--card-accent,#3b82f6);background:color-mix(in srgb,var(--card-accent,#3b82f6) 6%,var(--dsw-alias-bg-layer-1));box-shadow:0 2px 8px rgba(0,0,0,.08);cursor:grab;overflow:hidden;box-sizing:border-box}
.novel-canvas-card:hover{border-color:var(--dsw-alias-border-l2);box-shadow:0 4px 14px rgba(0,0,0,.13)}
.novel-canvas-card.is-selected{box-shadow:0 0 0 2px var(--dsw-alias-brand-primary),0 4px 14px rgba(0,0,0,.12)}
.novel-canvas-card.is-link-source{box-shadow:0 0 0 2px var(--dsw-alias-state-success-primary),0 4px 14px rgba(0,0,0,.12)}
.novel-canvas-card.is-linking{cursor:crosshair}
.novel-canvas-card-head{display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0}
.novel-canvas-card-title{font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.novel-canvas-card-text{font-size:11.5px;line-height:1.55;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;overflow-wrap:anywhere;overflow:hidden;display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical}
.novel-canvas-card-tags{display:flex;flex-wrap:wrap;gap:4px}
.novel-canvas-card-tag{font-size:10.5px;padding:1px 6px;border-radius:99px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-secondary)}
.novel-canvas-edges{position:absolute;z-index:2;left:0;top:0;width:1px;height:1px;overflow:visible;pointer-events:none}
.novel-canvas-frame{position:absolute;z-index:1;border:1.5px dashed var(--frame-accent,#64748b);border-radius:14px;background:color-mix(in srgb,var(--frame-accent,#64748b) 6%,transparent);box-sizing:border-box;overflow:hidden;pointer-events:none}
.novel-canvas-frame.is-selected{border-style:solid;box-shadow:0 0 0 2px color-mix(in srgb,var(--frame-accent,#64748b) 55%,transparent)}
.novel-canvas-frame.is-collapsed{pointer-events:auto;z-index:4;background:var(--dsw-alias-bg-layer-1);border-style:solid;box-shadow:0 3px 12px rgba(0,0,0,.12)}
.novel-canvas-frame-head{display:flex;align-items:center;justify-content:space-between;gap:8px;height:44px;padding:6px 10px;background:color-mix(in srgb,var(--frame-accent,#64748b) 16%,var(--dsw-alias-bg-layer-1));border-radius:12px 12px 0 0;cursor:grab;pointer-events:auto;user-select:none}
.novel-canvas-frame.is-collapsed .novel-canvas-frame-head{height:64px;border-radius:12px}
.novel-canvas-frame-head strong{font-size:12px;color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.novel-canvas-lasso{position:absolute;z-index:6;border:1px dashed var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,transparent);border-radius:4px;pointer-events:none}
.novel-canvas-frame-body-note{padding:8px 12px;font-size:11px;color:var(--dsw-alias-label-secondary)}
.novel-canvas-edge-hit{pointer-events:stroke;cursor:pointer}
.novel-canvas-edge-label{pointer-events:all;cursor:pointer}
.novel-canvas-toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.novel-canvas-toolbar input{min-width:120px}
.novel-canvas-inspector{display:grid;gap:8px;padding:11px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);min-width:0}
.novel-canvas-hint{font-size:11px;color:var(--dsw-alias-label-secondary);line-height:1.5}
.novel-canvas-empty{position:absolute;inset:0;display:grid;place-items:center;text-align:center;padding:24px;color:var(--dsw-alias-label-secondary);font-size:12.5px;pointer-events:none}
.novel-canvas-zoom{display:flex;align-items:center;gap:5px;margin-left:auto}
.novel-canvas-zoom span{font-size:11.5px;min-width:42px;text-align:center;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
@media (max-width: 920px){.novel-canvas-layout{grid-template-columns:minmax(0,1fr)}.novel-canvas-shell{height:480px}}
`

    // ─── Shared Navigation & Subcomponents (9 Grouped Modules) ───────

    const NAV_GROUPS = [
      {
        id: 'create',
        labelKey: 'navGroupCreate',
        items: [
          ['discussion', 'navDiscussion', 'messageSquare'],
          ['canvas', 'navCanvas', 'layers'],
          ['illustrations', 'navIllustrations', 'image'],
          ['market', 'navMarket', 'radar'],
          ['chapters', 'navChapters', 'pen'],
          ['plot', 'navPlot', 'layers'],
          ['timeline', 'navTimeline', 'clock'],
        ],
      },
      {
        id: 'lore',
        labelKey: 'navGroupLore',
        items: [
          ['characters', 'navCharacters', 'users'],
          ['logic', 'navLogic', 'gitBranch'],
          ['variables', 'navVariables', 'activity'],
          ['world', 'navWorld', 'compass'],
          ['memory', 'navMemory', 'bookmark'],
        ],
      },
      {
        id: 'tools',
        labelKey: 'navGroupTools',
        items: [
          ['agents', 'navAgents', 'bot'],
          ['skills', 'navSkills', 'fileText'],
          ['workshop', 'navWorkshop', 'sparkles'],
          ['review', 'navReview', 'shieldCheck'],
        ],
      },
    ]

    const NAV_ITEMS = NAV_GROUPS.flatMap(g => g.items)
    const ASSISTANT_ROLE_LIST = ['总编剧', '策划', '世界观', '人物', '规划', '写作', '审稿', '记忆管理', '编辑']

    const WORLD_TYPES = ['rule', 'ability', 'history', 'place', 'culture', 'faction']
    const OUTLINE_TYPES = ['volume', 'outline', 'scene', 'plan', 'beat']
    const TIMELINE_TYPES = ['timeline', 'event']
    const MEMORY_RECORD_TYPES = ['summary', 'event', 'fact', 'state', 'thread', 'note']

    const AFFINITY_META = {
      ally: { color: 'var(--dsw-alias-state-success-primary)', tone: 'ok' },
      rival: { color: 'var(--dsw-alias-state-error-primary)', tone: 'error' },
      family: { color: 'var(--dsw-alias-brand-primary)', tone: 'info' },
      romance: { color: 'var(--dsw-alias-state-warn-primary)', tone: 'warn' },
      neutral: { color: 'var(--dsw-alias-label-secondary)', tone: 'idle' },
    }

    function Badge({ children, tone = 'idle' }) {
      return h('span', { className: `novel-badge${tone && tone !== 'idle' ? ` novel-${tone}` : ''}` }, children)
    }

    function GenreQuickPicks({ value, isZh, onPick, t }) {
      const presets = isZh ? GENRE_PRESETS_ZH : GENRE_PRESETS_EN
      return h('div', { className: 'novel-genre-picks' },
        h('small', { className: 'novel-muted' }, t('welcomeGenrePick')),
        h('div', { className: 'novel-chips' }, presets.map((genre) => h('button', {
          key: genre,
          type: 'button',
          className: value === genre ? 'novel-pill active' : 'novel-pill',
          'aria-pressed': value === genre,
          onClick: () => onPick(genre),
        }, genre))))
    }

    function SidebarNav({ active, onChange, t, badges, alerts }) {
      return h('nav', {
        className: 'novel-nav',
        role: 'tablist',
        'aria-label': t('sidebarNavLabel'),
        'aria-orientation': 'vertical',
      },
      NAV_GROUPS.map((group) => h(React.Fragment, { key: group.id },
        h('div', { className: 'novel-nav-group-label', 'aria-hidden': true }, t(group.labelKey)),
        group.items.map(([id, labelKey, iconName]) => {
          const label = t(labelKey)
          const badge = badges?.[id]
          const hasAlert = Boolean(alerts?.[id])
          const isActive = active === id
          return h('button', {
            key: id,
            type: 'button',
            role: 'tab',
            'aria-selected': isActive,
            title: label,
            className: `novel-nav-item${isActive ? ' active' : ''}${hasAlert ? ' has-alert' : ''}`,
            onClick: () => onChange(id),
          },
          h('span', { className: `novel-nav-icon is-${group.id}`, 'aria-hidden': true }, h(StudioIcon, { name: iconName, size: 14 })),
          h('span', { className: 'novel-nav-label' }, label),
          (badge !== undefined || hasAlert) && h('span', { className: 'novel-nav-end' },
            hasAlert && id !== 'review' && h('span', { className: 'novel-nav-dot', 'aria-hidden': true }),
            badge !== undefined && h('span', { className: `novel-nav-badge${hasAlert && id === 'review' ? ' is-warn' : ''}` }, badge)))
        }),
      )))
    }

    function NarrowNav({ active, onChange, t, badges, alerts }) {
      return h('nav', { className: 'novel-narrow-nav', 'aria-label': t('sidebarNavLabel') },
        NAV_ITEMS.map(([id, labelKey, iconName]) => {
          const label = t(labelKey)
          const badge = badges?.[id]
          const hasAlert = Boolean(alerts?.[id])
          return h('button', {
            key: id,
            type: 'button',
            'aria-pressed': active === id,
            title: label,
            className: `novel-narrow-pill${active === id ? ' active' : ''}${hasAlert ? ' has-alert' : ''}`,
            onClick: () => onChange(id),
          },
          h(StudioIcon, { name: iconName, size: 14 }),
          h('span', null, label),
          badge !== undefined && h('span', { className: `novel-nav-badge${hasAlert ? ' is-warn' : ''}` }, badge))
        }))
    }

    function NoBookSelectedCard({ iconName = 'book', title, description, books = [], onCreateBookClick, onOpenBookshelf, onOpenBook, extraAction, t }) {
      const hasBooks = Array.isArray(books) && books.length > 0
      return h('section', { className: 'novel-empty-book-card', 'data-testid': 'empty-book-card' },
        h('span', { className: 'novel-empty-book-icon', 'aria-hidden': true }, h(StudioIcon, { name: iconName, size: 22 })),
        title && h('h2', null, title),
        description && h('p', null, description),
        h('p', null, hasBooks ? t('noBookSelectedPickHint') : t('noBookSelectedEmptyHint')),
        h('div', { className: 'novel-actions', style: { justifyContent: 'center' } },
          h('button', {
            type: 'button',
            className: 'novel-primary',
            onClick: () => onCreateBookClick && onCreateBookClick(),
          }, h(StudioIcon, { name: 'plus', size: 14 }), hasBooks ? t('newBook') : t('createFirstBookCta')),
          h('button', {
            type: 'button',
            onClick: () => onOpenBookshelf && onOpenBookshelf(),
          }, h(StudioIcon, { name: 'home', size: 14 }), t('openBookshelfCta')),
          extraAction && h('button', {
            type: 'button',
            className: 'novel-btn-accent',
            onClick: extraAction.onClick,
          }, extraAction.icon && h(StudioIcon, { name: extraAction.icon, size: 14 }), extraAction.label),
        ),
        hasBooks && h('div', { className: 'novel-stack-sm', style: { width: '100%', paddingTop: '6px', borderTop: '1px solid var(--dsw-alias-border-l1)' } },
          h('small', { className: 'novel-muted' }, t('noBookQuickOpen')),
          h('div', { className: 'novel-chips', style: { justifyContent: 'center' } },
            books.slice(0, 8).map(b => h('button', {
              key: b.id,
              type: 'button',
              className: 'novel-pill',
              onClick: () => onOpenBook && onOpenBook(b.id),
            }, h(StudioIcon, { name: 'book', size: 12 }), b.title || b.id)),
          ),
        ),
      )
    }

    function AiContextPackPanel({ packState, onCopy, onClose, t }) {
      if (!packState || !packState.open) return null
      const data = packState.data
      const taskKey = `aiTask_${packState.task || data?.task || 'continue'}`
      const taskLabel = t(taskKey)
      const outlineCount = Array.isArray(data?.outline) ? data.outline.length : (data?.outline ? 1 : 0)
      const charCount = Array.isArray(data?.characters) ? data.characters.length : 0
      const worldCount = Array.isArray(data?.world) ? data.world.length : 0
      const threadCount = Array.isArray(data?.foreshadowing) ? data.foreshadowing.length : 0
      const timelineCount = Array.isArray(data?.timeline) ? data.timeline.length : 0
      const styleCount = Array.isArray(data?.styles) ? data.styles.length : 0
      const sources = Array.isArray(data?.sources) ? data.sources : []
      const omitted = Array.isArray(data?.omitted) ? data.omitted : []
      const promptText = data?.prompt || ''

      return h('section', { className: 'novel-ai-pack', 'data-testid': 'ai-context-pack' },
        h('div', { className: 'novel-card-head' },
          h('div', { className: 'novel-chips' },
            h('strong', { className: 'novel-inline' },
              h(StudioIcon, { name: 'sparkles', size: 15 }),
              t('aiPackTitle'),
            ),
            h(Badge, { tone: 'info' }, taskLabel),
            data?.chapter?.title && h(Badge, null, data.chapter.title),
            data?.version && h(Badge, null, `${t('packVersionLabel')}: ${data.version}`),
            data?.budget != null && h(Badge, { tone: 'info' }, `Budget: ${data.budget}`),
          ),
          h('div', { className: 'novel-actions' },
            h('button', {
              type: 'button',
              className: 'novel-primary novel-btn-sm',
              disabled: packState.loading || !promptText,
              onClick: () => onCopy(promptText),
            }, h(StudioIcon, { name: packState.copied ? 'check' : 'copy', size: 12 }), packState.copied ? t('aiPackCopied') : t('aiPackCopy')),
            h('button', { type: 'button', className: 'novel-btn-sm', onClick: onClose },
              h(StudioIcon, { name: 'x', size: 12 }), t('close'),
            ),
          ),
        ),
        packState.loading
          ? h('div', { className: 'novel-muted' }, t('loading'))
          : h(React.Fragment, null,
              h('div', { className: 'novel-chips' },
                h('span', { className: 'novel-meta-tag is-accent' }, `${t('aiPackOutline')}: ${typeof data?.outline === 'object' && !Array.isArray(data?.outline) && data?.outline?.title ? data.outline.title : outlineCount}`),
                h('span', { className: 'novel-meta-tag' }, `${t('aiPackCharacters')}: ${charCount}`),
                h('span', { className: 'novel-meta-tag' }, `${t('aiPackWorld')}: ${worldCount}`),
                h('span', { className: 'novel-meta-tag' }, `${t('aiPackForeshadow')}: ${threadCount}`),
                h('span', { className: 'novel-meta-tag' }, `${t('aiPackTimeline')}: ${timelineCount}`),
                h('span', { className: 'novel-meta-tag' }, `${t('aiPackStyles')}: ${styleCount}`),
                data?.memoryMd && h('span', { className: 'novel-meta-tag' }, `${t('aiPackMemory')} ✓`),
                sources.length > 0 && h(Badge, { tone: 'ok' }, `${t('packSourcesLabel')}: ${sources.length}`),
                omitted.length > 0 && h(Badge, { tone: 'warn' }, `${t('packOmittedLabel')}: ${omitted.length}`),
              ),
              (sources.length > 0 || omitted.length > 0) && h('div', { className: 'novel-chips' },
                sources.slice(0, 8).map((s, idx) => h('span', { key: `s-${idx}`, className: 'novel-meta-tag' }, typeof s === 'string' ? s : `${s.type || ''}:${s.title || s.id}`)),
                omitted.slice(0, 6).map((o, idx) => h('span', { key: `o-${idx}`, className: 'novel-badge novel-warn' }, typeof o === 'string' ? o : `${t('packOmittedLabel')}: ${o.title || o.id || o.section || JSON.stringify(o)}`)),
              ),
              packState.copyFallback && h('div', { className: 'novel-notice novel-error', role: 'status' },
                h('span', { className: 'novel-inline' }, h(StudioIcon, { name: 'alert', size: 13 }), t('aiPackManualHint')),
              ),
              h('textarea', {
                className: 'novel-ai-prompt',
                readOnly: true,
                rows: 6,
                value: promptText,
              }),
              h('small', { className: 'novel-muted novel-inline' },
                h(StudioIcon, { name: 'refresh', size: 12 }),
                t('aiPackSyncNote'),
              ),
            ),
      )
    }

    function ImpactPreviewBanner({ impactState, onConfirm, onCancel, t }) {
      if (!impactState || !impactState.open) return null
      const preview = impactState.preview
      const affected = Array.isArray(preview?.affected) ? preview.affected : []
      return h('section', { className: 'novel-conflict', 'data-testid': 'impact-preview-panel', role: 'alertdialog' },
        h('div', { className: 'novel-conflict-head' },
          h('span', { className: 'novel-inline' },
            h(StudioIcon, { name: 'alert', size: 15 }),
            `${t('impactTitle')} · ${impactState.label || impactState.targetId}`,
          ),
          h('div', { className: 'novel-actions' },
            h('button', {
              type: 'button',
              className: 'novel-danger-btn novel-btn-sm',
              disabled: impactState.loading || !preview?.previewDigest,
              onClick: () => onConfirm(impactState),
            }, h(StudioIcon, { name: 'trash', size: 12 }), t('impactConfirmDelete')),
            h('button', { type: 'button', className: 'novel-btn-sm', onClick: onCancel },
              h(StudioIcon, { name: 'x', size: 12 }), t('cancel'),
            ),
          ),
        ),
        impactState.loading
          ? h('small', { className: 'novel-muted' }, t('loading'))
          : h('div', { className: 'novel-stack-sm' },
              h('div', { className: 'novel-chips' },
                h(Badge, { tone: affected.length > 0 ? 'warn' : 'ok' }, t('impactAffectedCount').replace('{n}', String(preview?.totalAffected ?? affected.length))),
                preview?.previewDigest && h('span', { className: 'novel-id-inline' }, `${t('impactDigestLabel')}: ${String(preview.previewDigest).slice(0, 12)}`),
              ),
              h('small', { className: 'novel-muted' }, t('impactDesc')),
              !affected.length
                ? h('small', { className: 'novel-muted' }, t('impactNoAffected'))
                : h('div', { className: 'novel-chips' }, affected.slice(0, 18).map((item, idx) => h('span', {
                    key: `${item.id || idx}-${idx}`,
                    className: 'novel-meta-tag',
                  }, `${item.type || item.kind || 'item'}: ${item.title || item.id}${item.reason ? ` (${item.reason})` : ''}`))),
            ),
      )
    }

    function DiffTable({ beforeText, afterText, oldLabel, newLabel, t }) {
      const rows = computeLineDiff(beforeText, afterText)
      if (!rows.length || rows.every(r => r.kind === 'same')) {
        return h('div', { className: 'novel-muted', style: { padding: '8px 4px' } }, t('diffNoChanges'))
      }
      return h('div', { className: 'novel-diff-wrap', 'data-testid': 'diff-table' },
        h('table', { className: 'novel-diff-table' },
          h('thead', null,
            h('tr', null,
              h('th', { style: { width: '38px' } }, '#'),
              h('th', null, oldLabel || t('diffOldCol')),
              h('th', { style: { width: '38px' } }, '#'),
              h('th', null, newLabel || t('diffNewCol')),
            ),
          ),
          h('tbody', null, rows.map((row, idx) => {
            const leftDel = row.kind === 'del' || row.kind === 'mod'
            const rightAdd = row.kind === 'add' || row.kind === 'mod'
            return h('tr', { key: idx },
              h('td', { className: `novel-diff-num ${leftDel ? 'novel-diff-del-num' : ''}` }, row.oldNum),
              h('td', { className: `novel-diff-cell ${leftDel ? 'novel-diff-del' : ''}` }, row.oldText),
              h('td', { className: `novel-diff-num ${rightAdd ? 'novel-diff-add-num' : ''}` }, row.newNum),
              h('td', { className: `novel-diff-cell ${rightAdd ? 'novel-diff-add' : ''}` }, row.newText),
            )
          })),
        ),
      )
    }

    function HistoryDrawer({ title, revisions, loading, currentText, rolling, onRollback, onClose, t }) {
      const [selectedRevId, setSelectedRevId] = useState(null)
      const list = Array.isArray(revisions) ? revisions : []
      const activeRev = list.find(r => r.revId === selectedRevId) || list[0] || null

      return h('div', { className: 'novel-history-drawer', 'data-testid': 'history-drawer' },
        h('div', { className: 'novel-card-head' },
          h('strong', { className: 'novel-inline' },
            h(StudioIcon, { name: 'history', size: 14 }),
            title || t('historyTitle'),
          ),
          h('div', { className: 'novel-actions' },
            activeRev && h('button', {
              type: 'button',
              className: 'novel-primary novel-btn-sm',
              disabled: rolling,
              onClick: () => onRollback(activeRev.revId),
            }, h(StudioIcon, { name: 'rotateCcw', size: 12 }), rolling ? t('historyRolling') : t('historyRollback')),
            h('button', { type: 'button', className: 'novel-btn-sm', onClick: onClose },
              h(StudioIcon, { name: 'x', size: 13 }), t('close'),
            ),
          ),
        ),
        loading
          ? h('div', { className: 'novel-muted' }, t('loading'))
          : !list.length
            ? h('div', { className: 'novel-muted' }, t('historyEmpty'))
            : h(React.Fragment, null,
                h('div', { className: 'novel-history-list' }, list.map((rev) => {
                  const isActive = activeRev && rev.revId === activeRev.revId
                  const actorStr = formatActor(rev.actor, t)
                  const isAi = actorStr === t('actorAi')
                  return h('button', {
                    key: rev.revId || rev.revision,
                    type: 'button',
                    className: `novel-rev-chip${isActive ? ' active' : ''}`,
                    onClick: () => setSelectedRevId(rev.revId),
                  },
                    h('div', { className: 'novel-card-head' },
                      h('strong', { className: 'novel-num' }, `${t('historyVersion')} ${rev.revision ?? ''}`),
                      h(Badge, { tone: isAi ? 'info' : 'ok' }, actorStr),
                    ),
                    h('span', { className: 'novel-muted' }, formatTime(rev.savedAt)),
                    rev.title && h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, rev.title),
                  )
                })),
                activeRev && h(DiffTable, {
                  beforeText: activeRev.text ?? activeRev.snapshot?.text ?? JSON.stringify(activeRev.snapshot || activeRev, null, 2),
                  afterText: currentText ?? '',
                  oldLabel: `${t('historyVersion')} ${activeRev.revision ?? ''} (${formatActor(activeRev.actor, t)})`,
                  newLabel: t('diffNewCol'),
                  t,
                }),
              ),
      )
    }

    // ─── Unified Record Editor Form (All 23 Types + Quote Picker + Explicit Clearing) ───

    function RecordEditorForm({
      allowedTypes,
      initialRecord,
      chapters,
      characters,
      timelineEvents,
      chapterTexts,
      typePlugins,
      onLoadChapterText,
      saving,
      onSave,
      onCancel,
      t,
    }) {
      const isEdit = Boolean(initialRecord?.id)
      const [type, setType] = useState(initialRecord?.type || allowedTypes[0])
      const [title, setTitle] = useState(initialRecord?.title || (initialRecord?.type === 'relation' ? recField(initialRecord, 'label') : '') || '')
      const [text, setText] = useState(initialRecord?.text || '')
      const [volume, setVolume] = useState(initialRecord?.volume ?? recField(initialRecord, 'volume') ?? 1)
      const [order, setOrder] = useState(initialRecord?.order ?? recField(initialRecord, 'order') ?? 1)
      const [goal, setGoal] = useState(recField(initialRecord, 'goal') || '')
      const [conflict, setConflict] = useState(recField(initialRecord, 'conflict') || '')
      const [turn, setTurn] = useState(recField(initialRecord, 'turn') || '')
      const [hook, setHook] = useState(recField(initialRecord, 'hook') || '')
      const extractRefId = (v) => (v && typeof v === 'object' ? (v.id || '') : (typeof v === 'string' ? v : ''))
      const [setup, setSetup] = useState(extractRefId(initialRecord?.setup ?? recField(initialRecord, 'setup')))
      const [beatGoal, setBeatGoal] = useState(extractRefId(initialRecord?.goal ?? recField(initialRecord, 'goal')))
      const [actual, setActual] = useState(extractRefId(initialRecord?.actual ?? recField(initialRecord, 'actual')))
      // Rich character fields
      const [motivation, setMotivation] = useState(recField(initialRecord, 'motivation') || '')
      const [growth, setGrowth] = useState(recField(initialRecord, 'growth') || '')
      const [endpoint1, setEndpoint1] = useState(recField(initialRecord, 'endpoint1') || initialRecord?.refs?.[0] || '')
      const [endpoint2, setEndpoint2] = useState(recField(initialRecord, 'endpoint2') || initialRecord?.refs?.[1] || '')
      const [refsText, setRefsText] = useState(Array.isArray(initialRecord?.refs) ? initialRecord.refs.join(', ') : '')
      const [genre, setGenre] = useState(recField(initialRecord, 'genre') || '')
      const [audience, setAudience] = useState(recField(initialRecord, 'audience') || '')
      const [length, setLength] = useState(recField(initialRecord, 'length') || '')
      const [pov, setPov] = useState(recField(initialRecord, 'pov') || '')
      const [banText, setBanText] = useState(() => {
        const b = recField(initialRecord, 'ban') ?? recField(initialRecord, 'bannedWords')
        return Array.isArray(b) ? b.join('\n') : (typeof b === 'string' ? b : '')
      })
      const [prefsText, setPrefsText] = useState(() => {
        const p = recField(initialRecord, 'preferences')
        return p && typeof p === 'object' ? JSON.stringify(p, null, 2) : ''
      })
      const [source, setSource] = useState(initialRecord?.source || recField(initialRecord, 'source') || '')
      const [quote, setQuote] = useState(initialRecord?.quote || recField(initialRecord, 'quote') || '')
      const [quoteSelection, setQuoteSelection] = useState('')
      const [enabled, setEnabled] = useState(initialRecord?.enabled !== undefined ? Boolean(initialRecord.enabled) : true)
      const [resolved, setResolved] = useState(Boolean(initialRecord?.resolved))
      const [suggestion, setSuggestion] = useState(Boolean(recField(initialRecord, 'suggestion')))
      const [formErr, setFormErr] = useState('')
      // v2 deep fields (character / relation / world / foreshadow / timeline)
      const [alias, setAlias] = useState(recField(initialRecord, 'alias') || '')
      const [role, setRole] = useState(recField(initialRecord, 'role') || '')
      const [age, setAge] = useState(recField(initialRecord, 'age') != null ? String(recField(initialRecord, 'age')) : '')
      const [birthYear, setBirthYear] = useState(() => {
        const by = parseFiniteNumber(recField(initialRecord, 'birthYear'))
        return by !== null ? String(by) : ''
      })
      const [appearance, setAppearance] = useState(recField(initialRecord, 'appearance') || '')
      const [personality, setPersonality] = useState(recField(initialRecord, 'personality') || '')
      const [backstory, setBackstory] = useState(recField(initialRecord, 'backstory') || '')
      const [tagsText, setTagsText] = useState(() => normalizeStringList(recField(initialRecord, 'tags')).join(', '))
      const [relCategory, setRelCategory] = useState(recField(initialRecord, 'category') || '')
      const [affinity, setAffinity] = useState(recField(initialRecord, 'affinity') || 'neutral')
      const [era, setEra] = useState(recField(initialRecord, 'era') || '')
      const [region, setRegion] = useState(recField(initialRecord, 'region') || '')
      const [scope, setScope] = useState(recField(initialRecord, 'scope') || '')
      const [contradictionsText, setContradictionsText] = useState(() => normalizeStringList(recField(initialRecord, 'contradictions')).join('\n'))
      const [threadStatus, setThreadStatus] = useState(() => {
        const s = recField(initialRecord, 'status')
        if (initialRecord?.resolved || s === 'resolved') return 'resolved'
        return FORESHADOW_STAGES.includes(s) ? s : 'planted'
      })
      const [importance, setImportance] = useState(recField(initialRecord, 'importance') || 'major')
      const [targetChapter, setTargetChapter] = useState(recField(initialRecord, 'targetChapter') || '')
      const [revealChapter, setRevealChapter] = useState(recField(initialRecord, 'revealChapter') || '')
      const [yearStr, setYearStr] = useState(() => {
        const y = parseFiniteNumber(recField(initialRecord, 'year'))
        return y !== null ? String(y) : ''
      })
      const [dateLabel, setDateLabel] = useState(recField(initialRecord, 'dateLabel') || '')
      const [location, setLocation] = useState(recField(initialRecord, 'location') || '')
      const [flashback, setFlashback] = useState(Boolean(recField(initialRecord, 'flashback')))
      const [participants, setParticipants] = useState(() => {
        const raw = recField(initialRecord, 'participants')
        if (Array.isArray(raw)) return raw.map(p => (typeof p === 'object' ? p.id : p)).filter(Boolean)
        return []
      })
      const [dependsOn, setDependsOn] = useState(() => {
        const raw = recField(initialRecord, 'dependsOn')
        return Array.isArray(raw) ? raw.filter(Boolean) : []
      })
      // Appended slots (55+): style scene/replacements + F12 custom plugin schema values
      const [styleScene, setStyleScene] = useState(recField(initialRecord, 'scene') || '')
      const [replacementsText, setReplacementsText] = useState(() => {
        const r = recField(initialRecord, 'replacements')
        return r && typeof r === 'object' ? JSON.stringify(r, null, 2) : ''
      })
      const [customValues, setCustomValues] = useState(() => {
        const raw = (initialRecord?.fields && typeof initialRecord.fields === 'object') ? { ...initialRecord.fields } : {}
        return raw
      })

      const activeCustomPlugin = (Array.isArray(typePlugins) ? typePlugins : []).find(p => p.type === type) || null
      const typeLabelFor = (tp) => {
        const plugin = (Array.isArray(typePlugins) ? typePlugins : []).find(p => p.type === tp)
        if (plugin?.label) return plugin.label
        const key = `type_${tp}`
        const tr = t(key)
        return tr === key ? tp : tr
      }

      const isMemoryType = MEMORY_RECORD_TYPES.includes(type)
      const isWorldType = WORLD_TYPES.includes(type)
      const isTimelineType = TIMELINE_TYPES.includes(type)
      const sourceChapterObj = source ? (chapters || []).find(c => c.id === source) : null
      const sourceChapterText = source
        ? (typeof chapterTexts?.[source] === 'string'
            ? chapterTexts[source]
            : (typeof sourceChapterObj?.text === 'string' ? sourceChapterObj.text : undefined))
        : undefined

      useEffect(() => {
        if ((isMemoryType || type === 'thread') && source && sourceChapterText === undefined && typeof onLoadChapterText === 'function') {
          onLoadChapterText(source)
        }
      }, [isMemoryType, type, source, sourceChapterText])

      function toggleMulti(list, setter, id) {
        setter(list.includes(id) ? list.filter(x => x !== id) : [...list, id])
      }

      function handleSubmit(e) {
        if (e && e.preventDefault) e.preventDefault()
        setFormErr('')
        if (!title.trim() && !text.trim() && type !== 'brief' && type !== 'idea') {
          setFormErr(t('errTitleRequired'))
          return
        }
        const fields = {}
        const payload = {
          ...(isEdit ? { id: initialRecord.id } : {}),
          ...(initialRecord?.revision !== undefined ? { expectedRevision: initialRecord.revision } : {}),
          type,
          title: title.trim(),
          text,
        }
        if (type === 'volume' || type === 'outline') {
          payload.volume = Math.max(1, Number(volume) || 1)
          payload.order = Math.max(1, Number(order) || 1)
        }
        if (type === 'volume' || type === 'outline' || type === 'scene' || type === 'plan') {
          if (goal.trim() || isEdit) fields.goal = goal.trim()
          if (conflict.trim() || isEdit) fields.conflict = conflict.trim()
          if (turn.trim() || isEdit) fields.turn = turn.trim()
          if (type === 'outline' && (hook.trim() || isEdit)) fields.hook = hook.trim()
        }
        if (type === 'beat') {
          payload.setup = setup || null
          payload.goal = beatGoal || null
          payload.actual = actual || null
        }
        if (type === 'character') {
          if (motivation.trim() || isEdit) fields.motivation = motivation.trim()
          if (growth.trim() || isEdit) fields.growth = growth.trim()
          if (alias.trim() || isEdit) fields.alias = alias.trim()
          if (role.trim() || isEdit) fields.role = role.trim()
          if (age.trim() || isEdit) fields.age = age.trim()
          const parsedBirth = parseFiniteNumber(birthYear.trim())
          if (parsedBirth !== null || isEdit) fields.birthYear = parsedBirth
          if (appearance.trim() || isEdit) fields.appearance = appearance.trim()
          if (personality.trim() || isEdit) fields.personality = personality.trim()
          if (backstory.trim() || isEdit) fields.backstory = backstory.trim()
          const tagList = normalizeStringList(tagsText)
          if (tagList.length || isEdit) fields.tags = tagList
        }
        if (type === 'relation') {
          if (endpoint1 || isEdit) fields.endpoint1 = endpoint1
          if (endpoint2 || isEdit) fields.endpoint2 = endpoint2
          fields.label = title.trim()
          if (relCategory.trim() || isEdit) fields.category = relCategory.trim()
          fields.affinity = affinity || 'neutral'
          payload.refs = [endpoint1, endpoint2].filter(Boolean)
        } else {
          payload.refs = refsText.split(/[\n,]+/).map(s => s.trim()).filter(Boolean)
        }
        if (isWorldType) {
          if (era.trim() || isEdit) fields.era = era.trim()
          if (region.trim() || isEdit) fields.region = region.trim()
          if (scope.trim() || isEdit) fields.scope = scope.trim()
          const contraList = contradictionsText.split('\n').map(s => s.trim()).filter(Boolean)
          if (contraList.length || isEdit) fields.contradictions = contraList
        }
        if (type === 'brief' || type === 'idea') {
          if (genre.trim() || isEdit) fields.genre = genre.trim()
          if (audience.trim() || isEdit) fields.audience = audience.trim()
          if (length.trim() || isEdit) fields.length = length.trim()
          if (pov.trim() || isEdit) fields.pov = pov.trim()
          if (type === 'idea' && (conflict.trim() || isEdit)) fields.conflict = conflict.trim()
          fields.suggestion = suggestion
        }
        if (type === 'rule' || type === 'brief' || type === 'idea' || type === 'style') {
          fields.ban = banText.split('\n').map(s => s.trim()).filter(Boolean)
          if (isEdit && recField(initialRecord, 'bannedWords') !== undefined) {
            fields.bannedWords = []
          }
        }
        if (type === 'style') {
          payload.enabled = enabled
          payload.source = source || null
          if (styleScene.trim() || isEdit) fields.scene = styleScene.trim()
          if (prefsText.trim()) {
            try {
              const parsed = JSON.parse(prefsText)
              if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not object')
              fields.preferences = parsed
            } catch {
              setFormErr(t('errBadJson'))
              return
            }
          } else if (isEdit) {
            fields.preferences = {}
          }
          if (replacementsText.trim()) {
            try {
              const parsed = JSON.parse(replacementsText)
              if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not object')
              fields.replacements = parsed
            } catch {
              setFormErr(t('errBadJson'))
              return
            }
          } else if (isEdit && recField(initialRecord, 'replacements') !== undefined) {
            fields.replacements = {}
          }
        }
        if (activeCustomPlugin && activeCustomPlugin.fields && typeof activeCustomPlugin.fields === 'object') {
          for (const [k, spec] of Object.entries(activeCustomPlugin.fields)) {
            const rawVal = customValues[k]
            if (spec.type === 'boolean') {
              fields[k] = Boolean(rawVal)
            } else if (spec.type === 'number') {
              const num = parseFiniteNumber(rawVal)
              if (num !== null) fields[k] = num
            } else if (spec.type === 'array') {
              fields[k] = normalizeStringList(rawVal)
            } else if (spec.type === 'object') {
              if (typeof rawVal === 'string' && rawVal.trim()) {
                try { fields[k] = JSON.parse(rawVal) } catch { setFormErr(t('errBadJson')); return }
              } else if (rawVal && typeof rawVal === 'object') {
                fields[k] = rawVal
              }
            } else if (rawVal !== undefined && String(rawVal).trim() !== '') {
              fields[k] = String(rawVal)
            } else if (isEdit) {
              fields[k] = ''
            }
          }
        }
        if (isTimelineType) {
          if (era.trim() || isEdit) fields.era = era.trim()
          const parsedYear = parseFiniteNumber(yearStr.trim())
          if (parsedYear !== null || isEdit) fields.year = parsedYear
          if (dateLabel.trim() || isEdit) fields.dateLabel = dateLabel.trim()
          payload.order = Math.max(0, Number(order) || 0)
          payload.source = source || null
          if (location.trim() || isEdit) fields.location = location.trim()
          fields.flashback = Boolean(flashback)
          fields.participants = participants
          fields.dependsOn = dependsOn
        }
        if (isMemoryType) {
          payload.source = source || null
          payload.quote = quote.trim() || null
          if (type === 'thread') {
            const finalStatus = threadStatus || (resolved ? 'resolved' : 'planted')
            payload.resolved = finalStatus === 'resolved'
            fields.status = finalStatus
            fields.importance = importance || 'major'
            if (targetChapter || isEdit) fields.targetChapter = targetChapter || null
            if (revealChapter || isEdit) fields.revealChapter = revealChapter || null
          }
        }
        if (Object.keys(fields).length) payload.fields = fields
        onSave(payload)
      }

      const chapterOptions = [
        h('option', { key: '', value: '' }, t('noneOption')),
        ...(chapters || []).map(ch => h('option', { key: ch.id, value: ch.id }, `V${ch.volume || 1} #${ch.order || 1} · ${ch.title || ch.id}`)),
      ]
      const charOptions = [
        h('option', { key: '', value: '' }, t('noneOption')),
        ...(characters || []).map(c => h('option', { key: c.id, value: c.id }, c.title || c.name || c.id)),
      ]
      const otherTimelineEvents = (timelineEvents || []).filter(ev => ev.id !== initialRecord?.id)

      const handleQuoteSelect = (event) => {
        const el = event.target
        setQuoteSelection(recordExtractSelection(sourceChapterText || '', el.selectionStart, el.selectionEnd))
      }

      return h('form', { className: 'novel-form', onSubmit: handleSubmit, 'data-testid': 'record-editor-form' },
        h('div', { className: 'novel-card-head' },
          h('div', { className: 'novel-chips' },
            h('span', { className: 'novel-type-pill' }, typeLabelFor(type)),
            h('strong', null, isEdit ? `${t('editItem')} · ${initialRecord.title || initialRecord.id}` : t('newItem')),
          ),
          h('button', { type: 'button', className: 'novel-btn-sm', onClick: onCancel },
            h(StudioIcon, { name: 'x', size: 12 }), t('close'),
          ),
        ),
        formErr && h('div', { className: 'novel-notice novel-error', role: 'alert' },
          h('span', { className: 'novel-inline' }, h(StudioIcon, { name: 'alert', size: 14 }), formErr),
        ),
        h('div', { className: 'novel-grid' },
          !isEdit && allowedTypes.length > 1 && h('label', { className: 'novel-field' },
            t('fieldType'),
            h('select', { value: type, onChange: e => setType(e.target.value) },
              allowedTypes.map(tp => h('option', { key: tp, value: tp }, typeLabelFor(tp))),
            ),
          ),
          h('label', { className: 'novel-field' },
            t('fieldTitle'),
            h('input', { value: title, onChange: e => setTitle(e.target.value), placeholder: t('fieldTitle') }),
          ),
          (type === 'volume' || type === 'outline') && h('label', { className: 'novel-field' },
            t('fieldVolume'),
            h('input', { type: 'number', min: 1, value: volume, onChange: e => setVolume(e.target.value) }),
          ),
          (type === 'volume' || type === 'outline') && h('label', { className: 'novel-field' },
            t('fieldOrder'),
            h('input', { type: 'number', min: 1, value: order, onChange: e => setOrder(e.target.value) }),
          ),
        ),
        h('label', { className: 'novel-field' },
          t('fieldText'),
          h('textarea', { rows: 3, value: text, onChange: e => setText(e.target.value) }),
        ),

        // Outline / Volume / Scene / Plan
        (type === 'volume' || type === 'outline' || type === 'scene' || type === 'plan') && h('div', { className: 'novel-grid' },
          h('label', { className: 'novel-field' }, t('fieldGoal'), h('input', { value: goal, onChange: e => setGoal(e.target.value) })),
          h('label', { className: 'novel-field' }, t('fieldConflict'), h('input', { value: conflict, onChange: e => setConflict(e.target.value) })),
          h('label', { className: 'novel-field' }, t('fieldTurn'), h('input', { value: turn, onChange: e => setTurn(e.target.value) })),
          type === 'outline' && h('label', { className: 'novel-field' }, t('fieldHook'), h('input', { value: hook, onChange: e => setHook(e.target.value) })),
        ),

        // Beat
        type === 'beat' && h('div', { className: 'novel-grid' },
          h('label', { className: 'novel-field' }, t('fieldSetup'), h('select', { value: setup, onChange: e => setSetup(e.target.value) }, chapterOptions)),
          h('label', { className: 'novel-field' }, t('fieldBeatGoal'), h('select', { value: beatGoal, onChange: e => setBeatGoal(e.target.value) }, chapterOptions)),
          h('label', { className: 'novel-field' }, t('fieldActual'), h('select', { value: actual, onChange: e => setActual(e.target.value) }, chapterOptions)),
        ),

        // Deep Character Profile Fields
        type === 'character' && h(React.Fragment, null,
          h('div', { className: 'novel-grid' },
            h('label', { className: 'novel-field' }, t('fieldAlias'), h('input', { value: alias, onChange: e => setAlias(e.target.value) })),
            h('label', { className: 'novel-field' }, t('fieldRole'), h('input', { value: role, onChange: e => setRole(e.target.value) })),
            h('label', { className: 'novel-field' }, t('fieldAge'), h('input', { value: age, onChange: e => setAge(e.target.value) })),
            h('label', { className: 'novel-field' }, t('fieldBirthYear'), h('input', { type: 'number', value: birthYear, onChange: e => setBirthYear(e.target.value) })),
            h('label', { className: 'novel-field' }, t('fieldMotivation'), h('input', { value: motivation, onChange: e => setMotivation(e.target.value) })),
            h('label', { className: 'novel-field' }, t('fieldGrowth'), h('input', { value: growth, onChange: e => setGrowth(e.target.value) })),
          ),
          h('div', { className: 'novel-grid' },
            h('label', { className: 'novel-field' }, t('fieldAppearance'), h('textarea', { rows: 2, value: appearance, onChange: e => setAppearance(e.target.value) })),
            h('label', { className: 'novel-field' }, t('fieldPersonality'), h('textarea', { rows: 2, value: personality, onChange: e => setPersonality(e.target.value) })),
          ),
          h('label', { className: 'novel-field' }, t('fieldBackstory'), h('textarea', { rows: 2, value: backstory, onChange: e => setBackstory(e.target.value) })),
          h('label', { className: 'novel-field' }, t('fieldTags'), h('input', { value: tagsText, onChange: e => setTagsText(e.target.value) })),
        ),

        // Character Relation
        type === 'relation' && h('div', { className: 'novel-grid' },
          h('label', { className: 'novel-field' }, t('fieldEndpoint1'), h('select', { value: endpoint1, onChange: e => setEndpoint1(e.target.value) }, charOptions)),
          h('label', { className: 'novel-field' }, t('fieldEndpoint2'), h('select', { value: endpoint2, onChange: e => setEndpoint2(e.target.value) }, charOptions)),
          h('label', { className: 'novel-field' }, t('fieldRelCategory'), h('input', { value: relCategory, onChange: e => setRelCategory(e.target.value) })),
          h('label', { className: 'novel-field' },
            t('fieldAffinity'),
            h('select', { value: affinity, onChange: e => setAffinity(e.target.value) },
              ['ally', 'rival', 'family', 'romance', 'neutral'].map(aff => h('option', { key: aff, value: aff }, t(`affinity_${aff}`))),
            ),
          ),
        ),

        // World Building Structured Fields
        isWorldType && h(React.Fragment, null,
          h('div', { className: 'novel-grid' },
            h('label', { className: 'novel-field' }, t('fieldEra'), h('input', { value: era, onChange: e => setEra(e.target.value) })),
            h('label', { className: 'novel-field' }, t('fieldRegion'), h('input', { value: region, onChange: e => setRegion(e.target.value) })),
            h('label', { className: 'novel-field' }, t('fieldScope'), h('input', { value: scope, onChange: e => setScope(e.target.value) })),
          ),
          h('label', { className: 'novel-field' },
            t('fieldContradictions'),
            h('textarea', { rows: 2, value: contradictionsText, onChange: e => setContradictionsText(e.target.value) }),
          ),
        ),

        // Timeline / Event Structured Fields
        isTimelineType && h(React.Fragment, null,
          h('div', { className: 'novel-grid' },
            h('label', { className: 'novel-field' }, t('fieldEra'), h('input', { value: era, onChange: e => setEra(e.target.value) })),
            h('label', { className: 'novel-field' }, t('fieldYear'), h('input', { type: 'number', value: yearStr, onChange: e => setYearStr(e.target.value) })),
            h('label', { className: 'novel-field' }, t('fieldDateLabel'), h('input', { value: dateLabel, onChange: e => setDateLabel(e.target.value) })),
            h('label', { className: 'novel-field' }, t('fieldOrder'), h('input', { type: 'number', min: 0, value: order, onChange: e => setOrder(e.target.value) })),
            h('label', { className: 'novel-field' }, t('fieldSource'), h('select', { value: source, onChange: e => setSource(e.target.value) }, chapterOptions)),
            h('label', { className: 'novel-field' }, t('fieldLocation'), h('input', { value: location, onChange: e => setLocation(e.target.value) })),
          ),
          h('label', { className: 'novel-check' },
            h('input', { type: 'checkbox', checked: flashback, onChange: e => setFlashback(e.target.checked) }),
            t('fieldFlashback'),
          ),
          h('div', { className: 'novel-field' },
            h('span', null, t('fieldParticipants')),
            !(characters || []).length
              ? h('small', { className: 'novel-muted' }, t('timelineNoChars'))
              : h('div', { className: 'novel-multiselect-box' }, (characters || []).map((c) => h('label', { key: c.id, className: 'novel-multiselect-pill' },
                  h('input', {
                    type: 'checkbox',
                    checked: participants.includes(c.id),
                    onChange: () => toggleMulti(participants, setParticipants, c.id),
                  }),
                  c.title || c.name || c.id,
                ))),
          ),
          h('div', { className: 'novel-field' },
            h('span', null, t('fieldDependsOn')),
            !otherTimelineEvents.length
              ? h('small', { className: 'novel-muted' }, t('timelineNoEvents'))
              : h('div', { className: 'novel-multiselect-box' }, otherTimelineEvents.map((ev) => h('label', { key: ev.id, className: 'novel-multiselect-pill' },
                  h('input', {
                    type: 'checkbox',
                    checked: dependsOn.includes(ev.id),
                    onChange: () => toggleMulti(dependsOn, setDependsOn, ev.id),
                  }),
                  `${ev.year != null ? `[${ev.year}] ` : ''}${ev.title || ev.id}`,
                ))),
          ),
        ),

        // Project Brief / Idea
        (type === 'brief' || type === 'idea') && h('div', { className: 'novel-grid' },
          h('label', { className: 'novel-field' }, t('fieldGenre'), h('input', { value: genre, onChange: e => setGenre(e.target.value) })),
          h('label', { className: 'novel-field' }, t('fieldAudience'), h('input', { value: audience, onChange: e => setAudience(e.target.value) })),
          h('label', { className: 'novel-field' }, t('fieldLength'), h('input', { value: length, onChange: e => setLength(e.target.value) })),
          h('label', { className: 'novel-field' }, t('fieldPov'), h('input', { value: pov, onChange: e => setPov(e.target.value) })),
          type === 'idea' && h('label', { className: 'novel-field' }, t('fieldConflict'), h('input', { value: conflict, onChange: e => setConflict(e.target.value) })),
        ),
        (type === 'rule' || type === 'brief' || type === 'idea' || type === 'style') && h('label', { className: 'novel-field' },
          t('fieldBan'),
          h('textarea', { rows: 2, value: banText, onChange: e => setBanText(e.target.value) }),
        ),

        // Style Rules
        type === 'style' && h(React.Fragment, null,
          h('div', { className: 'novel-grid' },
            h('label', { className: 'novel-field' }, t('fieldSource'), h('select', { value: source, onChange: e => setSource(e.target.value) }, chapterOptions)),
            h('label', { className: 'novel-field' }, t('globalStyleSceneLabel'), h('input', { value: styleScene, onChange: e => setStyleScene(e.target.value) })),
            h('label', { className: 'novel-check', style: { alignSelf: 'end', paddingBottom: '7px' } },
              h('input', { type: 'checkbox', checked: enabled, onChange: e => setEnabled(e.target.checked) }),
              t('fieldEnabled'),
            ),
          ),
          h('div', { className: 'novel-grid' },
            h('label', { className: 'novel-field' },
              t('fieldPreferences'),
              h('textarea', { rows: 2, value: prefsText, onChange: e => setPrefsText(e.target.value), placeholder: '{"pov":"第一人称"}' }),
            ),
            h('label', { className: 'novel-field' },
              t('globalStyleReplacementsLabel'),
              h('textarea', { rows: 2, value: replacementsText, onChange: e => setReplacementsText(e.target.value), placeholder: '{"突然":"骤然"}' }),
            ),
          ),
        ),

        // F12 Custom Type Plugin Dynamic Schema Fields
        activeCustomPlugin && activeCustomPlugin.fields && Object.keys(activeCustomPlugin.fields).length > 0 && h('div', { className: 'novel-grid', 'data-testid': 'custom-type-fields' },
          Object.entries(activeCustomPlugin.fields).map(([fieldKey, spec]) => {
            const label = `${spec.label || fieldKey}${spec.required ? ' *' : ''} (${spec.type || 'string'})`
            const val = customValues[fieldKey]
            if (spec.type === 'boolean') {
              return h('label', { key: fieldKey, className: 'novel-check' },
                h('input', {
                  type: 'checkbox',
                  checked: Boolean(val),
                  onChange: e => setCustomValues(prev => ({ ...prev, [fieldKey]: e.target.checked })),
                }),
                label,
              )
            }
            return h('label', { key: fieldKey, className: 'novel-field' },
              label,
              h('input', {
                type: spec.type === 'number' ? 'number' : 'text',
                value: Array.isArray(val) ? val.join(', ') : (val && typeof val === 'object' ? JSON.stringify(val) : (val ?? '')),
                onChange: e => setCustomValues(prev => ({ ...prev, [fieldKey]: e.target.value })),
              }),
            )
          }),
        ),

        // Foreshadowing Thread & Story Memory (with Verbatim Quote Picker!)
        isMemoryType && h(React.Fragment, null,
          type === 'thread' && h('div', { className: 'novel-grid' },
            h('label', { className: 'novel-field' },
              t('fieldForeshadowStatus'),
              h('select', {
                value: threadStatus,
                onChange: e => { setThreadStatus(e.target.value); setResolved(e.target.value === 'resolved') },
              }, FORESHADOW_STAGES.map(st => h('option', { key: st, value: st }, t(`foreshadowCol_${st}`)))),
            ),
            h('label', { className: 'novel-field' },
              t('fieldImportance'),
              h('select', { value: importance, onChange: e => setImportance(e.target.value) },
                ['core', 'major', 'minor'].map(imp => h('option', { key: imp, value: imp }, t(`foreshadowImp_${imp}`))),
              ),
            ),
            h('label', { className: 'novel-field' }, t('fieldTargetChapter'), h('select', { value: targetChapter, onChange: e => setTargetChapter(e.target.value) }, chapterOptions)),
            h('label', { className: 'novel-field' }, t('fieldRevealChapter'), h('select', { value: revealChapter, onChange: e => setRevealChapter(e.target.value) }, chapterOptions)),
          ),
          !isTimelineType && h('div', { className: 'novel-grid' },
            h('label', { className: 'novel-field' },
              t('fieldSource'),
              h('select', {
                value: source,
                onChange: e => { setSource(e.target.value); setQuoteSelection('') },
              }, chapterOptions),
            ),
          ),
          source && h('details', { className: 'novel-quote-picker', open: !quote, 'data-testid': 'quote-picker' },
            h('summary', null, `${t('recordsQuotePicker')}${sourceChapterObj ? ` · ${sourceChapterObj.title || sourceChapterObj.id}` : ''}`),
            h('small', { className: 'novel-muted' }, t('recordsQuotePickHelp')),
            sourceChapterText === undefined
              ? h('small', { className: 'novel-muted' }, t('recordsQuoteLoading'))
              : !sourceChapterText.trim()
                ? h('small', { className: 'novel-muted' }, t('recordsQuoteEmptyChapter'))
                : h(React.Fragment, null,
                    h('textarea', {
                      className: 'novel-prose-select',
                      readOnly: true,
                      rows: 5,
                      value: sourceChapterText,
                      onSelect: handleQuoteSelect,
                      onMouseUp: handleQuoteSelect,
                      onKeyUp: handleQuoteSelect,
                    }),
                    h('div', { className: 'novel-row' },
                      h('button', {
                        type: 'button',
                        className: 'novel-btn-sm novel-btn-accent',
                        disabled: !quoteSelection.trim(),
                        onClick: () => setQuote(quoteSelection),
                      }, h(StudioIcon, { name: 'check', size: 13 }), t('recordsQuoteApply')),
                      h('small', { className: 'novel-muted' }, quoteSelection
                        ? `${t('recordsQuotePreview')}: “${quoteSelection.length > 60 ? `${quoteSelection.slice(0, 60)}…` : quoteSelection}”`
                        : t('recordsQuoteNone')),
                    ),
                  ),
          ),
          h('label', { className: 'novel-field' },
            t('fieldQuote'),
            h('textarea', { rows: 2, value: quote, onChange: e => setQuote(e.target.value) }),
          ),
        ),

        (type === 'brief' || type === 'idea') && h('label', { className: 'novel-check' },
          h('input', { type: 'checkbox', checked: suggestion, onChange: e => setSuggestion(e.target.checked) }),
          t('fieldSuggestion'),
        ),
        type !== 'relation' && h('label', { className: 'novel-field' },
          t('fieldRefs'),
          h('input', { value: refsText, onChange: e => setRefsText(e.target.value) }),
        ),
        h('div', { className: 'novel-actions', style: { justifyContent: 'flex-end' } },
          h('button', { type: 'button', onClick: onCancel }, t('cancel')),
          h('button', { type: 'submit', className: 'novel-primary', disabled: saving },
            h(StudioIcon, { name: 'check', size: 13 }), t('saveItem'),
          ),
        ),
      )
    }

    // ─── View 0: WelcomeStudio Hero + Bookshelf ──────────────────────

    function WelcomeStudio({
      books,
      focusedBookId,
      activeBookId,
      isZh,
      busy,
      backupsState,
      onLoadBackups,
      onCreateBackup,
      onRestoreBackup,
      onOpenBook,
      onCreateBook,
      onUpdateBook,
      onFocusBook,
      onExportBook,
      onImportBook,
      onDeleteBook,
      onJumpModule,
      t,
    }) {
      const [showImport, setShowImport] = useState(false)
      const [editingBookId, setEditingBookId] = useState(null)
      const [title, setTitle] = useState('')
      const [genre, setGenre] = useState(isZh ? '玄幻' : 'Fantasy')
      const [summary, setSummary] = useState('')
      const [focusOnCreate, setFocusOnCreate] = useState(true)
      const [importText, setImportText] = useState('')
      const [confirmDeleteId, setConfirmDeleteId] = useState(null)
      const [showBackups, setShowBackups] = useState(false)
      const [backupLabel, setBackupLabel] = useState('')
      const [backupTargetDir, setBackupTargetDir] = useState('')
      const fileInputRef = useRef(null)

      const modules = [
        ['discussion', 'messageSquare', t('navDiscussion'), t('welcomeModDiscussion')],
        ['canvas', 'layers', t('navCanvas'), t('welcomeModCanvas')],
        ['illustrations', 'image', t('navIllustrations'), t('illusHint')],
        ['market', 'radar', t('navMarket'), t('marketHint')],
        ['chapters', 'pen', t('navChapters'), t('welcomeModChapters')],
        ['plot', 'layers', t('navPlot'), t('welcomeModPlot')],
        ['timeline', 'clock', t('navTimeline'), t('welcomeModTimeline')],
        ['characters', 'users', t('navCharacters'), t('welcomeModCharacters')],
        ['logic', 'gitBranch', t('navLogic'), t('logicDesc')],
        ['variables', 'activity', t('navVariables'), t('variablesHint')],
        ['world', 'compass', t('navWorld'), t('welcomeModWorld')],
        ['memory', 'bookmark', t('navMemory'), t('welcomeModMemory')],
        ['agents', 'bot', t('navAgents'), t('welcomeModAgents')],
        ['workshop', 'sparkles', t('navWorkshop'), t('welcomeModWorkshop')],
        ['review', 'shieldCheck', t('navReview'), t('welcomeModReview')],
      ]

      async function handleSubmit(e) {
        if (e && e.preventDefault) e.preventDefault()
        if (!title.trim()) return
        const ok = editingBookId
          ? await onUpdateBook({ bookId: editingBookId, title: title.trim(), genre: genre.trim(), summary: summary.trim() })
          : await onCreateBook({ title: title.trim(), genre: genre.trim(), summary: summary.trim(), focus: focusOnCreate })
        if (ok) {
          setEditingBookId(null)
          setTitle('')
          setGenre(isZh ? '玄幻' : 'Fantasy')
          setSummary('')
        }
      }

      function startEditBook(b) {
        setEditingBookId(b.id)
        setTitle(b.title || '')
        setGenre(b.genre || '')
        setSummary(b.summary || '')
        setShowImport(false)
      }

      async function handleImportSubmit() {
        if (!importText.trim()) return
        const ok = await onImportBook(importText.trim())
        if (ok) {
          setImportText('')
          setShowImport(false)
        }
      }

      function handleFilePick(e) {
        const file = e.target?.files?.[0]
        if (!file || typeof FileReader === 'undefined') return
        const reader = new FileReader()
        reader.onload = () => {
          if (typeof reader.result === 'string') setImportText(reader.result)
        }
        reader.readAsText(file)
      }

      return h('div', { className: 'novel-welcome', 'data-testid': 'welcome-studio' },
        h('div', { className: 'novel-welcome-inner' },
          h('section', { className: 'novel-welcome-hero' },
            h('div', { className: 'novel-card-head' },
              h('div', { className: 'novel-welcome-badge' },
                h(NovelIcon, { size: 22 }),
                h('span', null, t('title')),
                h('span', { className: 'novel-cap-pill' }, t('studioBadge')),
              ),
              h('div', { className: 'novel-actions' },
                h('button', {
                  type: 'button',
                  className: `novel-btn-sm${showBackups ? ' novel-btn-accent' : ''}`,
                  onClick: () => {
                    const next = !showBackups
                    setShowBackups(next)
                    if (next && typeof onLoadBackups === 'function') onLoadBackups()
                  },
                }, h(StudioIcon, { name: 'history', size: 13 }), t('welcomeBackupShortcut')),
                h('button', {
                  type: 'button',
                  className: `novel-btn-sm${showImport ? ' novel-btn-accent' : ''}`,
                  onClick: () => setShowImport(v => !v),
                }, h(StudioIcon, { name: 'upload', size: 13 }), t('importBook')),
              ),
            ),
            h('h2', { className: 'novel-welcome-title' }, t('welcomeHeadline')),
            h('p', { className: 'novel-welcome-sub' }, t('welcomeSub')),

            showBackups && h('div', { className: 'novel-welcome-form', 'data-testid': 'welcome-backups-panel' },
              h('div', { className: 'novel-card-head' },
                h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'history', size: 14 }), t('backupsTitle')),
                h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => setShowBackups(false) },
                  h(StudioIcon, { name: 'x', size: 12 }), t('close'),
                ),
              ),
              h('div', { className: 'novel-row' },
                h('input', {
                  style: { flex: 1, minWidth: '160px' },
                  value: backupLabel,
                  onChange: e => setBackupLabel(e.target.value),
                  placeholder: t('backupLabelPlaceholder'),
                }),
                h('button', {
                  type: 'button',
                  className: 'novel-primary novel-btn-sm',
                  disabled: busy || backupsState?.loading,
                  onClick: async () => {
                    if (typeof onCreateBackup === 'function') {
                      await onCreateBackup(backupLabel.trim() || undefined)
                      setBackupLabel('')
                    }
                  },
                }, h(StudioIcon, { name: 'download', size: 12 }), t('backupCreateBtn')),
              ),
              h('input', {
                value: backupTargetDir,
                onChange: e => setBackupTargetDir(e.target.value),
                placeholder: t('backupTargetDirPlaceholder'),
              }),
              !(backupsState?.list || []).length
                ? h('small', { className: 'novel-muted' }, t('backupsEmpty'))
                : h('div', { className: 'novel-stack-sm' }, (backupsState.list || []).map(bk => h('div', { key: bk.id, className: 'novel-subcard' },
                    h('div', { className: 'novel-card-head' },
                      h('div', { className: 'novel-chips' },
                        h('strong', null, bk.label || bk.id),
                        h(Badge, null, `${bk.bookCount ?? 0} ${t('booksCount')}`),
                        bk.createdAt && h('small', { className: 'novel-muted' }, formatTime(bk.createdAt)),
                      ),
                      h('button', {
                        type: 'button',
                        className: 'novel-btn-sm novel-btn-accent',
                        disabled: busy || backupsState?.loading,
                        onClick: () => onRestoreBackup && onRestoreBackup(bk.id, backupTargetDir.trim() || undefined),
                      }, h(StudioIcon, { name: 'rotateCcw', size: 12 }), t('backupRestoreBtn')),
                    ),
                  ))),
            ),

            showImport && h('div', { className: 'novel-welcome-form', 'data-testid': 'import-book-panel' },
              h('div', { className: 'novel-card-head' },
                h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'upload', size: 14 }), t('importPasteTitle')),
                h('div', { className: 'novel-actions' },
                  h('input', { ref: fileInputRef, type: 'file', accept: '.json,application/json', style: { display: 'none' }, onChange: handleFilePick }),
                  h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => fileInputRef.current?.click() }, t('importChooseFile')),
                ),
              ),
              h('textarea', {
                rows: 4,
                value: importText,
                onChange: e => setImportText(e.target.value),
                placeholder: t('importPastePlaceholder'),
              }),
              h('div', { className: 'novel-actions', style: { justifyContent: 'flex-end' } },
                h('button', { type: 'button', onClick: () => setShowImport(false) }, t('cancel')),
                h('button', { type: 'button', className: 'novel-primary', disabled: busy || !importText.trim(), onClick: handleImportSubmit }, t('importConfirm')),
              ),
            ),

            h('section', { className: 'novel-welcome-form', 'data-testid': 'welcome-discussion-cta' },
              h('div', { className: 'novel-card-head' },
                h('div', { className: 'novel-stack-sm' },
                  h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'messageSquare', size: 15 }), t('welcomeDiscussionCtaTitle')),
                  h('small', { className: 'novel-muted' }, t('welcomeDiscussionCtaHint')),
                ),
                h('button', {
                  type: 'button',
                  className: 'novel-primary novel-btn-sm',
                  onClick: () => onJumpModule('discussion'),
                }, h(StudioIcon, { name: 'sparkles', size: 13 }), t('welcomeDiscussionCtaBtn')),
              ),
            ),

            h('form', { className: 'novel-welcome-form', onSubmit: handleSubmit, 'data-testid': 'create-book-form' },
              h('div', { className: 'novel-card-head' },
                h('strong', { className: 'novel-inline' },
                  h(StudioIcon, { name: 'sparkles', size: 15 }),
                  editingBookId ? t('editBook') : t('welcomeQuickCreate'),
                ),
                editingBookId && h('button', {
                  type: 'button',
                  className: 'novel-btn-sm',
                  onClick: () => { setEditingBookId(null); setTitle(''); setGenre(isZh ? '玄幻' : 'Fantasy'); setSummary('') },
                }, t('cancel')),
              ),
              h('div', { className: 'novel-grid' },
                h('label', { className: 'novel-field' },
                  t('bookTitle'),
                  h('input', {
                    value: title,
                    required: true,
                    placeholder: t('bookTitlePlaceholder'),
                    onChange: e => setTitle(e.target.value),
                  }),
                ),
                h('label', { className: 'novel-field' },
                  t('bookGenre'),
                  h('input', {
                    value: genre,
                    placeholder: t('bookGenrePlaceholder'),
                    onChange: e => setGenre(e.target.value),
                  }),
                ),
              ),
              h(GenreQuickPicks, { value: genre, isZh, onPick: setGenre, t }),
              h('label', { className: 'novel-field' },
                t('bookSummary'),
                h('textarea', {
                  rows: 2,
                  value: summary,
                  placeholder: t('bookSummaryPlaceholder'),
                  onChange: e => setSummary(e.target.value),
                }),
              ),
              h('div', { className: 'novel-card-head' },
                !editingBookId
                  ? h('label', { className: 'novel-check' },
                      h('input', { type: 'checkbox', checked: focusOnCreate, onChange: e => setFocusOnCreate(e.target.checked) }),
                      t('focusOnCreate'),
                    )
                  : h('span', { className: 'novel-muted' }, `#${editingBookId}`),
                h('button', {
                  className: 'novel-primary',
                  type: 'submit',
                  disabled: busy || !title.trim(),
                }, h(StudioIcon, { name: editingBookId ? 'check' : 'plus', size: 14 }), editingBookId ? t('saveItem') : t('createBtn')),
              ),
            ),
          ),

          h('section', { className: 'novel-stack-sm' },
            h('div', { className: 'novel-head-bar' },
              h('strong', { className: 'novel-section-label novel-inline' },
                h(StudioIcon, { name: 'book', size: 14 }),
                t('bookshelfTitle'),
                h('span', { className: 'novel-count novel-num' }, `${books.length} ${t('booksCount')}`),
              ),
            ),
            !books.length
              ? h('div', { className: 'novel-empty-card' },
                  h(StudioIcon, { name: 'inbox', size: 22, className: 'novel-empty-icon' }),
                  h('p', null, t('noBooks')),
                )
              : h('div', { className: 'novel-books-grid' }, books.map((b) => {
                  const isFocused = focusedBookId && b.id === focusedBookId
                  const chCount = b.chapters ?? b.stats?.chapters ?? 0
                  const wCount = b.words ?? b.stats?.words ?? 0
                  const isConfirming = confirmDeleteId === b.id
                  return h('article', {
                    key: b.id,
                    className: `novel-book-card${isFocused ? ' is-focused' : ''}`,
                    'data-book-id': b.id,
                  },
                    h('div', { className: 'novel-card-head' },
                      h('strong', { style: { fontSize: '14.5px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, b.title || b.id),
                      b.genre && h('span', { className: 'novel-type-pill' }, b.genre),
                    ),
                    h('div', { className: 'novel-chips' },
                      h('span', { className: 'novel-badge novel-num' }, `${chCount} ${t('chaptersStat')} · ${wCount.toLocaleString()} ${t('wordsStat')}`),
                      isFocused && h('span', { className: 'novel-badge novel-ok' },
                        h('span', { className: 'novel-cap-dot is-ready' }),
                        t('aiFocused'),
                      ),
                    ),
                    b.summary && h('p', { className: 'novel-muted', style: { margin: 0, lineHeight: 1.55 } }, b.summary),
                    h('div', { className: 'novel-actions' },
                      h('button', { type: 'button', className: 'novel-primary novel-btn-sm', onClick: () => onOpenBook(b.id) },
                        h(StudioIcon, { name: 'pen', size: 12 }), t('openWriting'),
                      ),
                      !isFocused && h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => onFocusBook(b.id) },
                        h(StudioIcon, { name: 'target', size: 12 }), t('setFocus'),
                      ),
                      h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => startEditBook(b) }, t('editBook')),
                      h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => onExportBook(b.id) },
                        h(StudioIcon, { name: 'download', size: 12 }), t('exportJson'),
                      ),
                      isConfirming
                        ? h(React.Fragment, null,
                            h('button', {
                              type: 'button',
                              className: 'novel-btn-sm novel-danger-btn',
                              onClick: () => { setConfirmDeleteId(null); onDeleteBook(b.id) },
                            }, t('confirmDelete')),
                            h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => setConfirmDeleteId(null) }, t('cancel')),
                          )
                        : h('button', {
                            type: 'button',
                            className: 'novel-btn-sm novel-danger-btn',
                            onClick: () => setConfirmDeleteId(b.id),
                          }, h(StudioIcon, { name: 'trash', size: 12 }), t('delete')),
                    ),
                  )
                })),
          ),

          h('section', { className: 'novel-stack-sm' },
            h('strong', { className: 'novel-section-label' }, t('welcomeModulesTitle')),
            h('div', { className: 'novel-welcome-grid' }, modules.map(([modId, iconName, modTitle, desc]) => h('article', {
              key: modId,
              className: 'novel-welcome-card is-clickable',
              onClick: () => onJumpModule(modId),
            },
              h('div', { className: 'novel-welcome-card-head' },
                h('span', { className: 'novel-icon-badge' }, h(StudioIcon, { name: iconName, size: 15 })),
                h('strong', null, modTitle),
              ),
              h('p', { className: 'novel-muted' }, desc),
            ))),
          ),
        ),
      )
    }

    // ─── View 1: Ideation & Outline Discussion Room (AI co-writing from a single idea) ───

    function DiscussionView({
      bookId,
      bookMeta,
      sessionId,
      onOpenBook,
      onRefreshBook,
      onNotify,
      t,
    }) {
      const [kind, setKind] = useState(() => (bookId ? 'outline' : 'ideation'))
      const [threads, setThreads] = useState([])
      const [activeThread, setActiveThread] = useState(null)
      const [draft, setDraft] = useState('')
      const [loadingThreads, setLoadingThreads] = useState(false)
      const [sending, setSending] = useState(false)
      const [proposalBusy, setProposalBusy] = useState(false)
      const [applyBusy, setApplyBusy] = useState(false)
      const [error, setError] = useState('')
      const [notice, setNotice] = useState('')
      const [proposalTitle, setProposalTitle] = useState('')
      const [roundtableMode, setRoundtableMode] = useState(false)
      const [roundtableRoles, setRoundtableRoles] = useState(() => (bookId ? ['总编剧', '规划', '审稿'] : ['策划', '人物', '规划']))
      const scrollRef = useRef(null)

      async function loadThreads() {
        const res = await apiCall('discussion.threads', bookId ? { bookId } : {}, sessionId)
        if (!res.ok) {
          setError(res.message || t('errNetwork'))
          return []
        }
        const list = res.data?.threads || []
        setThreads(list)
        return list
      }

      async function openThread(threadId) {
        setError('')
        setNotice('')
        const res = await apiCall('discussion.get', { threadId }, sessionId)
        if (!res.ok) { setError(res.message || t('errNetwork')); return }
        const th = res.data?.thread
        setActiveThread(th)
        setKind(th?.kind === 'outline' ? 'outline' : 'ideation')
        setProposalTitle(th?.proposal?.data?.chosenTitle || '')
        setRoundtableRoles(th?.kind === 'outline' ? ['总编剧', '规划', '审稿'] : ['策划', '人物', '规划'])
      }

      useEffect(() => {
        let alive = true
        setActiveThread(null)
        setDraft('')
        setError('')
        setNotice('')
        setProposalTitle('')
        setKind(bookId ? 'outline' : 'ideation')
        setRoundtableRoles(bookId ? ['总编剧', '规划', '审稿'] : ['策划', '人物', '规划'])
        setLoadingThreads(true)
        apiCall('discussion.threads', bookId ? { bookId } : {}, sessionId).then(async (res) => {
          if (!alive) return
          setLoadingThreads(false)
          if (!res.ok) { setError(res.message || t('errNetwork')); return }
          const list = res.data?.threads || []
          setThreads(list)
          if (list[0]) {
            const gRes = await apiCall('discussion.get', { threadId: list[0].id }, sessionId)
            if (alive && gRes.ok) {
              const th = gRes.data.thread
              setActiveThread(th)
              setKind(th.kind === 'outline' ? 'outline' : 'ideation')
              setProposalTitle(th.proposal?.data?.chosenTitle || '')
            }
          }
        })
        return () => { alive = false }
      }, [bookId])

      useEffect(() => {
        const el = scrollRef.current
        if (el && typeof el.scrollTo === 'function') {
          el.scrollTo(0, el.scrollHeight)
        }
      }, [activeThread?.messages?.length, sending])

      function startNewThread() {
        setActiveThread(null)
        setDraft('')
        setError('')
        setNotice('')
        setProposalTitle('')
      }

      function switchKind(nextKind) {
        setKind(nextKind)
        setError('')
        setNotice('')
        setRoundtableRoles(nextKind === 'outline' ? ['总编剧', '规划', '审稿'] : ['策划', '人物', '规划'])
        if (activeThread && activeThread.kind !== nextKind) {
          setActiveThread(null)
          setDraft('')
          setProposalTitle('')
        }
      }

      async function handleSend(e, presetText) {
        if (e && e.preventDefault) e.preventDefault()
        const text = (typeof presetText === 'string' ? presetText : draft).trim()
        if (!text || sending) return
        if (roundtableMode && roundtableRoles.length < 2) {
          setError(t('discussionRoundtableNeedRoles'))
          return
        }
        setSending(true)
        setError('')
        setNotice('')
        let thread = activeThread
        if (!thread) {
          const cRes = await apiCall('discussion.create', {
            ...(bookId ? { bookId } : {}),
            kind,
            title: text.slice(0, 60),
          }, sessionId)
          if (!cRes.ok) {
            setSending(false)
            setError(cRes.message || cRes.code || t('errNetwork'))
            return
          }
          thread = cRes.data.thread
          setActiveThread(thread)
        }
        const res = roundtableMode
          ? await apiCall('discussion.roundtable', {
              threadId: thread.id,
              message: text,
              roles: roundtableRoles,
              ...(bookId ? { bookId } : {}),
            }, sessionId)
          : await apiCall('discussion.send', {
              threadId: thread.id,
              message: text,
              ...(bookId ? { bookId } : {}),
            }, sessionId)
        setSending(false)
        if (!res.ok) {
          setError(res.message || res.code || t('errNetwork'))
          return
        }
        setActiveThread(res.data.thread)
        setDraft('')
        await loadThreads()
      }

      async function handleProposal() {
        if (!activeThread || proposalBusy) return
        setProposalBusy(true)
        setError('')
        setNotice('')
        const res = await apiCall('discussion.proposal', {
          threadId: activeThread.id,
          ...(bookId ? { bookId } : {}),
        }, sessionId)
        setProposalBusy(false)
        if (!res.ok) {
          setError(res.message || res.code || t('errNetwork'))
          return
        }
        const th = res.data.thread
        setActiveThread(th)
        setProposalTitle(th.proposal?.data?.chosenTitle || th.proposal?.data?.titleCandidates?.[0] || '')
        setNotice(t('discussionProposalReady'))
        await loadThreads()
      }

      async function handleApply() {
        if (!activeThread?.proposal || applyBusy) return
        setApplyBusy(true)
        setError('')
        setNotice('')
        const res = await apiCall('discussion.apply', {
          threadId: activeThread.id,
          ...(bookId ? { bookId } : {}),
          ...(activeThread.proposal.kind === 'ideation' && proposalTitle.trim() ? { title: proposalTitle.trim() } : {}),
        }, sessionId)
        setApplyBusy(false)
        if (!res.ok) {
          setError(res.message || res.code || t('errNetwork'))
          return
        }
        setActiveThread(res.data.thread)
        const createdBookId = res.data.book?.id || res.data.book?.meta?.id || (!bookId ? res.data.bookId : '')
        if (!bookId && createdBookId && typeof onOpenBook === 'function') {
          onNotify && onNotify(t('discussionAppliedNewBook'), 'ok')
          await onOpenBook(createdBookId)
        } else {
          onNotify && onNotify(t('discussionAppliedOk'), 'ok')
          setNotice(t('discussionAppliedOk'))
          if (typeof onRefreshBook === 'function') await onRefreshBook()
        }
        await loadThreads()
      }

      async function handleDeleteThread(threadId) {
        if (typeof globalThis.confirm === 'function' && !globalThis.confirm(t('discussionDeleteConfirm'))) return
        const res = await apiCall('discussion.delete', { threadId }, sessionId)
        if (!res.ok) { setError(res.message || t('errNetwork')); return }
        if (activeThread?.id === threadId) startNewThread()
        await loadThreads()
      }

      function renderIdeationProposal(data) {
        const characters = Array.isArray(data.characters) ? data.characters : []
        const world = Array.isArray(data.world) ? data.world : []
        const volumes = Array.isArray(data.volumes) ? data.volumes : []
        const chapters = Array.isArray(data.chapters) ? data.chapters : []
        const foreshadow = Array.isArray(data.foreshadowing) ? data.foreshadowing : []
        const matchedChapters = new Set()
        return h(React.Fragment, null,
          h('label', { className: 'novel-field' }, t('discussionTitleLabel'),
            h('input', { value: proposalTitle, onChange: e => setProposalTitle(e.target.value), placeholder: data.chosenTitle || t('bookTitlePlaceholder') }),
          ),
          Array.isArray(data.titleCandidates) && data.titleCandidates.length > 1 && h('div', { className: 'novel-chips' },
            data.titleCandidates.map(candidate => h('button', {
              key: candidate, type: 'button', className: 'novel-chat-starter',
              onClick: () => setProposalTitle(candidate),
            }, candidate)),
          ),
          data.premise && h('div', { className: 'novel-subcard' },
            h('strong', { className: 'novel-section-label' }, t('discussionProposalPremise')),
            h('p', { className: 'novel-excerpt', style: { whiteSpace: 'pre-wrap' } }, data.premise),
          ),
          h('div', { className: 'novel-grid' },
            data.genre && h('div', { className: 'novel-subcard' }, h('small', { className: 'novel-muted' }, t('discussionProposalGenre')), h('strong', null, data.genre)),
            data.audience && h('div', { className: 'novel-subcard' }, h('small', { className: 'novel-muted' }, t('discussionProposalAudience')), h('strong', null, data.audience)),
            data.coreConflict && h('div', { className: 'novel-subcard' }, h('small', { className: 'novel-muted' }, t('discussionProposalConflict')), h('p', { className: 'novel-excerpt', style: { margin: 0, whiteSpace: 'pre-wrap' } }, data.coreConflict)),
          ),
          Array.isArray(data.themes) && data.themes.length > 0 && h('div', { className: 'novel-chips' },
            h('small', { className: 'novel-muted' }, `${t('discussionProposalThemes')}: `),
            data.themes.map(theme => h(Badge, { key: theme, tone: 'info' }, theme)),
          ),
          characters.length > 0 && h('div', { className: 'novel-stack-sm' },
            h('strong', { className: 'novel-section-label' }, t('discussionProposalCharacters')),
            h('div', { className: 'novel-card-grid' }, characters.map((ch, idx) => h('article', { key: `${ch.name}-${idx}`, className: 'novel-card' },
              h('div', { className: 'novel-card-head' },
                h('strong', null, ch.name),
                ch.role && h(Badge, { tone: 'ok' }, ch.role),
              ),
              ch.motivation && h('small', { className: 'novel-muted' }, `${t('discussionProposalConflict')}: ${ch.motivation}`),
              ch.growth && h('small', { className: 'novel-muted' }, `成长: ${ch.growth}`),
              ch.personality && h('small', { className: 'novel-muted' }, `性格: ${ch.personality}`),
            ))),
          ),
          world.length > 0 && h('div', { className: 'novel-stack-sm' },
            h('strong', { className: 'novel-section-label' }, t('discussionProposalWorld')),
            h('div', { className: 'novel-stack-sm' }, world.map((item, idx) => h('div', { key: idx, className: 'novel-subcard' },
              h('div', { className: 'novel-chips' }, h(Badge, { tone: 'info' }, item.type || 'rule'), h('strong', null, item.title)),
              item.text && h('p', { className: 'novel-excerpt', style: { margin: '4px 0 0', whiteSpace: 'pre-wrap' } }, item.text),
            ))),
          ),
          (volumes.length > 0 || chapters.length > 0) && h('div', { className: 'novel-stack-sm' },
            h('strong', { className: 'novel-section-label' }, t('discussionProposalVolumes')),
            volumes.map((vol, idx) => {
              const volChapters = chapters.filter(c => (c.volume || 1) === (vol.order || idx + 1))
              volChapters.forEach(c => matchedChapters.add(c))
              return h('div', { key: idx, className: 'novel-subcard' },
                h('strong', null, vol.title),
                vol.conflict && h('small', { className: 'novel-muted' }, `冲突: ${vol.conflict}`),
                vol.turn && h('small', { className: 'novel-muted' }, `转折: ${vol.turn}`),
                volChapters.length > 0 && h('div', { className: 'novel-stack-sm', style: { marginTop: '6px' } },
                  volChapters.map((c, cIdx) => h('div', { key: cIdx, className: 'novel-chips' },
                    h(Badge, null, `#${c.order || cIdx + 1}`),
                    h('strong', null, c.title),
                    c.goal && h('small', { className: 'novel-muted' }, c.goal),
                    c.hook && h('small', { className: 'novel-muted' }, `悬念: ${c.hook}`),
                  )),
                ),
              )
            }),
            chapters.filter(c => !matchedChapters.has(c)).length > 0 && h('div', { className: 'novel-subcard' },
              chapters.filter(c => !matchedChapters.has(c)).map((c, idx) => h('div', { key: idx, className: 'novel-chips' },
                h(Badge, null, `卷${c.volume || 1} #${c.order || idx + 1}`),
                h('strong', null, c.title),
                c.goal && h('small', { className: 'novel-muted' }, c.goal),
              )),
            ),
          ),
          foreshadow.length > 0 && h('div', { className: 'novel-stack-sm' },
            h('strong', { className: 'novel-section-label' }, t('discussionProposalForeshadow')),
            foreshadow.map((f, idx) => h('div', { key: idx, className: 'novel-subcard' },
              h('div', { className: 'novel-chips' }, h(Badge, { tone: 'warn' }, f.importance || 'medium'), h('strong', null, f.title)),
              f.text && h('p', { className: 'novel-excerpt', style: { margin: '4px 0 0', whiteSpace: 'pre-wrap' } }, f.text),
            )),
          ),
        )
      }

      function renderOutlineProposal(data) {
        const changes = Array.isArray(data.changes) ? data.changes : []
        const actionLabel = (action) => action === 'add' ? t('discussionChangeAdd') : action === 'delete' ? t('discussionChangeDelete') : t('discussionChangeUpdate')
        const actionTone = (action) => action === 'add' ? 'ok' : action === 'delete' ? 'error' : 'warn'
        return h(React.Fragment, null,
          data.summary && h('div', { className: 'novel-subcard' },
            h('strong', { className: 'novel-section-label' }, t('discussionProposalPremise')),
            h('p', { className: 'novel-excerpt', style: { margin: '4px 0 0', whiteSpace: 'pre-wrap' } }, data.summary),
          ),
          h('strong', { className: 'novel-section-label' }, `${t('discussionProposalChanges')} (${changes.length})`),
          !changes.length
            ? h('p', { className: 'novel-muted' }, t('discussionProposalNoChanges'))
            : h('div', { className: 'novel-stack-sm' }, changes.map((change, idx) => h('div', { key: idx, className: 'novel-discussion-change' },
                h('div', { className: 'novel-chips' },
                  h(Badge, { tone: actionTone(change.action) }, actionLabel(change.action)),
                  h(Badge, null, change.type),
                  change.id && h('small', { className: 'novel-id-inline' }, change.id),
                  change.title && h('strong', null, change.title),
                ),
                change.text && h('p', null, change.text),
                change.fields && h('small', { className: 'novel-muted' }, JSON.stringify(change.fields)),
                (change.volume || change.order) && h('small', { className: 'novel-muted' }, `${change.volume ? `卷${change.volume}` : ''}${change.order ? ` 序${change.order}` : ''}`),
              ))),
        )
      }

      function renderProposalCard() {
        const pr = activeThread?.proposal
        if (!pr) return null
        const applied = Boolean(pr.appliedAt || activeThread?.appliedAt)
        const isIdeation = pr.kind !== 'outline'
        const cannotApplyOutline = !isIdeation && !bookId
        return h('div', { className: 'novel-discussion-proposal', 'data-testid': 'discussion-proposal-card' },
          h('div', { className: 'novel-card-head' },
            h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'sparkles', size: 14 }), t('discussionProposalTitle')),
            h('div', { className: 'novel-chips' },
              h(Badge, { tone: isIdeation ? 'info' : 'warn' }, isIdeation ? t('discussionKindIdeation') : t('discussionKindOutline')),
              h(Badge, { tone: applied ? 'ok' : 'idle' }, applied ? t('discussionProposalAppliedBadge') : t('discussionProposalPendingBadge')),
              pr.model && h('small', { className: 'novel-muted' }, `${pr.provider ? `${pr.provider}/` : ''}${pr.model}`),
            ),
          ),
          isIdeation ? renderIdeationProposal(pr.data || {}) : renderOutlineProposal(pr.data || {}),
          cannotApplyOutline && h('small', { className: 'novel-muted' }, t('discussionApplyNeedBook')),
          applied && h('small', { className: 'novel-muted' }, t('discussionAppliedChanges')),
          h('div', { className: 'novel-actions', style: { justifyContent: 'flex-end' } },
            h('button', {
              type: 'button',
              className: 'novel-primary novel-btn-sm',
              disabled: applyBusy || applied || cannotApplyOutline,
              onClick: handleApply,
            }, h(StudioIcon, { name: 'check', size: 12 }),
              applyBusy ? t('loading') : isIdeation
                ? (bookId ? t('discussionApplyToBookBtn') : t('discussionApplyCreateBookBtn'))
                : t('discussionApplyOutlineBtn'),
            ),
          ),
        )
      }

      const messages = Array.isArray(activeThread?.messages) ? activeThread.messages : []
      const canProposal = Boolean(activeThread && messages.length > 0)
      const starterPrompts = [
        [t('discussionStarter1'), t('discussionStarter1Prompt')],
        [t('discussionStarter2'), t('discussionStarter2Prompt')],
        [t('discussionStarter3'), t('discussionStarter3Prompt')],
        ...(bookId ? [[t('discussionStarter4'), t('discussionStarter4Prompt')]] : []),
      ]

      return h('section', { className: 'novel-stack', 'data-testid': 'discussion-room' },
        h('div', { className: 'novel-head-bar' },
          h('div', { className: 'novel-stack-sm' },
            h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'messageSquare', size: 16 }), t('discussionTitle')),
            h('small', { className: 'novel-muted' }, t('discussionHint')),
          ),
          h('div', { className: 'novel-actions' },
            h('button', { type: 'button', className: 'novel-btn-sm', onClick: startNewThread },
              h(StudioIcon, { name: 'plus', size: 12 }), t('discussionNewThread')),
          ),
        ),
        h('div', { className: 'novel-segmented' },
          h('button', { type: 'button', className: kind === 'ideation' ? 'active' : '', onClick: () => switchKind('ideation') }, t('discussionKindIdeation')),
          h('button', { type: 'button', className: kind === 'outline' ? 'active' : '', onClick: () => switchKind('outline') }, t('discussionKindOutline')),
        ),
        !bookId && kind === 'outline' && h('div', { className: 'novel-notice', role: 'status' }, t('discussionOutlineNeedBook')),
        error && h('div', { className: 'novel-notice novel-error', role: 'alert', 'data-testid': 'discussion-error' }, error),
        notice && h('div', { className: 'novel-notice', role: 'status', 'data-testid': 'discussion-notice' }, notice),

        h('div', { className: 'novel-discussion-layout' },
          h('aside', { className: 'novel-discussion-sidebar' },
            h('div', { className: 'novel-card-head' },
              h('strong', { className: 'novel-section-label' }, t('discussionThreadsTitle')),
              loadingThreads && h('small', { className: 'novel-muted' }, t('loading')),
            ),
            !threads.length
              ? h('small', { className: 'novel-muted' }, t('discussionThreadsEmpty'))
              : h('div', { className: 'novel-thread-list' }, threads.map(th => h('div', { key: th.id, className: `novel-thread-item${activeThread?.id === th.id ? ' is-active' : ''}` },
                  h('button', {
                    type: 'button',
                    onClick: () => openThread(th.id),
                    style: { all: 'unset', cursor: 'pointer', display: 'grid', gap: '4px', minWidth: 0 },
                  },
                    h('strong', null, th.title || '未命名讨论'),
                    h('div', { className: 'novel-chips' },
                      h(Badge, { tone: th.kind === 'outline' ? 'warn' : 'info' }, th.kind === 'outline' ? t('discussionKindOutline') : t('discussionKindIdeation')),
                      th.hasProposal && h(Badge, { tone: th.appliedAt ? 'ok' : 'idle' }, th.appliedAt ? t('discussionProposalAppliedBadge') : t('discussionThreadProposalBadge')),
                      th.isRoundtable && h(Badge, { tone: 'ok' }, t('discussionRoundtableBadge')),
                    ),
                    h('small', null, th.lastSnippet || t('discussionThreadsEmpty')),
                    h('small', null, `${th.messageCount} 条 · ${formatTime(th.updatedAt)}`),
                  ),
                  h('div', { className: 'novel-actions', style: { justifyContent: 'flex-end' } },
                    h('button', { type: 'button', className: 'novel-btn-sm novel-danger-btn', onClick: () => handleDeleteThread(th.id) },
                      h(StudioIcon, { name: 'trash', size: 11 }), t('discussionDeleteThread')),
                  ),
                ))),
          ),
          h('div', { className: 'novel-discussion-chat' },
            !activeThread
              ? h('div', { className: 'novel-discussion-empty', 'data-testid': 'discussion-empty' },
                  h('h3', null, kind === 'outline' && bookId ? t('discussionKindOutline') : t('discussionEmptyTitle')),
                  h('p', null, kind === 'outline' && bookId
                    ? (bookMeta?.title ? `《${bookMeta.title}》` : '') + t('discussionHint')
                    : t('discussionEmptyHint')),
                )
              : h('div', { className: 'novel-chat-scroll', ref: scrollRef, 'data-testid': 'discussion-messages' },
                  !messages.length && h('div', { className: 'novel-discussion-empty' },
                    h('p', null, t('discussionMessagesEmpty')),
                  ),
                  messages.map(msg => h('div', { key: msg.id, className: `novel-chat-msg ${msg.role === 'user' ? 'is-user' : 'is-ai'}${msg.meta?.kind === 'roundtable' ? ' is-roundtable' : ''}` },
                    h('div', { className: 'novel-chat-meta' },
                      msg.role === 'user'
                        ? t('discussionRoleUser')
                        : (msg.meta?.role
                            ? (msg.meta.agentName && msg.meta.agentName !== msg.meta.role ? `${msg.meta.agentName} · ${msg.meta.role}` : msg.meta.role)
                            : t('discussionRoleAi')),
                      msg.meta?.model ? ` · ${msg.meta.provider ? msg.meta.provider + '/' : ''}${msg.meta.model}` : '',
                    ),
                    h('div', { className: 'novel-chat-bubble' }, msg.content || ''),
                  )),
                ),
            renderProposalCard(),
            h('form', { className: 'novel-chat-composer', onSubmit: (e) => handleSend(e), 'data-testid': 'discussion-composer' },
              h('div', { className: 'novel-segmented' },
                h('button', { type: 'button', className: !roundtableMode ? 'active' : '', onClick: () => setRoundtableMode(false) }, t('discussionModeSingle')),
                h('button', { type: 'button', className: roundtableMode ? 'active' : '', onClick: () => setRoundtableMode(true) },
                  h(StudioIcon, { name: 'users', size: 12 }), t('discussionModeRoundtable')),
              ),
              roundtableMode && h('div', { className: 'novel-stack-sm', 'data-testid': 'discussion-roundtable-controls' },
                h('div', { className: 'novel-field' },
                  h('span', null, t('discussionRoundtableRoles')),
                  h('div', { className: 'novel-multiselect-box' }, ASSISTANT_ROLE_LIST.map(role => {
                    const checked = roundtableRoles.includes(role)
                    return h('label', { key: role, className: 'novel-multiselect-pill' },
                      h('input', {
                        type: 'checkbox',
                        checked,
                        disabled: !checked && roundtableRoles.length >= 4,
                        onChange: () => setRoundtableRoles(prev => prev.includes(role) ? prev.filter(x => x !== role) : (prev.length >= 4 ? prev : [...prev, role])),
                      }),
                      role,
                    )
                  })),
                ),
                h('small', { className: 'novel-muted' }, t('discussionRoundtableHint')),
              ),
              h('div', { className: 'novel-chat-starters' },
                starterPrompts.map(([label, prompt]) => h('button', {
                  key: label, type: 'button', className: 'novel-chat-starter',
                  onClick: () => setDraft(prompt),
                }, label)),
              ),
              h('textarea', {
                rows: 2,
                value: draft,
                onChange: e => setDraft(e.target.value),
                placeholder: kind === 'outline' ? t('discussionMessagePlaceholder') : t('discussionIdeaPlaceholder'),
                disabled: sending || proposalBusy,
              }),
              h('div', { className: 'novel-actions', style: { justifyContent: 'space-between' } },
                h('small', { className: 'novel-muted' }, sending ? (roundtableMode ? t('discussionRoundtableSending') : t('discussionSending')) : t('discussionHint')),
                h('div', { className: 'novel-actions' },
                  h('button', {
                    type: 'button',
                    className: 'novel-btn-sm novel-btn-accent',
                    disabled: !canProposal || proposalBusy || sending,
                    onClick: handleProposal,
                  }, h(StudioIcon, { name: 'sparkles', size: 12 }),
                    proposalBusy ? t('discussionProposalBusy') : (kind === 'outline' ? t('discussionProposalOutlineBtn') : t('discussionProposalIdeationBtn')),
                  ),
                  h('button', {
                    type: 'submit',
                    className: 'novel-primary novel-btn-sm',
                    disabled: sending || !draft.trim(),
                  }, h(StudioIcon, { name: 'plus', size: 12 }), sending
                    ? (roundtableMode ? t('discussionRoundtableSending') : t('discussionSending'))
                    : (roundtableMode ? t('discussionRoundtableSendBtn') : t('discussionSendBtn'))),
                ),
              ),
            ),
          ),
        ),
      )
    }

    // ─── View 1e: Plot Variables & State Tracking ───

    function VariablesView({ bookId, chapters = [], sessionId, onNotify, onRefreshBook, t }) {
      const [data, setData] = useState({ enabled: false, revision: 0, state: {}, snapshots: [], anchor: { chapterId: null, position: 'end' } })
      const [anchorChapterId, setAnchorChapterId] = useState('')
      const [anchorPosition, setAnchorPosition] = useState('end')
      const [loading, setLoading] = useState(false)
      const [error, setError] = useState('')
      const [notice, setNotice] = useState('')
      const [op, setOp] = useState('set')
      const [pathText, setPathText] = useState('')
      const [valueText, setValueText] = useState('')
      const [reason, setReason] = useState('')
      const [preview, setPreview] = useState(null)
      const [historyPath, setHistoryPath] = useState('')
      const [busy, setBusy] = useState(false)

      const activeChapters = (Array.isArray(chapters) ? chapters : []).filter((c) => c && !c.deletedAt)
      const format = (key, vars) => Object.entries(vars).reduce((acc, [k, v]) => acc.replace(`{${k}}`, String(v)), t(key))

      async function load() {
        if (!bookId) return
        setLoading(true)
        setError('')
        const res = await apiCall('variables.get', {
          bookId,
          ...(anchorChapterId ? { chapterId: anchorChapterId, position: anchorPosition } : {}),
        }, sessionId)
        setLoading(false)
        if (!res.ok) { setError(res.message || t('errNetwork')); return }
        setData(res.data || { enabled: false, revision: 0, state: {}, snapshots: [] })
        setPreview(null)
      }

      useEffect(() => { if (bookId) load() }, [bookId, anchorChapterId, anchorPosition])

      useEffect(() => {
        if (!bookId) return
        setAnchorChapterId(activeChapters[0]?.id || '')
        setAnchorPosition('end')
      }, [bookId])

      async function toggleEnable(enabled) {
        setBusy(true)
        setError('')
        const res = await apiCall('variables.enable', { bookId, enabled }, sessionId)
        setBusy(false)
        if (!res.ok) { setError(res.message || t('errNetwork')); return }
        onNotify && onNotify(t('variablesEnableOk'), 'ok')
        await load()
      }

      function buildOps() {
        if (!pathText.trim()) { setError(t('variablesNeedPath') || t('errTitleRequired')); return null }
        const item = { op, path: pathText.trim() }
        if (op !== 'remove') {
          let value
          try { value = JSON.parse(valueText) } catch { value = valueText }
          item.value = value
        }
        return [item]
      }

      async function handlePreview() {
        const ops = buildOps()
        if (!ops) return
        setBusy(true)
        setError('')
        setNotice('')
        const res = await apiCall('variables.preview', {
          bookId,
          anchor: anchorChapterId ? { chapterId: anchorChapterId, position: anchorPosition } : { position: anchorPosition },
          ops,
        }, sessionId)
        setBusy(false)
        if (!res.ok) { setError(res.message || res.code || t('errNetwork')); return }
        setPreview(res.data)
        setNotice(t('variablesPreviewOk'))
      }

      async function handleCommit() {
        if (!preview) { setError(t('replaceNeedPreview')); return }
        const ops = buildOps()
        if (!ops) return
        setBusy(true)
        setError('')
        const res = await apiCall('variables.commit', {
          bookId,
          anchor: preview.anchor,
          ops,
          previewDigest: preview.previewDigest,
          baseRevision: preview.baseRevision,
          ...(reason.trim() ? { reason: reason.trim() } : {}),
        }, sessionId)
        setBusy(false)
        if (!res.ok) {
          if (res.code === 'STALE_PREVIEW' || res.code === 'CONFLICT') setPreview(null)
          setError(res.message || res.code || t('errNetwork'))
          return
        }
        setPreview(null)
        setPathText('')
        setValueText('')
        setReason('')
        setNotice(t('variablesSavedOk'))
        onNotify && onNotify(t('variablesSavedOk'), 'ok')
        await load()
        if (typeof onRefreshBook === 'function') await onRefreshBook()
      }

      async function handleRestore(snap) {
        if (typeof globalThis.confirm === 'function' && !globalThis.confirm(t('variablesRestoreConfirm'))) return
        setBusy(true)
        setError('')
        const res = await apiCall('variables.restore', {
          bookId,
          snapshotId: snap.id,
          baseRevision: data.revision,
          anchor: anchorChapterId ? { chapterId: anchorChapterId, position: anchorPosition } : { position: anchorPosition },
        }, sessionId)
        setBusy(false)
        if (!res.ok) { setError(res.message || res.code || t('errNetwork')); return }
        setNotice(t('variablesRestoreOk'))
        onNotify && onNotify(t('variablesRestoreOk'), 'ok')
        await load()
      }

      async function handleReview(snap) {
        setBusy(true)
        setError('')
        const res = await apiCall('variables.review', { bookId, snapshotIds: [snap.id] }, sessionId)
        setBusy(false)
        if (!res.ok) { setError(res.message || res.code || t('errNetwork')); return }
        setNotice(t('variablesReviewOk'))
        await load()
      }

      async function loadHistory() {
        setBusy(true)
        setError('')
        const res = await apiCall('variables.history', { bookId, ...(historyPath.trim() ? { path: historyPath.trim() } : {}) }, sessionId)
        setBusy(false)
        if (!res.ok) { setError(res.message || res.code || t('errNetwork')); return }
        setData((prev) => ({ ...prev, snapshots: res.data.snapshots || [] }))
      }

      const snapshots = data.snapshots || []

      return h('section', { className: 'novel-stack', 'data-testid': 'variables-view' },
        h('div', { className: 'novel-head-bar' },
          h('div', { className: 'novel-stack-sm' },
            h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'activity', size: 16 }), t('variablesTitle')),
            h('small', { className: 'novel-muted' }, t('variablesHint')),
          ),
          h('div', { className: 'novel-actions' },
            h('button', { type: 'button', className: 'novel-btn-sm', onClick: load, disabled: loading || busy },
              h(StudioIcon, { name: 'refresh', size: 12 }), t('refresh')),
            h('label', { className: 'novel-check' },
              h('input', { type: 'checkbox', checked: Boolean(data.enabled), disabled: busy, onChange: e => toggleEnable(e.target.checked) }),
              t('variablesEnable'),
            ),
          ),
        ),
        error && h('div', { className: 'novel-notice novel-error', role: 'alert' }, error),
        notice && h('div', { className: 'novel-notice', role: 'status' }, notice),
        !data.enabled && h('div', { className: 'novel-notice', role: 'status' }, t('variablesDisabled')),
        h('div', { className: 'novel-form' },
          h('div', { className: 'novel-grid' },
            h('label', { className: 'novel-field' }, t('variablesAnchor'),
              h('select', { value: anchorChapterId, onChange: e => setAnchorChapterId(e.target.value) },
                h('option', { value: '' }, t('noneOption')),
                activeChapters.map(ch => h('option', { key: ch.id, value: ch.id }, `${t('navChapters')} · ${ch.title || ch.id}`)),
              ),
            ),
            h('label', { className: 'novel-field' }, t('variablesEnd'),
              h('select', { value: anchorPosition, onChange: e => setAnchorPosition(e.target.value) },
                h('option', { value: 'start' }, t('variablesStart')),
                h('option', { value: 'end' }, t('variablesEnd')),
              ),
            ),
          ),
          h('div', { className: 'novel-stack-sm' },
            h('strong', { className: 'novel-section-label' }, t('variablesState')),
            Object.keys(data.state || {}).length === 0
              ? h('small', { className: 'novel-muted' }, t('variablesEmptyState'))
              : h('pre', { className: 'novel-ai-prompt', style: { margin: 0, maxHeight: '220px', overflow: 'auto' } }, JSON.stringify(data.state, null, 2)),
          ),
          h('div', { className: 'novel-card-head' },
            h('strong', { className: 'novel-section-label' }, t('variablesOpLabel')),
          ),
          h('div', { className: 'novel-grid' },
            h('label', { className: 'novel-field' }, t('variablesOpLabel'),
              h('select', { value: op, onChange: e => setOp(e.target.value) },
                h('option', { value: 'set' }, t('variablesOpSet')),
                h('option', { value: 'add' }, t('variablesOpAdd')),
                h('option', { value: 'remove' }, t('variablesOpRemove')),
              ),
            ),
            h('label', { className: 'novel-field' }, t('variablesPathLabel'),
              h('input', { value: pathText, onChange: e => { setPathText(e.target.value); setPreview(null) }, placeholder: t('variablesPathPlaceholder') }),
            ),
          ),
          op !== 'remove' && h('label', { className: 'novel-field' }, t('variablesValueLabel'),
            h('input', { value: valueText, onChange: e => { setValueText(e.target.value); setPreview(null) }, placeholder: t('variablesValuePlaceholder') }),
          ),
          h('label', { className: 'novel-field' }, t('variablesReasonLabel'),
            h('input', { value: reason, onChange: e => setReason(e.target.value) }),
          ),
          h('div', { className: 'novel-actions', style: { justifyContent: 'flex-end' } },
            h('button', { type: 'button', className: 'novel-btn-sm', disabled: busy || !data.enabled || !pathText.trim(), onClick: handlePreview },
              h(StudioIcon, { name: 'eye', size: 12 }), t('variablesPreviewBtn')),
            h('button', { type: 'button', className: 'novel-primary novel-btn-sm', disabled: busy || !preview, onClick: handleCommit },
              h(StudioIcon, { name: 'save', size: 12 }), t('variablesCommitBtn')),
          ),
          preview && h('div', { className: 'novel-subcard', 'data-testid': 'variables-preview' },
            h('strong', { className: 'novel-section-label' }, t('variablesChangesTitle')),
            preview.changes.length === 0
              ? h('small', { className: 'novel-muted' }, t('variablesNoChange'))
              : h('div', { className: 'novel-stack-sm' }, preview.changes.map((c, idx) => h('div', { key: idx, className: 'novel-chips' },
                  h(Badge, { tone: c.kind === 'added' ? 'ok' : c.kind === 'removed' ? 'error' : 'warn' }, c.kind),
                  h('small', { className: 'novel-id-inline' }, c.path),
                  h('small', { className: 'novel-muted' },
                    c.kind === 'changed' ? `${JSON.stringify(c.before)} → ${JSON.stringify(c.after)}`
                      : c.kind === 'added' ? JSON.stringify(c.after) : JSON.stringify(c.before),
                  ),
                ))),
          ),
        ),
        h('div', { className: 'novel-form', 'data-testid': 'variables-history' },
          h('div', { className: 'novel-card-head' },
            h('strong', { className: 'novel-section-label' }, t('variablesHistoryTitle')),
            h('div', { className: 'novel-actions' },
              h('input', { style: { width: '170px' }, value: historyPath, onChange: e => setHistoryPath(e.target.value), placeholder: '/人物/主角/等级' }),
              h('button', { type: 'button', className: 'novel-btn-sm', onClick: loadHistory, disabled: busy },
                h(StudioIcon, { name: 'search', size: 12 }), t('searchTitle') || t('refresh')),
            ),
          ),
          !snapshots.length
            ? h('small', { className: 'novel-muted' }, t('variablesHistoryEmpty'))
            : h('div', { className: 'novel-stack-sm' }, snapshots.map(snap => h('article', { key: snap.id, className: 'novel-card' },
                h('div', { className: 'novel-card-head' },
                  h('div', { className: 'novel-chips' },
                    h(Badge, { tone: snap.source === 'restore' ? 'info' : 'idle' }, snap.source === 'restore' ? 'restore' : 'commit'),
                    snap.needsReview ? h(Badge, { tone: 'warn' }, t('variablesNeedsReview')) : h(Badge, { tone: 'ok' }, t('variablesReviewed')),
                    h('small', { className: 'novel-muted' }, `#${snap.seq}`),
                    snap.anchor?.chapterTitle && h('small', { className: 'novel-muted' }, `${snap.anchor.chapterTitle} · ${snap.anchor.position === 'start' ? t('variablesStart') : t('variablesEnd')}`),
                  ),
                  h('div', { className: 'novel-actions' },
                    snap.needsReview && h('button', { type: 'button', className: 'novel-btn-sm', disabled: busy, onClick: () => handleReview(snap) }, t('variablesReviewBtn')),
                    h('button', { type: 'button', className: 'novel-btn-sm novel-btn-accent', disabled: busy, onClick: () => handleRestore(snap) }, t('variablesRestoreBtn')),
                  ),
                ),
                snap.reason && h('small', { className: 'novel-muted' }, snap.reason),
                h('div', { className: 'novel-chips' }, (snap.changes || []).slice(0, 6).map((c, idx) => h('span', { key: idx, className: 'novel-type-pill' },
                  `${c.path}${c.kind === 'changed' ? `: ${JSON.stringify(c.before)} → ${JSON.stringify(c.after)}` : c.kind === 'added' ? ` = ${JSON.stringify(c.after)}` : ' (removed)'}`,
                ))),
              ))),
        ),
      )
    }

    // ─── View 1g: Market Radar (public rankings → AI market signals → brief suggestion) ───

    function defaultSignalIndexes(report) {
      if (!report || !Array.isArray(report.signals)) return []
      const out = []
      const diff = report.signals.findIndex((s) => s.type === 'differentiation')
      if (diff >= 0) out.push(diff)
      for (let i = 0; i < report.signals.length && out.length < 4; i += 1) {
        if (out.includes(i)) continue
        if (report.signals[i].type === 'crowded') continue
        out.push(i)
      }
      if (out.length === 0) {
        for (let i = 0; i < report.signals.length && out.length < 3; i += 1) out.push(i)
      }
      return out
    }

    function MarketView({ bookId, sessionId, onNotify, onRefreshBook, t }) {
      const [data, setData] = useState({ sources: [], latestScan: null, latestReport: null, reports: [], savedTopics: [], trends: { hasHistory: false, items: [] }, defaultSelectedIds: [], signalTypes: [] })
      const [loading, setLoading] = useState(false)
      const [scanning, setScanning] = useState(false)
      const [analyzing, setAnalyzing] = useState(false)
      const [error, setError] = useState('')
      const [notice, setNotice] = useState('')
      const [selectedIds, setSelectedIds] = useState([])
      const [selectedSignals, setSelectedSignals] = useState([])
      const [report, setReport] = useState(null)
      const [briefBusy, setBriefBusy] = useState(false)
      const [saveBusy, setSaveBusy] = useState(false)

      const format = (key, vars) => Object.entries(vars).reduce((acc, [k, v]) => acc.replace(`{${k}}`, String(v)), t(key))
      const latestScan = data.latestScan
      const trends = data.trends || { hasHistory: false, items: [] }
      const heatLabel = (v) => (v === 'high' ? t('marketHeatHigh') : v === 'low' ? t('marketHeatLow') : t('marketHeatMedium'))
      const heatTone = (v) => (v === 'high' ? 'warn' : v === 'low' ? 'idle' : 'info')
      const trendTone = (v) => (v === '升温' ? 'ok' : v === '降温' ? 'warn' : v === '新出现' ? 'info' : 'idle')
      const busy = loading || scanning || analyzing || briefBusy || saveBusy
      const reportSelectionChanged = Boolean(report && Array.isArray(report.selectedIds) && (report.selectedIds.length !== selectedIds.length || report.selectedIds.some((id) => !selectedIds.includes(id))))
      const reportFromOldScan = Boolean(report && latestScan && report.scanId && report.scanId !== latestScan.id)

      async function loadMarket(keepSelection = false) {
        setLoading(true)
        setError('')
        const res = await apiCall('market.get', {}, sessionId)
        setLoading(false)
        if (!res.ok) { setError(res.message || res.code || t('errNetwork')); return }
        const next = res.data || {}
        setData(next)
        const latest = next.latestReport || null
        setReport(latest)
        if (!keepSelection) {
          setSelectedIds(next.defaultSelectedIds || [])
          setSelectedSignals(latest ? defaultSignalIndexes(latest) : [])
        }
      }

      useEffect(() => {
        loadMarket(false)
      }, [])

      async function scanNow() {
        setScanning(true); setError(''); setNotice('')
        const res = await apiCall('market.scan', { force: true }, sessionId)
        setScanning(false)
        if (!res.ok) {
          const msg = res.message || res.code || t('errNetwork')
          setError(msg)
          onNotify && onNotify(msg, 'error')
          return
        }
        setNotice(t('marketScanDone'))
        onNotify && onNotify(t('marketScanDone'), 'ok')
        await loadMarket(false)
      }

      function toggleSelectedId(id) {
        setSelectedIds((prev) => {
          if (prev.includes(id)) return prev.filter((x) => x !== id)
          if (prev.length >= 80) { setError(t('marketTooManyWorks')); return prev }
          return [...prev, id]
        })
      }

      function selectSource(source) {
        const ids = (source.items || []).map((item) => item.id)
        if (!ids.length) return
        setSelectedIds((prev) => {
          const next = [...new Set([...prev, ...ids])]
          if (next.length > 80) { setError(t('marketTooManyWorks')); return prev }
          return next
        })
      }

      async function analyzeNow() {
        if (!latestScan) { setError(t('marketEmptyHint')); return }
        if (!selectedIds.length) {
          setError(t('marketAnalyzeNeedSelection'))
          onNotify && onNotify(t('marketAnalyzeNeedSelection'), 'error')
          return
        }
        if (selectedIds.length > 80) { setError(t('marketTooManyWorks')); return }
        setAnalyzing(true); setError(''); setNotice('')
        const res = await apiCall('market.analyze', { scanId: latestScan.id, selectedIds }, sessionId)
        setAnalyzing(false)
        if (!res.ok) {
          const msg = res.message || res.code || t('errNetwork')
          setError(msg)
          onNotify && onNotify(msg, 'error')
          return
        }
        setReport(res.data.report)
        setSelectedSignals(defaultSignalIndexes(res.data.report))
        setNotice(t('marketAnalyzeDone'))
        onNotify && onNotify(t('marketAnalyzeDone'), 'ok')
        await loadMarket(true)
      }

      function toggleSignal(index) {
        setSelectedSignals((prev) => {
          if (prev.includes(index)) return prev.filter((i) => i !== index)
          if (prev.length >= 5) { setError(t('marketTooManySignals')); return prev }
          return [...prev, index].sort((a, b) => a - b)
        })
      }

      async function saveTopicsNow() {
        if (!report || selectedSignals.length === 0) { setError(t('marketNoSignalSelected')); return }
        setSaveBusy(true); setError(''); setNotice('')
        const res = await apiCall('market.saveTopics', { reportId: report.id, signalIndexes: selectedSignals }, sessionId)
        setSaveBusy(false)
        if (!res.ok) {
          setError(res.message || res.code || t('errNetwork'))
          return
        }
        setNotice(t('marketSaveTopicsDone'))
        onNotify && onNotify(t('marketSaveTopicsDone'), 'ok')
        await loadMarket(true)
      }

      async function createBriefNow() {
        if (!bookId) { setError(t('marketBriefNeedBook')); return }
        if (!report || selectedSignals.length === 0) { setError(t('marketNoSignalSelected')); return }
        setBriefBusy(true); setError(''); setNotice('')
        const res = await apiCall('market.createBrief', { bookId, reportId: report.id, signalIndexes: selectedSignals }, sessionId)
        setBriefBusy(false)
        if (!res.ok) {
          setError(res.message || res.code || t('errNetwork'))
          return
        }
        setNotice(t('marketCreateBriefDone'))
        onNotify && onNotify(t('marketCreateBriefDone'), 'ok')
        if (typeof onRefreshBook === 'function') await onRefreshBook()
      }

      async function deleteTopic(topic) {
        if (typeof globalThis.confirm === 'function' && !globalThis.confirm(t('marketDeleteConfirm'))) return
        setSaveBusy(true); setError(''); setNotice('')
        const res = await apiCall('market.deleteTopic', { id: topic.id }, sessionId)
        setSaveBusy(false)
        if (!res.ok) { setError(res.message || res.code || t('errNetwork')); return }
        await loadMarket(true)
      }

      function signalTypeLabel(type) {
        return (data.signalTypes || []).find((s) => s.id === type)?.label || type
      }

      return h('section', { className: 'novel-stack', 'data-testid': 'market-view' },
        h('div', { className: 'novel-head-bar' },
          h('div', { className: 'novel-stack-sm' },
            h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'radar', size: 16 }), t('marketTitle')),
            h('small', { className: 'novel-muted' }, t('marketHint')),
          ),
          h('div', { className: 'novel-actions' },
            h('button', { type: 'button', className: 'novel-btn-sm', disabled: busy, onClick: () => loadMarket(true) },
              h(StudioIcon, { name: 'refresh', size: 12 }), t('refresh')),
            h('button', { type: 'button', className: 'novel-primary novel-btn-sm', disabled: busy, onClick: scanNow },
              h(StudioIcon, { name: 'radar', size: 12 }), scanning ? t('marketScanning') : t('marketScanBtn')),
          ),
        ),
        !bookId && h('div', { className: 'novel-notice', role: 'status' }, t('marketNoBook')),
        error && h('div', { className: 'novel-notice novel-error', role: 'alert' }, error),
        notice && h('div', { className: 'novel-notice novel-ok', role: 'status' }, notice),
        !latestScan && !scanning && h('div', { className: 'novel-empty-card' },
          h('h2', null, t('marketEmptyTitle')),
          h('p', null, t('marketEmptyHint')),
          h('p', { className: 'novel-muted' }, t('marketEmptyScanSources')),
          h('button', { type: 'button', className: 'novel-primary novel-btn-sm', disabled: busy, onClick: scanNow },
            h(StudioIcon, { name: 'radar', size: 12 }), t('marketScanBtn')),
        ),

        latestScan && h('div', { className: 'novel-form', 'data-testid': 'market-controls' },
          h('div', { className: 'novel-card-head' },
            h('div', { className: 'novel-chips' },
              h(Badge, { tone: 'info' }, `${t('marketSourceTime')}: ${String(latestScan.createdAt || '').replace('T', ' ').slice(0, 19)}`),
              h(Badge, null, format('marketSelectedCount', { n: selectedIds.length })),
              latestScan.partial && h(Badge, { tone: 'warn' }, t('marketSourceFailed')),
            ),
            h('div', { className: 'novel-actions' },
              h('button', { type: 'button', className: 'novel-btn-sm', disabled: busy, onClick: () => setSelectedIds(data.defaultSelectedIds || []) }, t('marketSelectNew')),
              h('button', { type: 'button', className: 'novel-btn-sm', disabled: busy || !selectedIds.length, onClick: () => setSelectedIds([]) }, t('marketClearSelection')),
              h('button', { type: 'button', className: 'novel-primary novel-btn-sm', disabled: busy || !selectedIds.length, onClick: analyzeNow },
                h(StudioIcon, { name: 'sparkles', size: 12 }), analyzing ? t('marketAnalyzing') : t('marketAnalyzeBtn')),
            ),
          ),
          h('small', { className: 'novel-muted' }, t('marketSignalSelectHint')),
        ),

        latestScan && h('div', { className: 'novel-stack', 'data-testid': 'market-trends' },
          h('strong', { className: 'novel-section-label' }, t('marketTrendTitle')),
          h('small', { className: 'novel-muted' }, trends.hasHistory
            ? format('marketTrendHistory', { now: String(latestScan.createdAt || '').slice(0, 16).replace('T', ' '), prev: String(data.previousScanAt || '').slice(0, 16).replace('T', ' ') })
            : t('marketTrendNoHistory')),
          h('div', { className: 'novel-chips' }, (trends.items || []).map((trend, idx) => h('span', { key: idx, className: 'novel-chips' },
            h(Badge, { tone: trendTone(trend.trend) }, trend.trend),
            h('small', null, `${trend.kind}：${trend.name}（${trend.count} 本）`),
          ))),
        ),

        latestScan && h('div', { className: 'novel-stack', 'data-testid': 'market-sources' },
          h('strong', { className: 'novel-section-label' }, t('marketSourcesTitle')),
          (latestScan.sources || []).map((source) => h('article', { key: `${source.platform}:${source.listKey}`, className: 'novel-card' },
            h('div', { className: 'novel-card-head' },
              h('strong', null, `${source.platformLabel} · ${source.listLabel}`),
              h('div', { className: 'novel-actions' },
                source.status === 'ok'
                  ? h(Badge, { tone: 'ok' }, format('marketSourceOk', { n: source.itemsCount ?? (source.items || []).length }))
                  : h(Badge, { tone: 'error' }, t('marketSourceFailed')),
                source.status === 'ok' && (source.items || []).length > 0 && h('button', { type: 'button', className: 'novel-btn-sm', disabled: busy, onClick: () => selectSource(source) }, t('marketSelectList')),
              ),
            ),
            source.status !== 'ok' && h('small', { className: 'novel-muted' }, source.error || ''),
            (source.items || []).map((item) => h('div', { key: item.id, className: 'novel-chips', 'data-testid': 'market-item' },
              h('label', { className: 'novel-check' },
                h('input', { type: 'checkbox', checked: selectedIds.includes(item.id), onChange: () => toggleSelectedId(item.id) }),
              ),
              h('Badge', null, `#${item.rank}`),
              h('strong', null, item.title || item.id),
              item.author && h('small', { className: 'novel-muted' }, item.author),
              item.category && h(Badge, { tone: 'info' }, item.category),
              ...(item.tags || []).slice(0, 3).map((tag, i) => h('small', { key: i, className: 'novel-muted' }, `#${tag}`)),
              item.heatLabel && h('small', { className: 'novel-muted' }, item.heatLabel),
              item.sourceUrl && h('a', { href: item.sourceUrl, target: '_blank', rel: 'noreferrer noopener', className: 'novel-btn-sm' }, t('marketOpenSource')),
            )),
          )),
        ),

        latestScan && h('div', { className: 'novel-form', 'data-testid': 'market-report' },
          h('div', { className: 'novel-card-head' },
            h('strong', { className: 'novel-section-label' }, t('marketReportTitle')),
            report && h('div', { className: 'novel-chips' },
              report.model && h(Badge, { tone: 'info' }, `${report.model}`),
              h(Badge, null, format('marketSelectedSignals', { n: selectedSignals.length })),
              reportSelectionChanged && h(Badge, { tone: 'warn' }, t('marketReportSelectionChanged')),
              reportFromOldScan && h(Badge, { tone: 'warn' }, t('marketReportOldScan')),
            ),
          ),
          !report
            ? h('small', { className: 'novel-muted' }, t('marketReportEmpty'))
            : h('div', { className: 'novel-stack' },
                report.summary && h('p', { className: 'novel-excerpt' }, report.summary),
                (report.signals || []).map((signal, index) => h('article', { key: index, className: 'novel-subcard', 'data-testid': 'market-signal' },
                  h('div', { className: 'novel-card-head' },
                    h('div', { className: 'novel-chips' },
                      h('input', { type: 'checkbox', 'aria-label': signal.name, checked: selectedSignals.includes(index), onChange: () => toggleSignal(index) }),
                      h(Badge, { tone: 'info' }, signal.typeLabel || signalTypeLabel(signal.type)),
                      signal.unverified && h(Badge, { tone: 'warn' }, t('marketSignalUnverified')),
                    ),
                    h('div', { className: 'novel-chips' },
                      h(Badge, { tone: heatTone(signal.heat) }, `${t('marketSignalHeat')}: ${heatLabel(signal.heat)}`),
                      h(Badge, { tone: heatTone(signal.crowding) }, `${t('marketSignalCrowding')}: ${heatLabel(signal.crowding)}`),
                      signal.trend && h(Badge, { tone: trendTone(signal.trend) }, signal.trend),
                    ),
                  ),
                  h('strong', null, signal.name),
                  h('p', { className: 'novel-excerpt' }, signal.summary),
                  (signal.evidence || []).length > 0 && h('small', { className: 'novel-muted' }, `${t('marketSignalEvidence')}: ${signal.evidence.join(' · ')}`),
                )),
                report.productionFoundation && (report.productionFoundation.genre || report.productionFoundation.progression || report.productionFoundation.notes) && h('div', { className: 'novel-subcard' },
                  h('strong', { className: 'novel-section-label' }, t('marketProductionFoundation')),
                  report.productionFoundation.genre && h('small', { className: 'novel-muted' }, `题材：${report.productionFoundation.genre}`),
                  report.productionFoundation.progression && h('small', { className: 'novel-muted' }, `推进：${report.productionFoundation.progression}`),
                  report.productionFoundation.notes && h('small', { className: 'novel-muted' }, report.productionFoundation.notes),
                ),
                h('div', { className: 'novel-actions' },
                  h('button', { type: 'button', className: 'novel-btn-sm', disabled: busy || selectedSignals.length === 0, onClick: saveTopicsNow },
                    h(StudioIcon, { name: 'bookmark', size: 12 }), saveBusy ? t('marketSaving') : t('marketSaveTopics')),
                  h('button', { type: 'button', className: 'novel-primary novel-btn-sm', disabled: busy || selectedSignals.length === 0 || !bookId, title: !bookId ? t('marketCreateBriefNeedBook') : '', onClick: createBriefNow },
                    h(StudioIcon, { name: 'sparkles', size: 12 }), briefBusy ? t('marketAnalyzing') : t('marketCreateBrief')),
                ),
              ),
        ),

        h('div', { className: 'novel-stack', 'data-testid': 'market-saved' },
          h('strong', { className: 'novel-section-label' }, `${t('marketSavedTitle')}（${(data.savedTopics || []).length}）`),
          !(data.savedTopics || []).length
            ? h('small', { className: 'novel-muted' }, t('marketSavedEmpty'))
            : (data.savedTopics || []).map((topic) => h('article', { key: topic.id, className: 'novel-subcard' },
                h('div', { className: 'novel-card-head' },
                  h('div', { className: 'novel-chips' },
                    h(Badge, { tone: 'info' }, topic.typeLabel || signalTypeLabel(topic.type)),
                    h('strong', null, topic.name),
                    topic.trend && h(Badge, null, topic.trend),
                  ),
                  h('button', { type: 'button', className: 'novel-btn-sm novel-danger-btn', disabled: saveBusy, onClick: () => deleteTopic(topic) }, t('marketDeleteTopic')),
                ),
                h('small', { className: 'novel-muted' }, topic.summary),
                h('small', { className: 'novel-muted' }, `${t('marketSavedOn')}: ${String(topic.savedAt || '').slice(0, 16).replace('T', ' ')}${(topic.evidence || []).length ? ` · ${t('marketSignalEvidence')}: ${topic.evidence.join(' · ')}` : ''}`),
              )),
        ),
      )
    }

    // ─── View 1f: Illustration Studio (OpenAI Images / Gemini Nano Banana) ───

    function IllustrationsView({ bookId, records = [], chapters = [], sessionId, onNotify, onRefreshBook, t }) {
      const [profiles, setProfiles] = useState({ providers: [], defaultProviderId: '', styles: [], sizes: [], novelaiSizes: [], aspectRatios: [] })
      const [selectedProviderId, setSelectedProviderId] = useState('')
      const [providerForm, setProviderForm] = useState({ id: '', name: '', kind: 'openai', baseUrl: '', model: '', apiKeyEnv: '' })
      const [apiKeyInput, setApiKeyInput] = useState('')
      const [images, setImages] = useState([])
      const [imageUrls, setImageUrls] = useState({})
      const [imageLoading, setImageLoading] = useState({})
      const [kind, setKind] = useState('character')
      const [targetCharacterId, setTargetCharacterId] = useState('')
      const [targetChapterId, setTargetChapterId] = useState('')
      const [prompt, setPrompt] = useState('')
      const [style, setStyle] = useState('painted')
      const [framing, setFraming] = useState('portrait')
      const [size, setSize] = useState('1024x1536')
      const [aspectRatio, setAspectRatio] = useState('2:3')
      const [title, setTitle] = useState('')
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState('')
      const [notice, setNotice] = useState('')
      const [job, setJob] = useState(null)
      const [pollTick, setPollTick] = useState(0)
      const bookIdRef = useRef(bookId)
      bookIdRef.current = bookId
      const imageUrlsRef = useRef({})

      const activeChapters = (Array.isArray(chapters) ? chapters : []).filter((c) => c && !c.deletedAt)
      const characters = (Array.isArray(records) ? records : []).filter((r) => r && r.type === 'character')
      const provider = (profiles.providers || []).find((p) => p.id === selectedProviderId) || null
      const styles = (profiles.styles && profiles.styles.length ? profiles.styles : [
        { id: 'painted', label: t('illusStyle') + '：painted' },
        { id: 'watercolor', label: 'watercolor' },
        { id: 'chinese', label: 'chinese' },
        { id: 'anime', label: 'anime' },
        { id: 'realistic', label: 'realistic' },
        { id: 'ink', label: 'ink' },
        { id: 'none', label: 'none' },
      ])
      const sizeOptions = profiles.sizes && profiles.sizes.length ? profiles.sizes : ['1024x1024', '1024x1536', '1536x1024', 'auto']
      const novelaiSizes = profiles.novelaiSizes && profiles.novelaiSizes.length ? profiles.novelaiSizes : ['832x1216', '1216x832', '1024x1024', '896x1152', '1152x896', '1024x1536', '1536x1024']
      const ratioOptions = profiles.aspectRatios && profiles.aspectRatios.length ? profiles.aspectRatios : ['1:1', '2:3', '3:2', '3:4', '4:3', '9:16', '16:9']

      function fillProviderForm(p) {
        if (!p) return
        setProviderForm({ id: p.id || '', name: p.name || '', kind: p.kind || 'openai', baseUrl: p.baseUrl || '', model: p.model || '', apiKeyEnv: p.apiKeyEnv || '' })
      }

      function startNewProvider() {
        setSelectedProviderId('')
        setProviderForm({ id: '', name: t('illusProviderNewName'), kind: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-image-1', apiKeyEnv: 'NOVEL_IMAGE_CUSTOM_KEY' })
        setApiKeyInput('')
        setError('')
        setNotice('')
      }

      useEffect(() => {
        if (!provider) return
        if (provider.kind === 'gemini') setAspectRatio(kind === 'scene' ? '16:9' : kind === 'custom' ? '1:1' : '2:3')
        else if (provider.kind === 'novelai') setSize(kind === 'scene' ? '1216x832' : kind === 'custom' ? '1024x1024' : '832x1216')
        else setSize(kind === 'scene' ? '1536x1024' : kind === 'custom' ? '1024x1024' : '1024x1536')
      }, [provider?.kind, kind])

      async function loadProfiles(preferProviderId) {
        const res = await apiCall('image.profiles', {}, sessionId)
        if (!res.ok) { setError(res.message || res.code || t('errNetwork')); return }
        const data = res.data || { providers: [] }
        setProfiles(data)
        const wanted = preferProviderId || (data.providers || []).some(p => p.id === selectedProviderId) && selectedProviderId
          || (data.defaultProviderId && (data.providers || []).some(p => p.id === data.defaultProviderId) ? data.defaultProviderId : '')
          || (data.providers || []).find(p => p.keyConfigured)?.id || data.providers?.[0]?.id || ''
        const found = (data.providers || []).find((p) => p.id === wanted) || data.providers?.[0] || null
        setSelectedProviderId(found?.id || '')
        fillProviderForm(found)
      }

      async function loadImageData(list, requestedBook) {
        const pending = list.filter(img => img?.id && !imageUrlsRef.current[img.id])
        for (let offset = 0; offset < pending.length; offset += 3) {
          const batch = pending.slice(offset, offset + 3)
          await Promise.all(batch.map(async (img) => {
            if (bookIdRef.current !== requestedBook) return
            if (imageUrlsRef.current[img.id]) return
            setImageLoading((prev) => ({ ...prev, [img.id]: true }))
            const res = await apiCall('image.get', { bookId: requestedBook, imageId: img.id }, sessionId)
            if (bookIdRef.current !== requestedBook) return
            setImageLoading((prev) => ({ ...prev, [img.id]: false }))
            if (res.ok && res.data?.image?.dataUrl) {
              const dataUrl = res.data.image.dataUrl
              imageUrlsRef.current = { ...imageUrlsRef.current, [img.id]: dataUrl }
              setImageUrls(imageUrlsRef.current)
            }
          }))
        }
      }

      async function loadImages() {
        if (!bookId) return
        const requestedBook = bookId
        const res = await apiCall('image.list', { bookId: requestedBook }, sessionId)
        if (bookIdRef.current !== requestedBook) return
        if (!res.ok) { setError(res.message || res.code || t('errNetwork')); return }
        const list = res.data?.images || []
        setImages(list)
        const retained = Object.fromEntries(Object.entries(imageUrlsRef.current).filter(([id]) => list.some(img => img.id === id)))
        imageUrlsRef.current = retained
        setImageUrls(retained)
        await loadImageData(list, requestedBook)
      }

      useEffect(() => {
        if (!bookId) return
        setImages([])
        imageUrlsRef.current = {}
        setImageUrls({})
        setImageLoading({})
        setError('')
        setNotice('')
        setJob(null)
        setPrompt('')
        setTitle('')
        setTargetCharacterId('')
        setTargetChapterId('')
        loadProfiles()
        loadImages()
      }, [bookId])

      useEffect(() => {
        if (!job || job.status !== 'running') return
        let cancelled = false
        const targetBook = bookId
        let attempts = 0
        const timer = setTimeout(async () => {
          const res = await apiCall('image.job', { bookId: targetBook, jobId: job.id }, sessionId)
          if (cancelled || bookIdRef.current !== targetBook) return
          if (!res.ok) {
            setBusy(false)
            setError(res.message || res.code || t('errNetwork'))
            return
          }
          const next = res.data.job
          setJob(next)
          if (next.status === 'interrupted') {
            setBusy(false)
            setError(next.error?.message || t('illusGenerateFailed'))
          } else if (next.status === 'done') {
            setBusy(false)
            setNotice(t('illusGenerateOk'))
            onNotify && onNotify(t('illusGenerateOk'), 'ok')
            await loadImages()
          } else if (next.status === 'failed') {
            setBusy(false)
            const msg = next.error?.message || t('illusGenerateFailed')
            setError(msg)
            onNotify && onNotify(msg, 'error')
          } else if (next.status === 'running') {
            if (++attempts > 80) {
              setBusy(false)
              setError(t('illusJobTimeout'))
            } else {
              setPollTick((n) => n + 1)
            }
          }
        }, 1500)
        return () => {
          cancelled = true
          clearTimeout(timer)
        }
      }, [job?.id, job?.status, pollTick, bookId])

      async function saveProvider() {
        setBusy(true); setError(''); setNotice('')
        const res = await apiCall('image.profileSave', {
          ...(providerForm.id ? { id: providerForm.id } : {}),
          name: providerForm.name.trim(),
          kind: providerForm.kind,
          baseUrl: providerForm.baseUrl.trim(),
          model: providerForm.model.trim(),
          apiKeyEnv: providerForm.apiKeyEnv.trim(),
        }, sessionId)
        setBusy(false)
        if (!res.ok) { setError(res.message || res.code || t('errNetwork')); return }
        setNotice(t('illusProviderSaved'))
        onNotify && onNotify(t('illusProviderSaved'), 'ok')
        await loadProfiles(res.data?.provider?.id || providerForm.id)
      }

      async function saveKey() {
        if (!apiKeyInput.trim()) return
        setBusy(true); setError(''); setNotice('')
        const res = await apiCall('image.keySave', { providerId: providerForm.id, apiKey: apiKeyInput.trim() }, sessionId)
        setBusy(false)
        setApiKeyInput('')
        if (!res.ok) { setError(res.message || res.code || t('errNetwork')); return }
        setNotice(t('illusKeySaved'))
        onNotify && onNotify(t('illusKeySaved'), 'ok')
        await loadProfiles(providerForm.id)
      }

      async function clearKey() {
        setBusy(true); setError(''); setNotice('')
        const res = await apiCall('image.keyClear', { providerId: providerForm.id }, sessionId)
        setBusy(false)
        if (!res.ok) { setError(res.message || res.code || t('errNetwork')); return }
        setNotice(t('illusKeyCleared'))
        onNotify && onNotify(t('illusKeyCleared'), 'ok')
        await loadProfiles(providerForm.id)
      }

      async function setDefaultProvider() {
        setBusy(true); setError(''); setNotice('')
        const res = await apiCall('image.defaultSet', { providerId: providerForm.id }, sessionId)
        setBusy(false)
        if (!res.ok) { setError(res.message || res.code || t('errNetwork')); return }
        setNotice(t('illusProviderSavedDefault'))
        onNotify && onNotify(t('illusProviderSavedDefault'), 'ok')
        await loadProfiles(providerForm.id)
      }

      async function resetProvider() {
        if (typeof globalThis.confirm === 'function' && !globalThis.confirm(t('illusProviderReset') + '?')) return
        setBusy(true); setError(''); setNotice('')
        const res = await apiCall('image.profileDelete', { id: providerForm.id }, sessionId)
        setBusy(false)
        if (!res.ok) { setError(res.message || res.code || t('errNetwork')); return }
        await loadProfiles()
      }

      async function generate() {
        if (!bookId) { setError(t('illusNeedBook')); return }
        if (!provider) { setError(t('illusProvider')); return }
        const hasTarget = (kind === 'character' && targetCharacterId) || (kind === 'scene' && targetChapterId)
        if (!prompt.trim() && !hasTarget) {
          setError(t('illusNeedPrompt'))
          onNotify && onNotify(t('illusNeedPrompt'), 'error')
          return
        }
        setBusy(true); setError(''); setNotice(''); setJob(null)
        const args = {
          bookId,
          kind,
          providerId: provider.id,
          prompt: prompt.trim(),
          style,
          ...(title.trim() ? { title: title.trim() } : {}),
          ...(kind === 'character' && targetCharacterId ? { targetId: targetCharacterId, framing } : {}),
          ...(kind === 'scene' && targetChapterId ? { chapterId: targetChapterId } : {}),
          ...(provider.kind === 'gemini' ? { aspectRatio } : { size }),
        }
        const res = await apiCall('image.generate', args, sessionId)
        if (!res.ok) {
          setBusy(false)
          setError(res.message || res.code || t('errNetwork'))
          onNotify && onNotify(res.message || res.code || t('errNetwork'), 'error')
          return
        }
        setJob(res.data.job)
        setNotice(t('illusJobRunning'))
      }

      async function deleteImage(img) {
        if (!img) return
        if (typeof globalThis.confirm === 'function' && !globalThis.confirm(t('illusDeleteConfirm'))) return
        setBusy(true); setError(''); setNotice('')
        const res = await apiCall('image.delete', { bookId, imageId: img.id }, sessionId)
        setBusy(false)
        if (!res.ok) { setError(res.message || res.code || t('errNetwork')); return }
        setImages((prev) => prev.filter((i) => i.id !== img.id))
        const next = { ...imageUrlsRef.current }
        delete next[img.id]
        imageUrlsRef.current = next
        setImageUrls(next)
        setNotice(t('illusGallery') + ' ✓')
      }

      function targetLabel(img) {
        if (img.kind === 'character' && img.targetId) {
          const rec = (records || []).find((r) => r.id === img.targetId)
          return rec?.title || img.targetId
        }
        if (img.kind === 'scene' && img.chapterId) {
          const ch = activeChapters.find((c) => c.id === img.chapterId)
          return ch?.title || img.chapterId
        }
        return ''
      }

      function kindLabel(k) {
        return k === 'character' ? t('illusCharacter') : k === 'scene' ? t('illusScene') : k === 'cover' ? t('illusCover') : t('illusCustom')
      }

      return h('section', { className: 'novel-stack', 'data-testid': 'illustrations-view' },
        h('div', { className: 'novel-head-bar' },
          h('div', { className: 'novel-stack-sm' },
            h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'image', size: 16 }), t('illusTitle')),
            h('small', { className: 'novel-muted' }, t('illusHint')),
          ),
          h('div', { className: 'novel-actions' },
            h('button', { type: 'button', className: 'novel-btn-sm', disabled: busy, onClick: async () => { await loadProfiles(); await loadImages() } },
              h(StudioIcon, { name: 'refresh', size: 12 }), t('refresh')),
          ),
        ),
        error && h('div', { className: 'novel-notice novel-error', role: 'alert' }, error),
        notice && h('div', { className: 'novel-notice novel-ok', role: 'status' }, notice),

        h('div', { className: 'novel-form', 'data-testid': 'illus-provider-panel' },
          h('div', { className: 'novel-card-head' },
            h('strong', { className: 'novel-section-label' }, t('illusProvider')),
            h('div', { className: 'novel-chips' },
              provider && h(Badge, { tone: provider.keyConfigured ? 'ok' : 'warn' }, provider.keyConfigured ? t('illusKeyConfigured') : t('illusKeyMissing')),
              provider?.builtin && h(Badge, { tone: 'info' }, provider.overridden ? t('libGenreCustomBadge') : t('libGenreBuiltinBadge')),
              h('button', { type: 'button', className: 'novel-btn-sm', disabled: busy, onClick: startNewProvider }, h(StudioIcon, { name: 'plus', size: 12 }), t('illusProviderNew')),
            ),
          ),
          h('div', { className: 'novel-grid' },
            h('label', { className: 'novel-field' }, t('illusProvider'),
              h('select', { value: selectedProviderId, onChange: e => { setSelectedProviderId(e.target.value); setApiKeyInput(''); fillProviderForm((profiles.providers || []).find(p => p.id === e.target.value)) } },
                !selectedProviderId && h('option', { value: '' }, t('illusProviderNew')),
                (profiles.providers || []).map(p => h('option', { key: p.id, value: p.id }, `${p.name || p.id}${p.id === profiles.defaultProviderId ? ' ★' : ''}`)),
              ),
            ),
            h('label', { className: 'novel-field' }, t('illusProviderName'),
              h('input', { value: providerForm.name, onChange: e => setProviderForm(f => ({ ...f, name: e.target.value })) }),
            ),
            h('label', { className: 'novel-field' }, t('illusProviderKind'),
              h('select', { value: providerForm.kind, onChange: e => setProviderForm(f => ({ ...f, kind: e.target.value })) },
                h('option', { value: 'openai' }, 'OpenAI Images / OpenAI 兼容中转'),
                h('option', { value: 'gemini' }, 'Gemini 大香蕉 / Nano Banana'),
                h('option', { value: 'novelai' }, 'NovelAI / NAI Diffusion'),
              ),
            ),
            h('label', { className: 'novel-field' }, t('illusProviderModel'),
              h('input', { value: providerForm.model, onChange: e => setProviderForm(f => ({ ...f, model: e.target.value })) }),
            ),
          ),
          h('label', { className: 'novel-field' }, t('illusProviderBaseUrl'),
            h('input', { value: providerForm.baseUrl, onChange: e => setProviderForm(f => ({ ...f, baseUrl: e.target.value })) }),
          ),
          h('div', { className: 'novel-grid' },
            h('label', { className: 'novel-field' }, t('illusProviderKeyEnv'),
              h('input', { value: providerForm.apiKeyEnv, onChange: e => setProviderForm(f => ({ ...f, apiKeyEnv: e.target.value })) }),
            ),
            h('label', { className: 'novel-field' }, t('illusKey'),
              h('input', { type: 'password', autoComplete: 'off', value: apiKeyInput, placeholder: t('illusKeyPlaceholder'), onChange: e => setApiKeyInput(e.target.value) }),
            ),
          ),
          h('div', { className: 'novel-actions' },
            h('button', { type: 'button', className: 'novel-primary novel-btn-sm', disabled: busy || !providerForm.name.trim(), onClick: saveProvider },
              h(StudioIcon, { name: 'save', size: 12 }), t('illusProviderSave')),
            h('button', { type: 'button', className: 'novel-btn-sm', disabled: busy || !providerForm.id, onClick: setDefaultProvider }, t('illusProviderDefault')),
            h('button', { type: 'button', className: 'novel-btn-sm', disabled: busy || !apiKeyInput.trim() || !providerForm.id, onClick: saveKey }, t('illusKeySave')),
            h('button', { type: 'button', className: 'novel-btn-sm', disabled: busy || !providerForm.id, onClick: clearKey }, t('illusKeyClear')),
            providerForm.id && h('button', { type: 'button', className: 'novel-btn-sm', disabled: busy, onClick: resetProvider }, t('illusProviderReset')),
          ),
        ),

        h('div', { className: 'novel-form', 'data-testid': 'illus-generate-panel' },
          h('strong', { className: 'novel-section-label' }, t('illusGenerateTitle')),
          h('div', { className: 'novel-grid' },
            h('label', { className: 'novel-field' }, t('illusKind'),
              h('select', { value: kind, onChange: e => setKind(e.target.value) },
                h('option', { value: 'character' }, t('illusKindCharacter')),
                h('option', { value: 'scene' }, t('illusKindScene')),
                h('option', { value: 'cover' }, t('illusKindCover')),
                h('option', { value: 'custom' }, t('illusKindCustom')),
              ),
            ),
            kind === 'character' && h('label', { className: 'novel-field' }, t('illusTargetCharacter'),
              h('select', { value: targetCharacterId, onChange: e => setTargetCharacterId(e.target.value) },
                h('option', { value: '' }, t('illusTargetNone')),
                characters.map(c => h('option', { key: c.id, value: c.id }, `${c.title || c.id}${c.fields?.role ? ` · ${c.fields.role}` : ''}`)),
              ),
            ),
            kind === 'scene' && h('label', { className: 'novel-field' }, t('illusTargetChapter'),
              h('select', { value: targetChapterId, onChange: e => setTargetChapterId(e.target.value) },
                h('option', { value: '' }, t('illusTargetNone')),
                activeChapters.map(c => h('option', { key: c.id, value: c.id }, `${c.title || c.id}${c.words ? ` · ${c.words}字` : ''}`)),
              ),
            ),
            h('label', { className: 'novel-field' }, t('illusStyle'),
              h('select', { value: style, onChange: e => setStyle(e.target.value) },
                styles.map(s => h('option', { key: s.id, value: s.id }, s.label || s.id)),
              ),
            ),
            kind === 'character' && h('label', { className: 'novel-field' }, t('illusFraming'),
              h('select', { value: framing, onChange: e => setFraming(e.target.value) },
                h('option', { value: 'portrait' }, t('illusFramingPortrait')),
                h('option', { value: 'bust' }, t('illusFramingBust')),
                h('option', { value: 'full' }, t('illusFramingFull')),
              ),
            ),
            provider?.kind === 'gemini'
              ? h('label', { className: 'novel-field' }, t('illusAspectRatio'),
                  h('select', { value: aspectRatio, onChange: e => setAspectRatio(e.target.value) },
                    ratioOptions.map(r => h('option', { key: r, value: r }, r)),
                  ),
                )
              : provider?.kind === 'novelai'
                ? h('label', { className: 'novel-field' }, t('illusSize'),
                    h('select', { value: size, onChange: e => setSize(e.target.value) },
                      novelaiSizes.map(s => h('option', { key: s, value: s }, s)),
                    ),
                  )
                : h('label', { className: 'novel-field' }, t('illusSize'),
                    h('select', { value: size, onChange: e => setSize(e.target.value) },
                      sizeOptions.map(s => h('option', { key: s, value: s }, s)),
                    ),
                  ),
            h('label', { className: 'novel-field' }, t('illusTitleLabel'),
              h('input', { value: title, onChange: e => setTitle(e.target.value) }),
            ),
          ),
          h('label', { className: 'novel-field' }, t('illusPrompt'),
            h('textarea', { rows: 3, value: prompt, placeholder: t('illusPromptPlaceholder'), onChange: e => setPrompt(e.target.value) }),
          ),
          provider?.kind === 'novelai' && h('small', { className: 'novel-muted' }, t('illusNovelaiHint')),
          h('div', { className: 'novel-actions', style: { justifyContent: 'flex-end' } },
            h('button', { type: 'button', className: 'novel-primary novel-btn-sm', disabled: busy || !provider || !bookId, onClick: generate },
              h(StudioIcon, { name: 'sparkles', size: 12 }), busy ? t('illusGenerating') : t('illusGenerateBtn')),
          ),
          job?.status === 'running' && h('small', { className: 'novel-muted' }, t('illusJobRunning')),
        ),

        h('div', { className: 'novel-stack', 'data-testid': 'illus-gallery' },
          h('strong', { className: 'novel-section-label' }, `${t('illusGallery')}（${images.length}）`),
          !images.length
            ? h('div', { className: 'novel-empty-card' }, h('p', null, t('illusGalleryEmpty')))
            : h('div', { className: 'novel-card-grid' }, images.map(img => h('article', { key: img.id, className: 'novel-card', 'data-testid': 'illus-card' },
                h('div', { className: 'novel-card-head' },
                  h('strong', null, img.title || img.id),
                  h('div', { className: 'novel-chips' },
                    h(Badge, { tone: 'info' }, kindLabel(img.kind)),
                    targetLabel(img) && h(Badge, null, targetLabel(img)),
                    img.style && h(Badge, null, img.style),
                  ),
                ),
                imageUrls[img.id]
                  ? h('img', { src: imageUrls[img.id], alt: img.title || img.id, style: { width: '100%', height: 'auto', borderRadius: '8px', display: 'block', border: '1px solid var(--dsw-alias-border-l2)' } })
                  : h('div', { className: 'novel-empty-card', style: { minHeight: '120px', display: 'flex', alignItems: 'center', justifyContent: 'center' } },
                      h('small', { className: 'novel-muted' }, imageLoading[img.id] ? t('illusLoadingImage') : '—'),
                    ),
                h('small', { className: 'novel-muted' }, `${img.providerId} · ${img.model}${img.width && img.height ? ` · ${img.width}×${img.height}` : ''}${img.aspectRatio ? ` · ${img.aspectRatio}` : ''}${img.size ? ` · ${img.size}` : ''}`),
                h('small', { className: 'novel-muted', style: { whiteSpace: 'pre-wrap', maxHeight: '80px', overflow: 'auto' } }, img.prompt || ''),
                h('div', { className: 'novel-actions' },
                  imageUrls[img.id] && h('a', { className: 'novel-btn-sm', href: imageUrls[img.id], download: `${(img.title || img.id).replace(/[\\/:*?"<>|]/g, '_')}.${img.ext || 'png'}` }, h(StudioIcon, { name: 'download', size: 11 }), t('illusDownload')),
                  h('button', { type: 'button', className: 'novel-btn-sm novel-danger-btn', disabled: busy, onClick: () => deleteImage(img) }, h(StudioIcon, { name: 'trash', size: 11 }), t('illusDelete')),
                ),
              ))),
        ),
      )
    }

    // ─── View 1b: Logic & Relationship Graph (cross-record causal / conflict / dependency links) ───

    function LogicView({
      bookId,
      revision = 0,
      sessionId,
      onRefreshBook,
      onDeleteRecord,
      onNotify,
      t,
    }) {
      const [graph, setGraph] = useState({ nodes: [], edges: [], stats: { nodes: 0, edges: 0, relationCount: 0, chapterCount: 0, recordCount: 0, missingEndpoints: 0 } })
      const [loading, setLoading] = useState(false)
      const [error, setError] = useState('')
      const [query, setQuery] = useState('')
      const [groupFilter, setGroupFilter] = useState('all')
      const [showForm, setShowForm] = useState(false)
      const [fromId, setFromId] = useState('')
      const [toId, setToId] = useState('')
      const [relLabel, setRelLabel] = useState('')
      const [relCategory, setRelCategory] = useState('causal')
      const [relText, setRelText] = useState('')
      const [saving, setSaving] = useState(false)

      async function loadGraph() {
        if (!bookId) return
        setLoading(true)
        setError('')
        const res = await apiCall('logic.graph', { bookId }, sessionId)
        setLoading(false)
        if (!res.ok) { setError(res.message || t('errNetwork')); return }
        setGraph({
          nodes: res.data?.nodes || [],
          edges: res.data?.edges || [],
          stats: res.data?.stats || { nodes: 0, edges: 0, relationCount: 0, chapterCount: 0, recordCount: 0, missingEndpoints: 0 },
        })
      }

      useEffect(() => {
        if (bookId) loadGraph()
      }, [bookId, revision])

      const nodes = Array.isArray(graph.nodes) ? graph.nodes : []
      const edges = Array.isArray(graph.edges) ? graph.edges : []
      const nodeById = new Map(nodes.map(n => [n.id, n]))
      const typeName = (type) => {
        if (!type) return ''
        const key = `type_${type}`
        const tr = t(key)
        return tr === key ? type : tr
      }
      const categoryLabel = (cat) => {
        const keys = { causal: 'logicCategoryCausal', conflict: 'logicCategoryConflict', dependency: 'logicCategoryDependency', foreshadow: 'logicCategoryForeshadow', alignment: 'logicCategoryAlignment', other: 'logicCategoryOther' }
        const key = keys[cat]
        return key ? t(key) : (cat || t('logicCategoryOther'))
      }
      const edgeKindLabel = (edge) => {
        if (edge.kind === 'relation') return categoryLabel(edge.category)
        const keys = {
          reference: 'logicEdgeReference', source: 'logicEdgeSource', thread_target: 'logicEdgeTarget',
          thread_reveal: 'logicEdgeReveal', depends_on: 'logicEdgeDependsOn', beat_setup: 'logicEdgeSetup',
          beat_goal: 'logicEdgeGoal', beat_actual: 'logicEdgeActual',
        }
        return t(keys[edge.kind] || 'logicEdgeReference')
      }
      const groupLabel = (grp) => {
        const keys = { character: 'logicGroupCharacter', world: 'logicGroupWorld', story: 'logicGroupStory', timeline: 'logicGroupTimeline', thread: 'logicGroupThread', note: 'logicGroupNote' }
        return t(keys[grp] || 'logicGroupNote')
      }
      const q = query.trim().toLowerCase()
      const filteredNodes = nodes.filter(n => {
        if (groupFilter !== 'all' && n.group !== groupFilter) return false
        if (!q) return true
        return `${n.title || ''} ${n.id || ''} ${n.type || ''} ${n.subtitle || ''}`.toLowerCase().includes(q)
      })
      const filteredEdges = edges.filter(edge => {
        if (groupFilter !== 'all') {
          const fromNode = nodeById.get(edge.from)
          const toNode = nodeById.get(edge.to)
          if (fromNode?.group !== groupFilter && toNode?.group !== groupFilter) return false
        }
        if (!q) return true
        return `${edge.label || ''} ${edge.text || ''} ${edge.category || ''} ${edge.fromTitle || ''} ${edge.toTitle || ''} ${edge.from || ''} ${edge.to || ''}`.toLowerCase().includes(q)
      }).sort((a, b) => {
        if ((a.kind === 'relation') !== (b.kind === 'relation')) return a.kind === 'relation' ? -1 : 1
        return String(a.fromTitle || '').localeCompare(String(b.fromTitle || '')) || String(a.toTitle || '').localeCompare(String(b.toTitle || ''))
      })

      async function handleAddRelation(e) {
        if (e && e.preventDefault) e.preventDefault()
        if (saving) return
        if (!fromId || !toId) { setError(t('logicAddNeedNodes')); return }
        if (fromId === toId) { setError(t('logicFromToSame')); return }
        if (!relLabel.trim()) { setError(t('logicNeedLabel')); return }
        setSaving(true)
        setError('')
        const fromNode = nodeById.get(fromId)
        const toNode = nodeById.get(toId)
        const res = await apiCall('record.save', {
          bookId,
          type: 'relation',
          title: `${fromNode?.title || fromId} → ${toNode?.title || toId}`,
          text: relText.trim(),
          fields: {
            endpoint1: fromId,
            endpoint2: toId,
            label: relLabel.trim(),
            category: relCategory,
            affinity: relCategory === 'conflict' ? 'rival' : (relCategory === 'alignment' ? 'ally' : 'neutral'),
          },
          refs: [fromId, toId],
        }, sessionId)
        setSaving(false)
        if (!res.ok) { setError(res.message || res.code || t('errNetwork')); return }
        onNotify && onNotify(t('logicSavedOk'), 'ok')
        setRelLabel('')
        setRelText('')
        setShowForm(false)
        await loadGraph()
        if (typeof onRefreshBook === 'function') await onRefreshBook()
      }

      function handleDeleteEdge(edge) {
        if (!edge || edge.kind !== 'relation' || !edge.recordId) return
        if (typeof onDeleteRecord === 'function') {
          onDeleteRecord(edge.recordId)
          return
        }
        if (typeof globalThis.confirm === 'function' && !globalThis.confirm(t('logicDeleteConfirm'))) return
        setSaving(true)
        setError('')
        apiCall('record.delete', { bookId, id: edge.recordId }, sessionId).then(async (res) => {
          setSaving(false)
          if (!res.ok) { setError(res.message || res.code || t('errNetwork')); return }
          onNotify && onNotify(t('logicDeletedOk'), 'ok')
          await loadGraph()
          if (typeof onRefreshBook === 'function') await onRefreshBook()
        })
      }

      const stats = graph.stats || {}
      const groupFilters = ['all', 'character', 'world', 'story', 'timeline', 'thread', 'note']

      return h('section', { className: 'novel-stack', 'data-testid': 'logic-view' },
        h('div', { className: 'novel-head-bar' },
          h('div', { className: 'novel-stack-sm' },
            h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'gitBranch', size: 16 }), t('logicTitle')),
            h('small', { className: 'novel-muted' }, t('logicHint')),
          ),
          h('div', { className: 'novel-actions' },
            h('button', { type: 'button', className: 'novel-btn-sm', onClick: loadGraph, disabled: loading },
              h(StudioIcon, { name: 'refresh', size: 12 }), t('logicRefresh')),
            h('button', { type: 'button', className: 'novel-primary novel-btn-sm', onClick: () => setShowForm(v => !v) },
              h(StudioIcon, { name: 'plus', size: 12 }), t('logicAddBtn')),
          ),
        ),
        error && h('div', { className: 'novel-notice novel-error', role: 'alert' }, error),
        h('div', { className: 'novel-chips' },
          h(Badge, { tone: 'info' }, `${t('logicNodes')}: ${stats.nodes ?? nodes.length}`),
          h(Badge, null, `${t('logicEdges')}: ${stats.edges ?? edges.length}`),
          h(Badge, { tone: 'ok' }, `${t('logicRelations')}: ${stats.relationCount ?? 0}`),
          (stats.missingEndpoints || 0) > 0 && h(Badge, { tone: 'error' }, `${t('logicMissingEndpoints')}: ${stats.missingEndpoints}`),
        ),
        showForm && h('form', { className: 'novel-form', onSubmit: handleAddRelation, 'data-testid': 'logic-relation-form' },
          h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'link', size: 14 }), t('logicAddBtn')),
          nodes.length < 2 && h('small', { className: 'novel-muted' }, t('logicAddNeedNodes')),
          h('div', { className: 'novel-grid' },
            h('label', { className: 'novel-field' }, t('logicFromLabel'),
              h('select', { value: fromId, onChange: e => setFromId(e.target.value) },
                h('option', { value: '' }, t('noneOption')),
                nodes.map(n => h('option', { key: n.id, value: n.id }, `${groupLabel(n.group)} · ${typeName(n.type)} · ${n.title}`)),
              ),
            ),
            h('label', { className: 'novel-field' }, t('logicToLabel'),
              h('select', { value: toId, onChange: e => setToId(e.target.value) },
                h('option', { value: '' }, t('noneOption')),
                nodes.map(n => h('option', { key: n.id, value: n.id }, `${groupLabel(n.group)} · ${typeName(n.type)} · ${n.title}`)),
              ),
            ),
            h('label', { className: 'novel-field' }, t('logicRelationLabel'),
              h('input', { value: relLabel, onChange: e => setRelLabel(e.target.value), placeholder: t('logicRelationLabelPlaceholder') }),
            ),
            h('label', { className: 'novel-field' }, t('logicCategoryLabel'),
              h('select', { value: relCategory, onChange: e => setRelCategory(e.target.value) },
                ['causal', 'conflict', 'dependency', 'foreshadow', 'alignment', 'other'].map(c => h('option', { key: c, value: c }, categoryLabel(c))),
              ),
            ),
          ),
          h('label', { className: 'novel-field' }, t('logicNoteLabel'),
            h('textarea', { rows: 2, value: relText, onChange: e => setRelText(e.target.value) }),
          ),
          h('div', { className: 'novel-actions', style: { justifyContent: 'flex-end' } },
            h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => setShowForm(false) }, t('cancel')),
            h('button', { type: 'submit', className: 'novel-primary novel-btn-sm', disabled: saving || nodes.length < 2 },
              h(StudioIcon, { name: 'save', size: 12 }), saving ? t('loading') : t('logicSaveBtn')),
          ),
        ),
        h('div', { className: 'novel-head-bar' },
          h('div', { className: 'novel-group-bar' },
            groupFilters.map(g => h('button', {
              key: g, type: 'button', className: `novel-pill${groupFilter === g ? ' active' : ''}`,
              onClick: () => setGroupFilter(g),
            }, g === 'all' ? t('logicGroupAll') : groupLabel(g))),
          ),
          h('input', {
            style: { width: '220px', padding: '5px 9px', fontSize: '12.5px' },
            value: query,
            onChange: e => setQuery(e.target.value),
            placeholder: t('logicFilterPlaceholder'),
          }),
        ),
        loading && !nodes.length
          ? h('div', { className: 'novel-empty-card' }, h('p', null, t('loading')))
          : !edges.length
            ? h('div', { className: 'novel-empty-card', 'data-testid': 'logic-empty' },
                h(StudioIcon, { name: 'gitBranch', size: 26, className: 'novel-empty-icon' }),
                h('p', null, t('logicEmpty')),
              )
            : h('div', { className: 'novel-graph-layout' },
                h('div', { className: 'novel-stack-sm' },
                  h('strong', { className: 'novel-section-label' }, `${t('logicEdges')} (${filteredEdges.length})`),
                  !filteredEdges.length
                    ? h('div', { className: 'novel-empty-card' }, h('p', null, t('logicNoMatch')))
                    : filteredEdges.map(edge => h('article', { key: edge.id, className: 'novel-card' },
                        h('div', { className: 'novel-card-head' },
                          h('div', { className: 'novel-chips' },
                            h(Badge, { tone: edge.kind === 'relation' ? 'info' : 'idle' }, edgeKindLabel(edge)),
                            edge.kind === 'relation' && edge.label && h(Badge, { tone: 'ok' }, edge.label),
                            edge.missing && h(Badge, { tone: 'error' }, t('logicMissingBadge')),
                          ),
                          edge.kind === 'relation' && h('button', {
                            type: 'button', className: 'novel-btn-sm novel-danger-btn', disabled: saving,
                            onClick: () => handleDeleteEdge(edge),
                          }, h(StudioIcon, { name: 'trash', size: 11 })),
                        ),
                        h('div', { className: 'novel-inline', style: { gap: '8px', flexWrap: 'wrap' } },
                          h('strong', null, edge.fromTitle || edge.from),
                          h('span', { className: 'novel-muted' }, '→'),
                          h('strong', null, edge.toTitle || edge.to),
                        ),
                        h('small', { className: 'novel-muted' },
                          `${nodeById.get(edge.from)?.kind === 'chapter' ? t('type_chapter') : typeName(edge.fromType)} → ${nodeById.get(edge.to)?.kind === 'chapter' ? t('type_chapter') : typeName(edge.toType)}${edge.kind === 'relation' ? ` · ${categoryLabel(edge.category)}` : ''}`,
                        ),
                        edge.text && h('p', { className: 'novel-excerpt', style: { margin: 0, whiteSpace: 'pre-wrap' } }, edge.text),
                      )),
                ),
                h('div', { className: 'novel-stack-sm' },
                  h('strong', { className: 'novel-section-label' }, `${t('logicNodes')} (${filteredNodes.length})`),
                  h('div', { className: 'novel-stack-sm', style: { maxHeight: '560px', overflowY: 'auto' } },
                    filteredNodes.map(node => h('article', { key: node.id, className: 'novel-subcard' },
                      h('div', { className: 'novel-card-head' },
                        h('strong', { style: { fontSize: '12.5px' } }, node.title),
                        h('div', { className: 'novel-chips' },
                          h(Badge, { tone: node.kind === 'chapter' ? 'warn' : 'info' }, node.kind === 'chapter' ? t('type_chapter') : typeName(node.type)),
                          h(Badge, null, `${t('logicNodeDegree')} ${node.degree ?? 0}`),
                        ),
                      ),
                      h('small', { className: 'novel-muted' }, [groupLabel(node.group), node.subtitle, node.id].filter(Boolean).join(' · ')),
                    )),
                  ),
                ),
              ),
      )
    }

    // ─── View 1c: Story Canvas (draggable cards, links, sticky notes, frames, multi-page) ───

    function CanvasView({
      bookId,
      bookRecords = [],
      sessionId,
      onNotify,
      onRefreshBook,
      t,
    }) {
      const [pages, setPages] = useState([])
      const [page, setPage] = useState(() => ({
        id: 'page_main', title: '主线规划', nodes: [], links: [], frames: [],
        viewport: { x: 0, y: 0, zoom: 1 }, revision: 0,
      }))
      const [viewport, setViewport] = useState({ x: 0, y: 0, zoom: 1 })
      const [loading, setLoading] = useState(false)
      const [saving, setSaving] = useState(false)
      const [dirty, setDirty] = useState(false)
      const [error, setError] = useState('')
      const [notice, setNotice] = useState('')
      const [tool, setTool] = useState('select')
      const [selectedIds, setSelectedIds] = useState([])
      const [selectedLinkId, setSelectedLinkId] = useState('')
      const [linkFromId, setLinkFromId] = useState('')
      const [tagDraft, setTagDraft] = useState('')
      const [selectedFrameId, setSelectedFrameId] = useState('')
      const [lassoRect, setLassoRect] = useState(null)
      // Appended: focus-related filter, link-kind filter, context menu
      const [focusOnly, setFocusOnly] = useState(false)
      const [linkKindFilter, setLinkKindFilter] = useState('all')
      const [menu, setMenu] = useState(null)
      const dragRef = useRef(null)
      const shellRef = useRef(null)
      const autoSaveBlockedRef = useRef(false)
      const editVersionRef = useRef(0)

      const CANVAS_KINDS = ['idea', 'plot', 'character', 'world', 'foreshadow', 'note', 'decision', 'question', 'chapter', 'timeline']
      const CANVAS_LINK_KINDS = ['causal', 'conflict', 'dependency', 'foreshadow', 'reference', 'sequence', 'other']
      const CANVAS_COLORS = ['blue', 'green', 'purple', 'amber', 'rose', 'slate', 'teal', 'pink']
      const KIND_KEYS = {
        idea: 'canvasKindIdea', plot: 'canvasKindPlot', character: 'canvasKindCharacter', world: 'canvasKindWorld',
        foreshadow: 'canvasKindForeshadow', note: 'canvasKindNote', decision: 'canvasKindDecision', question: 'canvasKindQuestion',
        chapter: 'canvasKindChapter', timeline: 'canvasKindTimeline',
      }
      const KIND_COLORS = { idea: 'amber', plot: 'blue', character: 'purple', world: 'green', foreshadow: 'rose', note: 'slate', decision: 'teal', question: 'pink', chapter: 'blue', timeline: 'teal' }
      const KIND_TITLES = { idea: 'canvasNewCardDefaultTitle', note: 'canvasNewNoteDefaultTitle' }
      const COLOR_KEYS = { blue: 'canvasColorBlue', green: 'canvasColorGreen', purple: 'canvasColorPurple', amber: 'canvasColorAmber', rose: 'canvasColorRose', slate: 'canvasColorSlate', teal: 'canvasColorTeal', pink: 'canvasColorPink' }
      const COLOR_HEX = { blue: '#3b82f6', green: '#16a34a', purple: '#8b5cf6', amber: '#f59e0b', rose: '#e11d48', slate: '#64748b', teal: '#0d9488', pink: '#ec4899' }
      const LINK_KIND_KEYS = { causal: 'canvasLinkKindCausal', conflict: 'canvasLinkKindConflict', dependency: 'canvasLinkKindDependency', foreshadow: 'canvasLinkKindForeshadow', reference: 'canvasLinkKindReference', sequence: 'canvasLinkKindSequence', other: 'canvasLinkKindOther' }

      const format = (key, vars) => Object.entries(vars).reduce((acc, [k, v]) => acc.replace(`{${k}}`, String(v)), t(key))
      const kindLabel = (kind) => t(KIND_KEYS[kind] || 'canvasKindIdea')
      const linkKindLabel = (kind) => t(LINK_KIND_KEYS[kind] || 'canvasLinkKindOther')
      const colorLabel = (color) => t(COLOR_KEYS[color] || 'canvasColorBlue')
      const recordTypeLabel = (type) => {
        const key = `type_${type}`
        const tr = t(key)
        return tr === key ? type : tr
      }
      const escapeXml = (value) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

      function normalizePageClient(raw) {
        const base = raw && typeof raw === 'object' ? raw : {}
        const numberOr = (value, fallback) => (Number.isFinite(Number(value)) ? Number(value) : fallback)
        return {
          id: typeof base.id === 'string' && base.id ? base.id : 'page_main',
          title: typeof base.title === 'string' && base.title ? base.title : '主线规划',
          nodes: Array.isArray(base.nodes) ? base.nodes.filter(Boolean).map(n => ({
            id: String(n.id || ''),
            kind: n.kind || 'idea',
            title: typeof n.title === 'string' ? n.title : '',
            text: typeof n.text === 'string' ? n.text : '',
            x: numberOr(n.x, 80),
            y: numberOr(n.y, 80),
            width: numberOr(n.width, 248),
            height: numberOr(n.height, 156),
            color: n.color || KIND_COLORS[n.kind] || 'blue',
            tags: Array.isArray(n.tags) ? n.tags : [],
            ...(n.recordId ? { recordId: n.recordId } : {}),
          })) : [],
          links: Array.isArray(base.links) ? base.links.filter(l => l && l.id && l.from && l.to).map(l => ({
            id: String(l.id), from: String(l.from), to: String(l.to),
            kind: l.kind || 'causal', label: typeof l.label === 'string' ? l.label : '',
            ...(l.color ? { color: l.color } : {}),
          })) : [],
          frames: Array.isArray(base.frames) ? base.frames.filter(f => f && f.id).map(f => ({
            id: String(f.id),
            title: typeof f.title === 'string' && f.title ? f.title : '区域',
            x: numberOr(f.x, 40),
            y: numberOr(f.y, 40),
            width: numberOr(f.width, 520),
            height: numberOr(f.height, 360),
            color: f.color || 'slate',
            collapsed: f.collapsed === true,
            memberIds: Array.isArray(f.memberIds) ? f.memberIds.filter(Boolean) : [],
          })) : [],
          viewport: base.viewport && typeof base.viewport === 'object'
            ? { x: numberOr(base.viewport.x, 0), y: numberOr(base.viewport.y, 0), zoom: Math.max(0.35, Math.min(2, numberOr(base.viewport.zoom, 1))) }
            : { x: 0, y: 0, zoom: 1 },
          revision: Number.isInteger(base.revision) ? base.revision : 0,
        }
      }

      function applyServerData(data) {
        const pg = normalizePageClient(data?.page)
        setPage(pg)
        setPages(Array.isArray(data?.pages) ? data.pages : [])
        setViewport(pg.viewport || { x: 0, y: 0, zoom: 1 })
        setDirty(false)
        setSelectedIds([])
        setSelectedLinkId('')
        setLinkFromId('')
        setTagDraft('')
        setSelectedFrameId('')
        setLassoRect(null)
      }

      async function loadCanvas(preferredPageId) {
        if (!bookId) return
        setLoading(true)
        setError('')
        const res = await apiCall('canvas.get', { bookId, ...(preferredPageId ? { pageId: preferredPageId } : {}) }, sessionId)
        setLoading(false)
        if (!res.ok) { setError(res.message || t('errNetwork')); return }
        applyServerData(res.data)
      }

      useEffect(() => {
        if (bookId) loadCanvas()
      }, [bookId])

      async function savePage() {
        if (!bookId || saving) return false
        setSaving(true)
        setError('')
        const version = editVersionRef.current
        const res = await apiCall('canvas.save', {
          bookId,
          pageId: page.id,
          page: { ...page, viewport },
        }, sessionId)
        setSaving(false)
        if (!res.ok) {
          autoSaveBlockedRef.current = true
          setError(res.message || res.code || t('canvasInvalidSave'))
          return false
        }
        if (editVersionRef.current !== version) {
          autoSaveBlockedRef.current = false
          setDirty(true)
          return false
        }
        autoSaveBlockedRef.current = false
        const saved = normalizePageClient(res.data?.page)
        setPage(saved)
        setViewport(saved.viewport || viewport)
        setPages(Array.isArray(res.data?.pages) ? res.data.pages : pages)
        setDirty(false)
        return true
      }

      useEffect(() => {
        if (!dirty || loading || saving || !bookId || autoSaveBlockedRef.current) return
        const timer = setTimeout(() => { void savePage() }, 1500)
        return () => clearTimeout(timer)
      }, [dirty, page, viewport, loading, saving, bookId])

      function markDirty() {
        autoSaveBlockedRef.current = false
        editVersionRef.current += 1
        setDirty(true)
        setNotice('')
      }

      function updatePage(mutator) {
        setPage(prev => mutator(prev))
        markDirty()
      }

      const nodeById = new Map(page.nodes.map(n => [n.id, n]))
      const frameById = new Map((page.frames || []).map(f => [f.id, f]))
      const selectedNodes = page.nodes.filter(n => selectedIds.includes(n.id))
      const selectedNode = selectedIds.length === 1 ? (selectedNodes[0] || null) : null
      const selectedLink = page.links.find(l => l.id === selectedLinkId) || null
      const selectedFrame = frameById.get(selectedFrameId) || null

      useEffect(() => {
        const node = selectedIds.length === 1 ? nodeById.get(selectedIds[0]) : null
        setTagDraft((node?.tags || []).join(', '))
      }, [selectedIds.join('|')])

      function focusCanvas() {
        if (shellRef.current && typeof shellRef.current.focus === 'function') {
          try { shellRef.current.focus({ preventScroll: true }) } catch { /* ignore */ }
        }
      }

      function roundedOrthogonalPath(points, radius = 10) {
        if (!Array.isArray(points) || points.length < 2) return ''
        let d = `M ${points[0][0]} ${points[0][1]}`
        for (let i = 1; i < points.length - 1; i += 1) {
          const a = points[i - 1]
          const b = points[i]
          const c = points[i + 1]
          const abx = b[0] - a[0]
          const aby = b[1] - a[1]
          const bcx = c[0] - b[0]
          const bcy = c[1] - b[1]
          const lab = Math.hypot(abx, aby) || 1
          const lbc = Math.hypot(bcx, bcy) || 1
          const r = Math.min(radius, lab / 2, lbc / 2)
          const beforeX = b[0] - (abx / lab) * r
          const beforeY = b[1] - (aby / lab) * r
          const afterX = b[0] + (bcx / lbc) * r
          const afterY = b[1] + (bcy / lbc) * r
          d += ` L ${beforeX} ${beforeY} Q ${b[0]} ${b[1]} ${afterX} ${afterY}`
        }
        const last = points[points.length - 1]
        return d + ` L ${last[0]} ${last[1]}`
      }

      function edgeGeometry(fromBox, toBox) {
        const fromCx = fromBox.x + fromBox.width / 2
        const toCx = toBox.x + toBox.width / 2
        const fromCy = fromBox.y + fromBox.height / 2
        const toCy = toBox.y + toBox.height / 2
        if (Math.abs(toCx - fromCx) >= Math.abs(toCy - fromCy) * 0.65) {
          const leftwards = toCx < fromCx
          const sx = leftwards ? fromBox.x : fromBox.x + fromBox.width
          const ex = leftwards ? toBox.x + toBox.width : toBox.x
          const sy = fromCy
          const ey = toCy
          const midX = Math.round((sx + ex) / 2)
          return {
            path: roundedOrthogonalPath([[sx, sy], [midX, sy], [midX, ey], [ex, ey]]),
            mx: midX,
            my: Math.round((sy + ey) / 2),
            sx, sy, ex, ey,
          }
        }
        const upwards = toCy < fromCy
        const sy = upwards ? fromBox.y : fromBox.y + fromBox.height
        const ey = upwards ? toBox.y + toBox.height : toBox.y
        const sx = fromCx
        const ex = toCx
        const midY = Math.round((sy + ey) / 2)
        return {
          path: roundedOrthogonalPath([[sx, sy], [sx, midY], [ex, midY], [ex, ey]]),
          mx: Math.round((sx + ex) / 2),
          my: midY,
          sx, sy, ex, ey,
        }
      }

      function buildProjection() {
        const owner = new Map()
        for (const frame of page.frames || []) {
          if (!frame.collapsed) continue
          for (const memberId of frame.memberIds || []) owner.set(memberId, frame.id)
        }
        let allowedIds = null
        if (focusOnly && selectedIds.length > 0) {
          allowedIds = new Set(selectedIds)
          for (const link of page.links) {
            if (selectedIds.includes(link.from)) allowedIds.add(link.to)
            if (selectedIds.includes(link.to)) allowedIds.add(link.from)
          }
        }
        let visibleNodes = page.nodes.filter(n => !owner.has(n.id))
        if (allowedIds) visibleNodes = visibleNodes.filter(n => allowedIds.has(n.id))
        const edges = []
        const grouped = new Map()
        for (const link of page.links) {
          if (linkKindFilter !== 'all' && link.kind !== linkKindFilter) continue
          if (allowedIds && !allowedIds.has(link.from) && !allowedIds.has(link.to)) continue
          const from = owner.get(link.from) || link.from
          const to = owner.get(link.to) || link.to
          if (from === to) continue
          const projected = owner.has(link.from) || owner.has(link.to)
          if (projected) {
            const key = `${from}->${to}`
            const existing = grouped.get(key)
            if (existing) {
              existing.originalIds.push(link.id)
              existing.count += 1
            } else {
              const row = {
                ...link,
                from, to,
                originalIds: [link.id],
                count: 1,
              }
              grouped.set(key, row)
              edges.push(row)
            }
          } else {
            edges.push({ ...link, originalIds: [link.id], count: 1 })
          }
        }
        const boxOf = (id) => {
          const node = nodeById.get(id)
          if (node) return { x: node.x, y: node.y, width: node.width || 248, height: node.height || 156 }
          const frame = frameById.get(id)
          if (frame) return { x: frame.x, y: frame.y, width: frame.width || 520, height: frame.collapsed ? 64 : (frame.height || 360) }
          return null
        }
        return { owner, visibleNodes, edges, boxOf }
      }

      function addNode(kind) {
        const el = shellRef.current
        const width = el?.clientWidth || 800
        const height = el?.clientHeight || 600
        const centerX = (width / 2 - viewport.x) / viewport.zoom
        const centerY = (height / 2 - viewport.y) / viewport.zoom
        const index = page.nodes.length
        const node = {
          id: `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
          kind,
          title: t(KIND_TITLES[kind] || 'canvasNewCardDefaultTitle'),
          text: '',
          x: Math.round(centerX - 124 + (index % 3) * 28),
          y: Math.round(centerY - 78 + (index % 3) * 22),
          width: kind === 'note' ? 220 : 248,
          height: kind === 'note' ? 140 : 156,
          color: KIND_COLORS[kind] || 'blue',
          tags: [],
        }
        updatePage(prev => ({ ...prev, nodes: [...prev.nodes, node] }))
        setSelectedIds([node.id])
        setSelectedFrameId('')
        setSelectedLinkId('')
        setLinkFromId('')
        setTool('select')
        focusCanvas()
      }

      function updateSelectedNode(patch) {
        if (!selectedNode) return
        updatePage(prev => ({ ...prev, nodes: prev.nodes.map(n => n.id === selectedNode.id ? { ...n, ...patch } : n) }))
      }

      function deleteSelectedNodes() {
        if (!selectedIds.length) return
        if (typeof globalThis.confirm === 'function' && !globalThis.confirm(t('canvasDeleteNodeConfirm'))) return
        const remove = new Set(selectedIds)
        updatePage(prev => ({
          ...prev,
          nodes: prev.nodes.filter(n => !remove.has(n.id)),
          links: prev.links.filter(l => !remove.has(l.from) && !remove.has(l.to)),
          frames: (prev.frames || []).map(f => ({ ...f, memberIds: (f.memberIds || []).filter(id => !remove.has(id)) })),
        }))
        setSelectedIds([])
        setSelectedLinkId('')
        setLinkFromId('')
      }

      function groupSelection() {
        groupSelectionWith(selectedIds)
      }

      function updateSelectedFrame(patch) {
        if (!selectedFrameId) return
        updatePage(prev => ({ ...prev, frames: (prev.frames || []).map(f => f.id === selectedFrameId ? { ...f, ...patch } : f) }))
      }

      function setFrameCollapsed(frame, collapsed) {
        updatePage(prev => ({ ...prev, frames: (prev.frames || []).map(f => f.id === frame.id ? { ...f, collapsed } : f) }))
        if (collapsed) setSelectedIds(prev => prev.filter(id => !(frame.memberIds || []).includes(id)))
      }

      function dissolveSelectedFrame() {
        if (!selectedFrameId) return
        updatePage(prev => ({ ...prev, frames: (prev.frames || []).filter(f => f.id !== selectedFrameId) }))
        setSelectedFrameId('')
      }

      function updateSelectedLink(patch) {
        if (!selectedLinkId) return
        updatePage(prev => ({ ...prev, links: prev.links.map(l => l.id === selectedLinkId ? { ...l, ...patch } : l) }))
      }

      function deleteSelectedLink() {
        if (!selectedLinkId) return
        updatePage(prev => ({ ...prev, links: prev.links.filter(l => l.id !== selectedLinkId) }))
        setSelectedLinkId('')
      }

      function handleCardPointerDown(e, node) {
        if (e && e.button !== undefined && e.button !== 0) return
        if (e && typeof e.stopPropagation === 'function') e.stopPropagation()
        focusCanvas()
        if (tool === 'link') {
          if (!linkFromId) {
            setLinkFromId(node.id)
            setSelectedIds([])
            setSelectedLinkId('')
            setNotice(t('canvasLinkSelectTarget'))
            return
          }
          if (linkFromId === node.id) {
            setLinkFromId('')
            setNotice('')
            return
          }
          if (page.links.some(l => l.from === linkFromId && l.to === node.id)) {
            setLinkFromId('')
            setNotice('')
            return
          }
          const link = {
            id: `l_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
            from: linkFromId, to: node.id, kind: 'causal', label: '', color: '',
          }
          updatePage(prev => ({ ...prev, links: [...prev.links, link] }))
          setSelectedLinkId(link.id)
          setSelectedIds([])
          setSelectedFrameId('')
          setLinkFromId('')
          setTool('select')
          setNotice(t('canvasLinkCreated'))
          return
        }
        if (e && e.shiftKey) {
          const next = selectedIds.includes(node.id) ? selectedIds.filter(id => id !== node.id) : [...selectedIds, node.id]
          setSelectedIds(next)
          setSelectedFrameId('')
          setSelectedLinkId('')
          setLinkFromId('')
          dragRef.current = null
          return
        }
        const dragIds = selectedIds.includes(node.id) ? selectedIds : [node.id]
        setSelectedIds(dragIds)
        setSelectedFrameId('')
        setSelectedLinkId('')
        setLinkFromId('')
        const origins = {}
        for (const id of dragIds) {
          const item = nodeById.get(id)
          if (item) origins[id] = { x: item.x, y: item.y }
        }
        dragRef.current = { kind: 'nodes', ids: dragIds, startX: e.clientX, startY: e.clientY, origins }
        if (e.currentTarget && typeof e.currentTarget.setPointerCapture === 'function') {
          try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* ignore */ }
        }
      }

      function handleCardPointerMove(e, node) {
        const drag = dragRef.current
        if (!drag || drag.kind !== 'nodes' || !drag.ids.includes(node.id)) return
        const dx = (e.clientX - drag.startX) / (viewport.zoom || 1)
        const dy = (e.clientY - drag.startY) / (viewport.zoom || 1)
        if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return
        autoSaveBlockedRef.current = false
        editVersionRef.current += 1
        setPage(prev => ({
          ...prev,
          nodes: prev.nodes.map(n => drag.origins[n.id] ? { ...n, x: Math.round(drag.origins[n.id].x + dx), y: Math.round(drag.origins[n.id].y + dy) } : n),
        }))
        setDirty(true)
      }

      function handleCardPointerUp(e, node) {
        const drag = dragRef.current
        if (drag && drag.kind === 'nodes' && drag.ids.includes(node.id)) dragRef.current = null
        if (e.currentTarget && typeof e.currentTarget.releasePointerCapture === 'function') {
          try { e.currentTarget.releasePointerCapture(e.pointerId) } catch { /* ignore */ }
        }
      }

      function handleFramePointerDown(e, frame) {
        if (e && e.button !== undefined && e.button !== 0) return
        if (e && typeof e.stopPropagation === 'function') e.stopPropagation()
        focusCanvas()
        setSelectedFrameId(frame.id)
        setSelectedIds([])
        setSelectedLinkId('')
        setLinkFromId('')
        const members = page.nodes.filter(n => (frame.memberIds || []).includes(n.id))
        const origins = {}
        for (const member of members) origins[member.id] = { x: member.x, y: member.y }
        dragRef.current = {
          kind: 'frame', frameId: frame.id, startX: e.clientX, startY: e.clientY,
          origFrame: { x: frame.x, y: frame.y }, origins,
        }
        if (e.currentTarget && typeof e.currentTarget.setPointerCapture === 'function') {
          try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* ignore */ }
        }
      }

      function handleFramePointerMove(e, frame) {
        const drag = dragRef.current
        if (!drag || drag.kind !== 'frame' || drag.frameId !== frame.id) return
        const dx = (e.clientX - drag.startX) / (viewport.zoom || 1)
        const dy = (e.clientY - drag.startY) / (viewport.zoom || 1)
        if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return
        autoSaveBlockedRef.current = false
        editVersionRef.current += 1
        setPage(prev => ({
          ...prev,
          frames: (prev.frames || []).map(f => f.id === frame.id ? { ...f, x: Math.round(drag.origFrame.x + dx), y: Math.round(drag.origFrame.y + dy) } : f),
          nodes: prev.nodes.map(n => drag.origins[n.id] ? { ...n, x: Math.round(drag.origins[n.id].x + dx), y: Math.round(drag.origins[n.id].y + dy) } : n),
        }))
        setDirty(true)
      }

      function handleFramePointerUp(e, frame) {
        const drag = dragRef.current
        if (drag && drag.kind === 'frame' && drag.frameId === frame.id) dragRef.current = null
        if (e.currentTarget && typeof e.currentTarget.releasePointerCapture === 'function') {
          try { e.currentTarget.releasePointerCapture(e.pointerId) } catch { /* ignore */ }
        }
      }

      function handleBgPointerDown(e) {
        if (e && e.button !== undefined && e.button !== 0 && e.button !== 1) return
        const target = e?.target
        if (target && typeof target.closest === 'function' && target.closest('.novel-canvas-card, .novel-canvas-edge-hit, .novel-canvas-edge-label, .novel-canvas-frame-head, .novel-canvas-frame.is-collapsed')) return
        focusCanvas()
        setMenu(null)
        const rect = shellRef.current?.getBoundingClientRect?.() || { left: 0, top: 0 }
        if (e && e.shiftKey) {
          const startX = e.clientX - rect.left
          const startY = e.clientY - rect.top
          dragRef.current = { kind: 'lasso', startX, startY, currentX: startX, currentY: startY, rectLeft: rect.left, rectTop: rect.top }
          setLassoRect({ left: startX, top: startY, width: 0, height: 0 })
          setSelectedIds([])
          setSelectedFrameId('')
          setSelectedLinkId('')
          setLinkFromId('')
          setNotice('')
          if (e.currentTarget && typeof e.currentTarget.setPointerCapture === 'function') {
            try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* ignore */ }
          }
          return
        }
        setSelectedIds([])
        setSelectedFrameId('')
        setSelectedLinkId('')
        setLinkFromId('')
        setNotice('')
        dragRef.current = { kind: 'pan', startX: e.clientX, startY: e.clientY, origX: viewport.x, origY: viewport.y }
        if (e.currentTarget && typeof e.currentTarget.setPointerCapture === 'function') {
          try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* ignore */ }
        }
      }

      function handleBgPointerMove(e) {
        const drag = dragRef.current
        if (!drag) return
        if (drag.kind === 'pan') {
          const dx = e.clientX - drag.startX
          const dy = e.clientY - drag.startY
          setViewport(prev => ({ ...prev, x: drag.origX + dx, y: drag.origY + dy }))
          return
        }
        if (drag.kind === 'lasso') {
          const cx = e.clientX - drag.rectLeft
          const cy = e.clientY - drag.rectTop
          drag.currentX = cx
          drag.currentY = cy
          setLassoRect({
            left: Math.min(drag.startX, cx),
            top: Math.min(drag.startY, cy),
            width: Math.abs(cx - drag.startX),
            height: Math.abs(cy - drag.startY),
          })
        }
      }

      function handleBgPointerUp(e) {
        const drag = dragRef.current
        if (drag && drag.kind === 'lasso') {
          const x1 = drag.startX
          const y1 = drag.startY
          const x2 = drag.currentX ?? x1
          const y2 = drag.currentY ?? y1
          const left = (Math.min(x1, x2) - viewport.x) / viewport.zoom
          const right = (Math.max(x1, x2) - viewport.x) / viewport.zoom
          const top = (Math.min(y1, y2) - viewport.y) / viewport.zoom
          const bottom = (Math.max(y1, y2) - viewport.y) / viewport.zoom
          const ids = page.nodes.filter(n => {
            const w = n.width || 248
            const h = n.height || 156
            return n.x < right && n.x + w > left && n.y < bottom && n.y + h > top
          }).map(n => n.id)
          setSelectedIds(ids)
          setSelectedFrameId('')
          setSelectedLinkId('')
          setLinkFromId('')
          setLassoRect(null)
          dragRef.current = null
          return
        }
        if (drag && drag.kind === 'pan') dragRef.current = null
        if (e.currentTarget && typeof e.currentTarget.releasePointerCapture === 'function') {
          try { e.currentTarget.releasePointerCapture(e.pointerId) } catch { /* ignore */ }
        }
      }

      function handleWheel(e) {
        if (!e || typeof e.preventDefault !== 'function') return
        e.preventDefault()
        const rect = shellRef.current?.getBoundingClientRect?.() || { left: 0, top: 0 }
        const factor = e.deltaY < 0 ? 1.1 : 0.9
        setViewport(prev => {
          const nextZoom = Math.max(0.35, Math.min(2, prev.zoom * factor))
          const mx = e.clientX - rect.left
          const my = e.clientY - rect.top
          const wx = (mx - prev.x) / prev.zoom
          const wy = (my - prev.y) / prev.zoom
          return { zoom: nextZoom, x: Math.round(mx - wx * nextZoom), y: Math.round(my - wy * nextZoom) }
        })
      }

      function zoomBy(factor) {
        const el = shellRef.current
        const width = el?.clientWidth || 800
        const height = el?.clientHeight || 600
        setViewport(prev => {
          const nextZoom = Math.max(0.35, Math.min(2, prev.zoom * factor))
          const cx = width / 2
          const cy = height / 2
          const wx = (cx - prev.x) / prev.zoom
          const wy = (cy - prev.y) / prev.zoom
          return { zoom: nextZoom, x: Math.round(cx - wx * nextZoom), y: Math.round(cy - wy * nextZoom) }
        })
      }

      function fitView() {
        if (!page.nodes.length && !(page.frames || []).length) { setViewport({ x: 0, y: 0, zoom: 1 }); return }
        const el = shellRef.current
        const width = el?.clientWidth || 800
        const height = el?.clientHeight || 600
        const boxes = [
          ...page.nodes.map(n => ({ x: n.x, y: n.y, width: n.width || 248, height: n.height || 156 })),
          ...(page.frames || []).map(f => ({ x: f.x, y: f.y, width: f.width || 520, height: f.collapsed ? 64 : (f.height || 360) })),
        ]
        const minX = Math.min(...boxes.map(b => b.x))
        const minY = Math.min(...boxes.map(b => b.y))
        const maxX = Math.max(...boxes.map(b => b.x + b.width))
        const maxY = Math.max(...boxes.map(b => b.y + b.height))
        const zoom = Math.max(0.35, Math.min(1.2, Math.min((width - 80) / Math.max(1, maxX - minX + 80), (height - 80) / Math.max(1, maxY - minY + 80))))
        setViewport({ zoom, x: Math.round(40 - minX * zoom), y: Math.round(40 - minY * zoom) })
      }

      async function handleSave() {
        autoSaveBlockedRef.current = false
        const ok = await savePage()
        if (ok) {
          setNotice(t('canvasSaved'))
          onNotify && onNotify(t('canvasSaved'), 'ok')
        }
      }

      async function handleSwitchPage(nextId) {
        if (!nextId || nextId === page.id) return
        if (dirty) { const ok = await savePage(); if (!ok) return }
        await loadCanvas(nextId)
      }

      async function handleNewPage() {
        if (dirty) { const ok = await savePage(); if (!ok) return }
        setError('')
        const res = await apiCall('canvas.pageCreate', { bookId, title: `${t('canvasNewPage')} ${pages.length + 1}` }, sessionId)
        if (!res.ok) { setError(res.message || t('errNetwork')); return }
        applyServerData(res.data)
        setNotice(t('canvasNewPage'))
      }

      async function handleDeletePage() {
        if (pages.length <= 1) { setError(t('canvasDeletePage')); return }
        if (typeof globalThis.confirm === 'function' && !globalThis.confirm(t('canvasDeleteConfirm'))) return
        if (dirty) { const ok = await savePage(); if (!ok) return }
        setError('')
        const res = await apiCall('canvas.pageDelete', { bookId, pageId: page.id }, sessionId)
        if (!res.ok) { setError(res.message || t('errNetwork')); return }
        applyServerData(res.data)
      }

      async function handleAutoLayout() {
        if (dirty) { const ok = await savePage(); if (!ok) return }
        setSaving(true)
        const res = await apiCall('canvas.autoLayout', { bookId, pageId: page.id }, sessionId)
        setSaving(false)
        if (!res.ok) { setError(res.message || t('errNetwork')); return }
        applyServerData(res.data)
        setNotice(t('canvasAutoLayout'))
      }

      async function handleImportFromBook() {
        if (dirty) { const ok = await savePage(); if (!ok) return }
        setSaving(true)
        const res = await apiCall('canvas.importFromBook', { bookId }, sessionId)
        setSaving(false)
        if (!res.ok) { setError(res.message || t('errNetwork')); return }
        applyServerData(res.data)
        const imported = res.data?.imported || { nodes: (res.data?.page?.nodes || []).length, links: (res.data?.page?.links || []).length }
        const message = imported.nodes > 0 ? format('canvasImportDone', imported) : t('canvasImportEmpty')
        setNotice(message)
        onNotify && onNotify(message, 'ok')
        if (typeof onRefreshBook === 'function') await onRefreshBook()
      }

      function handlePageTitleChange(value) {
        updatePage(prev => ({ ...prev, title: value }))
      }

      function safeFilename(value) {
        return String(value || 'canvas').replace(/[\\/:*?"<>|]/g, '_').trim() || 'canvas'
      }

      function handleExportJson() {
        const payload = { ...page, viewport }
        downloadTextFile(`${safeFilename(page.title)}.canvas.json`, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8')
        setNotice(t('canvasExported'))
      }

      function handleExportSvg() {
        const projection = buildProjection()
        const frames = page.frames || []
        const visibleNodes = projection.visibleNodes
        const boxes = [
          ...frames.map(f => ({ x: f.x, y: f.y, width: f.width || 520, height: f.collapsed ? 64 : (f.height || 360) })),
          ...visibleNodes.map(n => ({ x: n.x, y: n.y, width: n.width || 248, height: n.height || 156 })),
        ]
        let minX = 0
        let minY = 0
        let maxX = 800
        let maxY = 600
        if (boxes.length) {
          minX = Math.min(...boxes.map(b => b.x)) - 60
          minY = Math.min(...boxes.map(b => b.y)) - 60
          maxX = Math.max(...boxes.map(b => b.x + b.width)) + 60
          maxY = Math.max(...boxes.map(b => b.y + b.height)) + 60
        }
        const parts = []
        parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${Math.max(1, maxX - minX)} ${Math.max(1, maxY - minY)}" width="${Math.max(1, maxX - minX)}" height="${Math.max(1, maxY - minY)}">`)
        parts.push('<rect x="' + minX + '" y="' + minY + '" width="' + Math.max(1, maxX - minX) + '" height="' + Math.max(1, maxY - minY) + '" fill="#f8fafc"/>')
        for (const frame of frames) {
          const h = frame.collapsed ? 64 : (frame.height || 360)
          const accent = COLOR_HEX[frame.color] || COLOR_HEX.slate
          parts.push(`<rect x="${frame.x}" y="${frame.y}" width="${frame.width || 520}" height="${h}" rx="14" fill="${accent}" fill-opacity="0.08" stroke="${accent}" stroke-width="1.5" stroke-dasharray="${frame.collapsed ? '0' : '6 4'}"/>`)
          parts.push(`<text x="${frame.x + 12}" y="${frame.y + 24}" font-size="12" font-weight="600" fill="#0f172a">${escapeXml(frame.title || 'Frame')}</text>`)
          if (!frame.collapsed) {
            parts.push(`<rect x="${frame.x + 1}" y="${frame.y + 1}" width="${(frame.width || 520) - 2}" height="42" rx="12" fill="${accent}" fill-opacity="0.16"/>`)
          }
        }
        for (const edge of projection.edges) {
          const fromBox = projection.boxOf(edge.from)
          const toBox = projection.boxOf(edge.to)
          if (!fromBox || !toBox) continue
          const geom = edgeGeometry(fromBox, toBox)
          parts.push(`<path d="${geom.path}" fill="none" stroke="#64748b" stroke-width="1.8" marker-end="url(#canvas-arrow)"/>`)
          const label = (edge.label || linkKindLabel(edge.kind)) + (edge.count > 1 ? ` +${edge.count - 1}` : '')
          const lw = Math.max(42, Math.min(180, Array.from(label).length * 11 + 16))
          parts.push(`<rect x="${geom.mx - lw / 2}" y="${geom.my - 11}" width="${lw}" height="22" rx="11" fill="#ffffff" stroke="#cbd5e1"/>`)
          parts.push(`<text x="${geom.mx}" y="${geom.my + 4}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#0f172a">${escapeXml(label)}</text>`)
        }
        for (const node of visibleNodes) {
          const w = node.width || 248
          const h = node.height || 156
          const accent = COLOR_HEX[node.color] || COLOR_HEX.blue
          parts.push(`<rect x="${node.x}" y="${node.y}" width="${w}" height="${h}" rx="10" fill="#ffffff" stroke="${accent}" stroke-width="1.8"/>`)
          parts.push(`<rect x="${node.x}" y="${node.y}" width="5" height="${h}" rx="2" fill="${accent}"/>`)
          const title = Array.from(String(node.title || '')).slice(0, 28).join('')
          parts.push(`<text x="${node.x + 14}" y="${node.y + 24}" font-size="13" font-weight="700" fill="#0f172a">${escapeXml(title)}</text>`)
          parts.push(`<text x="${node.x + w - 12}" y="${node.y + 22}" text-anchor="end" font-size="10" fill="${accent}">${escapeXml(kindLabel(node.kind))}</text>`)
          const maxChars = Math.max(8, Math.floor((w - 28) / 12))
          const lines = []
          const chars = Array.from(String(node.text || '').replace(/\s+/g, ' ').trim())
          for (let i = 0; i < chars.length && lines.length < 5; i += maxChars) lines.push(chars.slice(i, i + maxChars).join(''))
          if (chars.length > maxChars * 5 && lines.length) lines[lines.length - 1] = lines[lines.length - 1].slice(0, -1) + '…'
          lines.forEach((line, idx) => parts.push(`<text x="${node.x + 14}" y="${node.y + 46 + idx * 18}" font-size="11" fill="#475569">${escapeXml(line)}</text>`))
        }
        parts.push('<defs><marker id="canvas-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#64748b"/></marker></defs>')
        parts.push('</svg>')
        downloadTextFile(`${safeFilename(page.title)}.canvas.svg`, parts.join('\n'), 'image/svg+xml;charset=utf-8')
        setNotice(t('canvasExported'))
      }

      function handleShellKeyDown(e) {
        if (!e) return
        const key = e.key
        if ((e.ctrlKey || e.metaKey) && String(key).toLowerCase() === 's') {
          if (typeof e.preventDefault === 'function') e.preventDefault()
          void handleSave()
          return
        }
        if (key === 'Escape') {
          setSelectedIds([])
          setSelectedFrameId('')
          setSelectedLinkId('')
          setLinkFromId('')
          setTool('select')
          setLassoRect(null)
          dragRef.current = null
          return
        }
        if (key === 'Delete' || key === 'Backspace') {
          const tag = e.target && e.target.tagName ? String(e.target.tagName).toLowerCase() : ''
          if (tag === 'input' || tag === 'textarea' || tag === 'select') return
          if (selectedLinkId) { deleteSelectedLink(); return }
          if (selectedFrameId) { dissolveSelectedFrame(); return }
          if (selectedIds.length) { deleteSelectedNodes(); return }
        }
      }

      function renderFrame(frame) {
        const selected = selectedFrameId === frame.id
        const memberCount = Array.isArray(frame.memberIds) ? frame.memberIds.length : 0
        return h('div', {
          key: frame.id,
          className: `novel-canvas-frame${frame.collapsed ? ' is-collapsed' : ''}${selected ? ' is-selected' : ''}`,
          'data-testid': `canvas-frame-${frame.id}`,
          style: {
            left: `${frame.x}px`,
            top: `${frame.y}px`,
            width: `${frame.width || 520}px`,
            height: `${frame.collapsed ? 64 : (frame.height || 360)}px`,
            '--frame-accent': COLOR_HEX[frame.color] || COLOR_HEX.slate,
          },
          onPointerDown: (e) => {
            if (frame.collapsed) {
              if (e && typeof e.stopPropagation === 'function') e.stopPropagation()
              focusCanvas()
              setSelectedFrameId(frame.id)
              setSelectedIds([])
              setSelectedLinkId('')
              setLinkFromId('')
            }
          },
        },
          h('div', {
            className: 'novel-canvas-frame-head',
            onPointerDown: e => handleFramePointerDown(e, frame),
            onPointerMove: e => handleFramePointerMove(e, frame),
            onPointerUp: e => handleFramePointerUp(e, frame),
            onPointerCancel: e => handleFramePointerUp(e, frame),
          },
            h('strong', null, frame.title || t('canvasNewFrame')),
            h('div', { className: 'novel-chips' },
              h('small', null, format('canvasFrameMembers', { n: memberCount })),
              h('button', {
                type: 'button', className: 'novel-btn-sm',
                onPointerDown: e => { if (e && typeof e.stopPropagation === 'function') e.stopPropagation() },
                onClick: e => {
                  if (e && typeof e.stopPropagation === 'function') e.stopPropagation()
                  setFrameCollapsed(frame, !frame.collapsed)
                },
              }, frame.collapsed ? t('canvasExpandFrame') : t('canvasCollapseFrame')),
            ),
          ),
          !frame.collapsed && memberCount === 0 && h('div', { className: 'novel-canvas-frame-body-note' }, t('canvasFrameEmpty')),
        )
      }

      function renderEdge(link, projection) {
        const fromBox = projection.boxOf(link.from)
        const toBox = projection.boxOf(link.to)
        if (!fromBox || !toBox) return null
        const geom = edgeGeometry(fromBox, toBox)
        const selected = link.originalIds.includes(selectedLinkId)
        const label = (link.label || linkKindLabel(link.kind)) + (link.count > 1 ? ` +${link.count - 1}` : '')
        const labelW = Math.max(42, Math.min(150, Array.from(label).length * 11 + 16))
        const clickEdge = (e) => {
          if (e && typeof e.stopPropagation === 'function') e.stopPropagation()
          setSelectedLinkId(link.originalIds[0])
          setSelectedIds([])
          setSelectedFrameId('')
          setLinkFromId('')
        }
        return h('g', { key: link.id },
          h('path', { className: 'novel-canvas-edge-hit', d: geom.path, fill: 'none', stroke: 'transparent', strokeWidth: 16, onClick: clickEdge, onContextMenu: e => openMenu(e, 'link', link.originalIds[0]) }),
          h('path', {
            d: geom.path, fill: 'none', pointerEvents: 'none',
            stroke: selected ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-border-l2)',
            strokeWidth: selected ? 2.6 : 1.6,
            markerEnd: 'url(#novel-canvas-arrow)',
          }),
          h('g', { className: 'novel-canvas-edge-label', onClick: clickEdge, onContextMenu: e => openMenu(e, 'link', link.originalIds[0]) },
            h('rect', {
              x: geom.mx - labelW / 2, y: geom.my - 11, width: labelW, height: 22, rx: 11,
              fill: 'var(--dsw-alias-bg-layer-1)',
              stroke: selected ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-border-l1)',
            }),
            h('text', {
              x: geom.mx, y: geom.my + 4, textAnchor: 'middle', fontSize: 10.5, fontWeight: 600,
              fill: 'var(--dsw-alias-label-primary)',
            }, label.length > 14 ? `${label.slice(0, 14)}…` : label),
          ),
        )
      }

      function duplicateNode(node) {
        if (!node) return
        const copy = { ...node, id: `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`, title: `${node.title || ''} 副本`, x: node.x + 32, y: node.y + 32 }
        updatePage(prev => ({ ...prev, nodes: [...prev.nodes, copy] }))
        setSelectedIds([copy.id])
        setSelectedFrameId('')
        setSelectedLinkId('')
        setMenu(null)
      }

      function openMenu(e, kind, id) {
        if (e && typeof e.preventDefault === 'function') e.preventDefault()
        if (e && typeof e.stopPropagation === 'function') e.stopPropagation()
        const rect = shellRef.current?.getBoundingClientRect?.() || { left: 0, top: 0 }
        const x = Math.max(4, Math.min(260, (e?.clientX ?? rect.left) - rect.left))
        const y = Math.max(4, Math.min(320, (e?.clientY ?? rect.top) - rect.top))
        setMenu({ kind, id, x, y })
      }

      function handleMenuAction(action) {
        const m = menu
        if (!m) return
        if (action === 'duplicate') {
          duplicateNode(nodeById.get(m.id))
          return
        }
        if (action === 'delete-node') {
          setSelectedIds([m.id])
          setMenu(null)
          if (typeof globalThis.confirm === 'function' && !globalThis.confirm(t('canvasDeleteNodeConfirm'))) return
          updatePage(prev => ({
            ...prev,
            nodes: prev.nodes.filter(n => n.id !== m.id),
            links: prev.links.filter(l => l.from !== m.id && l.to !== m.id),
            frames: (prev.frames || []).map(f => ({ ...f, memberIds: (f.memberIds || []).filter(id => id !== m.id) })),
          }))
          setSelectedIds([])
          return
        }
        if (action === 'group') {
          setSelectedIds(prev => prev.includes(m.id) ? prev : [...prev, m.id])
          setMenu(null)
          groupSelectionWith([...new Set([...selectedIds, m.id])])
          return
        }
        if (action === 'delete-link') {
          setMenu(null)
          updatePage(prev => ({ ...prev, links: prev.links.filter(l => l.id !== m.id) }))
          return
        }
        if (action === 'add-idea' || action === 'add-note') {
          const kind = action === 'add-idea' ? 'idea' : 'note'
          const node = {
            id: `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
            kind, title: t(KIND_TITLES[kind] || 'canvasNewCardDefaultTitle'), text: '',
            x: Math.round((m.x - viewport.x) / viewport.zoom), y: Math.round((m.y - viewport.y) / viewport.zoom),
            width: kind === 'note' ? 220 : 248, height: kind === 'note' ? 140 : 156,
            color: KIND_COLORS[kind] || 'blue', tags: [],
          }
          updatePage(prev => ({ ...prev, nodes: [...prev.nodes, node] }))
          setSelectedIds([node.id])
          setMenu(null)
        }
      }

      function groupSelectionWith(ids) {
        const members = page.nodes.filter(n => ids.includes(n.id))
        if (!members.length) { setError(t('canvasGroupNeedSelection')); return }
        const minX = Math.min(...members.map(n => n.x))
        const minY = Math.min(...members.map(n => n.y))
        const maxX = Math.max(...members.map(n => n.x + (n.width || 248)))
        const maxY = Math.max(...members.map(n => n.y + (n.height || 156)))
        const frame = {
          id: `f_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
          title: t('canvasNewFrame'), x: minX - 24, y: minY - 56,
          width: Math.max(260, maxX - minX + 48), height: Math.max(160, maxY - minY + 80),
          color: 'slate', collapsed: false, memberIds: members.map(n => n.id),
        }
        updatePage(prev => ({ ...prev, frames: [...(prev.frames || []), frame] }))
        setSelectedFrameId(frame.id)
        setSelectedIds([])
        setSelectedLinkId('')
        setMenu(null)
      }

      function renderInspector() {
        if (selectedNode) {
          return h(React.Fragment, null,
            h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'fileText', size: 14 }), t('canvasInspectorTitle')),
            h('label', { className: 'novel-field' }, t('canvasNodeKind'),
              h('select', { value: selectedNode.kind, onChange: e => updateSelectedNode({ kind: e.target.value }) },
                CANVAS_KINDS.map(k => h('option', { key: k, value: k }, kindLabel(k))),
              ),
            ),
            h('label', { className: 'novel-field' }, t('canvasNodeTitle'),
              h('input', { value: selectedNode.title, onChange: e => updateSelectedNode({ title: e.target.value }) }),
            ),
            h('label', { className: 'novel-field' }, t('canvasNodeText'),
              h('textarea', { rows: 5, value: selectedNode.text, placeholder: t('canvasNodeTextPlaceholder'), onChange: e => updateSelectedNode({ text: e.target.value }) }),
            ),
            h('label', { className: 'novel-field' }, t('canvasNodeTags'),
              h('input', {
                value: tagDraft,
                onChange: e => {
                  setTagDraft(e.target.value)
                  updateSelectedNode({ tags: e.target.value.split(/[,，]/).map(s => s.trim()).filter(Boolean).slice(0, 12) })
                },
              }),
            ),
            h('label', { className: 'novel-field' }, t('canvasNodeColor'),
              h('select', { value: selectedNode.color || 'blue', onChange: e => updateSelectedNode({ color: e.target.value }) },
                CANVAS_COLORS.map(c => h('option', { key: c, value: c }, colorLabel(c))),
              ),
            ),
            h('label', { className: 'novel-field' }, t('canvasNodeRecord'),
              h('select', {
                value: selectedNode.recordId || '',
                onChange: e => {
                  const value = e.target.value
                  updatePage(prev => ({
                    ...prev,
                    nodes: prev.nodes.map(n => {
                      if (n.id !== selectedNode.id) return n
                      const next = { ...n }
                      if (value) next.recordId = value
                      else delete next.recordId
                      return next
                    }),
                  }))
                },
              },
                h('option', { value: '' }, t('canvasNodeRecordNone')),
                (Array.isArray(bookRecords) ? bookRecords : []).map(r => h('option', { key: r.id, value: r.id }, `${recordTypeLabel(r.type)} · ${r.title || r.id}`)),
              ),
            ),
            h('div', { className: 'novel-actions' },
              h('button', { type: 'button', className: 'novel-btn-sm novel-danger-btn', onClick: deleteSelectedNodes },
                h(StudioIcon, { name: 'trash', size: 12 }), t('canvasDeleteNode')),
            ),
          )
        }
        if (selectedFrame) {
          return h(React.Fragment, null,
            h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'layers', size: 14 }), t('canvasNewFrame')),
            h('label', { className: 'novel-field' }, t('canvasFrameTitle'),
              h('input', { value: selectedFrame.title, onChange: e => updateSelectedFrame({ title: e.target.value }) }),
            ),
            h('label', { className: 'novel-field' }, t('canvasFrameColor'),
              h('select', { value: selectedFrame.color || 'slate', onChange: e => updateSelectedFrame({ color: e.target.value }) },
                CANVAS_COLORS.map(c => h('option', { key: c, value: c }, colorLabel(c))),
              ),
            ),
            h('label', { className: 'novel-check' },
              h('input', { type: 'checkbox', checked: selectedFrame.collapsed === true, onChange: e => setFrameCollapsed(selectedFrame, e.target.checked) }),
              t('canvasFrameCollapsed'),
            ),
            h('div', { className: 'novel-chips' },
              h(Badge, null, format('canvasFrameMembers', { n: (selectedFrame.memberIds || []).length })),
              selectedFrame.collapsed && h(Badge, { tone: 'warn' }, t('canvasCollapseFrame')),
            ),
            h('p', { className: 'novel-canvas-hint', style: { margin: 0 } }, t('canvasLassoHint')),
            h('div', { className: 'novel-actions' },
              h('button', { type: 'button', className: 'novel-btn-sm novel-danger-btn', onClick: dissolveSelectedFrame },
                h(StudioIcon, { name: 'trash', size: 12 }), t('canvasDissolveFrame')),
            ),
          )
        }
        if (selectedLink) {
          return h(React.Fragment, null,
            h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'link', size: 14 }), t('canvasLinkInspectorTitle')),
            h('label', { className: 'novel-field' }, t('canvasLinkLabel'),
              h('input', { value: selectedLink.label, onChange: e => updateSelectedLink({ label: e.target.value }) }),
            ),
            h('label', { className: 'novel-field' }, t('canvasLinkKind'),
              h('select', { value: selectedLink.kind || 'causal', onChange: e => updateSelectedLink({ kind: e.target.value }) },
                CANVAS_LINK_KINDS.map(k => h('option', { key: k, value: k }, linkKindLabel(k))),
              ),
            ),
            h('div', { className: 'novel-actions' },
              h('button', { type: 'button', className: 'novel-btn-sm novel-danger-btn', onClick: deleteSelectedLink },
                h(StudioIcon, { name: 'trash', size: 12 }), t('canvasDeleteLink')),
            ),
          )
        }
        if (selectedIds.length > 1) {
          return h(React.Fragment, null,
            h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'layers', size: 14 }), t('canvasInspectorTitle')),
            h('p', { className: 'novel-canvas-hint', style: { margin: 0 } }, format('canvasMultiSelected', { n: selectedIds.length })),
            h('div', { className: 'novel-actions' },
              h('button', { type: 'button', className: 'novel-primary novel-btn-sm', onClick: groupSelection },
                h(StudioIcon, { name: 'plus', size: 12 }), t('canvasGroupSelection')),
              h('button', { type: 'button', className: 'novel-btn-sm novel-danger-btn', onClick: deleteSelectedNodes },
                h(StudioIcon, { name: 'trash', size: 12 }), t('canvasDeleteSelected')),
            ),
          )
        }
        return h(React.Fragment, null,
          h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'messageSquare', size: 14 }), t('canvasInspectorTitle')),
          h('p', { className: 'novel-canvas-hint', style: { margin: 0 } }, t('canvasInspectorHint')),
          h('div', { className: 'novel-chips' },
            h(Badge, null, format('canvasStats', { nodes: page.nodes.length, links: page.links.length })),
            h(Badge, { tone: 'info' }, format('canvasPageCount', { n: pages.length || 1 })),
            (page.frames || []).length > 0 && h(Badge, { tone: 'ok' }, `${t('canvasNewFrame')} ${(page.frames || []).length}`),
          ),
          focusOnly && h('p', { className: 'novel-canvas-hint', style: { margin: 0 } }, t('canvasFocusHint')),
          h('p', { className: 'novel-canvas-hint', style: { margin: 0 } }, t('canvasLassoHint')),
          tool === 'link' && h('p', { className: 'novel-canvas-hint', style: { margin: 0 } }, t('canvasLinkHint')),
        )
      }

      const projection = buildProjection()
      const pageOptions = pages.length > 0 ? pages : [{ id: page.id, title: page.title }]
      const statusText = saving ? t('canvasSaving') : (dirty ? t('canvasUnsaved') : t('canvasSaved'))

      return h('section', { className: 'novel-stack', 'data-testid': 'canvas-view' },
        h('div', { className: 'novel-head-bar' },
          h('div', { className: 'novel-stack-sm' },
            h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'layers', size: 16 }), t('canvasTitle')),
            h('small', { className: 'novel-muted' }, t('canvasHint')),
          ),
          h('div', { className: 'novel-actions' },
            h('small', { className: 'novel-muted', 'data-testid': 'canvas-status' }, statusText),
            h('button', { type: 'button', className: 'novel-btn-sm', onClick: handleExportSvg },
              h(StudioIcon, { name: 'download', size: 12 }), t('canvasExportSvg')),
            h('button', { type: 'button', className: 'novel-btn-sm', onClick: handleExportJson },
              h(StudioIcon, { name: 'download', size: 12 }), t('canvasExportJson')),
            h('button', { type: 'button', className: 'novel-primary novel-btn-sm', onClick: handleSave, disabled: saving || loading },
              h(StudioIcon, { name: 'save', size: 12 }), saving ? t('canvasSaving') : t('canvasSave')),
            h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => loadCanvas(page.id), disabled: loading || saving },
              h(StudioIcon, { name: 'refresh', size: 12 }), t('logicRefresh')),
          ),
        ),
        error && h('div', { className: 'novel-notice novel-error', role: 'alert', 'data-testid': 'canvas-error' }, error),
        notice && h('div', { className: 'novel-notice', role: 'status', 'data-testid': 'canvas-notice' }, notice),
        h('div', { className: 'novel-canvas-toolbar', 'data-testid': 'canvas-toolbar' },
          h('select', { value: page.id, onChange: e => handleSwitchPage(e.target.value), 'aria-label': t('canvasPageLabel'), style: { width: 'auto', maxWidth: '200px' } },
            pageOptions.map(p => h('option', { key: p.id, value: p.id }, p.title || p.id)),
          ),
          h('input', { value: page.title, onChange: e => handlePageTitleChange(e.target.value), placeholder: t('canvasPageTitlePlaceholder'), style: { width: '160px' } }),
          h('button', { type: 'button', className: 'novel-btn-sm', onClick: handleNewPage, disabled: saving },
            h(StudioIcon, { name: 'plus', size: 12 }), t('canvasNewPage')),
          h('button', { type: 'button', className: 'novel-btn-sm novel-danger-btn', onClick: handleDeletePage, disabled: saving || (pages.length || 1) <= 1 },
            h(StudioIcon, { name: 'trash', size: 12 })),
          h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => addNode('idea') },
            h(StudioIcon, { name: 'plus', size: 12 }), t('canvasAddCard')),
          h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => addNode('note') },
            h(StudioIcon, { name: 'fileText', size: 12 }), t('canvasAddNote')),
          h('button', { type: 'button', className: 'novel-btn-sm', onClick: groupSelection, disabled: selectedIds.length === 0 },
            h(StudioIcon, { name: 'layers', size: 12 }), t('canvasGroupSelection')),
          h('button', { type: 'button', className: 'novel-btn-sm novel-btn-accent', onClick: handleAutoLayout, disabled: saving || loading || !page.nodes.length },
            h(StudioIcon, { name: 'sliders', size: 12 }), t('canvasAutoLayout')),
          h('button', { type: 'button', className: 'novel-btn-sm', onClick: handleImportFromBook, disabled: saving || loading },
            h(StudioIcon, { name: 'download', size: 12 }), t('canvasImportBtn')),
          h('div', { className: 'novel-segmented' },
            h('button', {
              type: 'button', className: tool === 'select' ? 'active' : '',
              onClick: () => { setTool('select'); setLinkFromId(''); setNotice('') },
            }, t('canvasSelectTool')),
            h('button', {
              type: 'button', className: tool === 'link' ? 'active' : '',
              onClick: () => { setTool(tool === 'link' ? 'select' : 'link'); setLinkFromId(''); setNotice(tool === 'link' ? '' : t('canvasLinkHint')) },
            }, h(StudioIcon, { name: 'link', size: 12 }), t('canvasLinkTool')),
          ),
          h('button', {
            type: 'button', className: `novel-btn-sm${focusOnly ? ' novel-btn-accent' : ''}`, disabled: !selectedIds.length,
            title: t('canvasFocusHint'), onClick: () => setFocusOnly(v => !v),
          }, h(StudioIcon, { name: 'target', size: 12 }), focusOnly ? t('canvasShowAll') : t('canvasFocusOnly')),
          h('select', {
            value: linkKindFilter, onChange: e => setLinkKindFilter(e.target.value), style: { width: 'auto' }, 'aria-label': t('canvasLinkKind'),
          },
            h('option', { value: 'all' }, t('canvasLinkFilterAll')),
            CANVAS_LINK_KINDS.map(k => h('option', { key: k, value: k }, linkKindLabel(k))),
          ),
          h('div', { className: 'novel-canvas-zoom' },
            h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => zoomBy(0.9), title: t('canvasZoomOut') }, '−'),
            h('span', null, `${Math.round(viewport.zoom * 100)}%`),
            h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => zoomBy(1.1), title: t('canvasZoomIn') }, '+'),
            h('button', { type: 'button', className: 'novel-btn-sm', onClick: fitView, title: t('canvasResetView') }, t('canvasResetView')),
          ),
        ),
        h('div', { className: 'novel-canvas-layout' },
          h('div', {
            className: `novel-canvas-shell${tool === 'link' ? ' is-linking' : ''}`,
            ref: shellRef,
            tabIndex: 0,
            'data-testid': 'canvas-shell',
            onPointerDown: handleBgPointerDown,
            onPointerMove: handleBgPointerMove,
            onPointerUp: handleBgPointerUp,
            onPointerCancel: handleBgPointerUp,
            onWheel: handleWheel,
            onKeyDown: handleShellKeyDown,
            onContextMenu: e => {
              const target = e?.target
              if (target && typeof target.closest === 'function' && target.closest('.novel-canvas-card, .novel-canvas-edge-hit, .novel-canvas-edge-label')) return
              openMenu(e, 'canvas', '')
            },
            onClick: () => setMenu(null),
          },
            h('div', {
              className: 'novel-canvas-world',
              style: { transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})` },
            },
              (page.frames || []).map(renderFrame),
              h('svg', { className: 'novel-canvas-edges', 'aria-hidden': true },
                h('defs', null, h('marker', {
                  id: 'novel-canvas-arrow', viewBox: '0 0 10 10', refX: 9, refY: 5,
                  markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse',
                }, h('path', { d: 'M 0 0 L 10 5 L 0 10 z', fill: 'var(--dsw-alias-brand-primary)' }))),
                projection.edges.map(edge => renderEdge(edge, projection)),
              ),
              projection.visibleNodes.map(node => {
                const selected = selectedIds.includes(node.id)
                const source = node.id === linkFromId
                return h('div', {
                  key: node.id,
                  className: `novel-canvas-card${selected ? ' is-selected' : ''}${source ? ' is-link-source' : ''}${tool === 'link' ? ' is-linking' : ''}`,
                  'data-color': node.color || 'blue',
                  'data-testid': `canvas-node-${node.id}`,
                  style: {
                    left: `${node.x}px`,
                    top: `${node.y}px`,
                    width: `${node.width || 248}px`,
                    height: `${node.height || 156}px`,
                    '--card-accent': COLOR_HEX[node.color] || COLOR_HEX.blue,
                  },
                  onPointerDown: e => handleCardPointerDown(e, node),
                  onPointerMove: e => handleCardPointerMove(e, node),
                  onPointerUp: e => handleCardPointerUp(e, node),
                  onPointerCancel: e => handleCardPointerUp(e, node),
                  onDoubleClick: e => { if (e && typeof e.stopPropagation === 'function') e.stopPropagation(); setSelectedIds([node.id]); setSelectedFrameId(''); setSelectedLinkId('') },
                  onContextMenu: e => openMenu(e, 'node', node.id),
                },
                  h('div', { className: 'novel-canvas-card-head' },
                    h('span', { className: 'novel-canvas-card-title' }, node.title || ''),
                    h(Badge, { tone: 'info' }, kindLabel(node.kind)),
                  ),
                  node.text && h('div', { className: 'novel-canvas-card-text' }, node.text),
                  Array.isArray(node.tags) && node.tags.length > 0 && h('div', { className: 'novel-canvas-card-tags' },
                    node.tags.map(tag => h('span', { key: tag, className: 'novel-canvas-card-tag' }, `#${tag}`)),
                  ),
                  node.recordId && h('small', { style: { fontSize: '10px', color: 'var(--dsw-alias-label-tertiary)' } }, t('canvasRecordLinked')),
                )
              }),
            ),
            menu && h('div', {
              className: 'novel-card',
              'data-testid': 'canvas-context-menu',
              style: { position: 'absolute', zIndex: 9, left: `${menu.x}px`, top: `${menu.y}px`, padding: '6px', display: 'grid', gap: '4px', minWidth: '150px', boxShadow: '0 6px 18px rgba(0,0,0,.18)' },
            },
              menu.kind === 'node' && h(React.Fragment, null,
                h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => handleMenuAction('duplicate') }, t('canvasMenuDuplicate')),
                h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => handleMenuAction('group') }, t('canvasMenuGroup')),
                h('button', { type: 'button', className: 'novel-btn-sm novel-danger-btn', onClick: () => handleMenuAction('delete-node') }, t('canvasMenuDelete')),
              ),
              menu.kind === 'link' && h('button', { type: 'button', className: 'novel-btn-sm novel-danger-btn', onClick: () => handleMenuAction('delete-link') }, t('canvasMenuDeleteLink')),
              menu.kind === 'canvas' && h(React.Fragment, null,
                h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => handleMenuAction('add-idea') }, t('canvasMenuAddIdea')),
                h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => handleMenuAction('add-note') }, t('canvasMenuAddNote')),
              ),
            ),
            lassoRect && h('div', {
              className: 'novel-canvas-lasso',
              style: { left: `${lassoRect.left}px`, top: `${lassoRect.top}px`, width: `${lassoRect.width}px`, height: `${lassoRect.height}px` },
            }),
            !loading && !page.nodes.length && h('div', { className: 'novel-canvas-empty' }, t('canvasEmpty')),
            loading && h('div', { className: 'novel-canvas-empty' }, t('canvasLoading')),
          ),
          h('aside', { className: 'novel-canvas-inspector', 'data-testid': 'canvas-inspector' }, renderInspector()),
        ),
      )
    }

    // ─── View 1: AI Assisted Writing & Direct Chapter Studio (chapters) ───

    const AI_WRITING_TASKS = ['continue', 'expand', 'polish', 'draft', 'check']

    function ChaptersView({
      bookId,
      chapters,
      records,
      activeChapterId,
      chapterDraft,
      saveStatus,
      localStorageErr,
      staleLocalDraft,
      conflict,
      historyState,
      contextPack,
      draftsState,
      focus,
      onLoadDrafts,
      onProposeDraft,
      onCompareDrafts,
      onApproveDraft,
      onRejectDraft,
      onRewriteDraft,
      onRebaseDraft,
      onProtectChapter,
      onBuildContextPack,
      onCopyContextPack,
      onCloseContextPack,
      onSelectChapter,
      onCreateChapter,
      onUpdateDraft,
      onSaveNow,
      onToggleLock,
      onDeleteChapter,
      onOpenHistory,
      onCloseHistory,
      onRollbackChapter,
      onResolveConflict,
      onRestoreStaleLocal,
      onDiscardStaleLocal,
      onReviewChapter,
      onOpenRecord,
      sessionId,
      onNotify,
      onRefreshBook,
      t,
    }) {
      const [showFind, setShowFind] = useState(false)
      const [findText, setFindText] = useState('')
      const [replaceText, setReplaceText] = useState('')
      const [showNotes, setShowNotes] = useState(false)
      const [showConflictDiff, setShowConflictDiff] = useState(false)
      const [formatNotice, setFormatNotice] = useState(false)
      const [selectedProse, setSelectedProse] = useState('')
      // Appended slots (7+): selection codepoint range, pack budget, protection panel, drafts drawer
      const [selRange, setSelRange] = useState({ start: 0, end: 0 })
      const [packBudget, setPackBudget] = useState('')
      const [showProtect, setShowProtect] = useState(false)
      const [protectStart, setProtectStart] = useState('0')
      const [protectEnd, setProtectEnd] = useState('0')
      const [protectLabel, setProtectLabel] = useState('')
      const [showDrafts, setShowDrafts] = useState(false)
      const [draftFilter, setDraftFilter] = useState('all')
      const [proposeTitle, setProposeTitle] = useState('')
      const [proposeBranch, setProposeBranch] = useState('')
      const [compareIds, setCompareIds] = useState([])
      const [selectedDraftId, setSelectedDraftId] = useState('')
      const [partialIds, setPartialIds] = useState([])
      const [rejectReason, setRejectReason] = useState('')
      const [rewriteOpen, setRewriteOpen] = useState(false)
      const [rewriteText, setRewriteText] = useState('')
      const [dropDeps, setDropDeps] = useState(false)
      // Appended slots (22+): AI writing assist, chapter wizard, whole-book replace
      const [assistBusy, setAssistBusy] = useState('')
      const [assistError, setAssistError] = useState('')
      const [assistNotice, setAssistNotice] = useState('')
      const [assistInstruction, setAssistInstruction] = useState('')
      const [showGuide, setShowGuide] = useState(false)
      const [guide, setGuide] = useState(null)
      const [guideBusy, setGuideBusy] = useState('')
      const [guideError, setGuideError] = useState('')
      const [guideReport, setGuideReport] = useState('')
      const [showReplace, setShowReplace] = useState(false)
      const [replaceFind, setReplaceFind] = useState('')
      const [replaceWith, setReplaceWith] = useState('')
      const [replaceCase, setReplaceCase] = useState(false)
      const [replaceWhole, setReplaceWhole] = useState(false)
      const [replacePreview, setReplacePreview] = useState(null)
      const [replaceBusy, setReplaceBusy] = useState(false)
      const [replaceError, setReplaceError] = useState('')
      const [replaceNotice, setReplaceNotice] = useState('')
      const activeChapterRef = useRef('')
      activeChapterRef.current = chapterDraft?.id || ''
      const lastFocusToken = useRef(0)

      useEffect(() => {
        setCompareIds([])
        setSelectedDraftId('')
        setPartialIds([])
        setRewriteOpen(false)
        setRewriteText('')
        setAssistNotice('')
        setAssistError('')
        setGuide(null)
        setGuideError('')
        setGuideReport('')
        setReplacePreview(null)
        setReplaceError('')
        setReplaceNotice('')
      }, [bookId])

      useEffect(() => {
        setAssistBusy('')
        setAssistError('')
        setAssistNotice('')
        setGuide(null)
        setGuideBusy('')
        setGuideError('')
        setGuideReport('')
        setSelectedProse('')
        setSelRange({ start: 0, end: 0 })
        setSelectedDraftId('')
        setPartialIds([])
        setRewriteOpen(false)
        setRewriteText('')
        setReplacePreview(null)
        setReplaceBusy(false)
        setReplaceError('')
        setReplaceNotice('')
      }, [chapterDraft?.id])

      useEffect(() => {
        if (!focus || focus.view !== 'chapters' || focus.token === lastFocusToken.current) return
        lastFocusToken.current = focus.token
        if (focus.openDrafts) {
          setShowDrafts(true)
          if (focus.draftId) setSelectedDraftId(focus.draftId)
          if (typeof onLoadDrafts === 'function') onLoadDrafts()
        }
      }, [focus?.token])

      const sortedChapters = groupChaptersByVolume(chapters).flatMap(g => g.chapters)
      const activeIdx = sortedChapters.findIndex(c => c.id === activeChapterId)

      const currentText = chapterDraft?.text || ''
      const format = (key, vars) => Object.entries(vars).reduce((acc, [k, v]) => acc.replace(`{${k}}`, String(v)), t(key))
      const chars = countCodepoints(currentText)
      const paras = countParagraphs(currentText)
      const findMatches = findText ? (currentText.split(findText).length - 1) : 0

      const linkedOutlines = chapterDraft
        ? (records || []).filter((r) => r.type === 'outline' && (
            ((r.volume ?? 1) === (chapterDraft.volume ?? 1) && r.order === chapterDraft.order)
            || (Array.isArray(r.refs) && r.refs.includes(chapterDraft.id))
          ))
        : []
      const linkedMemories = chapterDraft
        ? (records || []).filter((r) => MEMORY_RECORD_TYPES.includes(r.type) && r.source === chapterDraft.id)
        : []

      function handleKeyDown(e) {
        if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 's') {
          e.preventDefault()
          onSaveNow()
        } else if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'f') {
          e.preventDefault()
          setShowFind(true)
        }
      }

      function handleProseSelect(e) {
        const el = e.target
        setSelectedProse(recordExtractSelection(currentText, el.selectionStart, el.selectionEnd))
        const cpStart = codepointOffset(currentText, el.selectionStart)
        const cpEnd = codepointOffset(currentText, el.selectionEnd)
        setSelRange({ start: cpStart, end: cpEnd })
        if (cpEnd > cpStart) {
          setProtectStart(String(cpStart))
          setProtectEnd(String(cpEnd))
        }
      }

      function handleProsePaste(e) {
        if (!chapterDraft || chapterDraft.locked) return
        const html = e?.clipboardData?.getData?.('text/html')
        const plain = e?.clipboardData?.getData?.('text/plain') || ''
        if (!html || !html.trim()) return
        e.preventDefault()
        const normalized = normalizePastedHtmlToText(html, plain)
        const el = e.target
        const start = typeof el?.selectionStart === 'number' ? el.selectionStart : currentText.length
        const end = typeof el?.selectionEnd === 'number' ? el.selectionEnd : currentText.length
        onUpdateDraft({ text: currentText.slice(0, start) + normalized + currentText.slice(end) })
      }

      const protectedSpans = Array.isArray(chapterDraft?.protectedSpans) ? chapterDraft.protectedSpans : []
      const allDrafts = Array.isArray(draftsState?.list) ? draftsState.list : []
      const pendingDraftsCount = allDrafts.filter(d => d.status === 'pending').length
      const filteredDrafts = allDrafts.filter(d => draftFilter === 'all' || d.status === draftFilter)
      const activeDraft = filteredDrafts.find(d => d.id === selectedDraftId) || filteredDrafts[0] || null

      function toggleCompareDraft(id) {
        setCompareIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
      }

      function togglePartialItem(itemId) {
        setPartialIds(prev => prev.includes(itemId) ? prev.filter(x => x !== itemId) : [...prev, itemId])
      }

      function handleAutoFormat() {
        if (!chapterDraft || chapterDraft.locked) return
        onUpdateDraft({ text: formatProseParagraphs(chapterDraft.text || '') })
        setFormatNotice(true)
      }

      function handleReplaceOne() {
        if (!chapterDraft || chapterDraft.locked || !findText) return
        const idx = currentText.indexOf(findText)
        if (idx < 0) return
        onUpdateDraft({ text: currentText.slice(0, idx) + replaceText + currentText.slice(idx + findText.length) })
      }

      function handleReplaceAll() {
        if (!chapterDraft || chapterDraft.locked || !findText) return
        onUpdateDraft({ text: currentText.split(findText).join(replaceText) })
      }

      async function ensureSavedForAction() {
        if (!chapterDraft) return false
        const targetChapterId = chapterDraft.id
        const targetRevision = chapterDraft.revision
        const fail = (msg) => {
          setAssistError(msg)
          setGuideError(msg)
          setReplaceError(msg)
          onNotify && onNotify(msg, 'error')
          return false
        }
        if (saveStatus === 'saving') return fail(t('errSaveBusy'))
        if (saveStatus === 'conflict') return fail(t('errResolveConflictFirst'))
        if (saveStatus === 'unsaved') {
          if (typeof onSaveNow !== 'function') return fail(t('errSaveFailedFirst'))
          const savedOk = await onSaveNow()
          if (savedOk === false) return fail(t('errSaveFailedFirst'))
        }
        const latest = await apiCall('chapter.get', { bookId, chapterId: targetChapterId }, sessionId)
        if (activeChapterRef.current !== targetChapterId) return false
        if (!latest.ok || !latest.data?.chapter) return fail(latest.message || t('errNetwork'))
        if (targetRevision !== undefined && latest.data.chapter.revision !== targetRevision) {
          return fail(t('errResolveConflictFirst'))
        }
        if (saveStatus === 'unsaved') return fail(t('errSaveFailedFirst'))
        return true
      }

      async function runAssist(task) {
        if (!chapterDraft || assistBusy) return
        if (chapterDraft.locked && task !== 'review') {
          onNotify && onNotify(t('lockedNotice'), 'error')
          return
        }
        const targetChapterId = chapterDraft.id
        if (!(await ensureSavedForAction())) return
        if ((task === 'expand' || task === 'polish') && !selectedProse.trim()) {
          setAssistError(t('assistNeedSelection'))
          onNotify && onNotify(t('assistNeedSelection'), 'error')
          return
        }
        setAssistBusy(task)
        setAssistError('')
        setAssistNotice('')
        const res = await apiCall('assist.run', {
          bookId,
          chapterId: targetChapterId,
          task,
          ...((task === 'expand' || task === 'polish') && selectedProse.trim() ? { selection: { start: selRange.start, end: selRange.end } } : {}),
          ...(assistInstruction.trim() ? { instruction: assistInstruction.trim() } : {}),
        }, sessionId)
        if (activeChapterRef.current !== targetChapterId) return
        setAssistBusy('')
        if (!res.ok) {
          const msg = res.message || res.code || t('assistFailed')
          setAssistError(msg)
          onNotify && onNotify(msg, 'error')
          return
        }
        if (res.data?.report) {
          setAssistNotice(t('assistReviewReady'))
          setGuideReport(res.data.report)
          onNotify && onNotify(t('assistReviewReady'), 'ok')
          return
        }
        setAssistNotice(t('assistDraftReady'))
        onNotify && onNotify(t('assistDraftReady'), 'ok')
        if (typeof onLoadDrafts === 'function') await onLoadDrafts()
        if (res.data?.draft?.id) setSelectedDraftId(res.data.draft.id)
        setShowDrafts(true)
      }

      async function runGuideStep(step) {
        if (!chapterDraft || guideBusy) return
        const targetChapterId = chapterDraft.id
        if (!(await ensureSavedForAction())) return
        setGuideBusy(step)
        setGuideError('')
        setGuideReport('')
        const res = await apiCall('guide.step', {
          bookId,
          chapterId: targetChapterId,
          step,
          ...(step === 'polish' && selectedProse.trim() ? { selection: { start: selRange.start, end: selRange.end } } : {}),
        }, sessionId)
        if (activeChapterRef.current !== targetChapterId) return
        setGuideBusy('')
        if (!res.ok) {
          const msg = res.code === 'OUTLINE_MISSING' ? t('guideOutlineMissing') : (res.message || res.code || t('errNetwork'))
          setGuideError(msg)
          onNotify && onNotify(msg, 'error')
          return
        }
        if (res.data?.view) setGuide(res.data.view)
        if (res.data?.report) setGuideReport(res.data.report)
        if (res.data?.draft) {
          setAssistNotice(t('assistDraftReady'))
          if (typeof onLoadDrafts === 'function') await onLoadDrafts()
          if (res.data.draft.id) setSelectedDraftId(res.data.draft.id)
        }
        if (res.data?.finalized) {
          onNotify && onNotify(t('guideFinalizedOk'), 'ok')
          if (typeof onRefreshBook === 'function') await onRefreshBook()
        }
      }

      async function loadGuide() {
        if (!chapterDraft) return
        const targetChapterId = chapterDraft.id
        setGuideBusy('load')
        setGuideError('')
        const res = await apiCall('guide.get', { bookId, chapterId: targetChapterId }, sessionId)
        if (activeChapterRef.current !== targetChapterId) return
        setGuideBusy('')
        if (!res.ok) { setGuideError(res.message || t('errNetwork')); return }
        setGuide(res.data)
      }

      async function resetGuide() {
        if (!chapterDraft) return
        if (typeof globalThis.confirm === 'function' && !globalThis.confirm(t('guideResetConfirm'))) return
        const targetChapterId = chapterDraft.id
        setGuideBusy('reset')
        setGuideError('')
        const res = await apiCall('guide.reset', { bookId, chapterId: targetChapterId }, sessionId)
        if (activeChapterRef.current !== targetChapterId) return
        setGuideBusy('')
        if (!res.ok) { setGuideError(res.message || t('errNetwork')); return }
        setGuide(res.data)
        setGuideReport('')
      }

      async function previewReplace() {
        if (!replaceFind) { setReplaceError(t('replaceNeedFind')); return }
        if (!(await ensureSavedForAction())) return
        const targetChapterId = chapterDraft?.id
        setReplaceBusy(true)
        setReplaceError('')
        setReplaceNotice('')
        const res = await apiCall('replace.preview', {
          bookId,
          ...(replaceWhole ? {} : { chapterId: targetChapterId }),
          find: replaceFind,
          replace: replaceWith,
          caseSensitive: replaceCase,
        }, sessionId)
        if (!replaceWhole && activeChapterRef.current !== targetChapterId) return
        setReplaceBusy(false)
        if (!res.ok) { setReplaceError(res.message || res.code || t('errNetwork')); return }
        setReplacePreview(res.data)
      }

      async function commitReplace() {
        if (!replacePreview) { setReplaceError(t('replaceNeedPreview')); return }
        if (typeof globalThis.confirm === 'function' && !globalThis.confirm(t('replaceCommitConfirm'))) return
        if (!(await ensureSavedForAction())) return
        const targetChapterId = chapterDraft?.id
        setReplaceBusy(true)
        setReplaceError('')
        setReplaceNotice('')
        const res = await apiCall('replace.commit', {
          bookId,
          ...(replaceWhole ? {} : { chapterId: targetChapterId }),
          find: replaceFind,
          replace: replaceWith,
          caseSensitive: replaceCase,
          previewDigest: replacePreview.previewDigest,
        }, sessionId)
        if (!replaceWhole && activeChapterRef.current !== targetChapterId) return
        setReplaceBusy(false)
        if (!res.ok) {
          if (res.code === 'STALE_PREVIEW') { setReplacePreview(null); setReplaceError(t('replacePreviewStale')) }
          else setReplaceError(res.message || res.code || t('errNetwork'))
          return
        }
        const msg = format('replaceDone', { chapters: res.data.updatedChapters.length, hits: res.data.replacedHits })
        setReplacePreview(null)
        setReplaceNotice(msg)
        onNotify && onNotify(msg, 'ok')
        if (typeof onRefreshBook === 'function') await onRefreshBook()
      }

      const statusBadge = chapterDraft?.locked
        ? h(Badge, { tone: 'warn' }, h(StudioIcon, { name: 'lock', size: 11 }), t('statusLocked'))
        : saveStatus === 'conflict'
          ? h(Badge, { tone: 'error' }, h(StudioIcon, { name: 'alert', size: 11 }), t('statusConflict'))
          : saveStatus === 'saving'
            ? h(Badge, { tone: 'info' }, t('statusSaving'))
            : saveStatus === 'unsaved'
              ? h(Badge, { tone: 'warn' }, t('statusUnsaved'))
              : h(Badge, { tone: 'ok' }, h(StudioIcon, { name: 'check', size: 11 }), t('statusSaved'))

      if (!chapterDraft) {
        return h('div', { className: 'novel-empty-card', 'data-testid': 'chapters-view' },
          h(StudioIcon, { name: 'pen', size: 26, className: 'novel-empty-icon' }),
          h('p', null, sortedChapters.length === 0 ? t('emptyChapters') : t('selectChapterHint')),
          h('button', { type: 'button', className: 'novel-primary', onClick: onCreateChapter },
            h(StudioIcon, { name: 'plus', size: 14 }), t('newChapter'),
          ),
        )
      }

      return h('div', { className: 'novel-stack', onKeyDown: handleKeyDown, 'data-testid': 'chapters-view' },
        staleLocalDraft && h('div', { className: 'novel-accent-card', role: 'status' },
          h('strong', { className: 'novel-inline' },
            h(StudioIcon, { name: 'history', size: 15 }),
            `${t('localDraftFound')} · ${staleLocalDraft.title || chapterDraft.title || chapterDraft.id}`,
          ),
          h('small', { className: 'novel-muted' }, t('localDraftStaleNote')),
          h('div', { className: 'novel-actions' },
            h('button', { type: 'button', className: 'novel-btn-sm novel-btn-accent', onClick: onRestoreStaleLocal }, t('localDraftRestore')),
            h('button', { type: 'button', className: 'novel-btn-sm', onClick: onDiscardStaleLocal }, t('localDraftDiscard')),
          ),
        ),

        conflict && h('div', { className: 'novel-conflict', 'data-testid': 'conflict-banner' },
          h('div', { className: 'novel-conflict-head' },
            h('span', { className: 'novel-inline' },
              h(StudioIcon, { name: 'alert', size: 15 }),
              t('conflictTitle'),
            ),
            h('div', { className: 'novel-actions' },
              h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => setShowConflictDiff(v => !v) },
                h(StudioIcon, { name: 'gitDiff', size: 12 }),
                showConflictDiff ? t('conflictHideDiff') : t('conflictCompare'),
              ),
              h('button', { type: 'button', className: 'novel-primary novel-btn-sm', onClick: () => onResolveConflict('keep') },
                t('conflictKeepMine'),
              ),
              h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => onResolveConflict('reload') },
                t('conflictReload'),
              ),
            ),
          ),
          showConflictDiff && h(DiffTable, {
            beforeText: conflict.remote?.text ?? '',
            afterText: chapterDraft.text ?? '',
            oldLabel: `${t('actorAi')} / Remote (v${conflict.remote?.revision ?? '?'})`,
            newLabel: `${t('actorAuthor')} (Local)`,
            t,
          }),
        ),

        // AI Assisted Writing Toolbar & Collapsible Context Pack Panel
        h('div', { className: 'novel-ai-toolbar', 'data-testid': 'ai-writing-toolbar' },
          h('span', { className: 'novel-ai-toolbar-label' },
            h(StudioIcon, { name: 'sparkles', size: 14 }),
            t('aiWritingLabel'),
            selectedProse.trim() && h(Badge, { tone: 'info' }, t('aiSelectionBadge').replace('{n}', String(countCodepoints(selectedProse)))),
          ),
          h('div', { className: 'novel-actions' },
            h('input', {
              style: { width: '118px', padding: '4px 8px', fontSize: '12px' },
              type: 'number',
              min: 100,
              value: packBudget,
              onChange: e => setPackBudget(e.target.value),
              placeholder: t('packBudgetPlaceholder'),
              'aria-label': t('packBudgetPlaceholder'),
            }),
            AI_WRITING_TASKS.map((task) => h('button', {
              key: task,
              type: 'button',
              className: `novel-btn-sm${contextPack?.open && contextPack?.task === task ? ' novel-primary' : ' novel-btn-accent'}`,
              disabled: Boolean(contextPack?.loading),
              onClick: () => {
                const parsedBudget = parseFiniteNumber(packBudget)
                onBuildContextPack({
                  chapterId: chapterDraft.id,
                  task,
                  ...(selectedProse.trim() ? { selection: selectedProse } : {}),
                  ...(parsedBudget && parsedBudget > 0 ? { budget: Math.floor(parsedBudget) } : {}),
                })
              },
            }, h(StudioIcon, { name: task === 'check' ? 'shieldCheck' : 'sparkles', size: 12 }), t(`aiTask_${task}`))),
          ),
        ),

        h(AiContextPackPanel, {
          packState: contextPack,
          onCopy: onCopyContextPack,
          onClose: onCloseContextPack,
          t,
        }),

        // Main Direct Chapter Editor Card
        h('article', { className: 'novel-editor-shell' },
          h('div', { className: 'novel-editor-meta-row' },
            h('input', {
              className: 'novel-editor-title-input',
              value: chapterDraft.title || '',
              disabled: Boolean(chapterDraft.locked),
              onChange: e => onUpdateDraft({ title: e.target.value }),
              placeholder: t('chapterTitlePlaceholder'),
            }),
            h('div', { className: 'novel-chips' },
              h('span', { className: 'novel-muted' }, t('volumeLabel')),
              h('input', {
                className: 'novel-num-input',
                type: 'number',
                min: 1,
                disabled: Boolean(chapterDraft.locked),
                value: chapterDraft.volume ?? 1,
                onChange: e => onUpdateDraft({ volume: Math.max(1, Number(e.target.value) || 1) }),
                'aria-label': t('fieldVolume'),
              }),
              h('span', { className: 'novel-muted' }, t('chapterUnit')),
              h('input', {
                className: 'novel-num-input',
                type: 'number',
                min: 1,
                disabled: Boolean(chapterDraft.locked),
                value: chapterDraft.order ?? 1,
                onChange: e => onUpdateDraft({ order: Math.max(1, Number(e.target.value) || 1) }),
                'aria-label': t('fieldOrder'),
              }),
              h(Badge, null, `${chars.toLocaleString()} ${t('charsUnit')} · ${paras} ${t('parasUnit')}`),
              protectedSpans.length > 0 && h(Badge, { tone: 'info' },
                h(StudioIcon, { name: 'shield', size: 11 }),
                t('protectBadge').replace('{n}', String(protectedSpans.length)),
              ),
              statusBadge,
            ),
          ),

          h('div', { className: 'novel-toolbar' },
            sortedChapters.length > 1 && h('div', { className: 'novel-chips' },
              h('button', {
                type: 'button',
                className: 'novel-btn-sm',
                disabled: activeIdx <= 0,
                onClick: () => onSelectChapter(sortedChapters[activeIdx - 1].id),
              }, h(StudioIcon, { name: 'chevronLeft', size: 12 }), t('prevChapter')),
              h('select', {
                className: 'novel-chapter-select',
                'aria-label': t('switchChapter'),
                value: chapterDraft.id,
                onChange: e => onSelectChapter(e.target.value),
              }, sortedChapters.map(ch => h('option', { key: ch.id, value: ch.id }, `V${ch.volume || 1} #${ch.order || 1} · ${ch.title || ch.id}`))),
              h('button', {
                type: 'button',
                className: 'novel-btn-sm',
                disabled: activeIdx < 0 || activeIdx >= sortedChapters.length - 1,
                onClick: () => onSelectChapter(sortedChapters[activeIdx + 1].id),
              }, t('nextChapter'), h(StudioIcon, { name: 'chevronRight', size: 12 })),
            ),
            h('button', {
              type: 'button',
              className: 'novel-primary novel-btn-sm',
              disabled: Boolean(chapterDraft.locked) || saveStatus === 'saving',
              onClick: onSaveNow,
            }, h(StudioIcon, { name: 'save', size: 12 }), `${t('saveNow')} (Ctrl+S)`),
            h('button', {
              type: 'button',
              className: 'novel-btn-sm',
              disabled: Boolean(chapterDraft.locked),
              onClick: handleAutoFormat,
            }, h(StudioIcon, { name: 'alignLeft', size: 12 }), t('autoFormat')),
            h('button', {
              type: 'button',
              className: `novel-btn-sm${showFind ? ' novel-btn-accent' : ''}`,
              onClick: () => setShowFind(v => !v),
            }, h(StudioIcon, { name: 'search', size: 12 }), t('findReplace')),
            h('button', {
              type: 'button',
              className: `novel-btn-sm${showReplace ? ' novel-btn-accent' : ''}`,
              onClick: () => setShowReplace(v => !v),
            }, h(StudioIcon, { name: 'book', size: 12 }), t('replaceWholeBook')),
            h('button', {
              type: 'button',
              className: `novel-btn-sm${showGuide ? ' novel-btn-accent' : ''}`,
              onClick: async () => {
                const next = !showGuide
                setShowGuide(next)
                if (next) await loadGuide()
              },
            }, h(StudioIcon, { name: 'compass', size: 12 }), t('guideTitle')),
            h('button', {
              type: 'button',
              className: `novel-btn-sm${showNotes ? ' novel-btn-accent' : ''}`,
              onClick: () => setShowNotes(v => !v),
            }, h(StudioIcon, { name: 'fileText', size: 12 }), t('notesToggle')),
            h('button', {
              type: 'button',
              className: `novel-btn-sm${showProtect ? ' novel-btn-accent' : ''}`,
              onClick: () => setShowProtect(v => !v),
            }, h(StudioIcon, { name: 'shield', size: 12 }), t('protectBtn'), protectedSpans.length > 0 && h('span', { className: 'novel-count novel-num' }, protectedSpans.length)),
            h('button', {
              type: 'button',
              className: `novel-btn-sm${showDrafts ? ' novel-primary' : ' novel-btn-accent'}`,
              onClick: () => {
                const next = !showDrafts
                setShowDrafts(next)
                if (next && typeof onLoadDrafts === 'function') onLoadDrafts()
              },
            }, h(StudioIcon, { name: 'gitDiff', size: 12 }), t('draftsBtn'), pendingDraftsCount > 0 && h('span', { className: 'novel-count novel-num' }, pendingDraftsCount)),
            h('button', {
              type: 'button',
              className: `novel-btn-sm${historyState.open ? ' novel-btn-accent' : ''}`,
              onClick: () => (historyState.open ? onCloseHistory() : onOpenHistory(chapterDraft.id)),
            }, h(StudioIcon, { name: 'history', size: 12 }), t('historyDiff')),
            h('button', {
              type: 'button',
              className: 'novel-btn-sm',
              onClick: async () => {
                if (!(await ensureSavedForAction())) return
                onReviewChapter(chapterDraft.id)
              },
            }, h(StudioIcon, { name: 'shieldCheck', size: 12 }), t('reviewChapter')),
            h('button', {
              type: 'button',
              className: 'novel-btn-sm',
              title: chapterDraft.locked ? t('unlockChapter') : t('lockChapter'),
              onClick: () => onToggleLock(chapterDraft.id, !chapterDraft.locked),
            }, h(StudioIcon, { name: chapterDraft.locked ? 'lock' : 'unlock', size: 12 }), chapterDraft.locked ? t('unlockChapter') : t('lockChapter')),
            h('button', {
              type: 'button',
              className: 'novel-btn-sm novel-danger-btn',
              title: t('delete'),
              disabled: Boolean(chapterDraft.locked),
              onClick: () => onDeleteChapter(chapterDraft.id),
            }, h(StudioIcon, { name: 'trash', size: 12 })),
          ),

          localStorageErr && h('div', { className: 'novel-notice novel-error', role: 'alert' },
            h('span', { className: 'novel-inline' }, h(StudioIcon, { name: 'alert', size: 14 }), t('localDraftSaveFailed')),
          ),
          formatNotice && h('div', { className: 'novel-notice novel-ok', role: 'status' },
            h('span', { className: 'novel-inline' }, h(StudioIcon, { name: 'sparkles', size: 13 }), t('formatApplied')),
            h('button', { type: 'button', className: 'novel-icon-btn', onClick: () => setFormatNotice(false) }, h(StudioIcon, { name: 'x', size: 12 })),
          ),
          chapterDraft.locked && h('div', { className: 'novel-notice novel-error' },
            h('span', { className: 'novel-inline' }, h(StudioIcon, { name: 'lock', size: 14 }), t('lockedNotice')),
            h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => onToggleLock(chapterDraft.id, false) },
              h(StudioIcon, { name: 'unlock', size: 12 }), t('unlockChapter'),
            ),
          ),

          showFind && h('div', { className: 'novel-find-bar' },
            h('input', { value: findText, onChange: e => setFindText(e.target.value), placeholder: t('findPlaceholder') }),
            h('input', { value: replaceText, onChange: e => setReplaceText(e.target.value), placeholder: t('replacePlaceholder') }),
            h('span', { className: 'novel-badge novel-num' }, `${findMatches} ${t('matchCount')}`),
            h('button', { type: 'button', className: 'novel-btn-sm', disabled: !findMatches || chapterDraft.locked, onClick: handleReplaceOne }, t('replaceOne')),
            h('button', { type: 'button', className: 'novel-btn-sm', disabled: !findMatches || chapterDraft.locked, onClick: handleReplaceAll }, t('replaceAll')),
            h('button', { type: 'button', className: 'novel-icon-btn', onClick: () => setShowFind(false) }, h(StudioIcon, { name: 'x', size: 12 })),
          ),

          h('div', { className: 'novel-form', 'data-testid': 'assist-bar' },
            h('div', { className: 'novel-card-head' },
              h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'sparkles', size: 14 }), t('assistTitle')),
              h('div', { className: 'novel-actions' },
                h('button', { type: 'button', className: 'novel-btn-sm', disabled: Boolean(assistBusy), onClick: () => runAssist('continue') },
                  assistBusy === 'continue' ? t('assistBusy') : t('assistContinue')),
                h('button', { type: 'button', className: 'novel-btn-sm', disabled: Boolean(assistBusy) || !selectedProse.trim(), onClick: () => runAssist('expand') },
                  assistBusy === 'expand' ? t('assistBusy') : t('assistExpand')),
                h('button', { type: 'button', className: 'novel-btn-sm', disabled: Boolean(assistBusy), onClick: () => runAssist('polish') },
                  assistBusy === 'polish' ? t('assistBusy') : t('assistPolish')),
                h('button', { type: 'button', className: 'novel-btn-sm', disabled: Boolean(assistBusy), onClick: () => runAssist('review') },
                  assistBusy === 'review' ? t('assistBusy') : t('assistReview')),
              ),
            ),
            h('input', {
              value: assistInstruction,
              onChange: e => setAssistInstruction(e.target.value),
              placeholder: t('assistInstructionPlaceholder'),
            }),
            assistError && h('div', { className: 'novel-notice novel-error', role: 'alert' }, assistError),
            assistNotice && h('div', { className: 'novel-notice novel-ok', role: 'status' }, assistNotice),
          ),

          showReplace && h('div', { className: 'novel-form', 'data-testid': 'replace-panel' },
            h('div', { className: 'novel-card-head' },
              h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'book', size: 14 }), t('replaceWholeBook')),
              h('div', { className: 'novel-segmented' },
                h('button', { type: 'button', className: !replaceWhole ? 'active' : '', onClick: () => { setReplaceWhole(false); setReplacePreview(null) } }, t('replaceCurrentChapter')),
                h('button', { type: 'button', className: replaceWhole ? 'active' : '', onClick: () => { setReplaceWhole(true); setReplacePreview(null) } }, t('replaceWholeBookScope')),
              ),
            ),
            h('div', { className: 'novel-grid' },
              h('label', { className: 'novel-field' }, t('findPlaceholder'),
                h('input', { value: replaceFind, onChange: e => { setReplaceFind(e.target.value); setReplacePreview(null) } }),
              ),
              h('label', { className: 'novel-field' }, t('replacePlaceholder'),
                h('input', { value: replaceWith, onChange: e => { setReplaceWith(e.target.value); setReplacePreview(null) } }),
              ),
            ),
            h('div', { className: 'novel-card-head' },
              h('label', { className: 'novel-check' },
                h('input', { type: 'checkbox', checked: replaceCase, onChange: e => { setReplaceCase(e.target.checked); setReplacePreview(null) } }),
                t('replaceCaseSensitive'),
              ),
              h('div', { className: 'novel-actions' },
                h('button', { type: 'button', className: 'novel-btn-sm', disabled: replaceBusy || !replaceFind, onClick: previewReplace },
                  h(StudioIcon, { name: 'eye', size: 12 }), replaceBusy ? t('loading') : t('replacePreviewBtn')),
                h('button', { type: 'button', className: 'novel-primary novel-btn-sm', disabled: replaceBusy || !replacePreview || !replacePreview.chapters?.some(c => c.changed), onClick: commitReplace },
                  h(StudioIcon, { name: 'check', size: 12 }), t('replaceCommitBtn')),
              ),
            ),
            replaceError && h('div', { className: 'novel-notice novel-error', role: 'alert' }, replaceError),
            replaceNotice && h('div', { className: 'novel-notice novel-ok', role: 'status' }, replaceNotice),
            replacePreview && h('div', { className: 'novel-subcard', 'data-testid': 'replace-preview' },
              h('div', { className: 'novel-chips' },
                h(Badge, { tone: 'info' }, format('replaceHits', { n: replacePreview.totalHits })),
                h(Badge, null, `${t('replaceChapters')}: ${replacePreview.totalChapters}`),
              ),
              !replacePreview.chapters?.length
                ? h('small', { className: 'novel-muted' }, t('replaceNoHits'))
                : h('div', { className: 'novel-stack-sm' }, replacePreview.chapters.map(ch => h('div', { key: ch.chapterId, className: 'novel-subcard' },
                    h('div', { className: 'novel-chips' },
                      h('strong', null, ch.title || ch.chapterId),
                      h(Badge, { tone: 'ok' }, format('replaceHits', { n: ch.hits })),
                      ch.skippedHits > 0 && h(Badge, { tone: 'warn' }, `${t('replaceSkippedProtected')} ${ch.skippedHits}`),
                    ),
                    (ch.snippets || []).map((sn, i) => h('small', { key: i, className: 'novel-muted' }, `…${sn}…`)),
                  ))),
              replacePreview.skipped?.length > 0 && h('div', { className: 'novel-stack-sm' },
                h('strong', { className: 'novel-section-label' }, t('replaceSkipped')),
                replacePreview.skipped.map((sk, i) => h('div', { key: i, className: 'novel-chips' },
                  h('small', null, sk.title || sk.chapterId),
                  h(Badge, { tone: 'warn' }, sk.reason === 'LOCKED' ? t('replaceSkippedLocked') : t('replaceSkippedProtected')),
                  h('small', { className: 'novel-muted' }, format('replaceHits', { n: sk.hits || 0 })),
                )),
              ),
            ),
          ),

          showGuide && h('div', { className: 'novel-form', 'data-testid': 'guide-panel' },
            h('div', { className: 'novel-card-head' },
              h('div', { className: 'novel-stack-sm' },
                h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'compass', size: 14 }), t('guideTitle')),
                h('small', { className: 'novel-muted' }, t('guideHint')),
              ),
              h('div', { className: 'novel-actions' },
                h('button', { type: 'button', className: 'novel-btn-sm', disabled: guideBusy === 'load', onClick: loadGuide }, t('guideRefresh')),
                h('button', { type: 'button', className: 'novel-btn-sm novel-danger-btn', disabled: Boolean(guideBusy), onClick: resetGuide }, t('guideReset')),
              ),
            ),
            guideError && h('div', { className: 'novel-notice novel-error', role: 'alert' }, guideError),
            guide && h('div', { className: 'novel-stack-sm' },
              h('div', { className: 'novel-chips' },
                h(Badge, { tone: 'info' }, `${t('guideCurrent')}: ${(guide.steps?.find(st => st.id === guide.currentStep)?.label) || guide.currentStep}`),
                h(Badge, null, `${guide.chapter?.words || 0} 字`),
                guide.chapter?.locked && h(Badge, { tone: 'warn' }, t('statusLocked')),
                guide.outline?.unresolvedThreads > 0 && h(Badge, { tone: 'warn' }, `${t('type_thread')}: ${guide.outline.unresolvedThreads}`),
              ),
              guide.steps?.map(st => h('div', { key: st.id, className: 'novel-subcard', 'data-guide-step': st.id },
                h('div', { className: 'novel-card-head' },
                  h('div', { className: 'novel-chips' },
                    h(Badge, { tone: st.done ? 'ok' : 'idle' }, st.done ? t('guideStepDone') : t('guideStepTodo')),
                    h('strong', null, st.label),
                  ),
                  h('div', { className: 'novel-actions' },
                    st.id === 'finalize'
                      ? h('button', { type: 'button', className: 'novel-primary novel-btn-sm', disabled: Boolean(guideBusy) || !guide.chapter?.words, onClick: () => runGuideStep('finalize') }, t('guideFinalize'))
                      : h('button', { type: 'button', className: 'novel-btn-sm', disabled: Boolean(guideBusy) || (st.id === 'draft' || st.id === 'polish') && guide.chapter?.locked, onClick: () => runGuideStep(st.id) }, guideBusy === st.id ? t('assistBusy') : t('guideRunStep')),
                  ),
                ),
                (st.warnings || []).map((w, i) => h('small', { key: i, className: 'novel-muted' }, w)),
              )),
              guide.outline?.titles?.length > 0 && h('small', { className: 'novel-muted' }, `${t('navPlot')}: ${guide.outline.titles.join(' / ')}`),
              guide.context?.promptPreview && h('details', { className: 'novel-subcard' },
                h('summary', null, t('navChapters')),
                h('pre', { className: 'novel-ai-prompt', style: { margin: '6px 0 0', maxHeight: '200px', overflow: 'auto' } }, guide.context.promptPreview),
              ),
              guideReport && h('div', { className: 'novel-subcard', 'data-testid': 'guide-report' },
                h('strong', { className: 'novel-section-label' }, t('guideReportLabel')),
                h('pre', { className: 'novel-ai-prompt', style: { margin: 0, whiteSpace: 'pre-wrap' } }, guideReport),
              ),
            ),
          ),

          showNotes && h('div', { className: 'novel-grid' },
            h('label', { className: 'novel-field' },
              t('chapterSummaryLabel'),
              h('textarea', {
                rows: 2,
                disabled: Boolean(chapterDraft.locked),
                value: chapterDraft.summary || '',
                onChange: e => onUpdateDraft({ summary: e.target.value }),
                placeholder: t('chapterSummaryPlaceholder'),
              }),
            ),
            h('label', { className: 'novel-field' },
              t('chapterNotesLabel'),
              h('textarea', {
                rows: 2,
                disabled: Boolean(chapterDraft.locked),
                value: chapterDraft.notes || '',
                onChange: e => onUpdateDraft({ notes: e.target.value }),
                placeholder: t('chapterNotesPlaceholder'),
              }),
            ),
          ),

          showProtect && h('section', { className: 'novel-protect-panel', 'data-testid': 'protected-spans-panel' },
            h('div', { className: 'novel-card-head' },
              h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'shield', size: 14 }), t('protectTitle')),
              h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => setShowProtect(false) }, h(StudioIcon, { name: 'x', size: 12 }), t('close')),
            ),
            h('div', { className: 'novel-row' },
              h('input', {
                className: 'novel-num-input',
                type: 'number',
                min: 0,
                value: protectStart,
                onChange: e => setProtectStart(e.target.value),
                'aria-label': t('protectStartLabel'),
              }),
              h('span', { className: 'novel-muted' }, '→'),
              h('input', {
                className: 'novel-num-input',
                type: 'number',
                min: 1,
                value: protectEnd,
                onChange: e => setProtectEnd(e.target.value),
                'aria-label': t('protectEndLabel'),
              }),
              h('input', {
                style: { flex: 1, minWidth: '140px' },
                value: protectLabel,
                onChange: e => setProtectLabel(e.target.value),
                placeholder: t('protectLabelPlaceholder'),
              }),
              selRange.end > selRange.start && h('button', {
                type: 'button',
                className: 'novel-btn-sm novel-btn-accent',
                onClick: () => {
                  const nextSpans = [...protectedSpans, { start: selRange.start, end: selRange.end, ...(protectLabel.trim() ? { label: protectLabel.trim() } : {}) }]
                  onProtectChapter && onProtectChapter(chapterDraft.id, nextSpans)
                  setProtectLabel('')
                },
              }, `${t('protectAddSel')} [${selRange.start}, ${selRange.end}]`),
              h('button', {
                type: 'button',
                className: 'novel-primary novel-btn-sm',
                onClick: () => {
                  const st = Number(protectStart)
                  const en = Number(protectEnd)
                  if (!Number.isInteger(st) || !Number.isInteger(en) || en <= st) return
                  const nextSpans = [...protectedSpans, { start: st, end: en, ...(protectLabel.trim() ? { label: protectLabel.trim() } : {}) }]
                  onProtectChapter && onProtectChapter(chapterDraft.id, nextSpans)
                  setProtectLabel('')
                },
              }, h(StudioIcon, { name: 'plus', size: 12 }), t('protectAddRange')),
            ),
            !protectedSpans.length
              ? h('small', { className: 'novel-muted' }, t('protectEmpty'))
              : h('div', { className: 'novel-stack-sm' }, protectedSpans.map((sp, idx) => {
                  const snippet = Array.from(currentText).slice(sp.start, sp.end).join('').slice(0, 72)
                  return h('div', { key: `${sp.start}-${sp.end}-${idx}`, className: 'novel-subcard' },
                    h('div', { className: 'novel-card-head' },
                      h('div', { className: 'novel-chips' },
                        h(Badge, { tone: 'info' }, `[${sp.start}, ${sp.end}]`),
                        sp.label && h('strong', null, sp.label),
                      ),
                      h('button', {
                        type: 'button',
                        className: 'novel-btn-sm novel-danger-btn',
                        onClick: () => {
                          const nextSpans = protectedSpans.filter((_, i) => i !== idx)
                          onProtectChapter && onProtectChapter(chapterDraft.id, nextSpans)
                        },
                      }, h(StudioIcon, { name: 'trash', size: 11 })),
                    ),
                    snippet && h('small', { className: 'novel-muted' }, `“${snippet}”`),
                  )
                })),
          ),

          h('textarea', {
            key: `${bookId}:${chapterDraft.id}`,
            className: 'novel-editor-textarea',
            value: chapterDraft.text || '',
            readOnly: Boolean(chapterDraft.locked),
            onChange: e => { setFormatNotice(false); onUpdateDraft({ text: e.target.value }) },
            onPaste: handleProsePaste,
            onSelect: handleProseSelect,
            onMouseUp: handleProseSelect,
            onKeyUp: handleProseSelect,
            placeholder: t('prosePlaceholder'),
          }),
        ),

        // Candidate Drafts & Multi-Branch Trials Drawer (F05/F07/F08/F15)
        showDrafts && h('section', { className: 'novel-draft-drawer', 'data-testid': 'drafts-drawer' },
          h('div', { className: 'novel-card-head' },
            h('strong', { className: 'novel-inline' },
              h(StudioIcon, { name: 'gitDiff', size: 15 }),
              t('draftsTitle'),
              h('span', { className: 'novel-count novel-num' }, allDrafts.length),
            ),
            h('div', { className: 'novel-actions' },
              h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => onLoadDrafts && onLoadDrafts() },
                h(StudioIcon, { name: 'refresh', size: 12 }), t('refresh'),
              ),
              h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => setShowDrafts(false) },
                h(StudioIcon, { name: 'x', size: 12 }), t('close'),
              ),
            ),
          ),

          // Propose Current Editor as Candidate Draft
          h('div', { className: 'novel-row' },
            h('input', {
              style: { flex: 1, minWidth: '150px' },
              value: proposeTitle,
              onChange: e => setProposeTitle(e.target.value),
              placeholder: t('draftTitlePlaceholder'),
            }),
            h('input', {
              style: { width: '160px' },
              value: proposeBranch,
              onChange: e => setProposeBranch(e.target.value),
              placeholder: t('draftBranchPlaceholder'),
            }),
            h('button', {
              type: 'button',
              className: 'novel-primary novel-btn-sm',
              disabled: !currentText.trim(),
              onClick: async () => {
                if (!onProposeDraft) return
                const ok = await onProposeDraft({
                  title: proposeTitle.trim() || `${chapterDraft.title || chapterDraft.id} 候选稿`,
                  ...(proposeBranch.trim() ? { branchLabel: proposeBranch.trim() } : {}),
                  changes: [{
                    targetType: 'chapter',
                    chapterId: chapterDraft.id,
                    title: chapterDraft.title,
                    volume: Number(chapterDraft.volume) || 1,
                    order: Number(chapterDraft.order) || 1,
                    text: currentText,
                    mode: 'replace',
                  }],
                })
                if (ok) { setProposeTitle(''); setProposeBranch('') }
              },
            }, h(StudioIcon, { name: 'plus', size: 12 }), t('draftProposeBtn')),
          ),

          // Status Filter + Multi-Branch Compare Trigger
          h('div', { className: 'novel-head-bar' },
            h('div', { className: 'novel-group-bar' },
              ['all', 'pending', 'approved', 'rejected', 'superseded'].map(st => h('button', {
                key: st,
                type: 'button',
                className: `novel-pill${draftFilter === st ? ' active' : ''}`,
                onClick: () => setDraftFilter(st),
              }, st === 'all' ? t('draftFilterAll') : t(`draftStatus_${st}`))),
            ),
            compareIds.length >= 2 && h('button', {
              type: 'button',
              className: 'novel-primary novel-btn-sm',
              onClick: () => onCompareDrafts && onCompareDrafts(compareIds),
            }, h(StudioIcon, { name: 'gitBranch', size: 12 }), t('draftCompareBtn').replace('{n}', String(compareIds.length))),
          ),

          // Multi-Branch Comparison Result
          draftsState?.compareResult && h('div', { className: 'novel-accent-card', 'data-testid': 'draft-compare-result' },
            h('div', { className: 'novel-card-head' },
              h('div', { className: 'novel-chips' },
                h('strong', null, t('draftCompareTitle')),
                h(Badge, { tone: draftsState.compareResult.sameBase ? 'ok' : 'warn' },
                  draftsState.compareResult.sameBase ? t('draftSameBase') : t('draftDiffBase'),
                ),
              ),
              h('span', { className: 'novel-muted' }, `${(draftsState.compareResult.diffs || []).length} targets`),
            ),
            (draftsState.compareResult.conflicts || []).length > 0
              ? h('div', { className: 'novel-chips' },
                  h('strong', { style: { fontSize: '12px' } }, `${t('draftConflictsTitle')}:`),
                  draftsState.compareResult.conflicts.map((c, idx) => h(Badge, { key: idx, tone: 'error' }, `${c.targetType}:${c.targetId} (${(c.draftIds || []).join(' vs ')})`)),
                )
              : h('small', { className: 'novel-muted' }, t('draftNoConflicts')),
            (draftsState.compareResult.diffs || []).map((d, idx) => h('div', { key: idx, className: 'novel-subcard' },
              h('strong', null, `${d.targetType}: ${d.targetId}`),
              h('div', { className: 'novel-grid' }, (d.branches || []).map((b, bi) => h('div', { key: bi, className: 'novel-stack-sm' },
                h('div', { className: 'novel-chips' },
                  h(Badge, { tone: 'info' }, b.branchLabel || b.draftId),
                  h(Badge, null, b.op),
                ),
                b.text && h('pre', { style: { margin: 0, whiteSpace: 'pre-wrap', fontSize: '11.5px', maxHeight: '110px', overflow: 'auto' } }, b.text),
              ))),
            )),
          ),

          !filteredDrafts.length
            ? h('small', { className: 'novel-muted' }, t('draftEmpty'))
            : h('div', { className: 'novel-split' },
                // Draft List
                h('div', { className: 'novel-split-list' }, filteredDrafts.map((d) => {
                  const isSelected = activeDraft && activeDraft.id === d.id
                  const checkedCompare = compareIds.includes(d.id)
                  const stTone = d.status === 'approved' ? 'ok' : d.status === 'rejected' ? 'error' : d.status === 'superseded' ? 'idle' : 'warn'
                  return h('article', {
                    key: d.id,
                    className: `novel-record-item${isSelected ? ' active' : ''}`,
                    'data-draft-id': d.id,
                  },
                    h('div', { className: 'novel-card-head' },
                      h('label', { className: 'novel-check', style: { flex: 1, minWidth: 0 } },
                        h('input', { type: 'checkbox', checked: checkedCompare, onChange: () => toggleCompareDraft(d.id) }),
                        h('strong', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'pointer' }, onClick: () => { setSelectedDraftId(d.id); setPartialIds([]); setRewriteOpen(false) } }, d.title || d.id),
                      ),
                      h(Badge, { tone: stTone }, t(`draftStatus_${d.status}`) || d.status),
                    ),
                    h('div', { className: 'novel-chips' },
                      d.branchLabel && h(Badge, { tone: 'info' }, d.branchLabel),
                      h('span', { className: 'novel-meta-tag' }, `${t('draftBaselineLabel')} v${d.baseline ?? 0}`),
                      d.stale && h(Badge, { tone: 'error' }, t('draftStaleBadge')),
                    ),
                    h('div', { className: 'novel-actions' },
                      h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => { setSelectedDraftId(d.id); setPartialIds([]); setRewriteOpen(false) } }, t('openInRecords')),
                    ),
                  )
                })),

                // Active Draft Detail: Prose + Memory 4-Column Diff & Author Actions
                activeDraft && h('div', { className: 'novel-split-detail', 'data-testid': 'active-draft-inspector' },
                  h('div', { className: 'novel-card' },
                    h('div', { className: 'novel-card-head' },
                      h('div', { className: 'novel-chips' },
                        h('strong', null, activeDraft.title || activeDraft.id),
                        h('span', { className: 'novel-id-inline' }, activeDraft.id),
                        activeDraft.branchLabel && h(Badge, { tone: 'info' }, activeDraft.branchLabel),
                        activeDraft.stale && h(Badge, { tone: 'error' }, t('draftStaleBadge')),
                      ),
                      h(Badge, { tone: activeDraft.status === 'approved' ? 'ok' : activeDraft.status === 'rejected' ? 'error' : 'warn' }, t(`draftStatus_${activeDraft.status}`) || activeDraft.status),
                    ),
                    (activeDraft.parentDraftId || (activeDraft.dependencies && activeDraft.dependencies.length > 0)) && h('div', { className: 'novel-chips' },
                      activeDraft.parentDraftId && h('span', { className: 'novel-meta-tag' }, `${t('draftParentLabel')}: ${activeDraft.parentDraftId}`),
                      activeDraft.dependencies?.length > 0 && h('span', { className: 'novel-meta-tag' }, `${t('draftDepsLabel')}: ${activeDraft.dependencies.join(', ')}`),
                    ),
                    Array.isArray(activeDraft.conflicts) && activeDraft.conflicts.length > 0 && h('div', { className: 'novel-stack-sm' },
                      activeDraft.conflicts.map((c, idx) => h('div', { key: idx, className: 'novel-notice novel-error' },
                        h('span', { className: 'novel-inline' }, h(StudioIcon, { name: 'alert', size: 13 }), `${c.code}: ${c.message}`),
                      )),
                    ),

                    // Prose Diffs with Partial Adoption Checkboxes
                    Array.isArray(activeDraft.proseDiffs) && activeDraft.proseDiffs.length > 0 && h('div', { className: 'novel-stack-sm' },
                      h('strong', { className: 'novel-section-label' }, `${t('draftProseDiffs')} (${activeDraft.proseDiffs.length})`),
                      activeDraft.proseDiffs.map((pd) => h('div', { key: pd.itemId, className: 'novel-stack-sm' },
                        h('label', { className: 'novel-check' },
                          h('input', {
                            type: 'checkbox',
                            checked: partialIds.includes(pd.itemId),
                            disabled: activeDraft.status !== 'pending',
                            onChange: () => togglePartialItem(pd.itemId),
                          }),
                          h('strong', null, `${pd.title || pd.chapterId}`),
                          h(Badge, null, pd.op),
                        ),
                        h(DiffTable, {
                          beforeText: pd.beforeText ?? '',
                          afterText: pd.afterText ?? '',
                          oldLabel: `${t('diffOldCol')} (v${activeDraft.baseline ?? 0})`,
                          newLabel: `${pd.title || pd.chapterId} (${activeDraft.branchLabel || activeDraft.id})`,
                          t,
                        }),
                      )),
                    ),

                    // Memory & Record Diffs with Partial Adoption Checkboxes
                    Array.isArray(activeDraft.recordDiffs) && activeDraft.recordDiffs.length > 0 && h('div', { className: 'novel-stack-sm' },
                      h('strong', { className: 'novel-section-label' }, `${t('draftMemoryDiffs')} (${activeDraft.recordDiffs.length})`),
                      activeDraft.recordDiffs.map((rd) => {
                        const beforeTxt = rd.targetType === 'memoryMd'
                          ? (rd.before ?? '')
                          : (rd.before ? `${rd.before.title || ''}\n${rd.before.text || ''}` : '')
                        const afterTxt = rd.targetType === 'memoryMd'
                          ? (rd.after ?? '')
                          : (rd.after ? `${rd.after.title || ''}\n${rd.after.text || ''}` : '')
                        return h('div', { key: rd.itemId, className: 'novel-stack-sm' },
                          h('label', { className: 'novel-check' },
                            h('input', {
                              type: 'checkbox',
                              checked: partialIds.includes(rd.itemId),
                              disabled: activeDraft.status !== 'pending',
                              onChange: () => togglePartialItem(rd.itemId),
                            }),
                            h('span', { className: 'novel-type-pill' }, rd.recordType || rd.targetType),
                            h('strong', null, rd.title || rd.targetId),
                            h(Badge, null, rd.op),
                          ),
                          h(DiffTable, {
                            beforeText: beforeTxt,
                            afterText: afterTxt,
                            oldLabel: t('diffOldCol'),
                            newLabel: t('diffNewCol'),
                            t,
                          }),
                        )
                      }),
                    ),

                    // Author Governance Controls (Pending Drafts)
                    activeDraft.status === 'pending' && h('div', { className: 'novel-stack-sm' },
                      h('div', { className: 'novel-row' },
                        h('input', {
                          style: { flex: 1, minWidth: '150px' },
                          value: rejectReason,
                          onChange: e => setRejectReason(e.target.value),
                          placeholder: t('draftRejectReasonPlaceholder'),
                        }),
                        activeDraft.dependencies?.length > 0 && h('label', { className: 'novel-check' },
                          h('input', { type: 'checkbox', checked: dropDeps, onChange: e => setDropDeps(e.target.checked) }),
                          t('draftDropDepsLabel'),
                        ),
                      ),
                      h('div', { className: 'novel-actions' },
                        h('button', {
                          type: 'button',
                          className: 'novel-primary novel-btn-sm',
                          onClick: async () => {
                            if (!onApproveDraft) return
                            await onApproveDraft(activeDraft.id, partialIds.length ? partialIds : undefined)
                            setPartialIds([])
                          },
                        }, h(StudioIcon, { name: 'check', size: 12 }), partialIds.length ? t('draftApproveSelected').replace('{n}', String(partialIds.length)) : t('draftApproveAll')),
                        h('button', {
                          type: 'button',
                          className: 'novel-btn-sm novel-danger-btn',
                          onClick: () => { onRejectDraft && onRejectDraft(activeDraft.id, rejectReason.trim() || undefined); setRejectReason('') },
                        }, h(StudioIcon, { name: 'x', size: 12 }), t('draftRejectBtn')),
                        h('button', {
                          type: 'button',
                          className: 'novel-btn-sm novel-btn-accent',
                          onClick: () => {
                            setRewriteOpen(v => !v)
                            if (!rewriteText && activeDraft.proseDiffs?.[0]?.afterText) setRewriteText(activeDraft.proseDiffs[0].afterText)
                          },
                        }, h(StudioIcon, { name: 'pen', size: 12 }), t('draftRewriteBtn')),
                        h('button', {
                          type: 'button',
                          className: 'novel-btn-sm',
                          onClick: () => onRebaseDraft && onRebaseDraft(activeDraft.id, dropDeps),
                        }, h(StudioIcon, { name: 'rotateCcw', size: 12 }), t('draftRebaseBtn')),
                      ),
                      rewriteOpen && h('div', { className: 'novel-stack-sm' },
                        h('textarea', {
                          rows: 4,
                          value: rewriteText,
                          onChange: e => setRewriteText(e.target.value),
                          placeholder: t('draftRewriteTextPlaceholder'),
                        }),
                        h('div', { className: 'novel-actions' },
                          h('button', {
                            type: 'button',
                            className: 'novel-primary novel-btn-sm',
                            disabled: !rewriteText.trim(),
                            onClick: async () => {
                              const firstChg = activeDraft.proseDiffs?.[0]
                              const nextChanges = firstChg
                                ? [{ targetType: 'chapter', chapterId: firstChg.chapterId, title: firstChg.title, text: rewriteText, mode: 'replace' }]
                                : [{ targetType: 'chapter', chapterId: chapterDraft.id, title: chapterDraft.title, text: rewriteText, mode: 'replace' }]
                              const ok = await (onRewriteDraft && onRewriteDraft(activeDraft.id, nextChanges, rejectReason.trim() || undefined, activeDraft.branchLabel || undefined))
                              if (ok) { setRewriteOpen(false); setRewriteText('') }
                            },
                          }, t('draftRewriteSubmit')),
                          h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => setRewriteOpen(false) }, t('cancel')),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
        ),

        historyState.open && h(HistoryDrawer, {
          key: chapterDraft.id,
          title: `${t('historyTitle')} · ${chapterDraft.title || chapterDraft.id}`,
          revisions: historyState.revisions,
          loading: historyState.loading,
          rolling: historyState.rolling,
          currentText: chapterDraft.text || '',
          onRollback: (revId) => onRollbackChapter(chapterDraft.id, revId),
          onClose: onCloseHistory,
          t,
        }),

        h('details', {
          className: 'novel-context-drawer',
          open: linkedOutlines.length > 0 || linkedMemories.length > 0,
          'data-testid': 'context-drawer',
        },
          h('summary', null,
            h('span', { className: 'novel-inline' }, h(StudioIcon, { name: 'bookmark', size: 14 }), t('contextDrawerTitle')),
            h('span', { className: 'novel-chips' },
              h(Badge, null, `${t('linkedOutline')} ${linkedOutlines.length}`),
              h(Badge, { tone: linkedMemories.some(m => m.type === 'thread' && !m.resolved) ? 'pending' : 'idle' },
                `${t('linkedMemories')} ${linkedMemories.length}`,
              ),
            ),
          ),
          h('div', { className: 'novel-grid' },
            h('section', { className: 'novel-subcard' },
              h('strong', null, `${t('linkedOutline')} (${linkedOutlines.length})`),
              !linkedOutlines.length
                ? h('small', { className: 'novel-muted' }, t('noLinkedOutline'))
                : linkedOutlines.map((outline) => {
                    const goal = recField(outline, 'goal')
                    const conflictVal = recField(outline, 'conflict')
                    const turn = recField(outline, 'turn')
                    const hook = recField(outline, 'hook')
                    return h('div', { key: outline.id, className: 'novel-stack-sm' },
                      h('div', { className: 'novel-card-head' },
                        h('strong', null, outline.title || outline.id),
                        h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => onOpenRecord(outline) }, t('openInRecords')),
                      ),
                      outline.text && h('p', { className: 'novel-excerpt' }, outline.text),
                      (goal || conflictVal || turn || hook) && h('div', { className: 'novel-chips' },
                        goal && h('span', { className: 'novel-meta-tag' }, `${t('fieldGoal')}: ${goal}`),
                        conflictVal && h('span', { className: 'novel-meta-tag' }, `${t('fieldConflict')}: ${conflictVal}`),
                        turn && h('span', { className: 'novel-meta-tag' }, `${t('fieldTurn')}: ${turn}`),
                        hook && h('span', { className: 'novel-meta-tag is-accent' }, `${t('fieldHook')}: ${hook}`),
                      ),
                    )
                  }),
            ),
            h('section', { className: 'novel-subcard' },
              h('strong', null, `${t('linkedMemories')} (${linkedMemories.length})`),
              !linkedMemories.length
                ? h('small', { className: 'novel-muted' }, t('noLinkedMemories'))
                : linkedMemories.map((mem) => h('div', { key: mem.id, className: 'novel-stack-sm' },
                    h('div', { className: 'novel-card-head' },
                      h('span', { className: 'novel-chips' },
                        h('span', { className: 'novel-type-pill' }, t(`type_${mem.type}`)),
                        mem.type === 'thread' && h(Badge, { tone: mem.resolved ? 'ok' : 'warn' }, t(mem.resolved ? 'resolved' : 'unresolved')),
                        h('strong', null, mem.title || mem.id),
                      ),
                      h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => onOpenRecord(mem) }, t('openInRecords')),
                    ),
                    mem.text && h('p', { className: 'novel-excerpt' }, mem.text),
                    mem.quote && h('blockquote', { className: 'novel-quote-block novel-quote-sm' }, `“${mem.quote}”`),
                  )),
            ),
          ),
        ),
      )
    }

    // ─── View 2: Character Management & Interactive SVG Graph (characters) ───

    function CharactersView({
      bookId,
      sessionId,
      records,
      chapters,
      characterGraph,
      saving,
      recordHistory,
      focus,
      createTrigger,
      onSaveRecord,
      onDeleteRecord,
      onOpenRecordHistory,
      onCloseRecordHistory,
      onRollbackRecord,
      onRefreshBook,
      onNotify,
      t,
    }) {
      const [subTab, setSubTab] = useState('profiles')
      const [affinityFilter, setAffinityFilter] = useState('all')
      const [categoryFilter, setCategoryFilter] = useState('all')
      const [query, setQuery] = useState('')
      const [selectedNodeId, setSelectedNodeId] = useState(null)
      const [editing, setEditing] = useState(null)
      // Appended slots (6+): F27 Character Interview
      const [itvCharId, setItvCharId] = useState('')
      const [itvChapterId, setItvChapterId] = useState('')
      const [itvYear, setItvYear] = useState('')
      const [itvQuestion, setItvQuestion] = useState('')
      const [itvAnswer, setItvAnswer] = useState('')
      const [itvAdoptType, setItvAdoptType] = useState('outline')
      const [itvState, setItvState] = useState({ loading: false, turns: [], lastContext: null, lastExcluded: null })
      const lastFocusToken = useRef(0)
      const lastCreateTrigger = useRef(0)

      const graph = characterGraph || deriveFallbackCharacterGraph(records)
      const nodes = Array.isArray(graph.nodes) ? graph.nodes : []
      const edges = Array.isArray(graph.edges) ? graph.edges : []
      const characterRecords = (records || []).filter(r => r.type === 'character')
      const relationRecords = (records || []).filter(r => r.type === 'relation')
      const recordById = new Map((records || []).map(r => [r.id, r]))

      useEffect(() => {
        if (!focus || focus.view !== 'characters' || focus.token === lastFocusToken.current) return
        lastFocusToken.current = focus.token
        if (focus.subTab) setSubTab(focus.subTab)
        if (focus.recordId) {
          const target = recordById.get(focus.recordId)
          if (target?.type === 'character') {
            setSelectedNodeId(target.id)
            setEditing(target)
          } else if (target?.type === 'relation') {
            setSubTab('graph')
            setEditing(target)
          }
        }
      }, [focus?.token])

      useEffect(() => {
        if (!createTrigger || createTrigger === lastCreateTrigger.current) return
        lastCreateTrigger.current = createTrigger
        setEditing({ type: subTab === 'graph' ? 'relation' : 'character' })
      }, [createTrigger])

      async function loadInterviews(filterCharId) {
        if (!bookId) return
        setItvState(prev => ({ ...prev, loading: true }))
        const res = await apiCall('interview.list', { bookId, ...(filterCharId ? { characterId: filterCharId } : {}) }, sessionId)
        if (!res.ok) {
          setItvState(prev => ({ ...prev, loading: false }))
          onNotify && onNotify(res.message || t('errNetwork'), 'error')
          return
        }
        setItvState(prev => ({ ...prev, loading: false, turns: res.data?.turns || [] }))
      }

      useEffect(() => {
        if (subTab === 'interview' && bookId) loadInterviews(itvCharId || undefined)
      }, [subTab, bookId, itvCharId])

      async function handleAskInterview(e) {
        if (e && e.preventDefault) e.preventDefault()
        const targetChar = itvCharId || nodes[0]?.id || ''
        if (!bookId || !targetChar || !itvQuestion.trim()) return
        setItvState(prev => ({ ...prev, loading: true }))
        const parsedYear = parseFiniteNumber(itvYear)
        const res = await apiCall('interview.ask', {
          bookId,
          characterId: targetChar,
          ...(itvChapterId ? { chapterId: itvChapterId } : {}),
          ...(parsedYear !== null ? { timelineYear: parsedYear } : {}),
          question: itvQuestion.trim(),
          ...(itvAnswer.trim() ? { answer: itvAnswer.trim() } : {}),
        }, sessionId)
        if (!res.ok) {
          setItvState(prev => ({ ...prev, loading: false }))
          onNotify && onNotify(res.message || t('errNetwork'), 'error')
          return
        }
        setItvQuestion('')
        setItvAnswer('')
        setItvState(prev => ({
          ...prev,
          loading: false,
          lastContext: res.data?.knownContext || null,
          lastExcluded: res.data?.excludedCount ?? 0,
        }))
        await loadInterviews(itvCharId || undefined)
      }

      async function handleAdoptInterview(turnId) {
        if (!bookId || !turnId) return
        const res = await apiCall('interview.adopt', { bookId, turnId, targetType: itvAdoptType }, sessionId)
        if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
        onNotify && onNotify(t('interviewAdoptSuccess'), 'ok')
        await loadInterviews(itvCharId || undefined)
        onRefreshBook && onRefreshBook()
      }

      const nodeById = new Map(nodes.map(n => [n.id, n]))
      const filteredNodes = nodes.filter((n) => {
        if (!query.trim()) return true
        const q = query.trim().toLowerCase()
        const hay = `${n.id} ${n.name} ${n.alias} ${n.role} ${n.appearance} ${n.personality} ${n.backstory} ${n.motivation} ${(n.tags || []).join(' ')} ${n.text}`.toLowerCase()
        return hay.includes(q)
      })
      const edgeCategories = [...new Set(edges.map(e => String(e.category || '').trim()).filter(Boolean))]
      const filteredEdges = edges.filter(e =>
        (affinityFilter === 'all' || (e.affinity || 'neutral') === affinityFilter)
        && (categoryFilter === 'all' || String(e.category || '').trim() === categoryFilter),
      )

      const { positioned, posById } = computeGraphLayout(nodes, 680, 420)
      const activeNode = (selectedNodeId && nodeById.get(selectedNodeId)) || positioned[0] || null
      const activeNodeEdges = activeNode ? edges.filter(e => e.from === activeNode.id || e.to === activeNode.id) : []
      const connectedNodeIds = new Set(activeNode ? [activeNode.id, ...activeNodeEdges.flatMap(e => [e.from, e.to])] : [])

      // Group edges by pair so parallel edges curve apart cleanly
      const pairTotals = new Map()
      const pairIndex = new Map()
      for (const e of filteredEdges) {
        const key = [e.from, e.to].sort().join('|')
        pairTotals.set(key, (pairTotals.get(key) || 0) + 1)
      }

      function renderDossierDetails(node) {
        const fields = [
          ['fieldAppearance', node.appearance],
          ['fieldPersonality', node.personality],
          ['fieldBackstory', node.backstory],
          ['fieldMotivation', node.motivation],
          ['fieldGrowth', node.growth],
        ].filter(([, val]) => val && String(val).trim())
        if (!fields.length && !node.text) return null
        return h('div', { className: 'novel-char-dossier' },
          fields.map(([labelKey, val]) => h('div', { key: labelKey, className: 'novel-char-field' },
            h('small', null, t(labelKey)),
            h('span', null, val),
          )),
          node.text && h('p', null, node.text),
        )
      }

      return h('div', { className: 'novel-stack', 'data-testid': 'characters-view' },
        // Top Action Bar
        h('div', { className: 'novel-head-bar' },
          h('div', { className: 'novel-segmented' },
            h('button', {
              type: 'button',
              className: subTab === 'profiles' ? 'active' : '',
              onClick: () => setSubTab('profiles'),
            }, h(StudioIcon, { name: 'users', size: 13 }), `${t('charSubProfiles')} (${nodes.length})`),
            h('button', {
              type: 'button',
              className: subTab === 'graph' ? 'active' : '',
              onClick: () => setSubTab('graph'),
            }, h(StudioIcon, { name: 'gitBranch', size: 13 }), `${t('charSubGraph')} (${edges.length})`),
            h('button', {
              type: 'button',
              className: subTab === 'interview' ? 'active' : '',
              onClick: () => setSubTab('interview'),
            }, h(StudioIcon, { name: 'messageSquare', size: 13 }), t('charSubInterview')),
          ),
          h('div', { className: 'novel-actions' },
            subTab === 'profiles' && h('input', {
              style: { width: '175px', padding: '5px 9px', fontSize: '12.5px' },
              value: query,
              onChange: e => setQuery(e.target.value),
              placeholder: t('searchPlaceholder'),
            }),
            h('button', {
              type: 'button',
              className: 'novel-primary novel-btn-sm',
              onClick: () => setEditing({ type: 'character' }),
            }, h(StudioIcon, { name: 'plus', size: 12 }), t('newCharacter')),
            h('button', {
              type: 'button',
              className: 'novel-btn-sm novel-btn-accent',
              onClick: () => setEditing({ type: 'relation', ...(activeNode ? { fields: { endpoint1: activeNode.id, affinity: 'ally' } } : {}) }),
            }, h(StudioIcon, { name: 'link', size: 12 }), t('newRelation')),
          ),
        ),

        editing && h(RecordEditorForm, {
          key: editing.id || `new-${editing.type}-${editing.fields?.endpoint1 || ''}`,
          allowedTypes: ['character', 'relation'],
          initialRecord: editing,
          chapters,
          characters: characterRecords.length ? characterRecords : nodes,
          saving,
          onSave: async (payload) => { const ok = await onSaveRecord(payload); if (ok) setEditing(null) },
          onCancel: () => setEditing(null),
          t,
        }),

        subTab === 'profiles' && (!filteredNodes.length
          ? h('div', { className: 'novel-empty-card' },
              h(StudioIcon, { name: 'users', size: 26, className: 'novel-empty-icon' }),
              h('p', null, t('charEmpty')),
            )
          : h('div', { className: 'novel-card-grid' }, filteredNodes.map((node) => {
                  const rec = recordById.get(node.id) || { id: node.id, type: 'character', title: node.name, text: node.text, fields: node, revision: node.revision }
                  const nodeEdges = edges.filter(e => e.from === node.id || e.to === node.id)
                  const initial = Array.from(String(node.name || '?'))[0] || '?'
                  return h('article', {
                    key: node.id,
                    className: `novel-card${selectedNodeId === node.id ? ' active' : ''}`,
                  },
                    h('div', { className: 'novel-card-head' },
                      h('div', { className: 'novel-inline' },
                        h('span', { className: 'novel-char-avatar', 'aria-hidden': true }, initial),
                        h('div', { style: { display: 'grid', gap: '2px', minWidth: 0 } },
                          h('strong', { className: 'novel-record-title' }, node.name),
                          (node.alias || node.role) && h('small', { className: 'novel-muted' }, [node.alias, node.role].filter(Boolean).join(' · ')),
                        ),
                      ),
                      h('div', { className: 'novel-chips' },
                        node.age && h(Badge, null, `${node.age}`),
                        node.birthYear != null && h(Badge, { tone: 'info' }, t('charBornYear').replace('{y}', String(node.birthYear))),
                      ),
                    ),

                    renderDossierDetails(node),

                    Array.isArray(node.tags) && node.tags.length > 0 && h('div', { className: 'novel-chips' },
                      node.tags.map((tag, i) => h('span', { key: i, className: 'novel-meta-tag is-accent' }, `#${tag}`)),
                    ),

                    nodeEdges.length > 0 && h('div', { className: 'novel-chips' },
                      h('small', { className: 'novel-muted' }, `${t('linkedRelations')}:`),
                      nodeEdges.map((edge) => {
                        const otherId = edge.from === node.id ? edge.to : edge.from
                        const otherName = nodeById.get(otherId)?.name || otherId
                        const affMeta = AFFINITY_META[edge.affinity] || AFFINITY_META.neutral
                        return h('button', {
                          key: edge.id,
                          type: 'button',
                          className: 'novel-chip',
                          style: { borderColor: affMeta.color },
                          onClick: () => { setSelectedNodeId(otherId); setSubTab('graph') },
                        }, h(StudioIcon, { name: 'link', size: 11 }), `${otherName}${edge.label ? ` · ${edge.label}` : ''}`)
                      }),
                    ),

                    h('div', { className: 'novel-actions' },
                      h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => setEditing(rec) }, t('editItem')),
                      h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => { setSelectedNodeId(node.id); setSubTab('graph') } },
                        h(StudioIcon, { name: 'gitBranch', size: 12 }), t('charSubGraph'),
                      ),
                      h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => onOpenRecordHistory(rec) },
                        h(StudioIcon, { name: 'history', size: 12 }), t('historyDiff'),
                      ),
                      h('button', { type: 'button', className: 'novel-btn-sm novel-danger-btn', onClick: () => onDeleteRecord(node.id) },
                        h(StudioIcon, { name: 'trash', size: 12 }),
                      ),
                    ),
                  )
                }))),

        subTab === 'graph' && h('div', { className: 'novel-stack', 'data-testid': 'character-graph-panel' },
              // Affinity & Category Filter Bar
              h('div', { className: 'novel-head-bar' },
                h('div', { className: 'novel-group-bar' },
                  ['all', 'ally', 'rival', 'family', 'romance', 'neutral'].map((aff) => h('button', {
                    key: aff,
                    type: 'button',
                    className: `novel-pill${affinityFilter === aff ? ' active' : ''}`,
                    onClick: () => setAffinityFilter(aff),
                  }, aff === 'all' ? t('graphAllAffinities') : t(`affinity_${aff}`))),
                ),
                edgeCategories.length > 0 && h('select', {
                  style: { width: 'auto', minWidth: '120px', padding: '4px 8px', fontSize: '12px' },
                  value: categoryFilter,
                  onChange: e => setCategoryFilter(e.target.value),
                },
                  h('option', { value: 'all' }, t('graphAllCategories')),
                  edgeCategories.map(cat => h('option', { key: cat, value: cat }, cat)),
                ),
              ),

              !positioned.length
                ? h('div', { className: 'novel-empty-card' },
                    h(StudioIcon, { name: 'gitBranch', size: 26, className: 'novel-empty-icon' }),
                    h('p', null, t('graphEmpty')),
                  )
                : h('div', { className: 'novel-graph-layout' },
                    // Interactive SVG Canvas
                    h('div', { className: 'novel-graph-canvas' },
                      h('small', { className: 'novel-muted' }, t('graphHint')),
                      h('svg', {
                        className: 'novel-rel-svg',
                        viewBox: '0 0 680 420',
                        role: 'img',
                        'aria-label': t('charSubGraph'),
                        'data-testid': 'character-graph-svg',
                      },
                        // Relationship Edges
                        filteredEdges.map((edge) => {
                          const p1 = posById.get(edge.from)
                          const p2 = posById.get(edge.to)
                          if (!p1 || !p2) return null
                          const key = [edge.from, edge.to].sort().join('|')
                          const idx = pairIndex.get(key) || 0
                          pairIndex.set(key, idx + 1)
                          const total = pairTotals.get(key) || 1
                          const dx = p2.x - p1.x
                          const dy = p2.y - p1.y
                          const dist = Math.hypot(dx, dy) || 1
                          const nx = -dy / dist
                          const ny = dx / dist
                          const offset = total === 1 ? 18 : (idx - (total - 1) / 2) * 38
                          const cx = Math.round((p1.x + p2.x) / 2 + nx * offset)
                          const cy = Math.round((p1.y + p2.y) / 2 + ny * offset)
                          const mx = Math.round(0.25 * p1.x + 0.5 * cx + 0.25 * p2.x)
                          const my = Math.round(0.25 * p1.y + 0.5 * cy + 0.25 * p2.y)
                          const aff = AFFINITY_META[edge.affinity] || AFFINITY_META.neutral
                          const isHighlighted = !activeNode || edge.from === activeNode.id || edge.to === activeNode.id
                          const labelStr = edge.label || t(`affinity_${edge.affinity || 'neutral'}`)
                          const pillW = Math.max(46, Math.min(132, Array.from(labelStr).length * 11 + 16))
                          const relRec = recordById.get(edge.id) || { id: edge.id, type: 'relation', title: edge.label, text: edge.text, fields: { endpoint1: edge.from, endpoint2: edge.to, category: edge.category, affinity: edge.affinity }, revision: edge.revision }

                          return h('g', {
                            key: edge.id,
                            className: 'novel-rel-edge',
                            opacity: isHighlighted ? 1 : 0.22,
                            onClick: () => setEditing(relRec),
                          },
                            h('path', {
                              d: `M ${p1.x} ${p1.y} Q ${cx} ${cy} ${p2.x} ${p2.y}`,
                              fill: 'none',
                              stroke: aff.color,
                              strokeWidth: isHighlighted ? 2.4 : 1.5,
                              strokeDasharray: edge.affinity === 'rival' ? '6 3' : undefined,
                            }),
                            h('rect', {
                              x: mx - pillW / 2,
                              y: my - 11,
                              width: pillW,
                              height: 22,
                              rx: 11,
                              fill: 'var(--dsw-alias-bg-layer-1)',
                              stroke: aff.color,
                              strokeWidth: 1,
                            }),
                            h('text', {
                              x: mx,
                              y: my + 4,
                              textAnchor: 'middle',
                              fontSize: 11,
                              fontWeight: 600,
                              fill: 'var(--dsw-alias-label-primary)',
                            }, labelStr.length > 10 ? `${labelStr.slice(0, 10)}…` : labelStr),
                          )
                        }),

                        // Character Nodes
                        positioned.map((node) => {
                          const isSelected = activeNode && activeNode.id === node.id
                          const isConnected = !activeNode || connectedNodeIds.has(node.id)
                          const initial = Array.from(String(node.name || '?'))[0] || '?'
                          return h('g', {
                            key: node.id,
                            className: 'novel-rel-node',
                            transform: `translate(${node.x}, ${node.y})`,
                            opacity: isConnected ? 1 : 0.35,
                            onClick: () => setSelectedNodeId(node.id),
                          },
                            isSelected && h('circle', {
                              r: 31,
                              fill: 'none',
                              stroke: 'var(--dsw-alias-brand-primary)',
                              strokeWidth: 2.2,
                              strokeDasharray: '4 3',
                            }),
                            h('circle', {
                              r: 24,
                              fill: isSelected ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-bg-layer-2)',
                              stroke: isSelected ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-border-l2)',
                              strokeWidth: 2,
                            }),
                            h('text', {
                              y: 5,
                              textAnchor: 'middle',
                              fontSize: 15,
                              fontWeight: 700,
                              fill: isSelected ? 'var(--dsw-alias-bg-base)' : 'var(--dsw-alias-label-primary)',
                            }, initial),
                            node.relationCount > 0 && h('g', { transform: 'translate(18, -18)' },
                              h('circle', { r: 9, fill: 'var(--dsw-alias-brand-primary)' }),
                              h('text', { y: 3.5, textAnchor: 'middle', fontSize: 10, fontWeight: 700, fill: 'var(--dsw-alias-bg-base)' }, node.relationCount),
                            ),
                            h('text', {
                              y: 41,
                              textAnchor: 'middle',
                              fontSize: 12.5,
                              fontWeight: isSelected ? 700 : 600,
                              fill: 'var(--dsw-alias-label-primary)',
                            }, node.name),
                            node.role && h('text', {
                              y: 55,
                              textAnchor: 'middle',
                              fontSize: 10.5,
                              fill: 'var(--dsw-alias-label-secondary)',
                            }, node.role.length > 10 ? `${node.role.slice(0, 10)}…` : node.role),
                          )
                        }),
                      ),
                    ),

                    // Selected Character Inspector Side Panel
                    activeNode && h('aside', { className: 'novel-card', 'data-testid': 'graph-character-inspector' },
                      h('div', { className: 'novel-card-head' },
                        h('div', { className: 'novel-inline' },
                          h('span', { className: 'novel-char-avatar' }, Array.from(String(activeNode.name || '?'))[0] || '?'),
                          h('div', { style: { display: 'grid', gap: '2px' } },
                            h('strong', null, activeNode.name),
                            (activeNode.alias || activeNode.role) && h('small', { className: 'novel-muted' }, [activeNode.alias, activeNode.role].filter(Boolean).join(' · ')),
                          ),
                        ),
                        activeNode.birthYear != null && h(Badge, { tone: 'info' }, t('charBornYear').replace('{y}', String(activeNode.birthYear))),
                      ),
                      renderDossierDetails(activeNode),
                      activeNodeEdges.length > 0 && h('div', { className: 'novel-stack-sm' },
                        h('small', { className: 'novel-muted' }, `${t('linkedRelations')} (${activeNodeEdges.length})`),
                        activeNodeEdges.map((edge) => {
                          const otherId = edge.from === activeNode.id ? edge.to : edge.from
                          const otherName = nodeById.get(otherId)?.name || otherId
                          const aff = AFFINITY_META[edge.affinity] || AFFINITY_META.neutral
                          return h('div', { key: edge.id, className: 'novel-relation-bar' },
                            h(Badge, { tone: aff.tone }, t(`affinity_${edge.affinity || 'neutral'}`)),
                            h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => setSelectedNodeId(otherId) }, otherName),
                            edge.label && h('span', { className: 'novel-muted' }, edge.label),
                          )
                        }),
                      ),
                      h('div', { className: 'novel-actions' },
                        h('button', {
                          type: 'button',
                          className: 'novel-btn-sm',
                          onClick: () => setEditing(recordById.get(activeNode.id) || { id: activeNode.id, type: 'character', title: activeNode.name, text: activeNode.text, fields: activeNode }),
                        }, t('editItem')),
                        h('button', {
                          type: 'button',
                          className: 'novel-btn-sm novel-btn-accent',
                          onClick: () => setEditing({ type: 'relation', fields: { endpoint1: activeNode.id, affinity: 'ally' } }),
                        }, h(StudioIcon, { name: 'link', size: 12 }), t('graphAddRelFor')),
                      ),
                    ),
                  ),

              // Relations CRUD List
              relationRecords.length > 0 && h('section', { className: 'novel-stack-sm' },
                h('strong', { className: 'novel-section-label' }, `${t('relationsListTitle')} (${filteredEdges.length})`),
                h('div', { className: 'novel-card-grid' }, filteredEdges.map((edge) => {
                  const aff = AFFINITY_META[edge.affinity] || AFFINITY_META.neutral
                  const rec = recordById.get(edge.id) || { id: edge.id, type: 'relation', title: edge.label, text: edge.text, fields: { endpoint1: edge.from, endpoint2: edge.to, category: edge.category, affinity: edge.affinity }, revision: edge.revision }
                  return h('article', { key: edge.id, className: 'novel-card' },
                    h('div', { className: 'novel-card-head' },
                      h('strong', null, edge.label || edge.id),
                      h('div', { className: 'novel-chips' },
                        edge.category && h(Badge, null, edge.category),
                        h(Badge, { tone: aff.tone }, t(`affinity_${edge.affinity || 'neutral'}`)),
                      ),
                    ),
                    h('div', { className: 'novel-relation-bar' },
                      h('button', { type: 'button', className: 'novel-chip', onClick: () => setSelectedNodeId(edge.from) }, nodeById.get(edge.from)?.name || edge.from || '—'),
                      h('span', { className: 'novel-chip-sep', 'aria-hidden': true }, '↔'),
                      h('button', { type: 'button', className: 'novel-chip', onClick: () => setSelectedNodeId(edge.to) }, nodeById.get(edge.to)?.name || edge.to || '—'),
                    ),
                    edge.text && h('p', null, edge.text),
                    h('div', { className: 'novel-actions' },
                      h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => setEditing(rec) }, t('editItem')),
                      h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => onOpenRecordHistory(rec) }, h(StudioIcon, { name: 'history', size: 12 })),
                      h('button', { type: 'button', className: 'novel-btn-sm novel-danger-btn', onClick: () => onDeleteRecord(edge.id) }, h(StudioIcon, { name: 'trash', size: 12 })),
                    ),
                  )
                })),
              ),
            ),

        subTab === 'interview' && h('section', { className: 'novel-stack', 'data-testid': 'character-interview-panel' },
          h('form', { className: 'novel-form', onSubmit: handleAskInterview },
            h('div', { className: 'novel-card-head' },
              h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'messageSquare', size: 15 }), t('interviewTitle')),
              (itvState.lastContext || itvState.lastExcluded != null) && h('div', { className: 'novel-chips' },
                itvState.lastContext && h(Badge, { tone: 'ok' }, t('interviewKnownBadge').replace('{n}', String(itvState.lastContext.knownRecords?.length ?? 0))),
                itvState.lastExcluded != null && h(Badge, { tone: 'warn' }, t('interviewExcludedBadge').replace('{n}', String(itvState.lastExcluded))),
              ),
            ),
            h('div', { className: 'novel-grid' },
              h('label', { className: 'novel-field' },
                t('interviewSelectChar'),
                h('select', { value: itvCharId || nodes[0]?.id || '', onChange: e => setItvCharId(e.target.value) },
                  nodes.map(n => h('option', { key: n.id, value: n.id }, n.name || n.id)),
                ),
              ),
              h('label', { className: 'novel-field' },
                t('interviewTimeChapter'),
                h('select', { value: itvChapterId, onChange: e => setItvChapterId(e.target.value) },
                  h('option', { value: '' }, t('noneOption')),
                  (chapters || []).map(ch => h('option', { key: ch.id, value: ch.id }, `V${ch.volume || 1} #${ch.order || 1} ${ch.title || ch.id}`)),
                ),
              ),
              h('label', { className: 'novel-field' },
                t('interviewTimeYear'),
                h('input', { type: 'number', value: itvYear, onChange: e => setItvYear(e.target.value) }),
              ),
            ),
            h('textarea', {
              rows: 2,
              value: itvQuestion,
              onChange: e => setItvQuestion(e.target.value),
              placeholder: t('interviewQuestionPlaceholder'),
            }),
            h('input', {
              value: itvAnswer,
              onChange: e => setItvAnswer(e.target.value),
              placeholder: t('interviewCustomAnswerPlaceholder'),
            }),
            h('div', { className: 'novel-actions', style: { justifyContent: 'flex-end' } },
              h('button', {
                type: 'submit',
                className: 'novel-primary novel-btn-sm',
                disabled: itvState.loading || !nodes.length || !itvQuestion.trim(),
              }, h(StudioIcon, { name: 'messageSquare', size: 12 }), t('interviewAskBtn')),
            ),
          ),

          !itvState.turns.length
            ? h('div', { className: 'novel-empty-card' },
                h(StudioIcon, { name: 'messageSquare', size: 24, className: 'novel-empty-icon' }),
                h('p', null, t('interviewEmpty')),
              )
            : h('div', { className: 'novel-list' }, itvState.turns.map((turn) => h('article', {
                key: turn.id,
                className: 'novel-card',
                'data-interview-turn': turn.id,
              },
                h('div', { className: 'novel-card-head' },
                  h('div', { className: 'novel-chips' },
                    h('strong', null, turn.characterName || turn.characterId),
                    turn.chapterId && h(Badge, null, turn.chapterId),
                    turn.timelineYear != null && h(Badge, { tone: 'info' }, t('timelineYearFmt').replace('{y}', String(turn.timelineYear))),
                    h(Badge, { tone: 'warn' }, t('interviewExcludedBadge').replace('{n}', String(turn.excludedCount ?? 0))),
                    turn.evidenceBroken && h(Badge, { tone: 'error' }, h(StudioIcon, { name: 'alert', size: 11 }), t('interviewEvidenceBroken')),
                    turn.adopted && h(Badge, { tone: 'ok' }, `${t('interviewAdoptedBadge')} · ${turn.adoptedRecordId || ''}`),
                  ),
                  !turn.adopted && h('div', { className: 'novel-actions' },
                    h('select', {
                      style: { width: 'auto', padding: '3px 7px', fontSize: '12px' },
                      value: itvAdoptType,
                      onChange: e => setItvAdoptType(e.target.value),
                    }, ['outline', 'plan', 'note', 'scene'].map(tp => h('option', { key: tp, value: tp }, t(`type_${tp}`)))),
                    h('button', {
                      type: 'button',
                      className: 'novel-btn-sm novel-btn-accent',
                      onClick: () => handleAdoptInterview(turn.id),
                    }, h(StudioIcon, { name: 'check', size: 12 }), t('interviewAdoptBtn')),
                  ),
                ),
                h('strong', { style: { fontSize: '12.5px' } }, `Q: ${turn.question}`),
                h('p', null, turn.answer),
                turn.evidenceBroken && turn.evidenceReason && h('small', { className: 'novel-muted', style: { color: 'var(--dsw-alias-state-error-primary)' } }, turn.evidenceReason),
              ))),
        ),

        recordHistory.open && h(HistoryDrawer, {
          key: recordHistory.record?.id || 'rec-hist',
          title: `${t('historyTitle')} · ${recordHistory.record?.title || recordHistory.record?.id || ''}`,
          revisions: recordHistory.revisions,
          loading: recordHistory.loading,
          rolling: recordHistory.rolling,
          currentText: recordHistory.record?.text || '',
          onRollback: (revId) => onRollbackRecord(recordHistory.record.id, revId),
          onClose: onCloseRecordHistory,
          t,
        }),
      )
    }

    // ─── View 3: 4-Pillar World Building Studio (world) ──────────────

    const WORLD_PILLARS = [
      ['all', 'worldPillarAll', 'globe', ['rule', 'ability', 'history', 'place', 'culture', 'faction']],
      ['systems', 'worldPillarSystems', 'sparkles', ['rule', 'ability']],
      ['history', 'worldPillarHistory', 'clock', ['history']],
      ['geography', 'worldPillarGeography', 'compass', ['place']],
      ['culture', 'worldPillarCulture', 'users', ['culture', 'faction']],
    ]

    function WorldView({
      records,
      chapters,
      typePlugins,
      saving,
      recordHistory,
      reviewState,
      contextPack,
      focus,
      createTrigger,
      onRunWorldReview,
      onRunAiWorldCheck,
      onCopyContextPack,
      onCloseContextPack,
      onSaveRecord,
      onDeleteRecord,
      onOpenRecordHistory,
      onCloseRecordHistory,
      onRollbackRecord,
      onJumpResult,
      t,
    }) {
      const [pillar, setPillar] = useState('all')
      const [query, setQuery] = useState('')
      const [editing, setEditing] = useState(null)
      const [highlightId, setHighlightId] = useState(null)
      const [showWorldCheck, setShowWorldCheck] = useState(false)
      const lastFocusToken = useRef(0)
      const lastCreateTrigger = useRef(0)

      const pluginList = Array.isArray(typePlugins) ? typePlugins : []
      const pluginByType = new Map(pluginList.map(p => [p.type, p]))
      const customTypes = pluginList.map(p => p.type)
      const enabledCustomTypes = pluginList.filter(p => p.enabled !== false).map(p => p.type)
      const allWorldAndCustomTypes = [...WORLD_TYPES, ...customTypes]
      const dynamicPillars = [
        ['all', 'worldPillarAll', 'globe', allWorldAndCustomTypes],
        ...WORLD_PILLARS.slice(1),
        ...(customTypes.length > 0 ? [['custom', 'worldPillarCustom', 'puzzle', customTypes]] : []),
      ]

      useEffect(() => {
        if (!focus || focus.view !== 'world' || focus.token === lastFocusToken.current) return
        lastFocusToken.current = focus.token
        if (focus.recordId) {
          const target = (records || []).find(r => r.id === focus.recordId)
          if (target) {
            const matched = dynamicPillars.slice(1).find(([, , , types]) => types.includes(target.type))
            setPillar(matched ? matched[0] : 'all')
            setHighlightId(target.id)
            setEditing(target)
          }
        }
      }, [focus?.token])

      const activePillar = dynamicPillars.find(([id]) => id === pillar) || dynamicPillars[0]
      const pillarTypes = activePillar[3]
      const creatableTypes = pillar === 'custom'
        ? enabledCustomTypes
        : (pillar === 'all' ? [...WORLD_TYPES, ...enabledCustomTypes] : pillarTypes)

      useEffect(() => {
        if (!createTrigger || createTrigger === lastCreateTrigger.current) return
        lastCreateTrigger.current = createTrigger
        if (creatableTypes.length) setEditing({ type: creatableTypes[0] })
      }, [createTrigger])

      const recordById = new Map((records || []).map(r => [r.id, r]))
      const items = (records || []).filter((r) => {
        if (!pillarTypes.includes(r.type)) return false
        if (query.trim()) {
          const q = query.trim().toLowerCase()
          const hay = `${r.id} ${r.title || ''} ${r.text || ''} ${JSON.stringify(r.fields || {})}`.toLowerCase()
          if (!hay.includes(q)) return false
        }
        return true
      })

      const worldWarnings = (reviewState?.data?.warnings || []).filter(w => w.category === 'world')

      return h('div', { className: 'novel-stack', 'data-testid': 'world-view' },
        // Top 4-Pillar (+ Custom Plugin Types) Bar + Consistency & AI Check Actions
        h('div', { className: 'novel-head-bar' },
          h('div', { className: 'novel-group-bar' }, dynamicPillars.map(([id, labelKey, iconName, types]) => {
            const count = (records || []).filter(r => types.includes(r.type)).length
            return h('button', {
              key: id,
              type: 'button',
              className: `novel-pill${pillar === id ? ' active' : ''}`,
              onClick: () => setPillar(id),
            }, h(StudioIcon, { name: iconName, size: 13 }), t(labelKey), h('span', { className: 'novel-count novel-num' }, count))
          })),
          h('div', { className: 'novel-actions' },
            h('input', {
              style: { width: '155px', padding: '5px 9px', fontSize: '12.5px' },
              value: query,
              onChange: e => setQuery(e.target.value),
              placeholder: t('searchPlaceholder'),
            }),
            h('button', {
              type: 'button',
              className: 'novel-btn-sm',
              disabled: reviewState?.loading,
              onClick: () => { setShowWorldCheck(true); onRunWorldReview() },
            }, h(StudioIcon, { name: 'shieldCheck', size: 12 }), t('worldCheckBtn')),
            h('button', {
              type: 'button',
              className: 'novel-btn-sm novel-btn-accent',
              disabled: Boolean(contextPack?.loading),
              onClick: () => onRunAiWorldCheck(),
            }, h(StudioIcon, { name: 'sparkles', size: 12 }), t('worldAiCheckBtn')),
            h('button', {
              type: 'button',
              className: 'novel-primary novel-btn-sm',
              disabled: !creatableTypes.length,
              onClick: () => creatableTypes.length && setEditing({ type: creatableTypes[0] }),
            }, h(StudioIcon, { name: 'plus', size: 12 }), t('newWorldItem')),
          ),
        ),

        // Inline AI Context Pack if triggered from World view
        h(AiContextPackPanel, {
          packState: contextPack,
          onCopy: onCopyContextPack,
          onClose: onCloseContextPack,
          t,
        }),

        // Inline World Consistency Review Box
        (showWorldCheck || (reviewState?.data && worldWarnings.length > 0)) && reviewState?.data && h('section', {
          className: 'novel-accent-card',
          'data-testid': 'world-inline-review',
        },
          h('div', { className: 'novel-card-head' },
            h('strong', { className: 'novel-inline' },
              h(StudioIcon, { name: 'shieldCheck', size: 14 }),
              `${t('worldCheckTitle')} (${worldWarnings.length})`,
            ),
            h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => setShowWorldCheck(false) },
              h(StudioIcon, { name: 'x', size: 12 }), t('close'),
            ),
          ),
          !worldWarnings.length
            ? h('small', { className: 'novel-muted' }, t('worldCheckClean'))
            : h('div', { className: 'novel-stack-sm' }, worldWarnings.map((w, idx) => h('div', { key: idx, className: 'novel-subcard' },
                h('div', { className: 'novel-card-head' },
                  h('div', { className: 'novel-chips' },
                    h(Badge, { tone: w.severity === 'error' ? 'error' : 'warn' }, w.code || 'WORLD'),
                    w.severity && h(Badge, { tone: w.severity === 'error' ? 'error' : 'warn' }, w.severity),
                  ),
                  (w.chapterId || w.recordId) && h('button', {
                    type: 'button',
                    className: 'novel-btn-sm',
                    onClick: () => onJumpResult((w.code === 'BROKEN_REF' && w.recordId) ? { type: 'rule', id: w.recordId } : (w.chapterId ? { type: 'chapter', id: w.chapterId } : { type: 'rule', id: w.recordId })),
                  }, t('jumpTo')),
                ),
                h('span', null, w.message),
                w.suggestion && h('small', { className: 'novel-muted' }, `${t('reviewSuggestion')}: ${w.suggestion}`),
              ))),
        ),

        editing && h(RecordEditorForm, {
          key: editing.id || `new-${editing.type}`,
          allowedTypes: editing.id ? [editing.type] : creatableTypes,
          initialRecord: editing,
          chapters,
          characters: [],
          typePlugins: pluginList,
          saving,
          onSave: async (payload) => { const ok = await onSaveRecord(payload); if (ok) setEditing(null) },
          onCancel: () => setEditing(null),
          t,
        }),

        !items.length
          ? h('div', { className: 'novel-empty-card' },
              h(StudioIcon, { name: 'compass', size: 26, className: 'novel-empty-icon' }),
              h('p', null, t('worldEmpty')),
            )
          : h('div', { className: 'novel-card-grid' }, items.map((r) => {
              const era = recField(r, 'era')
              const region = recField(r, 'region')
              const scope = recField(r, 'scope')
              const contradictions = normalizeStringList(recField(r, 'contradictions'))
              const banList = normalizeStringList(recField(r, 'ban') ?? recField(r, 'bannedWords'))
              const refs = Array.isArray(r.refs) ? r.refs : []
              const customPlugin = pluginByType.get(r.type) || null
              const typeBadgeLabel = customPlugin?.label || (t(`type_${r.type}`) === `type_${r.type}` ? r.type : t(`type_${r.type}`))
              const customFieldEntries = customPlugin && r.fields && typeof r.fields === 'object'
                ? Object.entries(r.fields).filter(([, v]) => v !== '' && v !== null && v !== undefined)
                : []
              return h('article', {
                key: r.id,
                className: `novel-card${highlightId === r.id ? ' active' : ''}`,
              },
                h('div', { className: 'novel-card-head' },
                  h('strong', { className: 'novel-record-title' }, r.title || r.id),
                  h('div', { className: 'novel-chips' },
                    h('span', { className: 'novel-type-pill' }, typeBadgeLabel),
                    customPlugin && customPlugin.enabled === false && h(Badge, { tone: 'warn' }, t('customTypeDisabledBadge')),
                  ),
                ),
                (era || region || scope) && h('div', { className: 'novel-chips' },
                  era && h('span', { className: 'novel-meta-tag is-accent' }, `${t('fieldEra')}: ${era}`),
                  region && h('span', { className: 'novel-meta-tag' }, `${t('fieldRegion')}: ${region}`),
                  scope && h('span', { className: 'novel-meta-tag' }, `${t('fieldScope')}: ${scope}`),
                ),
                customFieldEntries.length > 0 && h('div', { className: 'novel-chips' },
                  customFieldEntries.map(([fk, fv]) => h('span', { key: fk, className: 'novel-meta-tag is-accent' },
                    `${customPlugin?.fields?.[fk]?.label || fk}: ${typeof fv === 'object' ? JSON.stringify(fv) : String(fv)}`,
                  )),
                ),
                r.text && h('p', null, r.text),
                (contradictions.length > 0 || banList.length > 0) && h('div', { className: 'novel-chips' },
                  contradictions.map((c, i) => h('span', { key: `c-${i}`, className: 'novel-badge novel-error' }, `${t('contradictionsLabel')}: ${c}`)),
                  banList.map((b, i) => h('span', { key: `b-${i}`, className: 'novel-badge novel-warn' }, `${t('bannedWords')}: ${b}`)),
                ),
                refs.length > 0 && h('div', { className: 'novel-chips' },
                  refs.map((refId) => {
                    const target = recordById.get(refId)
                    return h('button', {
                      key: refId,
                      type: 'button',
                      className: 'novel-chip',
                      onClick: () => target && onJumpResult(target),
                    }, h(StudioIcon, { name: 'link', size: 11 }), target?.title || refId)
                  }),
                ),
                h('div', { className: 'novel-actions' },
                  h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => setEditing(r) }, t('editItem')),
                  h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => onOpenRecordHistory(r) },
                    h(StudioIcon, { name: 'history', size: 12 }), t('historyDiff'),
                  ),
                  h('button', { type: 'button', className: 'novel-btn-sm novel-danger-btn', onClick: () => onDeleteRecord(r.id) },
                    h(StudioIcon, { name: 'trash', size: 12 }),
                  ),
                ),
              )
            })),

        recordHistory.open && h(HistoryDrawer, {
          key: recordHistory.record?.id || 'rec-hist',
          title: `${t('historyTitle')} · ${recordHistory.record?.title || recordHistory.record?.id || ''}`,
          revisions: recordHistory.revisions,
          loading: recordHistory.loading,
          rolling: recordHistory.rolling,
          currentText: recordHistory.record?.text || '',
          onRollback: (revId) => onRollbackRecord(recordHistory.record.id, revId),
          onClose: onCloseRecordHistory,
          t,
        }),
      )
    }

    // ─── View 4: Foreshadowing Kanban & Plot Outline (plot) ──────────

    const BEAT_STATUS_TONES = {
      fulfilled: 'ok',
      planned: 'info',
      late: 'warn',
      overdue: 'error',
      unscheduled: 'idle',
    }
    const BEAT_STATUS_KEYS = {
      fulfilled: 'beatDone',
      planned: 'beatPlanned',
      late: 'beatLate',
      overdue: 'beatOverdue',
      unscheduled: 'beatUnscheduled',
    }
    const IMPORTANCE_TONES = {
      core: 'error',
      major: 'warn',
      minor: 'idle',
    }

    function PlotView({
      records,
      chapters,
      chapterTexts,
      onLoadChapterText,
      foreshadowBoard,
      beatsBoard,
      saving,
      recordHistory,
      focus,
      createTrigger,
      onSaveRecord,
      onDeleteRecord,
      onOpenRecordHistory,
      onCloseRecordHistory,
      onRollbackRecord,
      onJumpChapter,
      t,
    }) {
      const [subTab, setSubTab] = useState('kanban')
      const [typeFilter, setTypeFilter] = useState('all')
      const [query, setQuery] = useState('')
      const [editing, setEditing] = useState(null)
      const lastFocusToken = useRef(0)
      const lastCreateTrigger = useRef(0)

      useEffect(() => {
        if (!focus || focus.view !== 'plot' || focus.token === lastFocusToken.current) return
        lastFocusToken.current = focus.token
        if (focus.subTab) setSubTab(focus.subTab)
        if (focus.recordId) {
          const target = (records || []).find(r => r.id === focus.recordId)
          if (target) {
            setSubTab(target.type === 'thread' ? 'kanban' : 'outline')
            setEditing(target)
          }
        }
      }, [focus?.token])

      useEffect(() => {
        if (!createTrigger || createTrigger === lastCreateTrigger.current) return
        lastCreateTrigger.current = createTrigger
        setEditing({ type: subTab === 'kanban' ? 'thread' : (typeFilter === 'all' ? 'outline' : typeFilter) })
      }, [createTrigger])

      const board = foreshadowBoard || deriveFallbackForeshadowBoard(records, chapters)
      const columns = board.columns || { planted: [], developing: [], hinted: [], resolved: [] }
      const fStats = board.stats || { total: 0, planted: 0, developing: 0, hinted: 0, resolved: 0, overdue: 0 }
      const fWarnings = Array.isArray(board.warnings) ? board.warnings : []
      const recordById = new Map((records || []).map(r => [r.id, r]))
      const chapterById = new Map((chapters || []).map(c => [c.id, c]))

      const formatBeatChapter = (ref) => {
        if (!ref) return null
        if (typeof ref === 'object') {
          return {
            id: ref.id,
            label: `V${ref.volume ?? 1} · #${ref.order ?? '?'}${ref.title ? ` ${ref.title}` : ''}`,
          }
        }
        const ch = chapterById.get(ref)
        return {
          id: ref,
          label: ch ? `V${ch.volume ?? 1} · #${ch.order ?? '?'}${ch.title ? ` ${ch.title}` : ''}` : String(ref),
        }
      }

      async function transitionForeshadow(item, nextStatus) {
        if (!item || !nextStatus) return
        const existing = recordById.get(item.id)
        const baseFields = (existing?.fields && typeof existing.fields === 'object') ? { ...existing.fields } : {}
        await onSaveRecord({
          id: item.id,
          type: 'thread',
          title: existing?.title ?? item.title,
          text: existing?.text ?? item.text ?? '',
          source: existing?.source ?? item.source ?? null,
          quote: existing?.quote ?? item.quote ?? null,
          refs: existing?.refs ?? item.refs ?? [],
          resolved: nextStatus === 'resolved',
          expectedRevision: existing?.revision ?? item.revision,
          fields: {
            ...baseFields,
            status: nextStatus,
            importance: baseFields.importance || item.importance || 'major',
            ...(item.targetChapter !== undefined ? { targetChapter: item.targetChapter } : {}),
            ...(item.revealChapter !== undefined ? { revealChapter: item.revealChapter } : {}),
          },
        })
      }

      const beats = Array.isArray(beatsBoard?.beats) ? beatsBoard.beats : []
      const volumes = Array.isArray(beatsBoard?.volumes) ? beatsBoard.volumes : []
      const beatWarnings = Array.isArray(beatsBoard?.warnings) ? beatsBoard.warnings : []

      const outlineItems = (records || []).filter((r) => {
        if (!OUTLINE_TYPES.includes(r.type)) return false
        if (typeFilter !== 'all' && r.type !== typeFilter) return false
        if (query.trim()) {
          const q = query.trim().toLowerCase()
          const hay = `${r.id} ${r.title || ''} ${r.text || ''} ${JSON.stringify(r.fields || {})}`.toLowerCase()
          if (!hay.includes(q)) return false
        }
        return true
      })

      return h('div', { className: 'novel-stack', 'data-testid': 'plot-view' },
        // Top Sub-View Toggle (Foreshadow Kanban default | Outlines & Beats)
        h('div', { className: 'novel-head-bar' },
          h('div', { className: 'novel-segmented' },
            h('button', {
              type: 'button',
              className: subTab === 'kanban' ? 'active' : '',
              onClick: () => setSubTab('kanban'),
            }, h(StudioIcon, { name: 'bookmark', size: 13 }), `${t('plotSubKanban')} (${fStats.total ?? 0})`),
            h('button', {
              type: 'button',
              className: subTab === 'outline' ? 'active' : '',
              onClick: () => setSubTab('outline'),
            }, h(StudioIcon, { name: 'layers', size: 13 }), t('plotSubOutline')),
          ),
          h('div', { className: 'novel-actions' },
            subTab === 'kanban'
              ? h('button', {
                  type: 'button',
                  className: 'novel-primary novel-btn-sm',
                  onClick: () => setEditing({ type: 'thread', fields: { status: 'planted', importance: 'major' } }),
                }, h(StudioIcon, { name: 'plus', size: 12 }), t('newForeshadow'))
              : h('button', {
                  type: 'button',
                  className: 'novel-primary novel-btn-sm',
                  onClick: () => setEditing({ type: typeFilter === 'all' ? 'outline' : typeFilter }),
                }, h(StudioIcon, { name: 'plus', size: 12 }), t('newItem')),
          ),
        ),

        editing && h(RecordEditorForm, {
          key: editing.id || `new-${editing.type}`,
          allowedTypes: subTab === 'kanban' ? ['thread'] : OUTLINE_TYPES,
          initialRecord: editing,
          chapters,
          characters: [],
          chapterTexts,
          onLoadChapterText,
          saving,
          onSave: async (payload) => { const ok = await onSaveRecord(payload); if (ok) setEditing(null) },
          onCancel: () => setEditing(null),
          t,
        }),

        subTab === 'kanban'
          ? h('div', { className: 'novel-stack', 'data-testid': 'foreshadow-kanban' },
              // Summary KPIs
              h('div', { className: 'novel-chips' },
                h(Badge, null, `${t('foreshadowTotal')}: ${fStats.total ?? 0}`),
                FORESHADOW_STAGES.map(st => h(Badge, {
                  key: st,
                  tone: st === 'resolved' ? 'ok' : st === 'hinted' ? 'warn' : st === 'developing' ? 'info' : 'idle',
                }, `${t(`foreshadowCol_${st}`)}: ${fStats[st] ?? (columns[st]?.length || 0)}`)),
                (fStats.overdue || 0) > 0 && h(Badge, { tone: 'error' },
                  h(StudioIcon, { name: 'alert', size: 11 }),
                  `${t('foreshadowOverdue')}: ${fStats.overdue}`,
                ),
              ),

              fWarnings.length > 0 && h('div', { className: 'novel-chips' }, fWarnings.map((w, idx) => h('span', {
                key: idx,
                className: 'novel-badge novel-error',
              }, h(StudioIcon, { name: 'alert', size: 11 }), typeof w === 'string' ? w : (w.message || w.code)))),

              // 4-Column Visual Kanban Board
              h('div', { className: 'novel-kanban-grid' }, FORESHADOW_STAGES.map((stage) => {
                const colItems = Array.isArray(columns[stage]) ? columns[stage] : []
                return h('section', {
                  key: stage,
                  className: `novel-kanban-col is-${stage}`,
                  'data-kanban-col': stage,
                },
                  h('div', { className: 'novel-kanban-col-head' },
                    h('strong', { style: { fontSize: '13px' } }, t(`foreshadowCol_${stage}`)),
                    h('span', { className: 'novel-count novel-num' }, colItems.length),
                  ),
                  !colItems.length
                    ? h('small', { className: 'novel-muted', style: { padding: '12px 4px', textAlign: 'center' } }, t('foreshadowEmpty'))
                    : colItems.map((item) => {
                        const prevStage = getNextForeshadowStage(stage, -1)
                        const nextStage = getNextForeshadowStage(stage, 1)
                        const imp = item.importance || 'major'
                        const rec = recordById.get(item.id) || {
                          id: item.id,
                          type: 'thread',
                          title: item.title,
                          text: item.text,
                          source: item.source,
                          quote: item.quote,
                          refs: item.refs,
                          resolved: stage === 'resolved',
                          revision: item.revision,
                          fields: { status: stage, importance: imp, targetChapter: item.targetChapter, revealChapter: item.revealChapter },
                        }
                        const destChapterId = item.revealChapter || item.targetChapter
                        const destChapterLabel = item.revealTitle || item.targetTitle || destChapterId

                        return h('article', {
                          key: item.id,
                          className: `novel-kanban-card${item.overdue ? ' is-overdue' : ''}`,
                          'data-thread-id': item.id,
                        },
                          h('div', { className: 'novel-card-head' },
                            h('strong', { style: { fontSize: '13px', lineHeight: 1.35 } }, item.title || item.id),
                            h('div', { className: 'novel-chips' },
                              h(Badge, { tone: IMPORTANCE_TONES[imp] || 'idle' }, t(`foreshadowImp_${imp}`)),
                              item.overdue && h(Badge, { tone: 'error' }, h(StudioIcon, { name: 'alert', size: 10 }), t('foreshadowOverdue')),
                            ),
                          ),
                          (item.source || destChapterId) && h('div', { className: 'novel-chips' },
                            item.source && h('button', {
                              type: 'button',
                              className: 'novel-chip',
                              onClick: () => onJumpChapter(item.source),
                            }, item.sourceTitle || item.source),
                            (item.source && destChapterId) && h('span', { className: 'novel-chip-sep' }, '→'),
                            destChapterId && h('button', {
                              type: 'button',
                              className: 'novel-chip',
                              onClick: () => onJumpChapter(destChapterId),
                            }, `${item.revealChapter ? t('foreshadowReveal') : t('foreshadowTarget')}: ${destChapterLabel}`),
                          ),
                          item.quote && h('blockquote', { className: 'novel-quote-block novel-quote-sm' }, `“${item.quote}”`),
                          item.text && h('p', { className: 'novel-excerpt' }, item.text),
                          h('div', { className: 'novel-kanban-stage-bar' },
                            h('div', { className: 'novel-actions' },
                              h('button', {
                                type: 'button',
                                className: 'novel-btn-sm',
                                title: t('foreshadowMovePrev'),
                                'aria-label': t('foreshadowMovePrev'),
                                disabled: saving || !prevStage,
                                onClick: () => transitionForeshadow(item, prevStage),
                              }, '←'),
                              h('button', {
                                type: 'button',
                                className: 'novel-btn-sm',
                                title: t('foreshadowMoveNext'),
                                'aria-label': t('foreshadowMoveNext'),
                                disabled: saving || !nextStage,
                                onClick: () => transitionForeshadow(item, nextStage),
                              }, '→'),
                              stage !== 'resolved' && h('button', {
                                type: 'button',
                                className: 'novel-btn-sm novel-btn-accent',
                                disabled: saving,
                                onClick: () => transitionForeshadow(item, 'resolved'),
                              }, t('foreshadowQuickResolve')),
                            ),
                            h('div', { className: 'novel-actions' },
                              h('button', { type: 'button', className: 'novel-icon-btn', title: t('editItem'), onClick: () => setEditing(rec) }, h(StudioIcon, { name: 'pen', size: 12 })),
                              h('button', { type: 'button', className: 'novel-icon-btn', title: t('historyDiff'), onClick: () => onOpenRecordHistory(rec) }, h(StudioIcon, { name: 'history', size: 12 })),
                              h('button', { type: 'button', className: 'novel-icon-btn', title: t('delete'), onClick: () => onDeleteRecord(item.id) }, h(StudioIcon, { name: 'trash', size: 12 })),
                            ),
                          ),
                        )
                      }),
                )
              })),
            )
          : // Outlines & Visual Pacing Board Sub-View (Preserves 0.6.0 Progress Bars & 3-Node Tracks!)
            h('div', { className: 'novel-stack', 'data-testid': 'outline-view' },
              h('section', { className: 'novel-stack-sm', 'data-testid': 'beats-board' },
                h('div', { className: 'novel-head-bar' },
                  h('strong', { className: 'novel-inline' },
                    h(StudioIcon, { name: 'activity', size: 15 }),
                    t('beatsBoardTitle'),
                    h('span', { className: 'novel-count novel-num' }, beats.length),
                  ),
                  h('button', {
                    type: 'button',
                    className: 'novel-btn-sm novel-btn-accent',
                    onClick: () => setEditing({ type: 'beat' }),
                  }, h(StudioIcon, { name: 'plus', size: 12 }), `${t('newItem')} ${t('type_beat')}`),
                ),

                volumes.length > 0 && h('div', { className: 'novel-volume-grid' }, volumes.map((row) => {
                  const total = row.beats?.length || 0
                  const fulfilled = row.fulfilled?.length || 0
                  const planned = row.planned?.length || 0
                  const late = row.late?.length || 0
                  const overdue = row.overdue?.length || 0
                  const unscheduled = row.unscheduled?.length || 0
                  const pct = (count) => total > 0 ? `${Math.round((count / total) * 100)}%` : '0%'
                  return h('article', { className: 'novel-volume-card', key: row.volume },
                    h('div', { className: 'novel-card-head' },
                      h('strong', null, t('volumeTitleFmt').replace('{n}', String(row.volume))),
                      h('span', { className: 'novel-badge novel-num' }, `${row.chapters?.length || 0} ${t('beatsChapterCount')} · ${total} ${t('beatsBeatCount')}`),
                    ),
                    total > 0 && h('div', { className: 'novel-progress-bar', 'aria-hidden': true },
                      fulfilled > 0 && h('span', { className: 'novel-progress-seg is-fulfilled', style: { width: pct(fulfilled) } }),
                      planned > 0 && h('span', { className: 'novel-progress-seg is-planned', style: { width: pct(planned) } }),
                      late > 0 && h('span', { className: 'novel-progress-seg is-late', style: { width: pct(late) } }),
                      overdue > 0 && h('span', { className: 'novel-progress-seg is-overdue', style: { width: pct(overdue) } }),
                      unscheduled > 0 && h('span', { className: 'novel-progress-seg is-unscheduled', style: { width: pct(unscheduled) } }),
                    ),
                    h('div', { className: 'novel-chips' },
                      h(Badge, { tone: 'ok' }, `${t('beatDone')} ${fulfilled}`),
                      h(Badge, { tone: 'info' }, `${t('beatPlanned')} ${planned}`),
                      late > 0 && h(Badge, { tone: 'warn' }, `${t('beatLate')} ${late}`),
                      h(Badge, { tone: overdue > 0 ? 'error' : 'idle' }, `${t('beatOverdue')} ${overdue}`),
                      unscheduled > 0 && h(Badge, null, `${t('beatUnscheduled')} ${unscheduled}`),
                    ),
                  )
                })),

                beatWarnings.length > 0 && h('div', { className: 'novel-chips' }, beatWarnings.map((w, idx) => h('span', {
                  key: idx,
                  className: 'novel-badge novel-error',
                },
                  h(StudioIcon, { name: 'alert', size: 12 }),
                  typeof w === 'string' ? w : (w.message || `${w.code || ''}: ${w.beatId || ''}`),
                ))),

                !beats.length
                  ? h('div', { className: 'novel-empty-card' },
                      h(StudioIcon, { name: 'activity', size: 22, className: 'novel-empty-icon' }),
                      h('p', null, t('beatsEmpty')),
                    )
                  : h('div', { className: 'novel-list' }, beats.map((b) => {
                      const status = b.status || 'unscheduled'
                      const tone = BEAT_STATUS_TONES[status] || 'idle'
                      const statusLabel = Object.hasOwn(BEAT_STATUS_KEYS, status) ? t(BEAT_STATUS_KEYS[status]) : status
                      const setupCh = formatBeatChapter(b.setup)
                      const goalCh = formatBeatChapter(b.goal)
                      const actualCh = formatBeatChapter(b.actual)
                      const isOverdue = status === 'overdue'
                      const isLate = status === 'late' || (b.delay != null && b.delay > 0)
                      const beatRecord = b.record || (records || []).find(r => r.id === b.id)

                      return h('article', { key: b.id, className: 'novel-card novel-beat-card' },
                        h('div', { className: 'novel-card-head' },
                          h('strong', null, b.title ? `${b.title} · ${b.id}` : b.id),
                          h('div', { className: 'novel-chips' },
                            isLate && b.delay != null && h(Badge, { tone: 'error' }, h(StudioIcon, { name: 'alert', size: 11 }), `${t('beatLate')} +${b.delay}`),
                            h(Badge, { tone },
                              h(StudioIcon, { name: status === 'fulfilled' ? 'check' : (isOverdue || isLate) ? 'alert' : 'clock', size: 11 }),
                              statusLabel,
                            ),
                            beatRecord && h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => setEditing(beatRecord) }, t('editItem')),
                          ),
                        ),
                        (b.text || beatRecord?.text) && h('p', null, b.text || beatRecord?.text),
                        h('div', { className: 'novel-beat-track' },
                          h('button', {
                            type: 'button',
                            disabled: !setupCh,
                            className: `novel-beat-node${setupCh ? ' is-filled is-clickable' : ''}`,
                            onClick: () => setupCh && onJumpChapter(setupCh.id),
                          },
                            h('small', null, t('beatSetup')),
                            h('strong', null, setupCh ? setupCh.label : '—'),
                          ),
                          h('span', { className: 'novel-beat-arrow', 'aria-hidden': true }, '→'),
                          h('button', {
                            type: 'button',
                            disabled: !goalCh,
                            className: `novel-beat-node${goalCh ? (isOverdue ? ' is-overdue is-clickable' : ' is-planned is-clickable') : ''}`,
                            onClick: () => goalCh && onJumpChapter(goalCh.id),
                          },
                            h('small', null, t('beatGoal')),
                            h('strong', null, goalCh ? goalCh.label : '—'),
                          ),
                          h('span', { className: 'novel-beat-arrow', 'aria-hidden': true }, '→'),
                          h('button', {
                            type: 'button',
                            disabled: !actualCh,
                            className: `novel-beat-node${actualCh ? (isLate ? ' is-overdue is-clickable' : ' is-done is-clickable') : ''}`,
                            onClick: () => actualCh && onJumpChapter(actualCh.id),
                          },
                            h('small', null, t('beatActual')),
                            h('strong', null, actualCh ? actualCh.label : '—'),
                          ),
                        ),
                        (b.plannedGap != null || b.delay != null) && h('div', { className: 'novel-chips' },
                          b.plannedGap != null && h(Badge, null, `${t('beatPlanGap')}: ${b.plannedGap}`),
                          b.delay != null && h(Badge, { tone: b.delay > 0 ? 'error' : 'ok' }, `${t('beatDelay')}: ${b.delay > 0 ? `+${b.delay}` : b.delay}`),
                        ),
                      )
                    })),
              ),

              h('div', { className: 'novel-head-bar' },
                h('div', { className: 'novel-group-bar' },
                  ['all', ...OUTLINE_TYPES].map(tp => h('button', {
                    key: tp,
                    type: 'button',
                    className: `novel-pill${typeFilter === tp ? ' active' : ''}`,
                    onClick: () => setTypeFilter(tp),
                  }, tp === 'all' ? t('all') : t(`type_${tp}`))),
                ),
                h('input', {
                  style: { width: '175px', padding: '5px 9px', fontSize: '12.5px' },
                  value: query,
                  onChange: e => setQuery(e.target.value),
                  placeholder: t('searchPlaceholder'),
                }),
              ),

              !outlineItems.length
                ? h('div', { className: 'novel-empty-card' },
                    h(StudioIcon, { name: 'layers', size: 22, className: 'novel-empty-icon' }),
                    h('p', null, t('outlineEmpty')),
                  )
                : h('div', { className: 'novel-card-grid' }, outlineItems.map((r) => {
                    const goalVal = recField(r, 'goal')
                    const conflictVal = recField(r, 'conflict')
                    const turnVal = recField(r, 'turn')
                    const hookVal = recField(r, 'hook')
                    return h('article', { key: r.id, className: 'novel-card' },
                      h('div', { className: 'novel-card-head' },
                        h('strong', { className: 'novel-record-title' }, r.title || r.id),
                        h('div', { className: 'novel-chips' },
                          h('span', { className: 'novel-type-pill' }, t(`type_${r.type}`)),
                          (r.volume || r.order) && h(Badge, null, `V${r.volume || 1} #${r.order || 1}`),
                        ),
                      ),
                      r.text && h('p', null, r.text),
                      (goalVal || conflictVal || turnVal || hookVal) && h('div', { className: 'novel-chips' },
                        goalVal && h('span', { className: 'novel-meta-tag' }, `${t('fieldGoal')}: ${goalVal}`),
                        conflictVal && h('span', { className: 'novel-meta-tag' }, `${t('fieldConflict')}: ${conflictVal}`),
                        turnVal && h('span', { className: 'novel-meta-tag' }, `${t('fieldTurn')}: ${turnVal}`),
                        hookVal && h('span', { className: 'novel-meta-tag is-accent' }, `${t('fieldHook')}: ${hookVal}`),
                      ),
                      h('div', { className: 'novel-actions' },
                        h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => setEditing(r) }, t('editItem')),
                        h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => onOpenRecordHistory(r) },
                          h(StudioIcon, { name: 'history', size: 12 }), t('historyDiff'),
                        ),
                        h('button', { type: 'button', className: 'novel-btn-sm novel-danger-btn', onClick: () => onDeleteRecord(r.id) },
                          h(StudioIcon, { name: 'trash', size: 12 }),
                        ),
                      ),
                    )
                  })),
            ),

        recordHistory.open && h(HistoryDrawer, {
          key: recordHistory.record?.id || 'rec-hist',
          title: `${t('historyTitle')} · ${recordHistory.record?.title || recordHistory.record?.id || ''}`,
          revisions: recordHistory.revisions,
          loading: recordHistory.loading,
          rolling: recordHistory.rolling,
          currentText: recordHistory.record?.text || '',
          onRollback: (revId) => onRollbackRecord(recordHistory.record.id, revId),
          onClose: onCloseRecordHistory,
          t,
        }),
      )
    }

    // ─── View 5: Visual Story Timeline (timeline) ────────────────────

    function TimelineView({
      records,
      chapters,
      timelineBoard,
      saving,
      recordHistory,
      focus,
      createTrigger,
      onSaveRecord,
      onDeleteRecord,
      onOpenRecordHistory,
      onCloseRecordHistory,
      onRollbackRecord,
      onJumpChapter,
      onJumpCharacter,
      t,
    }) {
      const [eraFilter, setEraFilter] = useState('all')
      const [editing, setEditing] = useState(null)
      const [highlightId, setHighlightId] = useState(null)
      const lastFocusToken = useRef(0)
      const lastCreateTrigger = useRef(0)

      const board = timelineBoard || deriveFallbackTimelineBoard(records, chapters, t('timelineDefaultEra'))
      const eras = Array.isArray(board.eras) ? board.eras : []
      const allEvents = Array.isArray(board.events) ? board.events : []
      const warnings = Array.isArray(board.warnings) ? board.warnings : []
      const characters = (records || []).filter(r => r.type === 'character')
      const recordById = new Map((records || []).map(r => [r.id, r]))
      const eventById = new Map(allEvents.map(ev => [ev.id, ev]))

      useEffect(() => {
        if (!focus || focus.view !== 'timeline' || focus.token === lastFocusToken.current) return
        lastFocusToken.current = focus.token
        if (focus.recordId) {
          const target = recordById.get(focus.recordId)
          if (target) {
            setHighlightId(target.id)
            setEditing(target)
          }
        }
      }, [focus?.token])

      useEffect(() => {
        if (!createTrigger || createTrigger === lastCreateTrigger.current) return
        lastCreateTrigger.current = createTrigger
        setEditing({ type: 'timeline' })
      }, [createTrigger])

      const activeEraFilter = eraFilter === 'all' || eras.some(e => e.era === eraFilter) ? eraFilter : 'all'
      const visibleEras = activeEraFilter === 'all' ? eras : eras.filter(e => e.era === activeEraFilter)

      return h('div', { className: 'novel-stack', 'data-testid': 'timeline-view' },
        // Top Header & Era Filter
        h('div', { className: 'novel-head-bar' },
          h('div', { className: 'novel-group-bar' },
            h('button', {
              type: 'button',
              className: `novel-pill${activeEraFilter === 'all' ? ' active' : ''}`,
              onClick: () => setEraFilter('all'),
            }, t('timelineFilterAllEras'), h('span', { className: 'novel-count novel-num' }, allEvents.length)),
            eras.map((grp) => h('button', {
              key: grp.era,
              type: 'button',
              className: `novel-pill${activeEraFilter === grp.era ? ' active' : ''}`,
              onClick: () => setEraFilter(grp.era),
            }, grp.era, h('span', { className: 'novel-count novel-num' }, grp.events?.length || 0))),
          ),
          h('div', { className: 'novel-actions' },
            h(Badge, null, `${eras.length} ${t('timelineEraCount')} · ${allEvents.length} ${t('timelineEventCount')}`),
            warnings.length > 0 && h(Badge, { tone: 'error' },
              h(StudioIcon, { name: 'alert', size: 11 }),
              `${warnings.length} ${t('timelineWarnCount')}`,
            ),
            h('button', {
              type: 'button',
              className: 'novel-primary novel-btn-sm',
              onClick: () => setEditing({ type: 'timeline' }),
            }, h(StudioIcon, { name: 'plus', size: 12 }), t('newTimelineEvent')),
          ),
        ),

        // Inline Timeline Warnings Banner (CHARACTER_PRE_BIRTH / CAUSAL_INVERSION / CHAPTER_CHRONOLOGY)
        warnings.length > 0 && h('section', { className: 'novel-conflict', 'data-testid': 'timeline-warnings' },
          h('div', { className: 'novel-conflict-head' },
            h('span', { className: 'novel-inline' },
              h(StudioIcon, { name: 'alert', size: 15 }),
              `${t('timelineWarningsTitle')} (${warnings.length})`,
            ),
          ),
          h('div', { className: 'novel-stack-sm' }, warnings.map((w, idx) => {
            const evId = w.recordId || w.eventId
            return h('div', { key: idx, className: 'novel-subcard' },
              h('div', { className: 'novel-card-head' },
                h('div', { className: 'novel-chips' },
                  h(Badge, { tone: w.severity === 'error' ? 'error' : 'warn' }, w.code || 'TIMELINE'),
                  evId && h('button', {
                    type: 'button',
                    className: 'novel-chip',
                    onClick: () => setHighlightId(evId),
                  }, eventById.get(evId)?.title || evId),
                ),
                w.chapterId && h('button', {
                  type: 'button',
                  className: 'novel-btn-sm',
                  onClick: () => onJumpChapter(w.chapterId),
                }, t('jumpTo')),
              ),
              h('span', null, w.message || JSON.stringify(w)),
              w.suggestion && h('small', { className: 'novel-muted' }, `${t('reviewSuggestion')}: ${w.suggestion}`),
            )
          })),
        ),

        editing && h(RecordEditorForm, {
          key: editing.id || `new-${editing.type}`,
          allowedTypes: TIMELINE_TYPES,
          initialRecord: editing,
          chapters,
          characters,
          timelineEvents: allEvents,
          saving,
          onSave: async (payload) => { const ok = await onSaveRecord(payload); if (ok) setEditing(null) },
          onCancel: () => setEditing(null),
          t,
        }),

        // Vertical Visual Timeline Spine grouped by Era
        !visibleEras.length
          ? h('div', { className: 'novel-empty-card' },
              h(StudioIcon, { name: 'clock', size: 26, className: 'novel-empty-icon' }),
              h('p', null, t('timelineEmpty')),
            )
          : h('div', { className: 'novel-stack' }, visibleEras.map((eraGroup) => h('section', {
              key: eraGroup.era,
              className: 'novel-timeline-era',
            },
              h('div', { className: 'novel-timeline-era-head' },
                h(StudioIcon, { name: 'clock', size: 14 }),
                h('strong', null, eraGroup.era || t('timelineDefaultEra')),
                h('span', { className: 'novel-count novel-num' }, eraGroup.events?.length || 0),
              ),
              h('div', { className: 'novel-timeline-spine' }, (eraGroup.events || []).map((ev) => {
                const participants = Array.isArray(ev.participants) ? ev.participants : []
                const hasParadox = participants.some(p => p.paradox)
                const deps = Array.isArray(ev.dependsOn) ? ev.dependsOn : []
                const rec = recordById.get(ev.id) || {
                  id: ev.id,
                  type: ev.type || 'timeline',
                  title: ev.title,
                  text: ev.text,
                  order: ev.order,
                  source: ev.source,
                  revision: ev.revision,
                  fields: {
                    era: ev.era,
                    year: ev.year,
                    dateLabel: ev.dateLabel,
                    location: ev.location,
                    flashback: ev.flashback,
                    participants: participants.map(p => p.id),
                    dependsOn: deps,
                  },
                }

                return h('article', {
                  key: ev.id,
                  className: `novel-card novel-timeline-item${highlightId === ev.id ? ' active' : ''}`,
                  'data-timeline-event': ev.id,
                },
                  h('span', {
                    className: `novel-timeline-dot${hasParadox ? ' is-paradox' : ev.flashback ? ' is-flashback' : ''}`,
                    'aria-hidden': true,
                  }),
                  h('div', { className: 'novel-card-head' },
                    h('div', { className: 'novel-chips' },
                      (ev.year != null || ev.dateLabel) && h(Badge, { tone: 'info' },
                        [ev.year != null ? t('timelineYearFmt').replace('{y}', String(ev.year)) : '', ev.dateLabel || ''].filter(Boolean).join(' · '),
                      ),
                      h('strong', { className: 'novel-record-title' }, ev.title || ev.id),
                      ev.flashback && h(Badge, { tone: 'warn' }, t('timelineFlashback')),
                    ),
                    h('div', { className: 'novel-chips' },
                      ev.location && h('span', { className: 'novel-meta-tag' }, ev.location),
                      ev.source && h('button', {
                        type: 'button',
                        className: 'novel-chip',
                        onClick: () => onJumpChapter(ev.source),
                      }, h(StudioIcon, { name: 'fileText', size: 11 }), ev.sourceTitle || ev.source),
                    ),
                  ),

                  ev.text && h('p', null, ev.text),

                  // Participating Characters with Live Auto-Calculated Age & Paradox Alert Pill!
                  participants.length > 0 && h('div', { className: 'novel-chips' },
                    h('small', { className: 'novel-muted' }, `${t('timelineParticipants')}:`),
                    participants.map((p) => h('button', {
                      key: p.id,
                      type: 'button',
                      className: `novel-age-chip${p.paradox ? ' is-paradox' : ''}`,
                      onClick: () => onJumpCharacter(p.id),
                    },
                      h(StudioIcon, { name: p.paradox ? 'alert' : 'users', size: 11 }),
                      `${p.name || p.id}${p.age !== null && p.age !== undefined ? ` · ${p.age}${t('charAgeUnit')}` : ''}`,
                      p.paradox && h('span', null, ` · ${t('timelinePreBirthAlert')}`),
                    )),
                  ),

                  // Causal Prerequisites (dependsOn)
                  deps.length > 0 && h('div', { className: 'novel-chips' },
                    h('small', { className: 'novel-muted' }, `${t('timelineDependsOn')}:`),
                    deps.map((depId) => h('button', {
                      key: depId,
                      type: 'button',
                      className: 'novel-chip',
                      onClick: () => setHighlightId(depId),
                    }, h(StudioIcon, { name: 'link', size: 11 }), eventById.get(depId)?.title || depId)),
                  ),

                  h('div', { className: 'novel-actions' },
                    h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => setEditing(rec) }, t('editItem')),
                    h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => onOpenRecordHistory(rec) },
                      h(StudioIcon, { name: 'history', size: 12 }), t('historyDiff'),
                    ),
                    h('button', { type: 'button', className: 'novel-btn-sm novel-danger-btn', onClick: () => onDeleteRecord(ev.id) },
                      h(StudioIcon, { name: 'trash', size: 12 }),
                    ),
                  ),
                )
              })),
            ))),

        recordHistory.open && h(HistoryDrawer, {
          key: recordHistory.record?.id || 'rec-hist',
          title: `${t('historyTitle')} · ${recordHistory.record?.title || recordHistory.record?.id || ''}`,
          revisions: recordHistory.revisions,
          loading: recordHistory.loading,
          rolling: recordHistory.rolling,
          currentText: recordHistory.record?.text || '',
          onRollback: (revId) => onRollbackRecord(recordHistory.record.id, revId),
          onClose: onCloseRecordHistory,
          t,
        }),
      )
    }

    // ─── View 6: Creative Memory, Brief & Style Rules (memory) ───────

    function MemoryView({
      bookId,
      books = [],
      sessionId,
      memoryMd,
      memoryStatus,
      memoryHistory,
      records,
      chapters,
      chapterTexts,
      onLoadChapterText,
      saving,
      recordHistory,
      focus,
      createTrigger,
      onChangeMemoryMd,
      onSaveMemoryMd,
      onOpenMemoryHistory,
      onCloseMemoryHistory,
      onRollbackMemory,
      onConfirmRecord,
      onSaveRecord,
      onDeleteRecord,
      onOpenRecordHistory,
      onCloseRecordHistory,
      onRollbackRecord,
      onJumpChapter,
      onCreateBookClick,
      onOpenBookshelf,
      onOpenBook,
      onNotify,
      t,
    }) {
      const [subTab, setSubTab] = useState('story')
      const [editing, setEditing] = useState(null)
      // Appended slots (2+): F23 Global Style Rules & Interactive Scenario Style Tester
      const [globalRules, setGlobalRules] = useState([])
      const [editingGlobal, setEditingGlobal] = useState(null)
      const [gTitle, setGTitle] = useState('')
      const [gText, setGText] = useState('')
      const [gScene, setGScene] = useState('')
      const [gBan, setGBan] = useState('')
      const [gPrefs, setGPrefs] = useState('')
      const [gRepl, setGRepl] = useState('')
      const [gContra, setGContra] = useState('')
      const [gEnabled, setGEnabled] = useState(true)
      const [testSample, setTestSample] = useState('')
      const [testChapterId, setTestChapterId] = useState('')
      const [testScene, setTestScene] = useState('')
      const [testResult, setTestResult] = useState(null)
      const [testLoading, setTestLoading] = useState(false)
      const lastFocusToken = useRef(0)
      const lastCreateTrigger = useRef(0)

      async function loadGlobalRules() {
        const res = await apiCall('style.globalList', {}, sessionId)
        if (res.ok) setGlobalRules(res.data?.rules || [])
      }

      useEffect(() => {
        if (subTab === 'globalStyle' || subTab === 'styleTest') loadGlobalRules()
      }, [subTab])

      function startEditGlobal(rule) {
        setEditingGlobal(rule || { id: '' })
        setGTitle(rule?.title || '')
        setGText(rule?.text || '')
        setGScene(recField(rule, 'scene') || '')
        const ban = recField(rule, 'ban') ?? recField(rule, 'bannedWords')
        setGBan(Array.isArray(ban) ? ban.join('\n') : '')
        const prefs = recField(rule, 'preferences')
        setGPrefs(prefs && typeof prefs === 'object' ? JSON.stringify(prefs, null, 2) : '')
        const repl = recField(rule, 'replacements')
        setGRepl(repl && typeof repl === 'object' ? JSON.stringify(repl, null, 2) : '')
        setGContra(normalizeStringList(recField(rule, 'contradictions')).join('\n'))
        setGEnabled(rule?.enabled !== false)
      }

      async function handleSaveGlobalRule(e) {
        if (e && e.preventDefault) e.preventDefault()
        if (!gTitle.trim()) return
        let preferences = {}
        let replacements = {}
        if (gPrefs.trim()) {
          try { preferences = JSON.parse(gPrefs) } catch { onNotify && onNotify(t('errBadJson'), 'error'); return }
        }
        if (gRepl.trim()) {
          try { replacements = JSON.parse(gRepl) } catch { onNotify && onNotify(t('errBadJson'), 'error'); return }
        }
        const res = await apiCall('style.globalSave', {
          ...(editingGlobal?.id ? { id: editingGlobal.id } : {}),
          title: gTitle.trim(),
          text: gText,
          enabled: gEnabled,
          scene: gScene.trim(),
          ban: gBan.split('\n').map(s => s.trim()).filter(Boolean),
          preferences,
          replacements,
          contradictions: gContra.split('\n').map(s => s.trim()).filter(Boolean),
        }, sessionId)
        if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
        setGlobalRules(res.data?.rules || [])
        setEditingGlobal(null)
      }

      async function handleRunStyleTest(e) {
        if (e && e.preventDefault) e.preventDefault()
        if (!bookId || !testSample.trim()) return
        setTestLoading(true)
        const res = await apiCall('style.test', {
          bookId,
          text: testSample,
          ...(testChapterId ? { chapterId: testChapterId } : {}),
          ...(testScene.trim() ? { scene: testScene.trim() } : {}),
        }, sessionId)
        setTestLoading(false)
        if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
        setTestResult(res.data)
      }

      useEffect(() => {
        if (!focus || focus.view !== 'memory' || focus.token === lastFocusToken.current) return
        lastFocusToken.current = focus.token
        if (focus.subTab) setSubTab(focus.subTab)
        if (focus.recordId) {
          const target = (records || []).find(r => r.id === focus.recordId)
          if (target) {
            if (target.type === 'style') setSubTab('style')
            else if (['brief', 'idea'].includes(target.type)) setSubTab('brief')
            else setSubTab('story')
            setEditing(target)
          }
        }
      }, [focus?.token])

      const SUB_TYPES = {
        story: ['summary', 'event', 'fact', 'state', 'note'],
        brief: ['brief', 'idea'],
        style: ['style'],
      }
      const allowed = SUB_TYPES[subTab] || SUB_TYPES.story

      useEffect(() => {
        if (!createTrigger || createTrigger === lastCreateTrigger.current) return
        lastCreateTrigger.current = createTrigger
        setEditing({ type: allowed[0] })
      }, [createTrigger])

      const items = (records || []).filter((r) => allowed.includes(r.type))

      const chapterTitle = (id) => {
        const ch = (chapters || []).find(c => c.id === id)
        return ch ? `V${ch.volume || 1} #${ch.order || 1} ${ch.title || ch.id}` : id
      }

      const hasBook = Boolean(bookId)

      return h('div', { className: 'novel-stack', 'data-testid': 'memory-view' },
        hasBook && h('section', { className: 'novel-form' },
          h('div', { className: 'novel-card-head' },
            h('strong', { className: 'novel-inline' },
              h(StudioIcon, { name: 'sparkles', size: 15 }),
              t('memoryMdTitle'),
            ),
            h('div', { className: 'novel-actions' },
              h(Badge, { tone: memoryStatus === 'saved' ? 'ok' : memoryStatus === 'saving' ? 'info' : 'warn' },
                memoryStatus === 'saving' ? t('statusSaving') : memoryStatus === 'unsaved' ? t('statusUnsaved') : t('statusSaved'),
              ),
              h('button', {
                type: 'button',
                className: `novel-btn-sm${memoryHistory?.open ? ' novel-btn-accent' : ''}`,
                onClick: () => (memoryHistory?.open ? onCloseMemoryHistory?.() : onOpenMemoryHistory?.()),
              }, h(StudioIcon, { name: 'history', size: 12 }), t('memoryHistoryBtn')),
              h('button', { type: 'button', className: 'novel-primary novel-btn-sm', onClick: onSaveMemoryMd },
                h(StudioIcon, { name: 'save', size: 12 }), t('saveNow'),
              ),
            ),
          ),
          h('small', { className: 'novel-muted' }, t('memoryMdHint')),
          h('textarea', {
            rows: 5,
            value: memoryMd,
            onChange: e => onChangeMemoryMd(e.target.value),
            placeholder: t('memoryMdPlaceholder'),
          }),
        ),

        hasBook && memoryHistory?.open && h(HistoryDrawer, {
          key: 'memory-md-hist',
          title: `${t('memoryMdTitle')} · ${t('memoryHistoryBtn')}`,
          revisions: memoryHistory.revisions,
          loading: memoryHistory.loading,
          rolling: memoryHistory.rolling,
          currentText: memoryMd,
          onRollback: (revId) => onRollbackMemory && onRollbackMemory(revId),
          onClose: onCloseMemoryHistory,
          t,
        }),

        h('div', { className: 'novel-head-bar' },
          h('div', { className: 'novel-group-bar' },
            h('button', { type: 'button', className: `novel-pill${subTab === 'story' ? ' active' : ''}`, onClick: () => { setSubTab('story'); setEditing(null) } },
              h(StudioIcon, { name: 'bookmark', size: 12 }), t('memorySubStory'),
            ),
            h('button', { type: 'button', className: `novel-pill${subTab === 'brief' ? ' active' : ''}`, onClick: () => { setSubTab('brief'); setEditing(null) } },
              h(StudioIcon, { name: 'sparkles', size: 12 }), t('memorySubBrief'),
            ),
            h('button', { type: 'button', className: `novel-pill${subTab === 'style' ? ' active' : ''}`, onClick: () => { setSubTab('style'); setEditing(null) } },
              h(StudioIcon, { name: 'sliders', size: 12 }), t('memorySubStyle'),
            ),
            h('button', { type: 'button', className: `novel-pill${subTab === 'globalStyle' ? ' active' : ''}`, onClick: () => { setSubTab('globalStyle'); setEditing(null) } },
              h(StudioIcon, { name: 'globe', size: 12 }), t('memorySubGlobalStyle'),
            ),
            h('button', { type: 'button', className: `novel-pill${subTab === 'styleTest' ? ' active' : ''}`, onClick: () => { setSubTab('styleTest'); setEditing(null) } },
              h(StudioIcon, { name: 'activity', size: 12 }), t('memorySubStyleTest'),
            ),
          ),
          hasBook && ['story', 'brief', 'style'].includes(subTab) && h('button', {
            type: 'button',
            className: 'novel-primary novel-btn-sm',
            onClick: () => setEditing({ type: allowed[0] }),
          }, h(StudioIcon, { name: 'plus', size: 12 }), t('newItem')),
          subTab === 'globalStyle' && h('button', {
            type: 'button',
            className: 'novel-primary novel-btn-sm',
            onClick: () => startEditGlobal(null),
          }, h(StudioIcon, { name: 'plus', size: 12 }), t('globalStyleNew')),
        ),

        !hasBook && subTab !== 'globalStyle' && h(NoBookSelectedCard, {
          iconName: 'bookmark',
          title: t('navMemory'),
          description: t('welcomeModMemory'),
          books,
          onCreateBookClick,
          onOpenBookshelf,
          onOpenBook,
          extraAction: { icon: 'globe', label: t('openGlobalStyleCta'), onClick: () => { setSubTab('globalStyle'); setEditing(null) } },
          t,
        }),

        hasBook && editing && h(RecordEditorForm, {
          key: editing.id || `new-${editing.type}`,
          allowedTypes: allowed,
          initialRecord: editing,
          chapters,
          characters: (records || []).filter(r => r.type === 'character'),
          timelineEvents: (records || []).filter(r => TIMELINE_TYPES.includes(r.type)),
          chapterTexts,
          onLoadChapterText,
          saving,
          onSave: async (payload) => { const ok = await onSaveRecord(payload); if (ok) setEditing(null) },
          onCancel: () => setEditing(null),
          t,
        }),

        hasBook && ['story', 'brief', 'style'].includes(subTab) && (!items.length
          ? h('div', { className: 'novel-empty-card' },
              h(StudioIcon, { name: 'inbox', size: 22, className: 'novel-empty-icon' }),
              h('p', null, t('searchNoHits')),
            )
          : h('div', { className: 'novel-card-grid' }, items.map((r) => {
              const ban = recField(r, 'ban') ?? recField(r, 'bannedWords')
              const banList = Array.isArray(ban) ? ban : (typeof ban === 'string' && ban ? [ban] : [])
              const prefs = recField(r, 'preferences')
              const isSuggestion = Boolean(recField(r, 'suggestion'))
              return h('article', { key: r.id, className: 'novel-card' },
                h('div', { className: 'novel-card-head' },
                  h('strong', { className: 'novel-record-title' }, r.title || r.id),
                  h('div', { className: 'novel-chips' },
                    h('span', { className: 'novel-type-pill' }, t(`type_${r.type}`)),
                    r.type === 'style' && h(Badge, { tone: r.enabled !== false ? 'ok' : 'idle' }, r.enabled !== false ? t('enabled') : t('disabled')),
                    isSuggestion && h(Badge, { tone: 'warn' }, t('modelSuggestionBadge')),
                  ),
                ),
                r.text && h('p', null, r.text),
                r.source && h('div', { className: 'novel-chips' },
                  h('small', { className: 'novel-muted' }, `${t('sourceChapter')}:`),
                  h('button', { type: 'button', className: 'novel-chip', onClick: () => onJumpChapter(r.source) }, chapterTitle(r.source)),
                ),
                r.type === 'style' && !r.source && h('span', { className: 'novel-meta-tag', style: { width: 'fit-content' } }, t('bookWide')),
                r.quote && h('blockquote', { className: 'novel-quote-block' }, `“${r.quote}”`),
                banList.length > 0 && h('div', { className: 'novel-chips' },
                  h('small', { className: 'novel-muted' }, `${t('bannedWords')}:`),
                  banList.map((w, i) => h('span', { key: i, className: 'novel-badge novel-error' }, w)),
                ),
                prefs && typeof prefs === 'object' && Object.keys(prefs).length > 0 && h('div', { className: 'novel-chips' },
                  Object.entries(prefs).map(([k, v]) => h('span', { key: k, className: 'novel-meta-tag' }, `${k}: ${String(v)}`)),
                ),
                h('div', { className: 'novel-actions' },
                  (r.type === 'brief' || r.type === 'idea') && isSuggestion && h('button', {
                    type: 'button',
                    className: 'novel-primary novel-btn-sm',
                    onClick: () => onConfirmRecord && onConfirmRecord(r.id),
                  }, h(StudioIcon, { name: 'check', size: 12 }), t('confirmSuggestionBtn')),
                  r.type === 'style' && h('button', {
                    type: 'button',
                    className: 'novel-btn-sm',
                    onClick: () => onSaveRecord({ ...r, enabled: r.enabled === false, expectedRevision: r.revision }),
                  }, r.enabled !== false ? t('disableRule') : t('enableRule')),
                  h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => setEditing(r) }, t('editItem')),
                  h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => onOpenRecordHistory(r) }, h(StudioIcon, { name: 'history', size: 12 })),
                  h('button', { type: 'button', className: 'novel-btn-sm novel-danger-btn', onClick: () => onDeleteRecord(r.id) }, h(StudioIcon, { name: 'trash', size: 12 })),
                ),
              )
            }))),

        // F23 Global Style Rules Sub-tab
        subTab === 'globalStyle' && h('section', { className: 'novel-stack', 'data-testid': 'global-style-panel' },
          editingGlobal && h('form', { className: 'novel-form', onSubmit: handleSaveGlobalRule },
            h('div', { className: 'novel-card-head' },
              h('strong', null, editingGlobal.id ? `${t('editItem')} · ${editingGlobal.id}` : t('globalStyleNew')),
              h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => setEditingGlobal(null) }, h(StudioIcon, { name: 'x', size: 12 }), t('close')),
            ),
            h('div', { className: 'novel-grid' },
              h('label', { className: 'novel-field' }, t('fieldTitle'), h('input', { value: gTitle, onChange: e => setGTitle(e.target.value), required: true })),
              h('label', { className: 'novel-field' }, t('globalStyleSceneLabel'), h('input', { value: gScene, onChange: e => setGScene(e.target.value) })),
            ),
            h('label', { className: 'novel-field' }, t('fieldText'), h('textarea', { rows: 2, value: gText, onChange: e => setGText(e.target.value) })),
            h('div', { className: 'novel-grid' },
              h('label', { className: 'novel-field' }, t('fieldBan'), h('textarea', { rows: 2, value: gBan, onChange: e => setGBan(e.target.value) })),
              h('label', { className: 'novel-field' }, t('globalStyleContradictionsLabel'), h('textarea', { rows: 2, value: gContra, onChange: e => setGContra(e.target.value) })),
            ),
            h('div', { className: 'novel-grid' },
              h('label', { className: 'novel-field' }, t('fieldPreferences'), h('textarea', { rows: 2, value: gPrefs, onChange: e => setGPrefs(e.target.value) })),
              h('label', { className: 'novel-field' }, t('globalStyleReplacementsLabel'), h('textarea', { rows: 2, value: gRepl, onChange: e => setGRepl(e.target.value) })),
            ),
            h('div', { className: 'novel-card-head' },
              h('label', { className: 'novel-check' }, h('input', { type: 'checkbox', checked: gEnabled, onChange: e => setGEnabled(e.target.checked) }), t('fieldEnabled')),
              h('button', { type: 'submit', className: 'novel-primary novel-btn-sm' }, h(StudioIcon, { name: 'check', size: 12 }), t('saveItem')),
            ),
          ),
          !globalRules.length
            ? h('div', { className: 'novel-empty-card' }, h(StudioIcon, { name: 'globe', size: 22, className: 'novel-empty-icon' }), h('p', null, t('globalStyleEmpty')))
            : h('div', { className: 'novel-card-grid' }, globalRules.map(rule => {
                const banList = normalizeStringList(recField(rule, 'ban') ?? recField(rule, 'bannedWords'))
                const sceneTag = recField(rule, 'scene')
                return h('article', { key: rule.id, className: 'novel-card' },
                  h('div', { className: 'novel-card-head' },
                    h('strong', null, rule.title || rule.id),
                    h('div', { className: 'novel-chips' },
                      sceneTag && h(Badge, { tone: 'info' }, sceneTag),
                      h(Badge, { tone: rule.enabled !== false ? 'ok' : 'idle' }, rule.enabled !== false ? t('enabled') : t('disabled')),
                    ),
                  ),
                  rule.text && h('p', null, rule.text),
                  banList.length > 0 && h('div', { className: 'novel-chips' }, banList.map((w, i) => h('span', { key: i, className: 'novel-badge novel-error' }, w))),
                  h('div', { className: 'novel-actions' },
                    h('button', {
                      type: 'button',
                      className: 'novel-btn-sm',
                      onClick: async () => {
                        const res = await apiCall('style.globalSave', { id: rule.id, title: rule.title, enabled: rule.enabled === false }, sessionId)
                        if (res.ok) setGlobalRules(res.data?.rules || [])
                      },
                    }, rule.enabled !== false ? t('disableRule') : t('enableRule')),
                    h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => startEditGlobal(rule) }, t('editItem')),
                  ),
                )
              })),
        ),

        // F23 Interactive Scenario Style Rule Tester
        hasBook && subTab === 'styleTest' && h('section', { className: 'novel-stack', 'data-testid': 'style-test-panel' },
          h('form', { className: 'novel-form', onSubmit: handleRunStyleTest },
            h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'activity', size: 15 }), t('styleTestTitle')),
            h('div', { className: 'novel-grid' },
              h('select', { value: testChapterId, onChange: e => setTestChapterId(e.target.value) },
                h('option', { value: '' }, t('reviewScopeAll')),
                (chapters || []).map(ch => h('option', { key: ch.id, value: ch.id }, `V${ch.volume || 1} #${ch.order || 1} ${ch.title || ch.id}`)),
              ),
              h('input', { value: testScene, onChange: e => setTestScene(e.target.value), placeholder: t('styleTestScenePlaceholder') }),
            ),
            h('textarea', {
              rows: 4,
              value: testSample,
              onChange: e => setTestSample(e.target.value),
              placeholder: t('styleTestSamplePlaceholder'),
            }),
            h('div', { className: 'novel-actions', style: { justifyContent: 'flex-end' } },
              h('button', { type: 'submit', className: 'novel-primary novel-btn-sm', disabled: testLoading || !testSample.trim() },
                h(StudioIcon, { name: 'play', size: 12 }), testLoading ? t('loading') : t('styleTestRunBtn'),
              ),
            ),
          ),
          testResult && h('div', { className: 'novel-card', 'data-testid': 'style-test-result' },
            h('div', { className: 'novel-chips' },
              h(Badge, { tone: 'info' }, `${t('styleTestRuleVersion')}: ${testResult.ruleVersion || '-'}`),
              h(Badge, { tone: 'ok' }, `${t('styleTestActiveRules')}: ${(testResult.activeRules || []).length}`),
              h(Badge, { tone: (testResult.conflicts || []).length > 0 ? 'error' : 'idle' }, `${t('styleTestConflicts')}: ${(testResult.conflicts || []).length}`),
              h(Badge, { tone: (testResult.hits || []).length > 0 ? 'warn' : 'ok' }, `${t('styleTestHits')}: ${(testResult.hits || []).length}`),
            ),
            (testResult.activeRules || []).length > 0 && h('div', { className: 'novel-chips' },
              testResult.activeRules.map(ar => h('span', { key: ar.id, className: 'novel-meta-tag is-accent' }, `${ar.title || ar.id} (${ar.scope || 'book'})`)),
            ),
            (testResult.conflicts || []).length > 0 && h('div', { className: 'novel-stack-sm' },
              testResult.conflicts.map((c, idx) => h('div', { key: idx, className: 'novel-notice novel-error' },
                h('span', { className: 'novel-inline' }, h(StudioIcon, { name: 'alert', size: 13 }), c.message || c.code),
              )),
            ),
            !(testResult.hits || []).length
              ? h('small', { className: 'novel-muted' }, t('styleTestNoHits'))
              : h('div', { className: 'novel-stack-sm' }, testResult.hits.map((hit, idx) => h('div', { key: idx, className: 'novel-subcard' },
                  h('div', { className: 'novel-chips' },
                    h(Badge, { tone: 'warn' }, hit.word),
                    h(Badge, null, t('reviewParagraph').replace('{n}', String(hit.paragraph ?? 1))),
                    h('small', { className: 'novel-muted' }, hit.ruleTitle || hit.ruleId),
                  ),
                  hit.snippet && h('blockquote', { className: 'novel-quote-block novel-quote-sm' }, hit.snippet),
                  hit.suggestion && h('small', { className: 'novel-muted' }, hit.suggestion),
                ))),
            testResult.revisedText !== undefined && h('div', { className: 'novel-stack-sm' },
              h('strong', { className: 'novel-section-label' }, t('styleTestDiffTitle')),
              h(DiffTable, {
                beforeText: testSample,
                afterText: testResult.revisedText,
                oldLabel: t('diffOldCol'),
                newLabel: t('diffNewCol'),
                t,
              }),
            ),
          ),
        ),

        recordHistory.open && h(HistoryDrawer, {
          key: recordHistory.record?.id || 'rec-hist',
          title: `${t('historyTitle')} · ${recordHistory.record?.title || recordHistory.record?.id || ''}`,
          revisions: recordHistory.revisions,
          loading: recordHistory.loading,
          rolling: recordHistory.rolling,
          currentText: recordHistory.record?.text || '',
          onRollback: (revId) => onRollbackRecord(recordHistory.record.id, revId),
          onClose: onCloseRecordHistory,
          t,
        }),
      )
    }

    // ─── View 7: 8 Assistants, Skills, Multi-Chapter Director & Model Usage (agents) ───

    function AgentsView({
      bookId,
      books = [],
      sessionId,
      chapters,
      onRefreshBook,
      onOpenDrafts,
      onNotify,
      onCreateBookClick,
      onOpenBookshelf,
      onOpenBook,
      initialSubTab,
      t,
    }) {
      const [subTab, setSubTab] = useState(() => initialSubTab || (bookId ? 'staff' : 'skills'))
      // Staff (F28)
      const [staffRoles, setStaffRoles] = useState([])
      const [staffDrafts, setStaffDrafts] = useState({})
      // Skills (F29)
      const [skillsList, setSkillsList] = useState([])
      const [newSkillId, setNewSkillId] = useState('')
      const [newSkillName, setNewSkillName] = useState('')
      const [newSkillMode, setNewSkillMode] = useState('inline')
      const [newSkillPath, setNewSkillPath] = useState('')
      const [newSkillInline, setNewSkillInline] = useState('')
      const [newSkillRoles, setNewSkillRoles] = useState([])
      const [assembleRole, setAssembleRole] = useState('写作')
      const [assembledResult, setAssembledResult] = useState(null)
      // Tasks & Multi-Chapter Director (F10/F21)
      const [tasks, setTasks] = useState([])
      const [directorMulti, setDirectorMulti] = useState(false)
      const [taskTarget, setTaskTarget] = useState('')
      const [taskChapters, setTaskChapters] = useState([])
      const [taskMode, setTaskMode] = useState('draft')
      const [taskEdit, setTaskEdit] = useState(false)
      const [taskStage, setTaskStage] = useState('staged')
      const [taskChain, setTaskChain] = useState(false)
      const [taskGoal, setTaskGoal] = useState('')
      const [taskBudgetCh, setTaskBudgetCh] = useState('')
      const [taskBudgetTotal, setTaskBudgetTotal] = useState('')
      const [checkpointData, setCheckpointData] = useState(null)
      const [resumeBudgetCh, setResumeBudgetCh] = useState('')
      const [resumeBudgetTask, setResumeBudgetTask] = useState('')
      // Models & Usage (F22)
      const [testedModels, setTestedModels] = useState([])
      const [newModelName, setNewModelName] = useState('')
      const [usageFilterTask, setUsageFilterTask] = useState('')
      const [usageFilterRole, setUsageFilterRole] = useState('')
      const [usageData, setUsageData] = useState({ entries: [], totals: { known: 0, knownCost: 0, unknown: 0, count: 0 } })
      const [loading, setLoading] = useState(false)
      // GitHub Skill import & managed global Skill library
      const [githubUrl, setGithubUrl] = useState('')
      const [githubId, setGithubId] = useState('')
      const [githubName, setGithubName] = useState('')
      const [githubRef, setGithubRef] = useState('')
      const [githubSubpath, setGithubSubpath] = useState('')
      const [githubRoles, setGithubRoles] = useState([])
      const [githubBusy, setGithubBusy] = useState(false)
      const [librarySkills, setLibrarySkills] = useState([])
      const [newSkillDesc, setNewSkillDesc] = useState('')
      const [skillsNotice, setSkillsNotice] = useState('')

      async function loadStaff() {
        if (!bookId) return
        const [stRes, modRes] = await Promise.all([
          apiCall('staff.get', { bookId }, sessionId),
          apiCall('models.get', {}, sessionId),
        ])
        if (stRes.ok) {
          const roles = stRes.data?.roles || []
          setStaffRoles(roles)
          const map = {}
          for (const r of roles) {
            map[r.role] = {
              name: r.name || r.role,
              model: r.model || '',
              skillsText: Array.isArray(r.skills) ? r.skills.join(', ') : '',
              allowWrite: r.readOnly ? false : (r.allowWrite !== false),
            }
          }
          setStaffDrafts(map)
        }
        if (modRes.ok) setTestedModels(modRes.data?.testedModels || [])
        await loadSkills()
      }

      async function loadSkills() {
        const calls = [apiCall('skills.libraryList', bookId ? { bookId } : {}, sessionId)]
        if (bookId) calls.unshift(apiCall('skills.list', { bookId }, sessionId))
        const results = await Promise.all(calls)
        if (bookId) {
          const res = results[0]
          const libRes = results[1]
          if (res.ok) setSkillsList(res.data?.skills || [])
          if (libRes.ok) setLibrarySkills(libRes.data?.skills || [])
        } else {
          const libRes = results[0]
          setSkillsList([])
          if (libRes.ok) setLibrarySkills(libRes.data?.skills || [])
        }
      }

      async function loadTasks() {
        if (!bookId) return
        const res = await apiCall('task.list', { bookId }, sessionId)
        if (res.ok) setTasks(res.data?.tasks || [])
      }

      async function loadUsage(overrides) {
        if (!bookId) return
        const tId = overrides?.taskId !== undefined ? overrides.taskId : usageFilterTask
        const rl = overrides?.role !== undefined ? overrides.role : usageFilterRole
        const res = await apiCall('usage.query', {
          bookId,
          ...(tId ? { taskId: tId.trim() } : {}),
          ...(rl ? { role: rl } : {}),
        }, sessionId)
        if (res.ok) setUsageData(res.data || { entries: [], totals: { known: 0, knownCost: 0, unknown: 0, count: 0 } })
      }

      useEffect(() => {
        if (subTab === 'skills') { void loadSkills(); return }
        if (!bookId) return
        if (subTab === 'staff') loadStaff()
        else if (subTab === 'director') loadTasks()
        else if (subTab === 'models') {
          apiCall('models.get', {}, sessionId).then(r => { if (r.ok) setTestedModels(r.data?.testedModels || []) })
          loadUsage()
        }
      }, [subTab, bookId])

      async function handleSaveStaffRole(roleObj) {
        const d = staffDrafts[roleObj.role] || {}
        const res = await apiCall('staff.save', {
          bookId,
          role: roleObj.role,
          name: (d.name || roleObj.role).trim(),
          model: d.model ? d.model.trim() : null,
          skills: normalizeStringList(d.skillsText || ''),
          allowWrite: roleObj.readOnly ? false : Boolean(d.allowWrite),
        }, sessionId)
        if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
        setStaffRoles(res.data?.roles || [])
        onNotify && onNotify(`${t('staffSavedOk')}: ${roleObj.role}`, 'ok')
      }

      async function saveSkillsArray(nextSkills) {
        setLoading(true)
        const res = await apiCall('skills.save', { bookId, skills: nextSkills }, sessionId)
        setLoading(false)
        if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return false }
        setSkillsList(res.data?.skills || [])
        onNotify && onNotify(t('skillsSavedOk'), 'ok')
        return true
      }

      async function handleAddSkill(e) {
        if (e && e.preventDefault) e.preventDefault()
        if (!newSkillName.trim()) return
        if (newSkillMode === 'inline') {
          if (!newSkillInline.trim()) {
            onNotify && onNotify(t('skillsInlinePlaceholder'), 'error')
            return
          }
          setLoading(true)
          const res = await apiCall('skills.createCustom', {
            bookId,
            ...(newSkillId.trim() ? { id: newSkillId.trim() } : {}),
            name: newSkillName.trim(),
            ...(newSkillDesc.trim() ? { description: newSkillDesc.trim() } : {}),
            inline: newSkillInline,
            roles: newSkillRoles,
            enabled: true,
          }, sessionId)
          setLoading(false)
          if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
          onNotify && onNotify(t('skillsSavedOk'), 'ok')
          setNewSkillId('')
          setNewSkillName('')
          setNewSkillPath('')
          setNewSkillInline('')
          setNewSkillDesc('')
          setNewSkillRoles([])
          await loadSkills()
          return
        }
        if (!bookId) {
          onNotify && onNotify(t('skillsNoBookHint'), 'error')
          return
        }
        if (!newSkillPath.trim()) {
          onNotify && onNotify(t('skillsPathPlaceholder'), 'error')
          return
        }
        const entry = {
          id: newSkillId.trim() || `skill_${Date.now().toString(36)}`,
          name: newSkillName.trim(),
          path: newSkillPath.trim(),
          enabled: true,
          roles: newSkillRoles,
        }
        const ok = await saveSkillsArray([...skillsList, entry])
        if (ok) {
          setNewSkillId('')
          setNewSkillName('')
          setNewSkillPath('')
          setNewSkillInline('')
          setNewSkillDesc('')
          setNewSkillRoles([])
        }
      }

      async function handleImportGithub(e, existingSkill) {
        if (e && e.preventDefault) e.preventDefault()
        const url = existingSkill ? (existingSkill.sourceUrl || '') : githubUrl.trim()
        if (!url) return
        setGithubBusy(true)
        setSkillsNotice('')
        const res = await apiCall('skills.importGithub', {
          bookId,
          url,
          ...(existingSkill
            ? { id: existingSkill.id, ...(Array.isArray(existingSkill.roles) && existingSkill.roles.length ? { roles: existingSkill.roles } : {}) }
            : {
                ...(githubId.trim() ? { id: githubId.trim() } : {}),
                ...(githubName.trim() ? { name: githubName.trim() } : {}),
                ...(githubRef.trim() ? { ref: githubRef.trim() } : {}),
                ...(githubSubpath.trim() ? { subpath: githubSubpath.trim() } : {}),
                roles: githubRoles,
              }),
        }, sessionId)
        setGithubBusy(false)
        if (!res.ok) {
          const msg = res.message || res.code || t('skillsGithubFailed')
          setSkillsNotice(`${t('skillsGithubFailed')}: ${msg}`)
          onNotify && onNotify(`${t('skillsGithubFailed')}: ${msg}`, 'error')
          return
        }
        const importedName = res.data?.skill?.name || res.data?.skill?.id || ''
        setSkillsNotice(`${t('skillsGithubImported')}: ${importedName}`)
        onNotify && onNotify(`${t('skillsGithubImported')}: ${importedName}`, 'ok')
        if (!existingSkill) {
          setGithubUrl('')
          setGithubId('')
          setGithubName('')
          setGithubRef('')
          setGithubSubpath('')
          setGithubRoles([])
        }
        await loadSkills()
      }

      async function handleAttachLibrarySkill(libSkill) {
        setLoading(true)
        const res = await apiCall('skills.attach', { bookId, id: libSkill.id }, sessionId)
        setLoading(false)
        if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
        onNotify && onNotify(t('skillsAttachOk'), 'ok')
        await loadSkills()
      }

      async function handleRemoveManagedSkill(libSkill) {
        if (typeof globalThis.confirm === 'function' && !globalThis.confirm(t('skillsRemoveManagedConfirm'))) return
        setLoading(true)
        const res = await apiCall('skills.removeManaged', { bookId, id: libSkill.id }, sessionId)
        setLoading(false)
        if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
        onNotify && onNotify(t('skillsLibraryDeleteOk'), 'ok')
        await loadSkills()
      }

      async function handleAssembleSkills() {
        const res = await apiCall('skills.assemble', { bookId, ...(assembleRole ? { role: assembleRole } : {}) }, sessionId)
        if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
        setAssembledResult(res.data)
      }

      async function handleStartTask(e) {
        if (e && e.preventDefault) e.preventDefault()
        const bCh = parseFiniteNumber(taskBudgetCh)
        const bTotal = parseFiniteNumber(taskBudgetTotal)
        const budget = (bCh || bTotal) ? { ...(bCh ? { chapter: bCh } : {}), ...(bTotal ? { task: bTotal } : {}) } : undefined
        const args = {
          bookId,
          ...(directorMulti
            ? {
                chapters: taskChapters,
                stage: taskStage,
                candidateChain: taskChain,
              }
            : {
                ...(taskTarget ? { target: taskTarget } : {}),
                mode: taskMode,
                edit: taskEdit,
              }),
          ...(taskGoal.trim() ? { goal: taskGoal.trim() } : {}),
          ...(budget ? { budget } : {}),
        }
        setLoading(true)
        const res = await apiCall('task.start', args, sessionId)
        setLoading(false)
        if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
        onNotify && onNotify(t('directorStartedOk'), 'ok')
        setTaskGoal('')
        await loadTasks()
        if (res.data?.task?.id) await handleInspectCheckpoint(res.data.task.id)
      }

      async function handleInspectCheckpoint(taskId) {
        const res = await apiCall('task.checkpoint', { bookId, taskId }, sessionId)
        if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
        setCheckpointData(res.data)
      }

      async function handleTaskAction(actionName, taskId, extra = {}) {
        const res = await apiCall(actionName, { bookId, taskId, ...extra }, sessionId)
        if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
        await loadTasks()
        await handleInspectCheckpoint(taskId)
        onRefreshBook && onRefreshBook()
      }

      async function handleCopyTaskPrompt(cp) {
        if (!cp?.task) return
        const ns = cp.nextStep
        const prompt = [
          `# Novel-Engine 任务协作步骤`,
          `- 作品 ID: ${bookId}`,
          `- 任务 ID: ${cp.task.id}`,
          `- 当前步骤: step=${ns?.stepIndex ?? cp.task.stepIndex}, role=${ns?.role ?? cp.task.currentRole}`,
          ns?.chapterId ? `- 目标章节: ${ns.chapterId}` : '',
          ns?.ticket ? `- 一次性票据: ${ns.ticket}` : '',
          ns?.model ? `- 路由模型: ${ns.model}` : '',
          cp.task.goal ? `- 任务目标: ${cp.task.goal}` : '',
          ns?.skills?.prompt ? `\n## 已装配 Skill 要求\n${ns.skills.prompt}` : '',
          `\n请执行当前角色职责后调用 novel_workflow (action="task_submit") 提交 report / changes / usage。`,
        ].filter(Boolean).join('\n')
        try {
          await globalThis.navigator?.clipboard?.writeText(prompt)
          onNotify && onNotify(t('directorPromptCopied'), 'ok')
        } catch {
          onNotify && onNotify(t('copyFailed'), 'error')
        }
      }

      async function handleSaveModels(nextList) {
        const res = await apiCall('models.save', { testedModels: nextList }, sessionId)
        if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
        setTestedModels(res.data?.testedModels || nextList)
        onNotify && onNotify(t('modelsSavedOk'), 'ok')
      }

      const activeCpTask = checkpointData?.task || null
      const parseSkillIds = (value) => String(value || '').split(',').map(s => s.trim()).filter(Boolean)
      const skillOptions = []
      const seenSkillIds = new Set()
      for (const sk of [...skillsList, ...librarySkills]) {
        if (sk && sk.id && !seenSkillIds.has(sk.id)) {
          seenSkillIds.add(sk.id)
          skillOptions.push({ id: sk.id, name: sk.name || sk.id })
        }
      }
      const noBookCard = !bookId
        ? h(NoBookSelectedCard, {
            iconName: 'bot',
            title: t('navAgents'),
            description: t('welcomeModAgents'),
            books,
            onCreateBookClick,
            onOpenBookshelf,
            onOpenBook,
            t,
          })
        : null

      return h('div', { className: 'novel-stack', 'data-testid': 'agents-view' },
        h('div', { className: 'novel-segmented' },
          h('button', { type: 'button', className: subTab === 'staff' ? 'active' : '', onClick: () => setSubTab('staff') },
            h(StudioIcon, { name: 'bot', size: 13 }), t('agentsSubStaff'),
          ),
          h('button', { type: 'button', className: subTab === 'skills' ? 'active' : '', onClick: () => setSubTab('skills') },
            h(StudioIcon, { name: 'fileText', size: 13 }), t('agentsSubSkills'),
          ),
          h('button', { type: 'button', className: subTab === 'director' ? 'active' : '', onClick: () => setSubTab('director') },
            h(StudioIcon, { name: 'play', size: 13 }), t('agentsSubDirector'),
          ),
          h('button', { type: 'button', className: subTab === 'models' ? 'active' : '', onClick: () => setSubTab('models') },
            h(StudioIcon, { name: 'activity', size: 13 }), t('agentsSubModels'),
          ),
        ),

        // Sub-tab 1: 8 Assistants + Editor (F28)
        subTab === 'staff' && (bookId ? h('section', { className: 'novel-stack', 'data-testid': 'agents-staff-panel' },
          h('div', { className: 'novel-head-bar' },
            h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'bot', size: 15 }), t('staffTitle')),
            h('button', { type: 'button', className: 'novel-btn-sm', onClick: loadStaff }, h(StudioIcon, { name: 'refresh', size: 12 }), t('refresh')),
          ),
          h('small', { className: 'novel-muted' }, t('staffHint')),
          h('div', { className: 'novel-card-grid' }, (staffRoles.length ? staffRoles : ASSISTANT_ROLE_LIST.map(r => ({
            role: r,
            name: r,
            readOnly: r === '总编剧' || r === '审稿',
            allowWrite: r !== '总编剧' && r !== '审稿',
            allowedTargets: [],
            allowedRecordTypes: [],
            skills: [],
          }))).map((roleObj) => {
            const draft = staffDrafts[roleObj.role] || {
              name: roleObj.name || roleObj.role,
              model: roleObj.model || '',
              skillsText: (roleObj.skills || []).join(', '),
              allowWrite: roleObj.readOnly ? false : (roleObj.allowWrite !== false),
            }
            const updateField = (patch) => setStaffDrafts(prev => ({ ...prev, [roleObj.role]: { ...draft, ...patch } }))
            return h('article', { key: roleObj.role, className: 'novel-card', 'data-staff-role': roleObj.role },
              h('div', { className: 'novel-card-head' },
                h('strong', null, roleObj.role),
                h(Badge, { tone: roleObj.readOnly ? 'info' : 'ok' }, roleObj.readOnly ? t('staffReadOnlyBadge') : t('staffCandidateWriteBadge')),
              ),
              roleObj.description && h('small', { className: 'novel-muted' }, roleObj.description),
              h('div', { className: 'novel-grid' },
                h('label', { className: 'novel-field' }, t('staffNameLabel'), h('input', { value: draft.name, onChange: e => updateField({ name: e.target.value }) })),
                h('label', { className: 'novel-field' },
                  t('staffModelLabel'),
                  testedModels.length > 0
                    ? h('select', { value: draft.model, onChange: e => updateField({ model: e.target.value }) },
                        h('option', { value: '' }, t('noneOption')),
                        testedModels.map(m => h('option', { key: m, value: m }, m)),
                      )
                    : h('input', { value: draft.model, onChange: e => updateField({ model: e.target.value }) }),
                ),
              ),
              h('label', { className: 'novel-field' },
                t('staffSkillsLabel'),
                h('input', { value: draft.skillsText, onChange: e => updateField({ skillsText: e.target.value }) }),
              ),
              skillOptions.length > 0
                ? h('div', { className: 'novel-field' },
                    h('span', null, t('staffSkillPickerLabel')),
                    h('div', { className: 'novel-multiselect-box' }, skillOptions.map(sk => {
                      const selected = parseSkillIds(draft.skillsText).includes(sk.id)
                      return h('label', { key: sk.id, className: 'novel-multiselect-pill' },
                        h('input', {
                          type: 'checkbox',
                          checked: selected,
                          onChange: () => {
                            const ids = parseSkillIds(draft.skillsText)
                            const nextIds = selected ? ids.filter(x => x !== sk.id) : [...ids, sk.id]
                            updateField({ skillsText: nextIds.join(', ') })
                          },
                        }),
                        `${sk.name} (${sk.id})`,
                      )
                    })),
                  )
                : h('small', { className: 'novel-muted' }, t('staffSkillPickerEmpty')),
              h('div', { className: 'novel-card-head' },
                roleObj.readOnly
                  ? h('small', { className: 'novel-muted' }, t('staffReadOnlyCeiling'))
                  : h('label', { className: 'novel-check' },
                      h('input', { type: 'checkbox', checked: Boolean(draft.allowWrite), onChange: e => updateField({ allowWrite: e.target.checked }) }),
                      t('staffAllowWriteLabel'),
                    ),
                h('button', { type: 'button', className: 'novel-primary novel-btn-sm', onClick: () => handleSaveStaffRole(roleObj) },
                  h(StudioIcon, { name: 'save', size: 12 }), t('saveItem'),
                ),
              ),
            )
          })),
        ) : noBookCard),

        // Sub-tab 2: Allowlisted Skills, GitHub Import & Global Managed Library (F29)
        subTab === 'skills' && h('section', { className: 'novel-stack', 'data-testid': 'agents-skills-panel' },
          h('div', { className: 'novel-head-bar' },
            h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'fileText', size: 15 }), t('skillsTitle')),
            h('small', { className: 'novel-muted' }, t('skillsHint')),
          ),
          !bookId && h('div', { className: 'novel-notice', role: 'status' }, t('skillsNoBookHint')),
          skillsNotice && h('div', { className: 'novel-notice', role: 'status' }, skillsNotice),

          h('form', { className: 'novel-form', onSubmit: (e) => handleImportGithub(e), 'data-testid': 'skills-github-import-form' },
            h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'download', size: 15 }), t('skillsGithubTitle')),
            h('small', { className: 'novel-muted' }, t('skillsGithubHint')),
            h('label', { className: 'novel-field' }, t('skillsGithubUrlLabel'),
              h('input', {
                value: githubUrl,
                onChange: e => setGithubUrl(e.target.value),
                placeholder: t('skillsGithubUrlPlaceholder'),
                required: true,
              }),
            ),
            h('div', { className: 'novel-grid' },
              h('label', { className: 'novel-field' }, t('skillsGithubIdLabel'), h('input', { value: githubId, onChange: e => setGithubId(e.target.value), placeholder: 'ani-book-skill' })),
              h('label', { className: 'novel-field' }, t('skillsGithubNameLabel'), h('input', { value: githubName, onChange: e => setGithubName(e.target.value) })),
              h('label', { className: 'novel-field' }, t('skillsGithubRefLabel'), h('input', { value: githubRef, onChange: e => setGithubRef(e.target.value), placeholder: 'main' })),
              h('label', { className: 'novel-field' }, t('skillsGithubSubpathLabel'), h('input', { value: githubSubpath, onChange: e => setGithubSubpath(e.target.value), placeholder: 'SKILL.md' })),
            ),
            h('div', { className: 'novel-field' },
              h('span', null, t('skillsRolesLabel')),
              h('div', { className: 'novel-multiselect-box' }, ASSISTANT_ROLE_LIST.map(rl => h('label', { key: rl, className: 'novel-multiselect-pill' },
                h('input', {
                  type: 'checkbox',
                  checked: githubRoles.includes(rl),
                  onChange: () => setGithubRoles(prev => prev.includes(rl) ? prev.filter(x => x !== rl) : [...prev, rl]),
                }),
                rl,
              ))),
            ),
            h('div', { className: 'novel-actions', style: { justifyContent: 'flex-end' } },
              h('button', { type: 'submit', className: 'novel-primary novel-btn-sm', disabled: githubBusy || !githubUrl.trim() },
                h(StudioIcon, { name: 'download', size: 12 }), githubBusy ? t('skillsGithubImporting') : t('skillsGithubImportBtn'),
              ),
            ),
          ),

          h('form', { className: 'novel-form', onSubmit: handleAddSkill, 'data-testid': 'skills-custom-form' },
            h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'plus', size: 15 }), t('skillsCustomTitle')),
            h('small', { className: 'novel-muted' }, t('skillsCustomHint')),
            h('div', { className: 'novel-grid' },
              h('label', { className: 'novel-field' }, t('skillsIdLabel'), h('input', { value: newSkillId, onChange: e => setNewSkillId(e.target.value), placeholder: 'skill_pacing' })),
              h('label', { className: 'novel-field' }, t('skillsNameLabel'), h('input', { value: newSkillName, onChange: e => setNewSkillName(e.target.value), required: true })),
            ),
            h('label', { className: 'novel-field' }, t('skillsDescriptionLabel'), h('input', { value: newSkillDesc, onChange: e => setNewSkillDesc(e.target.value) })),
            h('div', { className: 'novel-segmented' },
              h('button', { type: 'button', className: newSkillMode === 'inline' ? 'active' : '', onClick: () => setNewSkillMode('inline') }, t('skillsModeInline')),
              h('button', { type: 'button', className: newSkillMode === 'path' ? 'active' : '', onClick: () => setNewSkillMode('path') }, t('skillsModePath')),
            ),
            newSkillMode === 'path'
              ? h('input', { value: newSkillPath, onChange: e => setNewSkillPath(e.target.value), placeholder: t('skillsPathPlaceholder') })
              : h('textarea', { rows: 3, value: newSkillInline, onChange: e => setNewSkillInline(e.target.value), placeholder: t('skillsInlinePlaceholder') }),
            h('div', { className: 'novel-field' },
              h('span', null, t('skillsRolesLabel')),
              h('div', { className: 'novel-multiselect-box' }, ASSISTANT_ROLE_LIST.map(rl => h('label', { key: rl, className: 'novel-multiselect-pill' },
                h('input', {
                  type: 'checkbox',
                  checked: newSkillRoles.includes(rl),
                  onChange: () => setNewSkillRoles(prev => prev.includes(rl) ? prev.filter(x => x !== rl) : [...prev, rl]),
                }),
                rl,
              ))),
            ),
            h('div', { className: 'novel-actions', style: { justifyContent: 'flex-end' } },
              h('button', { type: 'submit', className: 'novel-primary novel-btn-sm', disabled: loading || !newSkillName.trim() },
                h(StudioIcon, { name: 'plus', size: 12 }), newSkillMode === 'inline' ? t('skillsCreateCustomBtn') : t('skillsAddBtn'),
              ),
            ),
          ),

          h('div', { className: 'novel-section-label' }, t('skillsConfiguredTitle')),
          !skillsList.length
            ? h('div', { className: 'novel-empty-card' }, h('p', null, t('skillsEmpty')))
            : h('div', { className: 'novel-card-grid', 'data-testid': 'skills-book-list' }, skillsList.map((sk, idx) => h('article', { key: sk.id || idx, className: 'novel-card' },
                h('div', { className: 'novel-card-head' },
                  h('strong', null, `${sk.name} (${sk.id})`),
                  h('div', { className: 'novel-chips' },
                    h(Badge, { tone: sk.status === 'missing' || sk.status === 'error' ? 'error' : 'ok' },
                      sk.status === 'missing' ? t('skillsStatusMissing') : sk.status === 'error' ? t('skillsStatusError') : t('skillsStatusOk'),
                    ),
                    h(Badge, { tone: sk.enabled !== false ? 'ok' : 'idle' }, sk.enabled !== false ? t('enabled') : t('disabled')),
                    sk.source === 'github' && h(Badge, { tone: 'info' }, t('skillsSourceGithub')),
                    sk.source === 'custom' && h(Badge, null, t('skillsSourceCustom')),
                  ),
                ),
                sk.description && h('p', { className: 'novel-excerpt' }, sk.description),
                sk.path && h('span', { className: 'novel-id-inline' }, sk.path),
                sk.sourceUrl && h('div', { className: 'novel-row' },
                  h('small', { className: 'novel-muted' }, `${t('skillsGithubSourceLabel')}: `),
                  h('a', { href: sk.sourceUrl, target: '_blank', rel: 'noopener noreferrer', className: 'novel-link', style: { overflowWrap: 'anywhere' } }, sk.sourceUrl),
                ),
                (sk.sourceRef || sk.sourceCommit) && h('small', { className: 'novel-muted' },
                  `${sk.sourceRef ? `ref: ${sk.sourceRef}` : ''}${sk.sourceRef && sk.sourceCommit ? ' · ' : ''}${sk.sourceCommit ? `${t('skillsGithubCommitLabel')}: ${sk.sourceCommit.slice(0, 12)}` : ''}`),
                sk.inline && h('p', { className: 'novel-excerpt' }, sk.inline),
                sk.reason && h('small', { style: { color: 'var(--dsw-alias-state-error-primary)' } }, sk.reason),
                Array.isArray(sk.roles) && sk.roles.length > 0 && h('div', { className: 'novel-chips' }, sk.roles.map(r => h(Badge, { key: r }, r))),
                h('div', { className: 'novel-actions' },
                  h('button', {
                    type: 'button',
                    className: 'novel-btn-sm',
                    onClick: () => saveSkillsArray(skillsList.map((item, i) => i === idx ? { ...item, enabled: item.enabled === false } : item)),
                  }, sk.enabled !== false ? t('disableRule') : t('enableRule')),
                  sk.source === 'github' && sk.sourceUrl && h('button', {
                    type: 'button',
                    className: 'novel-btn-sm novel-btn-accent',
                    disabled: githubBusy,
                    onClick: () => handleImportGithub(null, sk),
                  }, h(StudioIcon, { name: 'refresh', size: 12 }), t('skillsGithubUpdateBtn')),
                  h('button', {
                    type: 'button',
                    className: 'novel-btn-sm novel-danger-btn',
                    onClick: () => saveSkillsArray(skillsList.filter((_, i) => i !== idx)),
                  }, h(StudioIcon, { name: 'trash', size: 12 })),
                ),
              ))),

          h('div', { className: 'novel-form', 'data-testid': 'skills-library-panel' },
            h('div', { className: 'novel-card-head' },
              h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'layers', size: 15 }), t('skillsLibraryTitle')),
              h('button', { type: 'button', className: 'novel-btn-sm', onClick: loadSkills }, h(StudioIcon, { name: 'refresh', size: 12 })),
            ),
            h('small', { className: 'novel-muted' }, t('skillsLibraryHint')),
            !librarySkills.length
              ? h('p', { className: 'novel-muted' }, t('skillsLibraryEmpty'))
              : h('div', { className: 'novel-card-grid' }, librarySkills.map(lib => h('article', { key: lib.id, className: 'novel-card' },
                  h('div', { className: 'novel-card-head' },
                    h('strong', null, `${lib.name} (${lib.id})`),
                    h('div', { className: 'novel-chips' },
                      h(Badge, { tone: lib.status === 'ok' ? 'ok' : 'error' }, lib.status === 'ok' ? t('skillsStatusOk') : t('skillsStatusError')),
                      lib.source === 'github' && h(Badge, { tone: 'info' }, t('skillsSourceGithub')),
                      lib.source === 'custom' && h(Badge, null, t('skillsSourceCustom')),
                      lib.attached && h(Badge, { tone: 'ok' }, t('skillsAttachedBadge')),
                    ),
                  ),
                  lib.description && h('p', { className: 'novel-excerpt' }, lib.description),
                  lib.sourceUrl && h('a', { href: lib.sourceUrl, target: '_blank', rel: 'noopener noreferrer', className: 'novel-link', style: { overflowWrap: 'anywhere' } }, lib.sourceUrl),
                  lib.reason && h('small', { style: { color: 'var(--dsw-alias-state-error-primary)' } }, lib.reason),
                  h('div', { className: 'novel-actions' },
                    lib.attached
                      ? h('small', { className: 'novel-muted' }, t('skillsAttachedBadge'))
                      : h('button', { type: 'button', className: 'novel-btn-sm novel-btn-accent', disabled: loading || !bookId, title: !bookId ? t('skillsNoBookHint') : undefined, onClick: () => handleAttachLibrarySkill(lib) },
                          t('skillsAttachBtn')),
                    h('button', { type: 'button', className: 'novel-btn-sm novel-danger-btn', disabled: loading, onClick: () => handleRemoveManagedSkill(lib) },
                      h(StudioIcon, { name: 'trash', size: 12 }), t('skillsRemoveManagedBtn')),
                  ),
                ))),
          ),

          // Assemble Preview
          bookId && h('div', { className: 'novel-form', 'data-testid': 'skills-assemble-box' },
            h('div', { className: 'novel-card-head' },
              h('strong', null, t('skillsAssembleTitle')),
              h('div', { className: 'novel-actions' },
                h('select', { style: { width: 'auto', padding: '4px 8px' }, value: assembleRole, onChange: e => setAssembleRole(e.target.value) },
                  ASSISTANT_ROLE_LIST.map(r => h('option', { key: r, value: r }, r)),
                ),
                h('button', { type: 'button', className: 'novel-btn-sm novel-btn-accent', onClick: handleAssembleSkills },
                  h(StudioIcon, { name: 'eye', size: 12 }), t('skillsAssembleBtn'),
                ),
              ),
            ),
            assembledResult && h('div', { className: 'novel-stack-sm' },
              h('div', { className: 'novel-chips' },
                h(Badge, { tone: 'ok' }, `Active: ${(assembledResult.activeSkills || []).length}`),
                (assembledResult.missingSkills || []).length > 0 && h(Badge, { tone: 'error' }, `Missing: ${assembledResult.missingSkills.length}`),
              ),
              h('textarea', { className: 'novel-ai-prompt', readOnly: true, rows: 4, value: assembledResult.prompt || '' }),
            ),
          ),
        ),

        // Sub-tab 3: Tasks & Multi-Chapter Director (F10/F21)
        subTab === 'director' && (bookId ? h('section', { className: 'novel-stack', 'data-testid': 'agents-director-panel' },
          h('form', { className: 'novel-form', onSubmit: handleStartTask },
            h('div', { className: 'novel-card-head' },
              h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'play', size: 14 }), t('directorStartTitle')),
              h('div', { className: 'novel-segmented' },
                h('button', { type: 'button', className: !directorMulti ? 'active' : '', onClick: () => setDirectorMulti(false) }, t('directorSingleMode')),
                h('button', { type: 'button', className: directorMulti ? 'active' : '', onClick: () => setDirectorMulti(true) }, t('directorMultiMode')),
              ),
            ),
            !directorMulti
              ? h('div', { className: 'novel-grid' },
                  h('label', { className: 'novel-field' },
                    t('directorTargetChapter'),
                    h('select', { value: taskTarget, onChange: e => setTaskTarget(e.target.value) },
                      h('option', { value: '' }, t('noneOption')),
                      (chapters || []).map(ch => h('option', { key: ch.id, value: ch.id }, `V${ch.volume || 1} #${ch.order || 1} ${ch.title || ch.id}`)),
                    ),
                  ),
                  h('label', { className: 'novel-field' },
                    t('directorWriteMode'),
                    h('select', { value: taskMode, onChange: e => setTaskMode(e.target.value) },
                      h('option', { value: 'draft' }, t('directorModeDraft')),
                      h('option', { value: 'continue' }, t('directorModeContinue')),
                      h('option', { value: 'expand' }, t('directorModeExpand')),
                      h('option', { value: 'polish' }, t('directorModePolish')),
                    ),
                  ),
                )
              : h('div', { className: 'novel-stack-sm' },
                  h('div', { className: 'novel-field' },
                    h('span', null, t('directorSelectChapters')),
                    h('div', { className: 'novel-multiselect-box' }, (chapters || []).map(ch => h('label', { key: ch.id, className: 'novel-multiselect-pill' },
                      h('input', {
                        type: 'checkbox',
                        checked: taskChapters.includes(ch.id),
                        onChange: () => setTaskChapters(prev => prev.includes(ch.id) ? prev.filter(x => x !== ch.id) : [...prev, ch.id]),
                      }),
                      `V${ch.volume || 1}#${ch.order || 1} ${ch.title || ch.id}`,
                    ))),
                  ),
                  h('div', { className: 'novel-grid' },
                    h('label', { className: 'novel-field' },
                      t('directorStageMode'),
                      h('select', { value: taskStage, onChange: e => setTaskStage(e.target.value) },
                        h('option', { value: 'staged' }, t('directorStageStaged')),
                        h('option', { value: 'auto' }, t('directorStageAuto')),
                      ),
                    ),
                    h('label', { className: 'novel-check', style: { alignSelf: 'end', paddingBottom: '7px' } },
                      h('input', { type: 'checkbox', checked: taskChain, onChange: e => setTaskChain(e.target.checked) }),
                      t('directorCandidateChain'),
                    ),
                  ),
                ),
            !directorMulti && h('label', { className: 'novel-check' },
              h('input', { type: 'checkbox', checked: taskEdit, onChange: e => setTaskEdit(e.target.checked) }),
              t('directorEditFlow'),
            ),
            h('div', { className: 'novel-grid' },
              h('label', { className: 'novel-field' }, t('directorBudgetChapter'), h('input', { type: 'number', min: 1, value: taskBudgetCh, onChange: e => setTaskBudgetCh(e.target.value) })),
              h('label', { className: 'novel-field' }, t('directorBudgetTask'), h('input', { type: 'number', min: 1, value: taskBudgetTotal, onChange: e => setTaskBudgetTotal(e.target.value) })),
            ),
            h('input', { value: taskGoal, onChange: e => setTaskGoal(e.target.value), placeholder: t('directorGoalPlaceholder') }),
            h('div', { className: 'novel-actions', style: { justifyContent: 'flex-end' } },
              h('button', { type: 'submit', className: 'novel-primary novel-btn-sm', disabled: loading },
                h(StudioIcon, { name: 'play', size: 12 }), t('directorStartBtn'),
              ),
            ),
          ),

          // Checkpoint Inspector
          activeCpTask && h('section', { className: 'novel-accent-card', 'data-testid': 'task-checkpoint-inspector' },
            h('div', { className: 'novel-card-head' },
              h('div', { className: 'novel-chips' },
                h('strong', null, `${t('directorCheckpointTitle')} · ${activeCpTask.id}`),
                h(Badge, { tone: activeCpTask.status === 'completed' ? 'ok' : activeCpTask.status === 'running' ? 'info' : 'warn' }, activeCpTask.status),
                activeCpTask.failure && h(Badge, { tone: 'error' }, activeCpTask.failure),
              ),
              h('button', { type: 'button', className: 'novel-btn-sm novel-btn-accent', onClick: () => handleCopyTaskPrompt(checkpointData) },
                h(StudioIcon, { name: 'copy', size: 12 }), t('directorCopyPromptBtn'),
              ),
            ),
            // Visual Role Pipeline Stepper
            h('div', { className: 'novel-stepper' }, (activeCpTask.route || []).map((roleName, idx) => {
              const cls = idx < (activeCpTask.stepIndex || 0) || activeCpTask.status === 'completed'
                ? 'is-done'
                : (idx === (activeCpTask.stepIndex || 0) && activeCpTask.status === 'running' ? 'is-current' : '')
              return h('span', { key: `${roleName}-${idx}`, className: `novel-step-chip ${cls}` },
                `${idx + 1}. ${roleName}`,
              )
            })),
            checkpointData?.nextStep && h('div', { className: 'novel-chips' },
              h('span', { className: 'novel-meta-tag is-accent' }, `${t('directorNextStep')}: ${checkpointData.nextStep.role} (step ${checkpointData.nextStep.stepIndex})`),
              checkpointData.nextStep.ticket && h('span', { className: 'novel-id-inline' }, `${t('directorTicketLabel')}: ${checkpointData.nextStep.ticket}`),
            ),
            activeCpTask.failureReason && h('div', { className: 'novel-notice novel-error' }, activeCpTask.failureReason),
            activeCpTask.draftIds?.length > 0 && h('div', { className: 'novel-chips' },
              h('small', { className: 'novel-muted' }, `${t('directorDraftsProduced')}:`),
              activeCpTask.draftIds.map(did => h('button', { key: did, type: 'button', className: 'novel-chip', onClick: () => onOpenDrafts && onOpenDrafts(did) }, did)),
            ),
            // Budget Resume Inputs when failure === 'budget'
            activeCpTask.status === 'paused' && activeCpTask.failure === 'budget' && h('div', { className: 'novel-stack-sm' },
              h('strong', { style: { fontSize: '12px' } }, t('directorBudgetResumeTitle')),
              h('div', { className: 'novel-row' },
                h('input', { className: 'novel-num-input', type: 'number', min: 1, value: resumeBudgetCh, onChange: e => setResumeBudgetCh(e.target.value), placeholder: t('directorBudgetChapter') }),
                h('input', { className: 'novel-num-input', type: 'number', min: 1, value: resumeBudgetTask, onChange: e => setResumeBudgetTask(e.target.value), placeholder: t('directorBudgetTask') }),
                h('button', {
                  type: 'button',
                  className: 'novel-primary novel-btn-sm',
                  onClick: () => {
                    const bCh = parseFiniteNumber(resumeBudgetCh)
                    const bTk = parseFiniteNumber(resumeBudgetTask)
                    const nextBudget = { ...(bCh ? { chapter: bCh } : {}), ...(bTk ? { task: bTk } : {}) }
                    handleTaskAction('task.resume', activeCpTask.id, { budget: nextBudget })
                  },
                }, t('directorBudgetResumeBtn')),
              ),
            ),
            h('div', { className: 'novel-actions' },
              activeCpTask.status === 'running' && h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => handleTaskAction('task.pause', activeCpTask.id) },
                h(StudioIcon, { name: 'pause', size: 12 }), t('directorPauseBtn'),
              ),
              activeCpTask.status === 'paused' && activeCpTask.failure !== 'budget' && h('button', {
                type: 'button',
                className: 'novel-primary novel-btn-sm',
                onClick: () => handleTaskAction('task.resume', activeCpTask.id, activeCpTask.pendingStageConfirm ? { stageConfirm: true } : {}),
              }, h(StudioIcon, { name: 'play', size: 12 }), activeCpTask.pendingStageConfirm ? t('directorStageConfirmBtn') : t('directorResumeBtn')),
              (activeCpTask.status === 'running' || activeCpTask.status === 'failed' || activeCpTask.status === 'paused') && h('button', {
                type: 'button',
                className: 'novel-btn-sm',
                onClick: () => handleTaskAction('task.retry', activeCpTask.id),
              }, h(StudioIcon, { name: 'rotateCcw', size: 12 }), t('directorRetryBtn')),
              activeCpTask.status !== 'cancelled' && activeCpTask.status !== 'completed' && h('button', {
                type: 'button',
                className: 'novel-btn-sm novel-danger-btn',
                onClick: () => handleTaskAction('task.cancel', activeCpTask.id),
              }, h(StudioIcon, { name: 'x', size: 12 }), t('directorCancelBtn')),
            ),
          ),

          // Task List
          h('div', { className: 'novel-head-bar' },
            h('strong', { className: 'novel-section-label' }, `${t('directorTaskListTitle')} (${tasks.length})`),
            h('button', { type: 'button', className: 'novel-btn-sm', onClick: loadTasks }, h(StudioIcon, { name: 'refresh', size: 12 }), t('refresh')),
          ),
          !tasks.length
            ? h('div', { className: 'novel-empty-card' }, h('p', null, t('directorNoTasks')))
            : h('div', { className: 'novel-list' }, tasks.map(tk => h('article', { key: tk.id, className: `novel-card${activeCpTask?.id === tk.id ? ' active' : ''}` },
                h('div', { className: 'novel-card-head' },
                  h('div', { className: 'novel-chips' },
                    h('strong', null, tk.id),
                    h(Badge, { tone: tk.status === 'completed' ? 'ok' : tk.status === 'running' ? 'info' : tk.status === 'cancelled' ? 'error' : 'warn' }, tk.status),
                    tk.currentRole && h(Badge, null, tk.currentRole),
                    tk.stage && h(Badge, null, tk.stage),
                  ),
                  h('button', { type: 'button', className: 'novel-btn-sm novel-btn-accent', onClick: () => handleInspectCheckpoint(tk.id) }, t('directorInspectBtn')),
                ),
                tk.goal && h('p', null, tk.goal),
              ))),
        ) : noBookCard),

        // Sub-tab 4: Model Routing & Token Usage Ledger (F22)
        subTab === 'models' && (bookId ? h('section', { className: 'novel-stack', 'data-testid': 'agents-models-panel' },
          h('div', { className: 'novel-form' },
            h('strong', null, t('modelsTitle')),
            h('small', { className: 'novel-muted' }, t('modelsHint')),
            h('div', { className: 'novel-row' },
              h('input', { style: { flex: 1 }, value: newModelName, onChange: e => setNewModelName(e.target.value), placeholder: t('modelsAddPlaceholder') }),
              h('button', {
                type: 'button',
                className: 'novel-btn-sm novel-btn-accent',
                disabled: !newModelName.trim(),
                onClick: () => {
                  const m = newModelName.trim()
                  if (!m || testedModels.includes(m)) return
                  setTestedModels([...testedModels, m])
                  setNewModelName('')
                },
              }, h(StudioIcon, { name: 'plus', size: 12 }), t('modelsAddBtn')),
              h('button', { type: 'button', className: 'novel-primary novel-btn-sm', onClick: () => handleSaveModels(testedModels) },
                h(StudioIcon, { name: 'save', size: 12 }), t('modelsSaveBtn'),
              ),
            ),
            h('div', { className: 'novel-chips' }, testedModels.map(m => h('span', { key: m, className: 'novel-meta-tag is-accent' },
              m,
              h('button', { type: 'button', className: 'novel-icon-btn', onClick: () => setTestedModels(testedModels.filter(x => x !== m)) }, h(StudioIcon, { name: 'x', size: 11 })),
            ))),
          ),

          h('div', { className: 'novel-form', 'data-testid': 'usage-ledger' },
            h('strong', null, t('usageTitle')),
            h('div', { className: 'novel-row' },
              h('input', { style: { flex: 1 }, value: usageFilterTask, onChange: e => setUsageFilterTask(e.target.value), placeholder: t('usageFilterTask') }),
              h('select', { style: { width: 'auto' }, value: usageFilterRole, onChange: e => setUsageFilterRole(e.target.value) },
                h('option', { value: '' }, t('all')),
                ASSISTANT_ROLE_LIST.map(r => h('option', { key: r, value: r }, r)),
              ),
              h('button', { type: 'button', className: 'novel-primary novel-btn-sm', onClick: () => loadUsage() }, t('usageQueryBtn')),
            ),
            h('div', { className: 'novel-review-kpis' },
              h('div', { className: 'novel-review-kpi' }, h('small', null, t('usageKnownTotal')), h('strong', null, usageData.totals?.known ?? 0)),
              h('div', { className: 'novel-review-kpi' }, h('small', null, t('usageKnownCost')), h('strong', null, usageData.totals?.knownCost ?? 0)),
              h('div', { className: `novel-review-kpi${(usageData.totals?.unknown ?? 0) > 0 ? ' is-alert' : ''}` }, h('small', null, t('usageUnknownCount')), h('strong', null, usageData.totals?.unknown ?? 0)),
              h('div', { className: 'novel-review-kpi' }, h('small', null, t('usageEntryCount')), h('strong', null, usageData.totals?.count ?? 0)),
            ),
            !(usageData.entries || []).length
              ? h('small', { className: 'novel-muted' }, t('usageEmpty'))
              : h('div', { className: 'novel-table-wrap' },
                  h('table', { className: 'novel-table' },
                    h('thead', null, h('tr', null,
                      h('th', null, 'Task'), h('th', null, 'Role'), h('th', null, 'Step'), h('th', null, 'Model'), h('th', null, 'Status'), h('th', null, 'Tokens'),
                    )),
                    h('tbody', null, (usageData.entries || []).map(e => h('tr', { key: e.id },
                      h('td', null, e.taskId || '-'),
                      h('td', null, e.role || '-'),
                      h('td', null, e.step ?? '-'),
                      h('td', null, e.model || '-'),
                      h('td', null, h(Badge, { tone: e.status === 'unknown' ? 'warn' : 'ok' }, e.status)),
                      h('td', { className: 'novel-num' }, e.totalTokens ?? '-'),
                    ))),
                  ),
                ),
          ),
        ) : noBookCard),
      )
    }

    // ─── View 8: Studio Workshop (Wizard, Legacy, Reference, Short, Plugins) (workshop) ───

    function WorkshopView({
      bookId,
      books = [],
      bookMeta,
      sessionId,
      typePlugins,
      onRefreshBook,
      onRefreshTypePlugins,
      onOpenBook,
      onCreateBook,
      onCreateBookClick,
      onOpenBookshelf,
      onSaveRecord,
      records = [],
      onNotify,
      t,
    }) {
      const [subTab, setSubTab] = useState('wizard')
      // Wizard (F18)
      const [wizard, setWizard] = useState(null)
      const [wizInsp, setWizInsp] = useState('')
      const [wizGenre, setWizGenre] = useState(bookMeta?.genre || '')
      const [wizMode, setWizMode] = useState('guided')
      const [wizRefIds, setWizRefIds] = useState([])
      const [wizManual, setWizManual] = useState({ title: '', coreConflict: '', targetAudience: '', hook: '' })
      const [wizPitchIdx, setWizPitchIdx] = useState(0)
      // Legacy Import (F19)
      const [legacyRaw, setLegacyRaw] = useState('')
      const [legacyPreview, setLegacyPreview] = useState(null)
      const [legacyJobId, setLegacyJobId] = useState('')
      const [legacyImportRes, setLegacyImportRes] = useState(null)
      const [legacyExtract, setLegacyExtract] = useState(null)
      // References (F14)
      const [refData, setRefData] = useState({ references: [], authorizedRefIds: [] })
      const [refTitle, setRefTitle] = useState('')
      const [refAuthor, setRefAuthor] = useState('')
      const [refSource, setRefSource] = useState('')
      const [refContent, setRefContent] = useState('')
      const [compareRefs, setCompareRefs] = useState([])
      const [compareFocus, setCompareFocus] = useState('structure')
      const [compareKw, setCompareKw] = useState('')
      const [compareResult, setCompareResult] = useState(null)
      // Short Story & Derivation (F25)
      const [shortPlan, setShortPlan] = useState(null)
      const [shortTargetWords, setShortTargetWords] = useState('3000')
      const [shortSegCount, setShortSegCount] = useState('3')
      const [shortEnding, setShortEnding] = useState('')
      const [segDrafts, setSegDrafts] = useState({})
      const [shortReview, setShortReview] = useState(null)
      const [shortExport, setShortExport] = useState(null)
      const [deriveTitle, setDeriveTitle] = useState('')
      const [derivedBook, setDerivedBook] = useState(null)
      // Plugins (F12 / F17)
      const [tpSlug, setTpSlug] = useState('')
      const [tpLabel, setTpLabel] = useState('')
      const [tpFieldsJson, setTpFieldsJson] = useState('{"grade":{"type":"string","required":true}}')
      const [tpRoles, setTpRoles] = useState(['世界观', '人物'])
      const [execPlugins, setExecPlugins] = useState([])
      const [epId, setEpId] = useState('')
      const [epVersion, setEpVersion] = useState('1.0.0')
      const [epKind, setEpKind] = useState('reviewer')
      const [epCmd, setEpCmd] = useState('')
      const [epArgs, setEpArgs] = useState('')
      const [epTimeout, setEpTimeout] = useState('5000')
      const [epRunRes, setEpRunRes] = useState(null)
      const [busy, setBusy] = useState(false)
      // Appended slots: Prompt templates, genre templates, cross-book samples (F38-F40)
      const [libTab, setLibTab] = useState('prompts')
      const [promptTemplates, setPromptTemplates] = useState([])
      const [promptForm, setPromptForm] = useState({ id: '', name: '', task: 'continue', role: '', genre: '', content: '' })
      const [genreTemplates, setGenreTemplates] = useState([])
      const [genreForm, setGenreForm] = useState({ name: '', genre: '', summary: '', structure: '', tropes: '', archetypes: '', pacing: '' })
      const [samples, setSamples] = useState([])
      const [sampleRecordId, setSampleRecordId] = useState('')
      const [libBusy, setLibBusy] = useState(false)
      const [libError, setLibError] = useState('')
      const [libNotice, setLibNotice] = useState('')

      async function loadWizardAndRefs() {
        const calls = [
          bookId ? apiCall('wizard.get', { bookId }, sessionId) : Promise.resolve({ ok: false }),
          apiCall('reference.list', bookId ? { bookId } : {}, sessionId),
        ]
        const [wRes, rRes] = await Promise.all(calls)
        if (wRes.ok && wRes.data?.wizard) {
          const w = wRes.data.wizard
          setWizard(w)
          setWizInsp(w.inspiration || '')
          setWizGenre(w.genre || bookMeta?.genre || '')
          setWizMode(w.mode || 'guided')
          const me = w.manualEdits || {}
          setWizManual({
            title: me.title || '',
            coreConflict: me.coreConflict || me.conflict || '',
            targetAudience: me.targetAudience || me.audience || '',
            hook: me.hook || '',
          })
          if (w.selectedIndex != null) setWizPitchIdx(w.selectedIndex)
        }
        if (rRes.ok) setRefData({ references: rRes.data?.references || [], authorizedRefIds: rRes.data?.authorizedRefIds || [] })
      }

      async function loadPlugins() {
        onRefreshTypePlugins && onRefreshTypePlugins()
        const res = await apiCall('plugin.list', {}, sessionId)
        if (res.ok) setExecPlugins(res.data?.plugins || [])
      }

      async function loadLibraries() {
        setLibError('')
        const [pRes, gRes, sRes] = await Promise.all([
          apiCall('prompts.list', {}, sessionId),
          apiCall('genres.list', {}, sessionId),
          apiCall('samples.list', {}, sessionId),
        ])
        if (pRes.ok) setPromptTemplates(pRes.data?.templates || [])
        if (gRes.ok) setGenreTemplates(gRes.data?.templates || [])
        if (sRes.ok) setSamples(sRes.data?.samples || [])
        if (!pRes.ok && !gRes.ok && !sRes.ok) setLibError(pRes.message || t('errNetwork'))
      }

      async function savePromptTemplate() {
        if (!promptForm.name.trim() || !promptForm.content.trim()) return
        setLibBusy(true); setLibError(''); setLibNotice('')
        const res = await apiCall('prompts.save', {
          ...(promptForm.id ? { id: promptForm.id } : {}),
          name: promptForm.name.trim(),
          task: promptForm.task,
          role: promptForm.role.trim(),
          genre: promptForm.genre.trim(),
          content: promptForm.content,
        }, sessionId)
        setLibBusy(false)
        if (!res.ok) { setLibError(res.message || res.code || t('errNetwork')); return }
        setLibNotice(t('libPromptSaved'))
        setPromptForm({ id: '', name: '', task: 'continue', role: '', genre: '', content: '' })
        onNotify && onNotify(t('libPromptSaved'), 'ok')
        await loadLibraries()
      }

      async function togglePromptTemplate(tpl) {
        setLibBusy(true); setLibError('')
        const res = await apiCall('prompts.toggle', { id: tpl.id, enabled: tpl.enabled === false }, sessionId)
        setLibBusy(false)
        if (!res.ok) { setLibError(res.message || t('errNetwork')); return }
        await loadLibraries()
      }

      async function rollbackPromptTemplate(tpl) {
        const versions = Array.isArray(tpl.versions) ? tpl.versions : []
        if (versions.length < 2) return
        setLibBusy(true); setLibError(''); setLibNotice('')
        const res = await apiCall('prompts.rollback', { id: tpl.id, version: versions[versions.length - 2].version }, sessionId)
        setLibBusy(false)
        if (!res.ok) { setLibError(res.message || t('errNetwork')); return }
        setLibNotice(t('libPromptRolledBack'))
        await loadLibraries()
      }

      async function deletePromptTemplate(tpl) {
        if (typeof globalThis.confirm === 'function' && !globalThis.confirm(t('libConfirmDelete'))) return
        setLibBusy(true); setLibError('')
        const res = await apiCall('prompts.delete', { id: tpl.id }, sessionId)
        setLibBusy(false)
        if (!res.ok) { setLibError(res.message || t('errNetwork')); return }
        setLibNotice(t('libPromptDeleted'))
        await loadLibraries()
      }

      async function saveGenreTemplate() {
        if (!genreForm.name.trim()) return
        setLibBusy(true); setLibError(''); setLibNotice('')
        const toLines = (v) => String(v || '').split(/\n/).map(x => x.trim()).filter(Boolean)
        const res = await apiCall('genres.save', {
          name: genreForm.name.trim(), genre: genreForm.genre.trim(), summary: genreForm.summary.trim(),
          structure: toLines(genreForm.structure), tropes: toLines(genreForm.tropes),
          archetypes: toLines(genreForm.archetypes), pacing: genreForm.pacing.trim(),
        }, sessionId)
        setLibBusy(false)
        if (!res.ok) { setLibError(res.message || res.code || t('errNetwork')); return }
        setLibNotice(t('libGenreSave'))
        setGenreForm({ name: '', genre: '', summary: '', structure: '', tropes: '', archetypes: '', pacing: '' })
        onNotify && onNotify(t('libGenreSave'), 'ok')
        await loadLibraries()
      }

      async function applyGenreTemplate(tpl) {
        if (!bookId) { setLibError(t('libNeedBook')); return }
        setLibBusy(true); setLibError(''); setLibNotice('')
        const res = await apiCall('genres.apply', { bookId, templateId: tpl.id }, sessionId)
        setLibBusy(false)
        if (!res.ok) { setLibError(res.message || t('errNetwork')); return }
        setLibNotice(t('libGenreApplied'))
        onNotify && onNotify(t('libGenreApplied'), 'ok')
        if (typeof onRefreshBook === 'function') await onRefreshBook()
      }

      async function deleteGenreTemplate(tpl) {
        if (tpl.builtIn) return
        if (typeof globalThis.confirm === 'function' && !globalThis.confirm(t('libConfirmDelete'))) return
        setLibBusy(true); setLibError('')
        const res = await apiCall('genres.delete', { id: tpl.id }, sessionId)
        setLibBusy(false)
        if (!res.ok) { setLibError(res.message || t('errNetwork')); return }
        await loadLibraries()
      }

      async function saveSampleFromRecord() {
        if (!bookId) { setLibError(t('libNeedBook')); return }
        if (!sampleRecordId) return
        setLibBusy(true); setLibError(''); setLibNotice('')
        const res = await apiCall('samples.save', { bookId, recordId: sampleRecordId }, sessionId)
        setLibBusy(false)
        if (!res.ok) { setLibError(res.message || t('errNetwork')); return }
        setLibNotice(t('libSampleSaved'))
        onNotify && onNotify(t('libSampleSaved'), 'ok')
        await loadLibraries()
      }

      async function copySampleToBook(sample) {
        if (!bookId) { setLibError(t('libNeedBook')); return }
        setLibBusy(true); setLibError(''); setLibNotice('')
        const res = await apiCall('samples.copyToBook', { bookId, sampleId: sample.id }, sessionId)
        setLibBusy(false)
        if (!res.ok) { setLibError(res.message || t('errNetwork')); return }
        setLibNotice(t('libSampleCopied'))
        onNotify && onNotify(t('libSampleCopied'), 'ok')
        if (typeof onRefreshBook === 'function') await onRefreshBook()
      }

      async function deleteSample(sample) {
        if (typeof globalThis.confirm === 'function' && !globalThis.confirm(t('libConfirmDelete'))) return
        setLibBusy(true); setLibError('')
        const res = await apiCall('samples.delete', { id: sample.id }, sessionId)
        setLibBusy(false)
        if (!res.ok) { setLibError(res.message || t('errNetwork')); return }
        await loadLibraries()
      }

      useEffect(() => {
        if (subTab === 'wizard' || subTab === 'reference') loadWizardAndRefs()
        else if (subTab === 'plugins') loadPlugins()
        else if (subTab === 'libraries') loadLibraries()
      }, [subTab, bookId])

      const hasBook = Boolean(bookId)
      const authRefSet = new Set(refData.authorizedRefIds || [])

      return h('div', { className: 'novel-stack', 'data-testid': 'workshop-view' },
        h('div', { className: 'novel-segmented' },
          h('button', { type: 'button', className: subTab === 'wizard' ? 'active' : '', onClick: () => setSubTab('wizard') }, h(StudioIcon, { name: 'sparkles', size: 13 }), t('workshopSubWizard')),
          h('button', { type: 'button', className: subTab === 'legacy' ? 'active' : '', onClick: () => setSubTab('legacy') }, h(StudioIcon, { name: 'upload', size: 13 }), t('workshopSubLegacy')),
          h('button', { type: 'button', className: subTab === 'reference' ? 'active' : '', onClick: () => setSubTab('reference') }, h(StudioIcon, { name: 'book', size: 13 }), t('workshopSubReference')),
          h('button', { type: 'button', className: subTab === 'short' ? 'active' : '', onClick: () => setSubTab('short') }, h(StudioIcon, { name: 'fileText', size: 13 }), t('workshopSubShort')),
          h('button', { type: 'button', className: subTab === 'plugins' ? 'active' : '', onClick: () => setSubTab('plugins') }, h(StudioIcon, { name: 'puzzle', size: 13 }), t('workshopSubPlugins')),
          h('button', { type: 'button', className: subTab === 'libraries' ? 'active' : '', onClick: () => setSubTab('libraries') }, h(StudioIcon, { name: 'layers', size: 13 }), t('workshopSubLibraries')),
        ),

        // Sub-tab 1: Opening Wizard (F18)
        subTab === 'wizard' && h('section', { className: 'novel-stack', 'data-testid': 'workshop-wizard-panel' },
          h('div', { className: 'novel-form' },
            h('div', { className: 'novel-card-head' },
              h('strong', null, t('wizardTitle')),
              h('div', { className: 'novel-segmented' },
                h('button', {
                  type: 'button',
                  className: wizMode === 'guided' ? 'active' : '',
                  onClick: async () => {
                    setWizMode('guided')
                    if (hasBook) await apiCall('wizard.save', { bookId, mode: 'guided', inspiration: wizInsp, genre: wizGenre, manualEdits: wizManual }, sessionId)
                  },
                }, t('wizardModeGuided')),
                h('button', {
                  type: 'button',
                  className: wizMode === 'free' ? 'active' : '',
                  onClick: async () => {
                    setWizMode('free')
                    if (hasBook) await apiCall('wizard.save', { bookId, mode: 'free', inspiration: wizInsp, genre: wizGenre, manualEdits: wizManual }, sessionId)
                  },
                }, t('wizardModeFree')),
              ),
            ),
            h('small', { className: 'novel-muted' }, t('wizardNoTrendNotice')),
            h('div', { className: 'novel-grid' },
              h('label', { className: 'novel-field' }, t('bookGenre'), h('input', { value: wizGenre, onChange: e => setWizGenre(e.target.value) })),
              (refData.authorizedRefIds || []).length > 0 && h('div', { className: 'novel-field' },
                h('span', null, t('wizardAuthRefsLabel')),
                h('div', { className: 'novel-multiselect-box' }, refData.references.filter(r => authRefSet.has(r.id)).map(r => h('label', { key: r.id, className: 'novel-multiselect-pill' },
                  h('input', {
                    type: 'checkbox',
                    checked: wizRefIds.includes(r.id),
                    onChange: () => setWizRefIds(prev => prev.includes(r.id) ? prev.filter(x => x !== r.id) : [...prev, r.id]),
                  }),
                  r.title,
                ))),
              ),
            ),
            h('textarea', { rows: 3, value: wizInsp, onChange: e => setWizInsp(e.target.value), placeholder: t('wizardInspirationPlaceholder') }),
            h('div', { className: 'novel-grid' },
              h('label', { className: 'novel-field' }, t('wizardManualTitleLabel'), h('input', { value: wizManual.title || '', onChange: e => setWizManual(p => ({ ...p, title: e.target.value })) })),
              h('label', { className: 'novel-field' }, t('wizardManualConflictLabel'), h('input', { value: wizManual.coreConflict || '', onChange: e => setWizManual(p => ({ ...p, coreConflict: e.target.value })) })),
              h('label', { className: 'novel-field' }, t('wizardManualAudienceLabel'), h('input', { value: wizManual.targetAudience || '', onChange: e => setWizManual(p => ({ ...p, targetAudience: e.target.value })) })),
              h('label', { className: 'novel-field' }, t('wizardManualHookLabel'), h('input', { value: wizManual.hook || '', onChange: e => setWizManual(p => ({ ...p, hook: e.target.value })) })),
            ),
            h('div', { className: 'novel-actions' },
              h('button', {
                type: 'button',
                className: 'novel-primary novel-btn-sm',
                disabled: busy || !wizInsp.trim(),
                onClick: async () => {
                  setBusy(true)
                  const res = await apiCall('wizard.generate', { ...(hasBook ? { bookId } : {}), inspiration: wizInsp.trim(), genre: wizGenre.trim(), refIds: wizRefIds, mode: wizMode }, sessionId)
                  setBusy(false)
                  if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
                  setWizard(res.data?.wizard || null)
                },
              }, h(StudioIcon, { name: 'sparkles', size: 12 }), t('wizardGenerateBtn')),
              hasBook && h('button', {
                type: 'button',
                className: 'novel-btn-sm',
                onClick: async () => {
                  const res = await apiCall('wizard.save', { bookId, mode: wizMode, inspiration: wizInsp, genre: wizGenre, manualEdits: wizManual, selectedIndex: wizPitchIdx }, sessionId)
                  if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
                  setWizard(res.data?.wizard || null)
                  onNotify && onNotify(t('wizardSavedOk'), 'ok')
                },
              }, h(StudioIcon, { name: 'save', size: 12 }), t('wizardSaveManualBtn')),
            ),
          ),

          Array.isArray(wizard?.pitches) && wizard.pitches.length > 0 && h('div', { className: 'novel-card-grid' }, wizard.pitches.map((p, idx) => h('article', {
            key: idx,
            className: `novel-card${wizPitchIdx === idx ? ' active' : ''}`,
          },
            h('div', { className: 'novel-card-head' },
              h('strong', null, p.title || `Pitch #${idx + 1}`),
              p.tone && h(Badge, { tone: 'info' }, p.tone),
            ),
            (p.coreConflict || p.conflict) && h('p', null, p.coreConflict || p.conflict),
            (p.targetAudience || p.audience) && h('small', { className: 'novel-muted' }, p.targetAudience || p.audience),
            p.hook && h('blockquote', { className: 'novel-quote-block novel-quote-sm' }, p.hook),
            h('div', { className: 'novel-actions' },
              h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => setWizPitchIdx(idx) }, wizPitchIdx === idx ? '✓' : t('editItem')),
              h('button', {
                type: 'button',
                className: 'novel-primary novel-btn-sm',
                onClick: async () => {
                  if (!hasBook) {
                    if (onCreateBook) {
                      await onCreateBook({
                        title: (wizManual.title || p.title || '').trim() || `Pitch #${idx + 1}`,
                        genre: wizGenre.trim() || '玄幻',
                        summary: (wizManual.coreConflict || p.coreConflict || p.conflict || p.hook || '').trim(),
                        focus: true,
                      })
                    }
                    return
                  }
                  const res = await apiCall('wizard.apply', { bookId, pitchIndex: idx }, sessionId)
                  if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
                  setWizard(res.data?.wizard || wizard)
                  onNotify && onNotify(t('wizardAppliedOk'), 'ok')
                  onRefreshBook && onRefreshBook()
                },
              }, hasBook ? t('wizardApplyBtn') : t('wizardCreateFromPitchBtn')),
            ),
          ))),
        ),

        // Sub-tab 2: Legacy Manuscript Import & Batch Extraction (F19)
        subTab === 'legacy' && (!hasBook
          ? h(NoBookSelectedCard, {
              iconName: 'upload',
              title: t('workshopSubLegacy'),
              description: t('legacyTitle'),
              books,
              onCreateBookClick,
              onOpenBookshelf,
              onOpenBook,
              t,
            })
          : h('section', { className: 'novel-stack', 'data-testid': 'workshop-legacy-panel' },
          h('div', { className: 'novel-form' },
            h('strong', null, t('legacyTitle')),
            h('small', { className: 'novel-muted' }, t('legacyNoAutoMergeHint')),
            h('textarea', { rows: 5, value: legacyRaw, onChange: e => setLegacyRaw(e.target.value), placeholder: t('legacyRawPlaceholder') }),
            h('div', { className: 'novel-row' },
              h('button', {
                type: 'button',
                className: 'novel-primary novel-btn-sm',
                disabled: !legacyRaw.trim(),
                onClick: async () => {
                  const res = await apiCall('legacy.preview', { rawText: legacyRaw }, sessionId)
                  if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
                  setLegacyPreview(res.data)
                },
              }, t('legacyPreviewBtn')),
              h('input', { style: { flex: 1 }, value: legacyJobId, onChange: e => setLegacyJobId(e.target.value), placeholder: t('legacyJobIdPlaceholder') }),
              h('button', {
                type: 'button',
                className: 'novel-btn-sm novel-btn-accent',
                onClick: async () => {
                  const res = await apiCall('legacy.extract', { bookId }, sessionId)
                  if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
                  setLegacyExtract(res.data)
                },
              }, t('legacyExtractBtn')),
            ),
          ),

          legacyPreview && h('div', { className: 'novel-card' },
            h('div', { className: 'novel-card-head' },
              h('strong', null, `${legacyPreview.totalChapters ?? (legacyPreview.chapters || []).length} ${t('chaptersStat')} · ${legacyPreview.totalWords ?? 0} ${t('wordsStat')}`),
              h('button', {
                type: 'button',
                className: 'novel-primary novel-btn-sm',
                disabled: !(legacyPreview.chapters || []).length,
                onClick: async () => {
                  const res = await apiCall('legacy.import', {
                    bookId,
                    chapters: legacyPreview.chapters,
                    ...(legacyJobId.trim() ? { jobId: legacyJobId.trim() } : {}),
                  }, sessionId)
                  if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
                  setLegacyImportRes(res.data)
                  setLegacyJobId(res.data?.jobId || legacyJobId)
                  onNotify && onNotify(t('legacyImportedSummary').replace('{imp}', String(res.data?.importedCount ?? 0)).replace('{skip}', String(res.data?.skippedCount ?? 0)).replace('{job}', res.data?.jobId || ''), 'ok')
                  onRefreshBook && onRefreshBook()
                },
              }, t('legacyImportBtn')),
            ),
            h('div', { className: 'novel-table-wrap' },
              h('table', { className: 'novel-table' },
                h('thead', null, h('tr', null, h('th', null, t('fieldVolume')), h('th', null, t('fieldOrder')), h('th', null, t('fieldTitle')), h('th', null, t('wordsStat')))),
                h('tbody', null, (legacyPreview.chapters || []).map((ch, idx) => h('tr', { key: idx },
                  h('td', null, h('input', {
                    className: 'novel-num-input',
                    type: 'number',
                    min: 1,
                    value: ch.volume ?? 1,
                    onChange: e => setLegacyPreview(p => ({ ...p, chapters: p.chapters.map((c, i) => i === idx ? { ...c, volume: Math.max(1, Number(e.target.value) || 1) } : c) })),
                  })),
                  h('td', null, h('input', {
                    className: 'novel-num-input',
                    type: 'number',
                    min: 1,
                    value: ch.order ?? idx + 1,
                    onChange: e => setLegacyPreview(p => ({ ...p, chapters: p.chapters.map((c, i) => i === idx ? { ...c, order: Math.max(1, Number(e.target.value) || 1) } : c) })),
                  })),
                  h('td', null, h('input', {
                    value: ch.title || '',
                    onChange: e => setLegacyPreview(p => ({ ...p, chapters: p.chapters.map((c, i) => i === idx ? { ...c, title: e.target.value } : c) })),
                  })),
                  h('td', { className: 'novel-num' }, ch.words ?? 0),
                ))),
              ),
            ),
          ),

          legacyImportRes && h('div', { className: 'novel-notice novel-ok' },
            t('legacyImportedSummary').replace('{imp}', String(legacyImportRes.importedCount ?? 0)).replace('{skip}', String(legacyImportRes.skippedCount ?? 0)).replace('{job}', legacyImportRes.jobId || ''),
          ),

          legacyExtract && h('div', { className: 'novel-stack-sm', 'data-testid': 'legacy-extract-results' },
            h('div', { className: 'novel-chips' },
              h(Badge, { tone: 'info' }, t('legacyNoAutoMergeHint')),
              h(Badge, null, `Total: ${legacyExtract.total ?? 0}`),
            ),
            ['characters', 'rules', 'events', 'threads'].map((bucket) => {
              const items = legacyExtract.candidates?.[bucket] || []
              if (!items.length) return null
              return h('div', { key: bucket, className: 'novel-card-grid' }, items.map(c => h('article', { key: c.candidateId, className: 'novel-card' },
                h('div', { className: 'novel-card-head' },
                  h('strong', null, c.title),
                  h('span', { className: 'novel-type-pill' }, t(`type_${c.type}`) || c.type),
                ),
                c.quote && h('blockquote', { className: 'novel-quote-block novel-quote-sm' }, `“${c.quote}”`),
                h('div', { className: 'novel-card-head' },
                  h('small', { className: 'novel-muted' }, `${c.sourceChapterId} · P${c.paragraphIndex ?? 1}`),
                  h('button', {
                    type: 'button',
                    className: 'novel-btn-sm novel-btn-accent',
                    onClick: async () => {
                      const ok = await onSaveRecord({ type: c.type, title: c.title, text: c.text, source: c.sourceChapterId, quote: c.quote })
                      if (ok) onNotify && onNotify(t('legacyCandidateSaved'), 'ok')
                    },
                  }, t('legacySaveCandidateBtn')),
                ),
              )))
            }),
          ),
        )),

        // Sub-tab 3: Read-Only Reference Book Research (F14)
        subTab === 'reference' && h('section', { className: 'novel-stack', 'data-testid': 'workshop-reference-panel' },
          h('div', { className: 'novel-form' },
            h('strong', null, t('refImportTitle')),
            h('div', { className: 'novel-grid' },
              h('input', { value: refTitle, onChange: e => setRefTitle(e.target.value), placeholder: t('refTitlePlaceholder') }),
              h('input', { value: refAuthor, onChange: e => setRefAuthor(e.target.value), placeholder: t('refAuthorPlaceholder') }),
              h('input', { value: refSource, onChange: e => setRefSource(e.target.value), placeholder: t('refSourcePlaceholder') }),
            ),
            h('textarea', { rows: 3, value: refContent, onChange: e => setRefContent(e.target.value), placeholder: t('refContentPlaceholder') }),
            h('div', { className: 'novel-actions', style: { justifyContent: 'flex-end' } },
              h('button', {
                type: 'button',
                className: 'novel-primary novel-btn-sm',
                disabled: !refTitle.trim() || !refContent.trim(),
                onClick: async () => {
                  const res = await apiCall('reference.import', { title: refTitle.trim(), author: refAuthor.trim(), source: refSource.trim(), content: refContent }, sessionId)
                  if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
                  setRefTitle(''); setRefAuthor(''); setRefSource(''); setRefContent('')
                  await loadWizardAndRefs()
                },
              }, t('refImportBtn')),
            ),
          ),

          !(refData.references || []).length
            ? h('div', { className: 'novel-empty-card' }, h('p', null, t('refEmpty')))
            : h('div', { className: 'novel-card-grid' }, refData.references.map(ref => {
                const isAuth = authRefSet.has(ref.id)
                return h('article', { key: ref.id, className: 'novel-card' },
                  h('div', { className: 'novel-card-head' },
                    h('strong', null, ref.title),
                    h('div', { className: 'novel-chips' },
                      h(Badge, null, t('refReadOnlyBadge')),
                      h(Badge, { tone: isAuth ? 'ok' : 'idle' }, isAuth ? t('refAuthorizedBadge') : t('refUnauthorizedBadge')),
                    ),
                  ),
                  h('small', { className: 'novel-muted' }, `${ref.words ?? 0} ${t('wordsStat')} · ${ref.paragraphCount ?? 0} ${t('parasUnit')}`),
                  h('div', { className: 'novel-actions' },
                    !hasBook
                      ? h('small', { className: 'novel-muted' }, t('bookRequiredForAction'))
                      : isAuth
                      ? h(React.Fragment, null,
                          h('label', { className: 'novel-check' },
                            h('input', {
                              type: 'checkbox',
                              checked: compareRefs.includes(ref.id),
                              onChange: () => setCompareRefs(p => p.includes(ref.id) ? p.filter(x => x !== ref.id) : [...p, ref.id]),
                            }),
                            t('refCompareBtn'),
                          ),
                          h('button', {
                            type: 'button',
                            className: 'novel-btn-sm novel-danger-btn',
                            onClick: async () => {
                              const res = await apiCall('reference.revoke', { bookId, refIds: [ref.id] }, sessionId)
                              if (res.ok) { setCompareRefs(p => p.filter(x => x !== ref.id)); await loadWizardAndRefs() }
                            },
                          }, t('refRevokeBtn')),
                        )
                      : h('button', {
                          type: 'button',
                          className: 'novel-btn-sm novel-btn-accent',
                          onClick: async () => {
                            const res = await apiCall('reference.authorize', { bookId, refIds: [ref.id] }, sessionId)
                            if (res.ok) await loadWizardAndRefs()
                          },
                        }, t('refAuthorizeBtn')),
                  ),
                )
              })),

          hasBook && h('div', { className: 'novel-form' },
            h('strong', null, t('refCompareTitle')),
            h('div', { className: 'novel-row' },
              h('select', { style: { width: 'auto' }, value: compareFocus, onChange: e => setCompareFocus(e.target.value) },
                ['characters', 'pacing', 'structure'].map(f => h('option', { key: f, value: f }, t(`refFocus_${f}`))),
              ),
              h('input', { style: { flex: 1 }, value: compareKw, onChange: e => setCompareKw(e.target.value), placeholder: t('refKeywordPlaceholder') }),
              h('button', {
                type: 'button',
                className: 'novel-primary novel-btn-sm',
                disabled: !compareRefs.length,
                onClick: async () => {
                  const res = await apiCall('reference.compare', { bookId, refIds: compareRefs, focus: compareFocus, ...(compareKw.trim() ? { keyword: compareKw.trim() } : {}) }, sessionId)
                  if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
                  setCompareResult(res.data)
                },
              }, t('refCompareBtn')),
            ),
            compareResult && h('div', { className: 'novel-stack-sm', 'data-testid': 'reference-compare-result' },
              h(Badge, { tone: 'info' }, t('refSeparatedBadge')),
              (compareResult.notes || []).map(n => h('div', { key: n.id, className: 'novel-subcard' },
                h('strong', null, `${n.refTitle} · P${n.paragraphIndex}`),
                h('blockquote', { className: 'novel-quote-block novel-quote-sm' }, n.excerpt),
                h('small', { className: 'novel-muted' }, n.analysis),
              )),
            ),
          ),
        ),

        // Sub-tab 4: Short Story & Long-Novel Derivation (F25)
        subTab === 'short' && (!hasBook
          ? h(NoBookSelectedCard, {
              iconName: 'fileText',
              title: t('workshopSubShort'),
              description: t('shortTitle'),
              books,
              onCreateBookClick,
              onOpenBookshelf,
              onOpenBook,
              t,
            })
          : h('section', { className: 'novel-stack', 'data-testid': 'workshop-short-panel' },
          h('div', { className: 'novel-form' },
            h('div', { className: 'novel-card-head' },
              h('strong', null, t('shortTitle')),
              shortPlan && h(Badge, { tone: shortPlan.confirmed ? 'ok' : 'warn' }, shortPlan.confirmed ? t('shortConfirmedBadge') : t('shortUnconfirmedBadge')),
            ),
            h('div', { className: 'novel-grid' },
              h('label', { className: 'novel-field' }, t('shortTargetWordsLabel'), h('input', { type: 'number', min: 100, value: shortTargetWords, onChange: e => setShortTargetWords(e.target.value) })),
              h('label', { className: 'novel-field' }, t('shortSegCountLabel'), h('input', { type: 'number', min: 1, max: 20, value: shortSegCount, onChange: e => setShortSegCount(e.target.value) })),
            ),
            h('label', { className: 'novel-field' }, t('shortEndingLabel'), h('input', { value: shortEnding, onChange: e => setShortEnding(e.target.value), placeholder: t('shortEndingPlaceholder') })),
            h('div', { className: 'novel-actions' },
              h('button', {
                type: 'button',
                className: 'novel-btn-sm',
                onClick: async () => {
                  const res = await apiCall('short.plan', { bookId, targetWords: Number(shortTargetWords) || 3000, segments: Number(shortSegCount) || 3, ending: shortEnding }, sessionId)
                  if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
                  setShortPlan(res.data?.plan || null)
                },
              }, t('shortSavePlanBtn')),
              h('button', {
                type: 'button',
                className: 'novel-primary novel-btn-sm',
                onClick: async () => {
                  const res = await apiCall('short.plan', { bookId, targetWords: Number(shortTargetWords) || 3000, segments: Number(shortSegCount) || 3, ending: shortEnding, confirm: true }, sessionId)
                  if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
                  setShortPlan(res.data?.plan || null)
                },
              }, h(StudioIcon, { name: 'check', size: 12 }), t('shortConfirmPlanBtn')),
              h('button', {
                type: 'button',
                className: 'novel-btn-sm novel-btn-accent',
                onClick: async () => {
                  const res = await apiCall('short.review', { bookId }, sessionId)
                  if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
                  setShortReview(res.data)
                },
              }, t('shortReviewBtn')),
              h('button', {
                type: 'button',
                className: 'novel-btn-sm',
                onClick: async () => {
                  const res = await apiCall('short.export', { bookId, format: 'txt' }, sessionId)
                  if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
                  setShortExport(res.data)
                },
              }, h(StudioIcon, { name: 'download', size: 12 }), t('shortExportBtn')),
            ),
          ),

          shortPlan?.segments && h('div', { className: 'novel-list' }, shortPlan.segments.map((seg) => {
            const val = segDrafts[seg.index] !== undefined ? segDrafts[seg.index] : (seg.text || '')
            return h('article', { key: seg.index, className: 'novel-card' },
              h('div', { className: 'novel-card-head' },
                h('strong', null, `${seg.title || `Segment ${seg.index + 1}`}`),
                h(Badge, { tone: seg.status === 'drafted' ? 'ok' : 'idle' }, `${seg.words ?? 0} / ${seg.targetWords ?? 0}`),
              ),
              h('textarea', { rows: 3, value: val, onChange: e => setSegDrafts(p => ({ ...p, [seg.index]: e.target.value })) }),
              h('div', { className: 'novel-actions', style: { justifyContent: 'flex-end' } },
                h('button', {
                  type: 'button',
                  className: 'novel-primary novel-btn-sm',
                  disabled: !shortPlan.confirmed || !val.trim(),
                  onClick: async () => {
                    const res = await apiCall('short.generateSegment', { bookId, segmentIndex: seg.index, text: val }, sessionId)
                    if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
                    setShortPlan(res.data?.plan || shortPlan)
                  },
                }, t('shortSaveSegBtn')),
              ),
            )
          })),

          shortReview && h('div', { className: 'novel-card' },
            h('div', { className: 'novel-chips' },
              h(Badge, { tone: shortReview.readyToExport ? 'ok' : 'warn' }, shortReview.readyToExport ? t('shortReadyExport') : t('shortNotReadyExport')),
              h(Badge, null, `${shortReview.totalWords} / ${shortReview.targetWords}`),
            ),
          ),

          shortExport && h('div', { className: 'novel-card' },
            h('textarea', { className: 'novel-export-preview', readOnly: true, value: shortExport.text || '' }),
            h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => downloadTextFile(`${bookMeta?.title || 'short'}.txt`, shortExport.text || '') }, t('exportDownloadText')),
          ),

          h('div', { className: 'novel-form' },
            h('strong', null, t('shortDeriveTitle')),
            h('div', { className: 'novel-row' },
              h('input', { style: { flex: 1 }, value: deriveTitle, onChange: e => setDeriveTitle(e.target.value), placeholder: t('shortDeriveTitlePlaceholder') }),
              h('button', {
                type: 'button',
                className: 'novel-primary novel-btn-sm',
                disabled: !deriveTitle.trim(),
                onClick: async () => {
                  const res = await apiCall('short.derive', { bookId, newTitle: deriveTitle.trim() }, sessionId)
                  if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
                  setDerivedBook(res.data?.book || null)
                  setDeriveTitle('')
                },
              }, t('shortDeriveBtn')),
            ),
            derivedBook?.meta?.id && h('div', { className: 'novel-notice novel-ok' },
              h('span', null, `${derivedBook.meta.title} (${derivedBook.meta.id})`),
              h('button', { type: 'button', className: 'novel-btn-sm novel-primary', onClick: () => onOpenBook && onOpenBook(derivedBook.meta.id) }, t('shortDeriveOpenBtn')),
            ),
          ),
        )),

        // Sub-tab 5: Declarative Type Plugins (F12) & Executable Plugins (F17)
        subTab === 'plugins' && h('section', { className: 'novel-stack', 'data-testid': 'workshop-plugins-panel' },
          h('div', { className: 'novel-form' },
            h('strong', null, t('pluginsTypeTitle')),
            h('div', { className: 'novel-grid' },
              h('label', { className: 'novel-field' }, t('pluginsTypeSlugLabel'), h('input', { value: tpSlug, onChange: e => setTpSlug(e.target.value), placeholder: 'artifact' })),
              h('label', { className: 'novel-field' }, t('pluginsTypeLabelField'), h('input', { value: tpLabel, onChange: e => setTpLabel(e.target.value) })),
            ),
            h('label', { className: 'novel-field' }, t('pluginsTypeFieldsLabel'), h('textarea', { rows: 2, value: tpFieldsJson, onChange: e => setTpFieldsJson(e.target.value) })),
            h('div', { className: 'novel-field' },
              h('span', null, t('pluginsTypeRolesLabel')),
              h('div', { className: 'novel-multiselect-box' }, ['策划', '世界观', '人物', '规划', '记忆管理'].map(rl => h('label', { key: rl, className: 'novel-multiselect-pill' },
                h('input', {
                  type: 'checkbox',
                  checked: tpRoles.includes(rl),
                  onChange: () => setTpRoles(p => p.includes(rl) ? p.filter(x => x !== rl) : [...p, rl]),
                }),
                rl,
              ))),
            ),
            h('div', { className: 'novel-actions', style: { justifyContent: 'flex-end' } },
              h('button', {
                type: 'button',
                className: 'novel-primary novel-btn-sm',
                disabled: !tpSlug.trim() || !tpLabel.trim(),
                onClick: async () => {
                  let fields = {}
                  if (tpFieldsJson.trim()) {
                    try { fields = JSON.parse(tpFieldsJson) } catch { onNotify && onNotify(t('errBadJson'), 'error'); return }
                  }
                  const res = await apiCall('typePlugin.register', { type: tpSlug.trim(), label: tpLabel.trim(), fields, roles: tpRoles, enabled: true }, sessionId)
                  if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
                  setTpSlug(''); setTpLabel('')
                  onRefreshTypePlugins && onRefreshTypePlugins()
                },
              }, t('pluginsTypeRegisterBtn')),
            ),
            !(typePlugins || []).length
              ? h('small', { className: 'novel-muted' }, t('pluginsEmpty'))
              : h('div', { className: 'novel-card-grid' }, (typePlugins || []).map(tp => h('article', { key: tp.type, className: 'novel-card' },
                  h('div', { className: 'novel-card-head' },
                    h('strong', null, `${tp.label} (${tp.type})`),
                    h(Badge, { tone: tp.enabled !== false ? 'ok' : 'idle' }, tp.enabled !== false ? t('enabled') : t('disabled')),
                  ),
                  h('div', { className: 'novel-actions' },
                    h('button', {
                      type: 'button',
                      className: 'novel-btn-sm',
                      onClick: async () => {
                        const res = await apiCall('typePlugin.toggle', { type: tp.type, enabled: tp.enabled === false }, sessionId)
                        if (res.ok) onRefreshTypePlugins && onRefreshTypePlugins()
                      },
                    }, tp.enabled !== false ? t('disableRule') : t('enableRule')),
                  ),
                ))),
          ),

          h('div', { className: 'novel-form' },
            h('strong', null, t('pluginsExecTitle')),
            h('div', { className: 'novel-grid' },
              h('label', { className: 'novel-field' }, t('pluginsExecIdLabel'), h('input', { value: epId, onChange: e => setEpId(e.target.value), placeholder: 'my-reviewer' })),
              h('label', { className: 'novel-field' }, t('pluginsExecVerLabel'), h('input', { value: epVersion, onChange: e => setEpVersion(e.target.value) })),
              h('label', { className: 'novel-field' },
                t('pluginsExecKindLabel'),
                h('select', { value: epKind, onChange: e => setEpKind(e.target.value) },
                  ['reviewer', 'retriever', 'exporter'].map(k => h('option', { key: k, value: k }, k)),
                ),
              ),
              h('label', { className: 'novel-field' }, t('pluginsExecTimeoutLabel'), h('input', { type: 'number', value: epTimeout, onChange: e => setEpTimeout(e.target.value) })),
            ),
            h('div', { className: 'novel-grid' },
              h('label', { className: 'novel-field' }, t('pluginsExecCmdLabel'), h('input', { value: epCmd, onChange: e => setEpCmd(e.target.value) })),
              h('label', { className: 'novel-field' }, t('pluginsExecArgsLabel'), h('input', { value: epArgs, onChange: e => setEpArgs(e.target.value) })),
            ),
            h('div', { className: 'novel-actions', style: { justifyContent: 'flex-end' } },
              h('button', {
                type: 'button',
                className: 'novel-primary novel-btn-sm',
                disabled: !epId.trim() || !epCmd.trim(),
                onClick: async () => {
                  const res = await apiCall('plugin.install', {
                    id: epId.trim(),
                    version: epVersion.trim() || '1.0.0',
                    kind: epKind,
                    command: epCmd.trim(),
                    args: epArgs.trim() ? epArgs.trim().split(/\s+/) : [],
                    capabilities: ['read_official'],
                    timeoutMs: Number(epTimeout) || 5000,
                    enabled: true,
                  }, sessionId)
                  if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
                  setExecPlugins(res.data?.plugins || [])
                  setEpId(''); setEpCmd(''); setEpArgs('')
                },
              }, t('pluginsExecInstallBtn')),
            ),
            execPlugins.length > 0 && h('div', { className: 'novel-card-grid' }, execPlugins.map(ep => h('article', { key: ep.id, className: 'novel-card' },
              h('div', { className: 'novel-card-head' },
                h('strong', null, `${ep.id} v${ep.version}`),
                h('div', { className: 'novel-chips' },
                  h(Badge, { tone: 'info' }, ep.kind),
                  h(Badge, { tone: ep.enabled !== false ? 'ok' : 'idle' }, ep.enabled !== false ? t('enabled') : t('disabled')),
                ),
              ),
              h('div', { className: 'novel-actions' },
                h('button', {
                  type: 'button',
                  className: 'novel-btn-sm',
                  onClick: async () => {
                    const res = await apiCall('plugin.toggle', { id: ep.id, enabled: ep.enabled === false }, sessionId)
                    if (res.ok) setExecPlugins(res.data?.plugins || [])
                  },
                }, ep.enabled !== false ? t('disableRule') : t('enableRule')),
                h('button', {
                  type: 'button',
                  className: 'novel-primary novel-btn-sm',
                  disabled: !hasBook || ep.enabled === false,
                  title: !hasBook ? t('bookRequiredForAction') : undefined,
                  onClick: async () => {
                    if (!hasBook) return
                    const res = await apiCall('plugin.run', { bookId, pluginId: ep.id }, sessionId)
                    if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
                    setEpRunRes(res.data)
                  },
                }, h(StudioIcon, { name: 'play', size: 12 }), t('pluginsExecRunBtn')),
              ),
            ))),
            epRunRes && h('div', { className: 'novel-subcard' },
              h('strong', null, `${t('pluginsExecOutputTitle')} · ${epRunRes.pluginId} (readOnly)`),
              h('pre', { style: { margin: 0, whiteSpace: 'pre-wrap', fontSize: '11.5px', maxHeight: '160px', overflow: 'auto' } }, JSON.stringify({ output: epRunRes.output, diagnostics: epRunRes.diagnostics }, null, 2)),
            ),
          ),
        ),

        // Sub-tab 6: Prompt Templates, Genre Templates & Cross-book Samples (F38-F40)
        subTab === 'libraries' && h('section', { className: 'novel-stack', 'data-testid': 'workshop-libraries-panel' },
          h('div', { className: 'novel-card-head' },
            h('div', { className: 'novel-stack-sm' },
              h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'layers', size: 15 }), t('libTitle')),
              h('small', { className: 'novel-muted' }, t('libHint')),
            ),
            h('div', { className: 'novel-actions' },
              h('button', { type: 'button', className: 'novel-btn-sm', disabled: libBusy, onClick: loadLibraries },
                h(StudioIcon, { name: 'refresh', size: 12 }), t('refresh')),
            ),
          ),
          libError && h('div', { className: 'novel-notice novel-error', role: 'alert' }, libError),
          libNotice && h('div', { className: 'novel-notice novel-ok', role: 'status' }, libNotice),
          h('div', { className: 'novel-segmented' },
            h('button', { type: 'button', className: libTab === 'prompts' ? 'active' : '', onClick: () => setLibTab('prompts') }, t('libTabPrompts')),
            h('button', { type: 'button', className: libTab === 'genres' ? 'active' : '', onClick: () => setLibTab('genres') }, t('libTabGenres')),
            h('button', { type: 'button', className: libTab === 'samples' ? 'active' : '', onClick: () => setLibTab('samples') }, t('libTabSamples')),
          ),

          libTab === 'prompts' && h('div', { className: 'novel-stack', 'data-testid': 'lib-prompts-panel' },
            h('div', { className: 'novel-form' },
              h('strong', { className: 'novel-section-label' }, t('libTabPrompts')),
              h('div', { className: 'novel-grid' },
                h('label', { className: 'novel-field' }, t('libPromptName'),
                  h('input', { value: promptForm.name, onChange: e => setPromptForm(p => ({ ...p, name: e.target.value })) }),
                ),
                h('label', { className: 'novel-field' }, t('libPromptTask'),
                  h('select', { value: promptForm.task, onChange: e => setPromptForm(p => ({ ...p, task: e.target.value })) },
                    ['continue', 'expand', 'polish', 'review', 'discussion', 'roundtable', 'proposal'].map(task => h('option', { key: task, value: task }, t(`libTask${task[0].toUpperCase()}${task.slice(1)}`))),
                  ),
                ),
                h('label', { className: 'novel-field' }, t('libPromptRole'),
                  h('input', { value: promptForm.role, onChange: e => setPromptForm(p => ({ ...p, role: e.target.value })) }),
                ),
                h('label', { className: 'novel-field' }, t('libPromptGenre'),
                  h('input', { value: promptForm.genre, onChange: e => setPromptForm(p => ({ ...p, genre: e.target.value })) }),
                ),
              ),
              h('label', { className: 'novel-field' }, t('libPromptContent'),
                h('textarea', { rows: 4, value: promptForm.content, onChange: e => setPromptForm(p => ({ ...p, content: e.target.value })) }),
              ),
              h('div', { className: 'novel-actions', style: { justifyContent: 'flex-end' } },
                promptForm.id && h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => setPromptForm({ id: '', name: '', task: 'continue', role: '', genre: '', content: '' }) }, t('cancel')),
                h('button', { type: 'button', className: 'novel-primary novel-btn-sm', disabled: libBusy || !promptForm.name.trim() || !promptForm.content.trim(), onClick: savePromptTemplate },
                  h(StudioIcon, { name: 'save', size: 12 }), t('libPromptSave')),
              ),
            ),
            !promptTemplates.length
              ? h('div', { className: 'novel-empty-card' }, h('p', null, t('libPromptsEmpty')))
              : h('div', { className: 'novel-card-grid' }, promptTemplates.map(tpl => h('article', { key: tpl.id, className: 'novel-card' },
                  h('div', { className: 'novel-card-head' },
                    h('strong', null, tpl.name),
                    h('div', { className: 'novel-chips' },
                      h(Badge, { tone: 'info' }, t(`libTask${tpl.task[0].toUpperCase()}${tpl.task.slice(1)}`)),
                      tpl.role && h(Badge, null, tpl.role),
                      tpl.genre && h(Badge, null, tpl.genre),
                      h(Badge, { tone: tpl.enabled === false ? 'idle' : 'ok' }, tpl.enabled === false ? t('disableRule') : t('enableRule')),
                      h(Badge, null, `v${tpl.currentVersion}`),
                    ),
                  ),
                  h('small', { className: 'novel-muted' }, `${t('libPromptVersions')}: ${(tpl.versions || []).map(v => `v${v.version}`).join(' / ')}`),
                  h('p', { className: 'novel-excerpt', style: { whiteSpace: 'pre-wrap', maxHeight: '120px', overflow: 'auto' } }, tpl.currentContent || ''),
                  h('div', { className: 'novel-actions' },
                    h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => setPromptForm({ id: tpl.id, name: tpl.name, task: tpl.task, role: tpl.role || '', genre: tpl.genre || '', content: tpl.currentContent || '' }) }, t('libPromptEdit')),
                    h('button', { type: 'button', className: 'novel-btn-sm', disabled: libBusy, onClick: () => togglePromptTemplate(tpl) }, t('libPromptToggle')),
                    h('button', { type: 'button', className: 'novel-btn-sm', disabled: libBusy || (tpl.versions || []).length < 2, onClick: () => rollbackPromptTemplate(tpl) }, t('libPromptRollback')),
                    h('button', { type: 'button', className: 'novel-btn-sm novel-danger-btn', disabled: libBusy, onClick: () => deletePromptTemplate(tpl) }, h(StudioIcon, { name: 'trash', size: 11 }), t('libPromptDelete')),
                  ),
                ))),
          ),

          libTab === 'genres' && h('div', { className: 'novel-stack', 'data-testid': 'lib-genres-panel' },
            h('div', { className: 'novel-form' },
              h('strong', { className: 'novel-section-label' }, t('libGenreSave')),
              h('div', { className: 'novel-grid' },
                h('label', { className: 'novel-field' }, t('libGenreName'), h('input', { value: genreForm.name, onChange: e => setGenreForm(p => ({ ...p, name: e.target.value })) })),
                h('label', { className: 'novel-field' }, t('libGenreTag'), h('input', { value: genreForm.genre, onChange: e => setGenreForm(p => ({ ...p, genre: e.target.value })) })),
              ),
              h('label', { className: 'novel-field' }, t('libGenreSummary'), h('textarea', { rows: 2, value: genreForm.summary, onChange: e => setGenreForm(p => ({ ...p, summary: e.target.value })) })),
              h('div', { className: 'novel-grid' },
                h('label', { className: 'novel-field' }, t('libGenreStructure'), h('textarea', { rows: 3, value: genreForm.structure, onChange: e => setGenreForm(p => ({ ...p, structure: e.target.value })) })),
                h('label', { className: 'novel-field' }, t('libGenreTropes'), h('textarea', { rows: 3, value: genreForm.tropes, onChange: e => setGenreForm(p => ({ ...p, tropes: e.target.value })) })),
                h('label', { className: 'novel-field' }, t('libGenreArchetypes'), h('textarea', { rows: 3, value: genreForm.archetypes, onChange: e => setGenreForm(p => ({ ...p, archetypes: e.target.value })) })),
                h('label', { className: 'novel-field' }, t('libGenrePacing'), h('textarea', { rows: 3, value: genreForm.pacing, onChange: e => setGenreForm(p => ({ ...p, pacing: e.target.value })) })),
              ),
              h('div', { className: 'novel-actions', style: { justifyContent: 'flex-end' } },
                h('button', { type: 'button', className: 'novel-primary novel-btn-sm', disabled: libBusy || !genreForm.name.trim(), onClick: saveGenreTemplate },
                  h(StudioIcon, { name: 'save', size: 12 }), t('libGenreSave')),
              ),
            ),
            !genreTemplates.length
              ? h('div', { className: 'novel-empty-card' }, h('p', null, t('libGenresEmpty')))
              : h('div', { className: 'novel-card-grid' }, genreTemplates.map(tpl => h('article', { key: tpl.id, className: 'novel-card' },
                  h('div', { className: 'novel-card-head' },
                    h('strong', null, tpl.name),
                    h('div', { className: 'novel-chips' },
                      h(Badge, { tone: tpl.builtIn ? 'info' : 'ok' }, tpl.builtIn ? t('libGenreBuiltinBadge') : t('libGenreCustomBadge')),
                      tpl.genre && h(Badge, null, tpl.genre),
                    ),
                  ),
                  h('p', { className: 'novel-excerpt' }, tpl.summary || ''),
                  Array.isArray(tpl.structure) && tpl.structure.length > 0 && h('small', { className: 'novel-muted' }, `${t('libGenreStructure')}: ${tpl.structure.join(' → ')}`),
                  Array.isArray(tpl.tropes) && tpl.tropes.length > 0 && h('small', { className: 'novel-muted' }, `${t('libGenreTropes')}: ${tpl.tropes.join('、')}`),
                  Array.isArray(tpl.archetypes) && tpl.archetypes.length > 0 && h('small', { className: 'novel-muted' }, `${t('libGenreArchetypes')}: ${tpl.archetypes.join('、')}`),
                  tpl.pacing && h('small', { className: 'novel-muted' }, `${t('libGenrePacing')}: ${tpl.pacing}`),
                  h('div', { className: 'novel-actions' },
                    h('button', { type: 'button', className: 'novel-btn-sm novel-btn-accent', disabled: libBusy || !hasBook, title: !hasBook ? t('libNeedBook') : '', onClick: () => applyGenreTemplate(tpl) }, t('libGenreApply')),
                    !tpl.builtIn && h('button', { type: 'button', className: 'novel-btn-sm novel-danger-btn', disabled: libBusy, onClick: () => deleteGenreTemplate(tpl) }, h(StudioIcon, { name: 'trash', size: 11 }), t('libGenreDelete')),
                  ),
                ))),
          ),

          libTab === 'samples' && h('div', { className: 'novel-stack', 'data-testid': 'lib-samples-panel' },
            h('div', { className: 'novel-form' },
              h('strong', { className: 'novel-section-label' }, t('libSampleRecord')),
              h('div', { className: 'novel-grid' },
                h('label', { className: 'novel-field' }, t('libSampleRecord'),
                  h('select', { value: sampleRecordId, onChange: e => setSampleRecordId(e.target.value) },
                    h('option', { value: '' }, t('noneOption')),
                    (Array.isArray(records) ? records : []).filter(r => ['character', 'faction', 'place', 'rule', 'ability', 'history', 'culture'].includes(r.type)).map(r => h('option', { key: r.id, value: r.id }, `${r.type} · ${r.title || r.id}`)),
                  ),
                ),
                h('div', { className: 'novel-actions', style: { alignSelf: 'end', paddingBottom: '6px' } },
                  h('button', { type: 'button', className: 'novel-primary novel-btn-sm', disabled: libBusy || !hasBook || !sampleRecordId, onClick: saveSampleFromRecord },
                    h(StudioIcon, { name: 'save', size: 12 }), t('libSampleSave')),
                ),
              ),
              !hasBook && h('small', { className: 'novel-muted' }, t('libNeedBook')),
            ),
            !samples.length
              ? h('div', { className: 'novel-empty-card' }, h('p', null, t('libSamplesEmpty')))
              : h('div', { className: 'novel-card-grid' }, samples.map(sample => h('article', { key: sample.id, className: 'novel-card' },
                  h('div', { className: 'novel-card-head' },
                    h('strong', null, sample.title),
                    h('div', { className: 'novel-chips' },
                      h(Badge, { tone: 'info' }, sample.kind),
                      sample.sourceBookId && h('small', { className: 'novel-muted' }, `#${sample.sourceBookId}`),
                    ),
                  ),
                  sample.text && h('p', { className: 'novel-excerpt', style: { whiteSpace: 'pre-wrap' } }, sample.text),
                  sample.fields && Object.keys(sample.fields).length > 0 && h('small', { className: 'novel-muted', style: { overflowWrap: 'anywhere' } }, JSON.stringify(sample.fields)),
                  h('div', { className: 'novel-actions' },
                    h('button', { type: 'button', className: 'novel-btn-sm novel-btn-accent', disabled: libBusy || !hasBook, onClick: () => copySampleToBook(sample) }, t('libSampleCopy')),
                    h('button', { type: 'button', className: 'novel-btn-sm novel-danger-btn', disabled: libBusy, onClick: () => deleteSample(sample) }, h(StudioIcon, { name: 'trash', size: 11 }), t('libSampleDelete')),
                  ),
                ))),
          ),
        ),
      )
    }

    // ─── View 9: Consistency Check, Snapshots/Rollback, Search & Export (review) ───

    const REVIEW_CATEGORIES = ['all', 'world', 'character', 'timeline', 'plot', 'style', 'ai']

    function ReviewView({
      bookId,
      books = [],
      bookMeta,
      sessionId,
      chapters,
      draftsList,
      backupsState,
      reviewState,
      searchState,
      exportState,
      contextPack,
      onRunReview,
      onLaunchAiAudit,
      onResolveFinding,
      onCopyContextPack,
      onCloseContextPack,
      onRunSearch,
      onClearSearch,
      onRunRenderExport,
      onExportBookJson,
      onLoadBackups,
      onCreateBackup,
      onRestoreBackup,
      onRefreshBook,
      onJumpResult,
      onCreateBookClick,
      onOpenBookshelf,
      onOpenBook,
      onNotify,
      t,
    }) {
      const [subTab, setSubTab] = useState('check')
      const [reviewScope, setReviewScope] = useState(reviewState.chapterId || '')
      const [categoryFilter, setCategoryFilter] = useState('all')
      const [keyword, setKeyword] = useState('')
      const [recordId, setRecordId] = useState('')
      const [searchType, setSearchType] = useState('')
      const [exportVol, setExportVol] = useState('')
      const [exportStart, setExportStart] = useState('')
      const [exportEnd, setExportEnd] = useState('')
      const [exportFormat, setExportFormat] = useState('txt')
      const [includeNotes, setIncludeNotes] = useState(false)
      // Appended slots (11+): F09 search budget/version, F11 snapshots & rollback preview, library backups
      const [searchBudget, setSearchBudget] = useState('')
      const [searchVersion, setSearchVersion] = useState('')
      const [snapshots, setSnapshots] = useState([])
      const [snapLabel, setSnapLabel] = useState('')
      const [rollbackPreview, setRollbackPreview] = useState(null)
      const [snapBusy, setSnapBusy] = useState(false)
      const [backupLabel, setBackupLabel] = useState('')
      const [backupTargetDir, setBackupTargetDir] = useState('')

      useEffect(() => {
        setReviewScope(reviewState.draftId ? `draft:${reviewState.draftId}` : (reviewState.chapterId || ''))
      }, [reviewState.chapterId, reviewState.draftId])

      async function loadSnapshots() {
        if (!bookId) return
        const res = await apiCall('book.snapshots', { bookId }, sessionId)
        if (res.ok) setSnapshots(res.data?.snapshots || [])
      }

      useEffect(() => {
        setRollbackPreview(null)
        setSnapshots([])
      }, [bookId])

      useEffect(() => {
        if (subTab === 'snapshots') {
          if (bookId) loadSnapshots()
          onLoadBackups && onLoadBackups()
        }
      }, [subTab, bookId])

      const hasBook = Boolean(bookId)

      async function handleCreateSnapshot() {
        if (!bookId) return
        setSnapBusy(true)
        const res = await apiCall('book.snapshot', { bookId, ...(snapLabel.trim() ? { label: snapLabel.trim() } : {}) }, sessionId)
        setSnapBusy(false)
        if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
        setSnapLabel('')
        await loadSnapshots()
      }

      async function handlePreviewRollback(version) {
        if (!bookId) return
        setSnapBusy(true)
        const res = await apiCall('book.rollbackPreview', { bookId, version }, sessionId)
        setSnapBusy(false)
        if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
        setRollbackPreview(res.data)
      }

      async function handleConfirmRollback() {
        if (!bookId || !rollbackPreview?.previewDigest) return
        setSnapBusy(true)
        const res = await apiCall('book.rollback', {
          bookId,
          version: rollbackPreview.targetVersion,
          previewDigest: rollbackPreview.previewDigest,
        }, sessionId)
        setSnapBusy(false)
        if (!res.ok) { onNotify && onNotify(res.message || t('errNetwork'), 'error'); return }
        setRollbackPreview(null)
        onNotify && onNotify(t('snapshotRollbackDone'), 'ok')
        await loadSnapshots()
        onRefreshBook && onRefreshBook()
      }

      const volumes = [...new Set((chapters || []).map(c => Number(c.volume) || 1))].sort((a, b) => a - b)

      const warnings = Array.isArray(reviewState.data?.warnings) ? reviewState.data.warnings : []
      const aiFindings = Array.isArray(reviewState.data?.aiFindings) ? reviewState.data.aiFindings : []
      const summary = reviewState.data?.summary || {
        total: warnings.length,
        byCategory: {
          world: warnings.filter(w => w.category === 'world').length,
          character: warnings.filter(w => w.category === 'character').length,
          timeline: warnings.filter(w => w.category === 'timeline').length,
          plot: warnings.filter(w => w.category === 'plot').length,
          style: warnings.filter(w => w.category === 'style').length,
        },
        aiOpen: aiFindings.filter(f => !f.resolved).length,
      }
      const byCat = summary.byCategory || {}
      const totalCombined = (summary.total ?? warnings.length) + (summary.aiOpen ?? aiFindings.filter(f => !f.resolved).length)

      const visibleWarnings = categoryFilter === 'ai'
        ? []
        : warnings.filter(w => categoryFilter === 'all' || (w.category || 'style') === categoryFilter)
      const visibleAiFindings = aiFindings.filter(f => categoryFilter === 'all' || categoryFilter === 'ai' || f.category === categoryFilter)

      function handleSearchSubmit(e) {
        if (e && e.preventDefault) e.preventDefault()
        const b = parseFiniteNumber(searchBudget)
        onRunSearch({
          keyword: keyword.trim(),
          ...(recordId.trim() ? { id: recordId.trim() } : {}),
          ...(searchType ? { type: searchType } : {}),
          ...(b && b > 0 ? { budget: Math.floor(b) } : {}),
          ...(searchVersion.trim() ? { version: searchVersion.trim() } : {}),
        })
      }

      const kpiCards = [
        ['all', t('reviewKpiTotal'), totalCombined],
        ['world', t('reviewKpiWorld'), byCat.world ?? 0],
        ['character', t('reviewKpiCharacter'), byCat.character ?? 0],
        ['timeline', t('reviewKpiTimeline'), byCat.timeline ?? 0],
        ['plot', t('reviewKpiPlot'), byCat.plot ?? 0],
        ['style', t('reviewKpiStyle'), byCat.style ?? 0],
        ['ai', t('reviewKpiAi'), summary.aiOpen ?? aiFindings.filter(f => !f.resolved).length],
      ]

      return h('div', { className: 'novel-stack', 'data-testid': 'review-view' },
        // Sub-Tabs inside Review: Consistency Check | Snapshots & Rollback | Book Search | Export & Backup
        h('div', { className: 'novel-segmented' },
          h('button', {
            type: 'button',
            className: subTab === 'check' ? 'active' : '',
            onClick: () => setSubTab('check'),
          }, h(StudioIcon, { name: 'shieldCheck', size: 13 }), t('reviewSubCheck')),
          h('button', {
            type: 'button',
            className: subTab === 'snapshots' ? 'active' : '',
            onClick: () => setSubTab('snapshots'),
          }, h(StudioIcon, { name: 'history', size: 13 }), t('reviewSubSnapshots')),
          h('button', {
            type: 'button',
            className: subTab === 'search' ? 'active' : '',
            onClick: () => setSubTab('search'),
          }, h(StudioIcon, { name: 'search', size: 13 }), t('reviewSubSearch')),
          h('button', {
            type: 'button',
            className: subTab === 'export' ? 'active' : '',
            onClick: () => setSubTab('export'),
          }, h(StudioIcon, { name: 'download', size: 13 }), t('reviewSubExport')),
        ),

        // Sub-tab 1: AI-Driven Consistency Check Center
        subTab === 'check' && (!hasBook
          ? h(NoBookSelectedCard, {
              iconName: 'shieldCheck',
              title: t('navReview'),
              description: t('welcomeModReview'),
              books,
              onCreateBookClick,
              onOpenBookshelf,
              onOpenBook,
              extraAction: { icon: 'history', label: t('openBackupsCta'), onClick: () => setSubTab('snapshots') },
              t,
            })
          : h('section', { className: 'novel-form', 'data-testid': 'consistency-center' },
          h('div', { className: 'novel-card-head' },
            h('strong', { className: 'novel-inline' },
              h(StudioIcon, { name: 'shieldCheck', size: 15 }),
              t('reviewSection'),
            ),
            h('div', { className: 'novel-actions' },
              h('select', {
                style: { width: 'auto', minWidth: '170px', padding: '5px 9px', fontSize: '12.5px' },
                value: reviewScope,
                onChange: e => setReviewScope(e.target.value),
              },
                h('option', { value: '' }, t('reviewScopeAll')),
                (chapters || []).map(ch => h('option', { key: ch.id, value: ch.id }, `V${ch.volume || 1} #${ch.order || 1} ${ch.title || ch.id}`)),
                (draftsList || []).filter(d => d.status === 'pending').map(d => h('option', { key: `draft:${d.id}`, value: `draft:${d.id}` }, `${t('reviewScopeDraftPrefix')}: ${d.title || d.id}`)),
              ),
              h('button', {
                type: 'button',
                className: 'novel-primary novel-btn-sm',
                disabled: reviewState.loading,
                onClick: () => {
                  if (reviewScope.startsWith('draft:')) onRunReview({ draftId: reviewScope.slice(6) })
                  else onRunReview(reviewScope || undefined)
                },
              }, h(StudioIcon, { name: 'shieldCheck', size: 13 }), reviewState.loading ? t('loading') : t('reviewRun')),
              h('button', {
                type: 'button',
                className: 'novel-btn-sm novel-btn-accent',
                disabled: Boolean(contextPack?.loading),
                onClick: () => onLaunchAiAudit(reviewScope && !reviewScope.startsWith('draft:') ? reviewScope : undefined),
              }, h(StudioIcon, { name: 'sparkles', size: 13 }), t('reviewRunAi')),
            ),
          ),

          h(AiContextPackPanel, {
            packState: contextPack,
            onCopy: onCopyContextPack,
            onClose: onCloseContextPack,
            t,
          }),

          reviewState.data && h('div', { className: 'novel-stack' },
            // Multi-Category Summary KPI Grid
            h('div', { className: 'novel-review-kpis', 'data-testid': 'review-summary-kpis' }, kpiCards.map(([catId, label, count]) => h('button', {
              key: catId,
              type: 'button',
              className: `novel-review-kpi${categoryFilter === catId ? ' is-active' : ''}${count > 0 ? ' is-alert' : ''}`,
              onClick: () => setCategoryFilter(catId),
            },
              h('small', null, label),
              h('strong', null, count),
            ))),

            // Category Filter Pills
            h('div', { className: 'novel-group-bar' }, REVIEW_CATEGORIES.map((cat) => h('button', {
              key: cat,
              type: 'button',
              className: `novel-pill${categoryFilter === cat ? ' active' : ''}`,
              onClick: () => setCategoryFilter(cat),
            }, cat === 'all' ? t('reviewCatAll') : cat === 'ai' ? t('reviewCatAi') : t(`reviewCat_${cat}`)))),

            (!warnings.length && !aiFindings.length)
              ? h('div', { className: 'novel-empty-card' },
                  h(StudioIcon, { name: 'shieldCheck', size: 24, className: 'novel-empty-icon is-ok' }),
                  h('p', null, t('reviewClean')),
                )
              : (!visibleWarnings.length && !visibleAiFindings.length)
                ? h('div', { className: 'novel-empty-card' },
                    h(StudioIcon, { name: 'checkCircle', size: 22, className: 'novel-empty-icon is-ok' }),
                    h('p', null, t('reviewNoMatches')),
                  )
                : h('div', { className: 'novel-list' },
                    // Persisted AI Deep Findings
                    visibleAiFindings.map((f) => {
                      const tone = f.severity === 'error' ? 'error' : f.severity === 'info' ? 'info' : 'warn'
                      return h('article', {
                        key: `ai-${f.id}`,
                        className: `novel-card novel-finding-card is-ai${f.resolved ? ' is-resolved' : ''}`,
                        'data-testid': 'ai-finding-card',
                      },
                        h('div', { className: 'novel-card-head' },
                          h('div', { className: 'novel-chips' },
                            h(Badge, { tone: 'info' }, h(StudioIcon, { name: 'sparkles', size: 11 }), t('reviewAiBadge')),
                            f.category && h('span', { className: 'novel-type-pill' }, t(`reviewCat_${f.category}`) || f.category),
                            f.code && h(Badge, { tone }, f.code),
                            f.severity && h(Badge, { tone }, f.severity),
                            f.verified === false && h(Badge, { tone: 'warn' }, h(StudioIcon, { name: 'alert', size: 11 }), f.label || t('reviewUnverified')),
                            h(Badge, { tone: f.resolved ? 'ok' : 'warn' }, f.resolved ? t('reviewFindingResolved') : t('reviewFindingOpen')),
                          ),
                          h('div', { className: 'novel-actions' },
                            h('button', {
                              type: 'button',
                              className: `novel-btn-sm${f.resolved ? '' : ' novel-btn-accent'}`,
                              onClick: () => onResolveFinding(f.id, !f.resolved),
                            }, h(StudioIcon, { name: 'check', size: 12 }), f.resolved ? t('reviewReopenFinding') : t('reviewMarkResolved')),
                            f.chapterId && h('button', {
                              type: 'button',
                              className: 'novel-btn-sm',
                              onClick: () => onJumpResult({ type: 'chapter', id: f.chapterId }),
                            }, t('jumpTo'), h(StudioIcon, { name: 'chevronRight', size: 12 })),
                            !f.chapterId && f.recordId && h('button', {
                              type: 'button',
                              className: 'novel-btn-sm',
                              onClick: () => onJumpResult({ type: f.category === 'character' ? 'character' : f.category === 'timeline' ? 'timeline' : f.category === 'plot' ? 'thread' : f.category === 'style' ? 'style' : 'rule', id: f.recordId }),
                            }, t('jumpTo'), h(StudioIcon, { name: 'chevronRight', size: 12 })),
                          ),
                        ),
                        h('p', null, f.message),
                        f.quote && h('blockquote', { className: 'novel-quote-block' }, `“${f.quote}”`),
                        f.suggestion && h('div', { className: 'novel-suggestion-box' },
                          h('strong', null, `${t('reviewSuggestion')}：`),
                          f.suggestion,
                        ),
                      )
                    }),

                    // Deterministic Engine Warnings
                    visibleWarnings.map((w, idx) => {
                      const preferRecord = w.code === 'BROKEN_REF' && Boolean(w.recordId)
                      const chId = preferRecord ? '' : (w.chapterId || w.chapter || w.source)
                      const recId = w.recordId
                      const badgeLabel = w.code || w.kind
                      const tone = w.severity === 'error' ? 'error' : w.severity === 'info' ? 'info' : 'warn'
                      const fallbackRecType = w.recordType || (w.category === 'character' ? 'character' : w.category === 'timeline' ? 'timeline' : w.category === 'plot' ? 'thread' : w.category === 'style' ? 'style' : 'rule')
                      return h('article', { key: w.id || `w-${idx}`, className: 'novel-card novel-finding-card' },
                        h('div', { className: 'novel-card-head' },
                          h('div', { className: 'novel-chips' },
                            w.category && h('span', { className: 'novel-type-pill' }, t(`reviewCat_${w.category}`) || w.category),
                            badgeLabel && h(Badge, { tone },
                              h(StudioIcon, { name: tone === 'error' ? 'alert' : 'shield', size: 11 }),
                              badgeLabel,
                            ),
                            w.severity && h(Badge, { tone }, w.severity),
                            w.paragraph != null && h(Badge, null, t('reviewParagraph').replace('{n}', String(w.paragraph))),
                          ),
                          h('div', { className: 'novel-actions' },
                            chId && h('button', {
                              type: 'button',
                              className: 'novel-btn-sm',
                              onClick: () => onJumpResult({ type: 'chapter', id: chId }),
                            }, t('jumpTo'), h(StudioIcon, { name: 'chevronRight', size: 12 })),
                            !chId && recId && h('button', {
                              type: 'button',
                              className: 'novel-btn-sm',
                              onClick: () => onJumpResult({ type: fallbackRecType, id: recId }),
                            }, t('jumpTo'), h(StudioIcon, { name: 'chevronRight', size: 12 })),
                          ),
                        ),
                        h('p', null, w.message || w.reason || (typeof w === 'string' ? w : JSON.stringify(w))),
                        w.snippet && h('blockquote', { className: 'novel-quote-block' }, w.snippet),
                        w.suggestion && h('div', { className: 'novel-suggestion-box' },
                          h('strong', null, `${t('reviewSuggestion')}：`),
                          w.suggestion,
                        ),
                      )
                    }),
                  ),
          ),
        )),

        // Sub-tab 2: Full-Book Snapshots, Preview-Confirmed Rollback & Library Backups (F11)
        subTab === 'snapshots' && h('section', { className: 'novel-stack', 'data-testid': 'snapshots-panel' },
          hasBook && h('div', { className: 'novel-form' },
            h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'history', size: 15 }), t('snapshotsTitle')),
            h('div', { className: 'novel-row' },
              h('input', { style: { flex: 1 }, value: snapLabel, onChange: e => setSnapLabel(e.target.value), placeholder: t('snapshotLabelPlaceholder') }),
              h('button', { type: 'button', className: 'novel-primary novel-btn-sm', disabled: snapBusy, onClick: handleCreateSnapshot },
                h(StudioIcon, { name: 'plus', size: 12 }), t('snapshotCreateBtn'),
              ),
              h('button', { type: 'button', className: 'novel-btn-sm', onClick: loadSnapshots }, h(StudioIcon, { name: 'refresh', size: 12 }), t('refresh')),
            ),
            !snapshots.length
              ? h('small', { className: 'novel-muted' }, t('snapshotsEmpty'))
              : h('div', { className: 'novel-list' }, snapshots.map(s => h('article', { key: s.version, className: 'novel-card' },
                  h('div', { className: 'novel-card-head' },
                    h('div', { className: 'novel-chips' },
                      h('strong', null, `v${s.version} · ${s.reason || s.label || 'snapshot'}`),
                      h(Badge, null, `rev ${s.revision ?? 0}`),
                      (s.chaptersCount ?? s.chapterCount) != null && h(Badge, null, `${s.chaptersCount ?? s.chapterCount} ${t('chaptersStat')}`),
                      s.createdAt && h('small', { className: 'novel-muted' }, formatTime(s.createdAt)),
                    ),
                    h('button', {
                      type: 'button',
                      className: 'novel-btn-sm novel-btn-accent',
                      disabled: snapBusy,
                      onClick: () => handlePreviewRollback(s.version),
                    }, h(StudioIcon, { name: 'eye', size: 12 }), t('snapshotPreviewBtn')),
                  ),
                ))),
          ),

          hasBook && rollbackPreview && h('div', { className: 'novel-conflict', 'data-testid': 'rollback-preview-panel' },
            h('div', { className: 'novel-conflict-head' },
              h('span', { className: 'novel-inline' },
                h(StudioIcon, { name: 'rotateCcw', size: 15 }),
                `${t('snapshotPreviewBtn')} → v${rollbackPreview.targetVersion} (rev ${rollbackPreview.targetRevision})`,
              ),
              h('div', { className: 'novel-actions' },
                h('button', { type: 'button', className: 'novel-primary novel-btn-sm', disabled: snapBusy, onClick: handleConfirmRollback },
                  h(StudioIcon, { name: 'check', size: 12 }), t('snapshotConfirmRollbackBtn'),
                ),
                h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => setRollbackPreview(null) }, t('cancel')),
              ),
            ),
            h('div', { className: 'novel-chips' },
              h(Badge, { tone: 'warn' }, `Chapters diff: ${(rollbackPreview.diff?.chaptersDiff || []).length}`),
              h(Badge, { tone: 'info' }, `Records diff: ${(rollbackPreview.diff?.recordsDiff || []).length}`),
              h('span', { className: 'novel-id-inline' }, `${t('impactDigestLabel')}: ${String(rollbackPreview.previewDigest || '').slice(0, 12)}`),
            ),
            (rollbackPreview.diff?.chaptersDiff || []).length > 0 && h('div', { className: 'novel-stack-sm' },
              rollbackPreview.diff.chaptersDiff.slice(0, 6).map((cd) => {
                const { beforeText, afterText } = reconstructTextsFromDiff(cd.diff)
                return h('div', { key: cd.id, className: 'novel-subcard' },
                  h('div', { className: 'novel-chips' },
                    h(Badge, { tone: cd.op === 'remove' ? 'error' : 'info' }, cd.op),
                    h('strong', null, cd.title || cd.id),
                  ),
                  cd.diff && h(DiffTable, {
                    beforeText,
                    afterText,
                    oldLabel: t('diffOldCol'),
                    newLabel: `v${rollbackPreview.targetVersion}`,
                    t,
                  }),
                )
              }),
            ),
            rollbackPreview.diff?.memoryDiff?.changed && (() => {
              const { beforeText, afterText } = reconstructTextsFromDiff(rollbackPreview.diff.memoryDiff)
              return h('div', { className: 'novel-subcard' },
                h('strong', null, 'memory.md'),
                h(DiffTable, { beforeText, afterText, oldLabel: t('diffOldCol'), newLabel: `v${rollbackPreview.targetVersion}`, t }),
              )
            })(),
            (rollbackPreview.diff?.recordsDiff || []).length > 0 && h('div', { className: 'novel-chips' },
              rollbackPreview.diff.recordsDiff.slice(0, 12).map((rd, idx) => h('span', { key: idx, className: 'novel-meta-tag' }, `${rd.op} ${rd.type || ''}: ${rd.title || rd.id}`)),
            ),
          ),

          // Library Backups & Independent Restore
          h('div', { className: 'novel-form', 'data-testid': 'library-backups-panel' },
            h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'download', size: 15 }), t('backupsTitle')),
            h('div', { className: 'novel-row' },
              h('input', { style: { flex: 1 }, value: backupLabel, onChange: e => setBackupLabel(e.target.value), placeholder: t('backupLabelPlaceholder') }),
              h('button', {
                type: 'button',
                className: 'novel-primary novel-btn-sm',
                disabled: backupsState?.loading,
                onClick: async () => { await (onCreateBackup && onCreateBackup(backupLabel.trim() || undefined)); setBackupLabel('') },
              }, t('backupCreateBtn')),
            ),
            h('input', { value: backupTargetDir, onChange: e => setBackupTargetDir(e.target.value), placeholder: t('backupTargetDirPlaceholder') }),
            !(backupsState?.list || []).length
              ? h('small', { className: 'novel-muted' }, t('backupsEmpty'))
              : h('div', { className: 'novel-list' }, (backupsState.list || []).map(bk => h('article', { key: bk.id, className: 'novel-card' },
                  h('div', { className: 'novel-card-head' },
                    h('div', { className: 'novel-chips' },
                      h('strong', null, bk.label || bk.id),
                      h(Badge, null, `${bk.bookCount ?? 0} ${t('booksCount')}`),
                      bk.checksum && h('span', { className: 'novel-id-inline' }, String(bk.checksum).slice(0, 10)),
                    ),
                    h('button', {
                      type: 'button',
                      className: 'novel-btn-sm novel-btn-accent',
                      disabled: backupsState?.loading,
                      onClick: () => onRestoreBackup && onRestoreBackup(bk.id, backupTargetDir.trim() || undefined),
                    }, h(StudioIcon, { name: 'rotateCcw', size: 12 }), t('backupRestoreBtn')),
                  ),
                ))),
          ),
        ),

        // Sub-tab 3: Full-Book Search (F09 with budget, version, sources, omitted)
        subTab === 'search' && (!hasBook
          ? h(NoBookSelectedCard, {
              iconName: 'search',
              title: t('reviewSubSearch'),
              description: t('searchEmpty'),
              books,
              onCreateBookClick,
              onOpenBookshelf,
              onOpenBook,
              extraAction: { icon: 'history', label: t('openBackupsCta'), onClick: () => setSubTab('snapshots') },
              t,
            })
          : h('section', { className: 'novel-stack', 'data-testid': 'search-view' },
          h('form', { className: 'novel-stack-sm', onSubmit: handleSearchSubmit },
            h('div', { className: 'novel-search' },
              h('input', {
                value: keyword,
                onChange: e => setKeyword(e.target.value),
                placeholder: t('searchInputPlaceholder'),
              }),
              h('input', {
                value: recordId,
                onChange: e => setRecordId(e.target.value),
                placeholder: t('searchIdPlaceholder'),
              }),
              h('select', { value: searchType, onChange: e => setSearchType(e.target.value) },
                h('option', { value: '' }, t('searchTypeAll')),
                h('option', { value: 'chapter' }, t('searchTypeChapter')),
                h('option', { value: 'character' }, t('type_character')),
                h('option', { value: 'relation' }, t('type_relation')),
                h('option', { value: 'rule' }, t('type_rule')),
                h('option', { value: 'history' }, t('type_history')),
                h('option', { value: 'place' }, t('type_place')),
                h('option', { value: 'culture' }, t('type_culture')),
                h('option', { value: 'outline' }, t('type_outline')),
                h('option', { value: 'beat' }, t('type_beat')),
                h('option', { value: 'thread' }, t('type_thread')),
                h('option', { value: 'timeline' }, t('type_timeline')),
                h('option', { value: 'style' }, t('type_style')),
              ),
              h('button', { type: 'submit', className: 'novel-primary', disabled: searchState.loading },
                h(StudioIcon, { name: 'search', size: 14 }), t('searchRun'),
              ),
              (keyword || recordId || searchType || searchBudget || searchVersion || searchState.results !== null) && h('button', {
                type: 'button',
                onClick: () => { setKeyword(''); setRecordId(''); setSearchType(''); setSearchBudget(''); setSearchVersion(''); onClearSearch() },
              }, t('searchClear')),
            ),
            h('div', { className: 'novel-row' },
              h('input', { style: { width: '160px' }, type: 'number', min: 50, value: searchBudget, onChange: e => setSearchBudget(e.target.value), placeholder: t('searchBudgetPlaceholder') }),
              h('input', { style: { width: '210px' }, value: searchVersion, onChange: e => setSearchVersion(e.target.value), placeholder: t('searchVersionPlaceholder') }),
            ),
          ),
          (Array.isArray(searchState.sources) || Array.isArray(searchState.omitted) || searchState.version) && h('div', { className: 'novel-chips', 'data-testid': 'search-meta-badges' },
            searchState.version && h(Badge, null, `${t('packVersionLabel')}: ${searchState.version}`),
            searchState.budget != null && h(Badge, { tone: 'info' }, `Budget: ${searchState.budget}`),
            Array.isArray(searchState.sources) && h(Badge, { tone: 'ok' }, `${t('packSourcesLabel')}: ${searchState.sources.length}`),
            Array.isArray(searchState.omitted) && searchState.omitted.length > 0 && h(Badge, { tone: 'warn' }, `${t('packOmittedLabel')}: ${searchState.omitted.length}`),
          ),
          searchState.results === null
            ? h('div', { className: 'novel-empty-card' },
                h(StudioIcon, { name: 'search', size: 24, className: 'novel-empty-icon' }),
                h('p', null, t('searchEmpty')),
              )
            : !searchState.results.length
              ? h('div', { className: 'novel-empty-card' },
                  h(StudioIcon, { name: 'inbox', size: 24, className: 'novel-empty-icon' }),
                  h('p', null, t('searchNoHits')),
                )
              : h('div', { className: 'novel-stack-sm' },
                  h('div', { className: 'novel-meta novel-num' }, `${searchState.results.length} ${t('searchResultsCount')}`),
                  h('div', { className: 'novel-list' }, searchState.results.map((item, idx) => h('article', {
                    key: `${item.id || idx}-${idx}`,
                    className: 'novel-card',
                  },
                    h('div', { className: 'novel-card-head' },
                      h('div', { className: 'novel-chips' },
                        item.type && h('span', { className: 'novel-type-pill' }, t(`type_${item.type}`) || item.type),
                        h('strong', null, item.title ? `${item.title} · ${item.id}` : item.id),
                      ),
                      h('button', { type: 'button', className: 'novel-btn-sm novel-btn-accent', onClick: () => onJumpResult(item) },
                        t('jumpTo'), h(StudioIcon, { name: 'chevronRight', size: 12 }),
                      ),
                    ),
                    (item.snippet || item.text) && h('p', null, item.snippet || item.text),
                    item.source && h('small', { className: 'novel-muted' }, `${t('sourceChapter')}: ${item.source}`),
                  ))),
                ),
        )),

        // Sub-tab 3: Manuscript Export & JSON Package Backup
        subTab === 'export' && (!hasBook
          ? h(NoBookSelectedCard, {
              iconName: 'download',
              title: t('reviewSubExport'),
              description: t('exportSection'),
              books,
              onCreateBookClick,
              onOpenBookshelf,
              onOpenBook,
              extraAction: { icon: 'history', label: t('openBackupsCta'), onClick: () => setSubTab('snapshots') },
              t,
            })
          : h('section', { className: 'novel-form', 'data-testid': 'export-view' },
          h('strong', { className: 'novel-inline' },
            h(StudioIcon, { name: 'download', size: 15 }),
            t('exportSection'),
          ),
          h('div', { className: 'novel-row' },
            h('select', {
              style: { width: 'auto', minWidth: '110px', padding: '5px 8px', fontSize: '12.5px' },
              value: exportVol,
              onChange: e => setExportVol(e.target.value),
            },
              h('option', { value: '' }, t('exportAllVolumes')),
              volumes.map(v => h('option', { key: v, value: String(v) }, t('volumeTitleFmt').replace('{n}', String(v)))),
            ),
            h('input', {
              className: 'novel-num-input',
              type: 'number',
              min: 1,
              value: exportStart,
              onChange: e => setExportStart(e.target.value),
              placeholder: t('exportStartOrder'),
              'aria-label': t('exportStartOrder'),
            }),
            h('input', {
              className: 'novel-num-input',
              type: 'number',
              min: 1,
              value: exportEnd,
              onChange: e => setExportEnd(e.target.value),
              placeholder: t('exportEndOrder'),
              'aria-label': t('exportEndOrder'),
            }),
            h('div', { className: 'novel-segmented' },
              h('button', { type: 'button', className: exportFormat === 'txt' ? 'active' : '', onClick: () => setExportFormat('txt') }, t('exportFormatTxt')),
              h('button', { type: 'button', className: exportFormat === 'md' ? 'active' : '', onClick: () => setExportFormat('md') }, t('exportFormatMd')),
            ),
            h('label', { className: 'novel-check' },
              h('input', { type: 'checkbox', checked: includeNotes, onChange: e => setIncludeNotes(e.target.checked) }),
              t('exportIncludeNotes'),
            ),
            h('button', {
              type: 'button',
              className: 'novel-primary novel-btn-sm',
              disabled: exportState.loading,
              onClick: () => onRunRenderExport({
                ...(exportVol ? { volume: Number(exportVol) } : {}),
                ...(exportStart ? { start: Number(exportStart) } : {}),
                ...(exportEnd ? { end: Number(exportEnd) } : {}),
                format: exportFormat,
                notes: includeNotes,
              }),
            }, t('exportPreviewBtn')),
            h('button', {
              type: 'button',
              className: 'novel-btn-sm',
              onClick: () => onExportBookJson(bookMeta?.id),
            }, h(StudioIcon, { name: 'download', size: 12 }), t('exportBackupJson')),
          ),

          exportState.data
            ? h('div', { className: 'novel-stack-sm' },
                Array.isArray(exportState.data.warnings) && exportState.data.warnings.length > 0 && h('div', {
                  'data-testid': 'export-warnings',
                  className: 'novel-stack-sm',
                }, exportState.data.warnings.map((w, idx) => h('div', {
                  key: idx,
                  className: 'novel-notice novel-error',
                }, h('span', { className: 'novel-inline' },
                  h(StudioIcon, { name: 'alert', size: 13 }),
                  typeof w === 'string' ? w : `${w.code ? `[${w.code}] ` : ''}${w.message || w.reason || JSON.stringify(w)}`,
                )))),
                h('textarea', { className: 'novel-export-preview', readOnly: true, value: exportState.data.text || '' }),
                h('div', { className: 'novel-actions' },
                  h('button', {
                    type: 'button',
                    className: 'novel-primary novel-btn-sm',
                    onClick: () => downloadTextFile(`${bookMeta?.title || 'novel'}.${exportFormat}`, exportState.data.text || ''),
                  }, h(StudioIcon, { name: 'download', size: 12 }), t('exportDownloadText')),
                  exportState.data.notesText && h('button', {
                    type: 'button',
                    className: 'novel-btn-sm',
                    onClick: () => downloadTextFile(`${bookMeta?.title || 'novel'}-notes.${exportFormat}`, exportState.data.notesText),
                  }, h(StudioIcon, { name: 'download', size: 12 }), t('exportDownloadNotes')),
                ),
              )
            : h('p', { className: 'novel-muted', style: { margin: 0 } }, t('exportEmptyPreview')),
        )),
      )
    }

    // ─── Root Workbench Component (0.6.0 Studio Shell + 7 Deep Modules) ───

    function Workbench(props) {
      const t = props?.t || ((k) => zh[k] || k)
      const sessionId = props?.sessionId || undefined
      const isZh = t('navHome') === zh.navHome

      // Deterministic useState slots (0..33)
      const [view, setView] = useState('home')
      const [books, setBooks] = useState([])
      const [focusedBookId, setFocusedBookId] = useState(null)
      const [bookId, setBookId] = useState('')
      const [bookData, setBookData] = useState(null)
      const [activeChapterId, setActiveChapterId] = useState('')
      const [chapterDraft, setChapterDraft] = useState(null)
      const [saveStatus, setSaveStatus] = useState('saved')
      const [conflict, setConflict] = useState(null)
      const [chapterHistory, setChapterHistory] = useState({ open: false, loading: false, rolling: false, revisions: [] })
      const [recordHistory, setRecordHistory] = useState({ open: false, loading: false, rolling: false, record: null, revisions: [] })
      const [memoryMd, setMemoryMd] = useState('')
      const [memoryStatus, setMemoryStatus] = useState('saved')
      const [beatsBoard, setBeatsBoard] = useState(null)
      const [searchState, setSearchState] = useState({ loading: false, results: null })
      const [reviewState, setReviewState] = useState({ loading: false, chapterId: '', data: null })
      const [exportState, setExportState] = useState({ loading: false, data: null })
      const [toast, setToast] = useState(null)
      const [busy, setBusy] = useState(false)
      const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
      const [drawerOpen, setDrawerOpen] = useState(false)
      const [creatingBook, setCreatingBook] = useState(false)
      const [createForm, setCreateForm] = useState({ title: '', genre: isZh ? '玄幻' : 'Fantasy', summary: '', focus: true })
      const [chapterFilter, setChapterFilter] = useState('')
      const [bookIdCopied, setBookIdCopied] = useState(false)
      const [localStorageErr, setLocalStorageErr] = useState(false)
      const [staleLocalDraft, setStaleLocalDraft] = useState(null)
      const [chapterTexts, setChapterTexts] = useState({})
      const [characterGraph, setCharacterGraph] = useState(null)
      const [foreshadowBoard, setForeshadowBoard] = useState(null)
      const [timelineBoard, setTimelineBoard] = useState(null)
      const [contextPack, setContextPack] = useState({ open: false, loading: false, task: '', data: null, copied: false, copyFallback: false })
      const [viewFocus, setViewFocus] = useState(null)
      const [createTrigger, setCreateTrigger] = useState(0)
      // Appended Workbench slots (34..38): Drafts, Impact Preview, Memory History, Type Plugins, Library Backups
      const [draftsState, setDraftsState] = useState({ list: [], loading: false, compareResult: null })
      const [impactState, setImpactState] = useState({ open: false, loading: false, kind: '', targetId: '', label: '', preview: null })
      const [memoryHistory, setMemoryHistory] = useState({ open: false, loading: false, rolling: false, revisions: [] })
      const [typePlugins, setTypePlugins] = useState([])
      const [backupsState, setBackupsState] = useState({ list: [], loading: false })

      // Refs for sequence-guarded polling & debounced auto-save
      const seqRef = useRef(0)
      const focusTokenRef = useRef(0)
      const busyRef = useRef(false)
      const dirtyRef = useRef(false)
      const bookIdRef = useRef('')
      const chapterDraftRef = useRef(null)
      const memoryMdRef = useRef('')
      const memoryDirtyRef = useRef(false)
      const saveTimerRef = useRef(null)
      const memTimerRef = useRef(null)

      bookIdRef.current = bookId
      chapterDraftRef.current = chapterDraft
      memoryMdRef.current = memoryMd

      function showToast(text, kind = 'info') {
        setToast({ text, kind })
      }

      async function loadChapterTextForQuote(targetChapterId) {
        const targetBookId = bookIdRef.current
        if (!targetBookId || !targetChapterId) return
        if (chapterDraftRef.current?.id === targetChapterId && typeof chapterDraftRef.current.text === 'string') {
          setChapterTexts(prev => ({ ...prev, [targetChapterId]: chapterDraftRef.current.text }))
          return
        }
        const res = await apiCall('chapter.get', { bookId: targetBookId, chapterId: targetChapterId }, sessionId)
        if (res.ok && bookIdRef.current === targetBookId && res.data?.chapter) {
          setChapterTexts(prev => ({ ...prev, [targetChapterId]: res.data.chapter.text || '' }))
        }
      }

      async function loadChapter(targetBookId, targetChapterId, { preserveDirty = false } = {}) {
        if (!targetBookId || !targetChapterId) {
          ++seqRef.current
          setChapterDraft(null)
          setStaleLocalDraft(null)
          dirtyRef.current = false
          return
        }
        const reqSeq = ++seqRef.current
        const res = await apiCall('chapter.get', { bookId: targetBookId, chapterId: targetChapterId }, sessionId)
        if (reqSeq !== seqRef.current || bookIdRef.current !== targetBookId) return
        if (!res.ok) {
          showToast(res.message || t('errNetwork'), 'error')
          return
        }
        const ch = res.data?.chapter
        if (!ch) return
        setChapterTexts(prev => ({ ...prev, [ch.id]: ch.text || '' }))
        if (chapterDraftRef.current && chapterDraftRef.current.id !== ch.id) dirtyRef.current = false
        if (preserveDirty && dirtyRef.current && chapterDraftRef.current?.id === ch.id) {
          setConflict({ remote: ch })
          setSaveStatus('conflict')
          return
        }
        if (preserveDirty && dirtyRef.current && chapterDraftRef.current?.id === ch.id) return
        const cached = readLocalDraft(targetBookId, ch.id)
        if (cached.ok && cached.value && cached.value.text !== ch.text) {
          if (cached.value.baseRevision === ch.revision) {
            setChapterDraft({ ...ch, ...cached.value, revision: ch.revision, locked: ch.locked })
            setStaleLocalDraft(null)
            dirtyRef.current = true
            setSaveStatus('unsaved')
          } else {
            setChapterDraft(ch)
            setStaleLocalDraft(cached.value)
            dirtyRef.current = false
            setSaveStatus('saved')
            setConflict(null)
          }
        } else {
          setChapterDraft(ch)
          setStaleLocalDraft(null)
          dirtyRef.current = false
          setSaveStatus('saved')
          setConflict(null)
          clearLocalDraft(targetBookId, ch.id)
        }
      }

      async function loadCharacterGraph(targetBookId) {
        if (!targetBookId) return
        const res = await apiCall('character.graph', { bookId: targetBookId }, sessionId)
        if (res.ok && bookIdRef.current === targetBookId) setCharacterGraph(res.data)
      }

      async function loadForeshadowBoard(targetBookId) {
        if (!targetBookId) return
        const res = await apiCall('foreshadow.board', { bookId: targetBookId }, sessionId)
        if (res.ok && bookIdRef.current === targetBookId) setForeshadowBoard(res.data)
      }

      async function loadTimelineBoard(targetBookId) {
        if (!targetBookId) return
        const res = await apiCall('timeline.board', { bookId: targetBookId }, sessionId)
        if (res.ok && bookIdRef.current === targetBookId) setTimelineBoard(res.data)
      }

      async function loadBeats(targetBookId) {
        if (!targetBookId) return
        const res = await apiCall('beats.board', { bookId: targetBookId }, sessionId)
        if (res.ok && bookIdRef.current === targetBookId) setBeatsBoard(res.data)
      }

      async function loadDrafts(targetBookId) {
        const bId = targetBookId || bookIdRef.current
        if (!bId) return
        setDraftsState(prev => ({ ...prev, loading: true }))
        const res = await apiCall('draft.list', { bookId: bId }, sessionId)
        if (res.ok && bookIdRef.current === bId) {
          setDraftsState(prev => ({ ...prev, loading: false, list: res.data?.drafts || [] }))
        } else {
          setDraftsState(prev => ({ ...prev, loading: false }))
        }
      }

      async function loadTypePlugins() {
        const res = await apiCall('typePlugin.list', {}, sessionId)
        if (res.ok) setTypePlugins(res.data?.plugins || [])
      }

      async function loadBackups() {
        setBackupsState(prev => ({ ...prev, loading: true }))
        const res = await apiCall('backup.list', {}, sessionId)
        if (res.ok) setBackupsState({ list: res.data?.backups || [], loading: false })
        else setBackupsState(prev => ({ ...prev, loading: false }))
      }

      async function refreshViewBoards(targetBookId, activeView) {
        if (!targetBookId) return
        if (activeView === 'characters') await loadCharacterGraph(targetBookId)
        else if (activeView === 'plot') await Promise.all([loadForeshadowBoard(targetBookId), loadBeats(targetBookId)])
        else if (activeView === 'timeline') await loadTimelineBoard(targetBookId)
        else if (activeView === 'world') await loadTypePlugins()
        else if (activeView === 'chapters' || activeView === 'review') await loadDrafts(targetBookId)
      }

      async function loadWorkbench(targetBookId, { silent = false, autoOpen = false } = {}) {
        const reqSeq = ++seqRef.current
        if (!silent) setBusy(true)
        busyRef.current = true
        try {
          const res = await apiCall('workbench.view', { ...(targetBookId ? { bookId: targetBookId } : {}), ...(sessionId ? { sessionId } : {}) }, sessionId)
          if (reqSeq !== seqRef.current) return
          if (!res.ok) {
            if (!silent) showToast(res.message || t('errNetwork'), 'error')
            return
          }
          const data = res.data || {}
          setBooks(Array.isArray(data.books) ? data.books : [])
          setFocusedBookId(data.focusedBookId || null)

          const resolvedBook = data.book || null
          const resolvedId = resolvedBook?.meta?.id || targetBookId || ''
          if (targetBookId && resolvedId && targetBookId !== resolvedId) return

          if (resolvedBook) {
            const prevBookId = bookIdRef.current
            setBookId(resolvedId)
            bookIdRef.current = resolvedId
            setBookData(resolvedBook)
            if (!memoryDirtyRef.current || prevBookId !== resolvedId) {
              setMemoryMd(resolvedBook.memoryMd || '')
              memoryDirtyRef.current = false
              setMemoryStatus('saved')
            }
            if (autoOpen) setView('chapters')

            const chList = resolvedBook.chapters || []
            const curDraft = chapterDraftRef.current
            const stillExists = curDraft && prevBookId === resolvedId && chList.find(c => c.id === curDraft.id)
            if (stillExists) {
              if (stillExists.revision !== undefined && curDraft.revision !== undefined && stillExists.revision !== curDraft.revision) {
                await loadChapter(resolvedId, curDraft.id, { preserveDirty: dirtyRef.current })
              } else if (!dirtyRef.current && (stillExists.volume !== curDraft.volume || stillExists.order !== curDraft.order)) {
                const synced = { ...curDraft, volume: stillExists.volume, order: stillExists.order }
                chapterDraftRef.current = synced
                setChapterDraft(synced)
              }
            } else if (chList.length > 0 && (prevBookId !== resolvedId || !curDraft)) {
              setActiveChapterId(chList[0].id)
              await loadChapter(resolvedId, chList[0].id)
            } else if (!chList.length) {
              setActiveChapterId('')
              setChapterDraft(null)
              dirtyRef.current = false
            }
          } else if (!targetBookId) {
            setBookData(null)
          }
        } finally {
          busyRef.current = false
          if (!silent) setBusy(false)
        }
      }

      // Initial mount
      useEffect(() => {
        loadWorkbench('', { silent: false, autoOpen: true })
        return () => {
          if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
          if (memTimerRef.current) clearTimeout(memTimerRef.current)
        }
      }, [])

      // 5s background sync poll (paused when hidden or busy, sequence-guarded)
      useEffect(() => {
        if (typeof setInterval === 'undefined') return undefined
        const timer = setInterval(() => {
          if (typeof document !== 'undefined' && document.hidden) return
          if (busyRef.current) return
          loadWorkbench(bookIdRef.current || '', { silent: true })
        }, 5000)
        return () => clearInterval(timer)
      }, [sessionId])

      useEffect(() => {
        if (bookId && ['characters', 'plot', 'timeline', 'world', 'chapters', 'review'].includes(view)) {
          refreshViewBoards(bookId, view)
        }
      }, [view, bookId])

      // AI Context Pack (with optional budget/version, F09)
      async function handleBuildContextPack({ chapterId, task = 'continue', selection, budget, version } = {}) {
        if (!bookId) return
        setContextPack({ open: true, loading: true, task, data: null, copied: false, copyFallback: false })
        const res = await apiCall('context.pack', {
          bookId,
          ...(chapterId ? { chapterId } : {}),
          task,
          ...(selection ? { selection } : {}),
          ...(budget ? { budget } : {}),
          ...(version ? { version } : {}),
        }, sessionId)
        if (!res.ok) {
          setContextPack({ open: false, loading: false, task: '', data: null, copied: false, copyFallback: false })
          showToast(res.message || t('errNetwork'), 'error')
          return
        }
        setContextPack({ open: true, loading: false, task, data: res.data, copied: false, copyFallback: false })
      }

      async function handleCopyContextPack(promptText) {
        if (!promptText) return
        try {
          if (!globalThis.navigator?.clipboard?.writeText) throw new Error('no clipboard')
          await globalThis.navigator.clipboard.writeText(promptText)
          setContextPack(prev => ({ ...prev, copied: true, copyFallback: false }))
          showToast(t('aiPackCopied'), 'ok')
        } catch {
          setContextPack(prev => ({ ...prev, copied: false, copyFallback: true }))
          showToast(t('copyFailed'), 'error')
        }
      }

      async function saveChapter(draftToSave, { force = false } = {}) {
        const targetBookId = bookIdRef.current
        if (!targetBookId || !draftToSave?.id) return false
        if (saveTimerRef.current) { clearTimeout(saveTimerRef.current); saveTimerRef.current = null }
        setSaveStatus('saving')
        busyRef.current = true
        const currentAtStart = chapterDraftRef.current
        const targetChapterId = draftToSave.id
        const editedWhileSaving = currentAtStart?.id === targetChapterId && (
          currentAtStart.text !== draftToSave.text
          || currentAtStart.title !== draftToSave.title
          || currentAtStart.summary !== draftToSave.summary
          || currentAtStart.notes !== draftToSave.notes
          || Number(currentAtStart.volume) !== Number(draftToSave.volume)
          || Number(currentAtStart.order) !== Number(draftToSave.order)
        )
        try {
          const res = await apiCall('chapter.save', {
            bookId: targetBookId,
            chapterId: draftToSave.id,
            title: draftToSave.title,
            volume: Number(draftToSave.volume) || 1,
            order: Number(draftToSave.order) || 1,
            text: draftToSave.text ?? '',
            mode: 'replace',
            summary: draftToSave.summary ?? '',
            notes: draftToSave.notes ?? '',
            expectedRevision: draftToSave.revision,
            ...(force ? { force: true } : {}),
          }, sessionId)
          if (bookIdRef.current !== targetBookId || chapterDraftRef.current?.id !== targetChapterId) {
            if (dirtyRef.current && chapterDraftRef.current?.id === targetChapterId) setSaveStatus('unsaved')
            return false
          }
          if (res.ok) {
            const saved = res.data?.chapter
            if (saved) {
              const newest = chapterDraftRef.current
              const changedAfterSave = editedWhileSaving && newest?.id === targetChapterId
              if (!changedAfterSave) setChapterDraft(saved)
              else if (newest) {
                // Preserve newer local edits, but advance the base revision so they are not
                // rejected by the just-completed save.
                const merged = { ...newest, revision: saved.revision }
                chapterDraftRef.current = merged
                setChapterDraft(merged)
                writeLocalDraft(targetBookId, merged.id, {
                  title: merged.title, volume: merged.volume, order: merged.order,
                  text: merged.text, summary: merged.summary, notes: merged.notes,
                  baseRevision: saved.revision,
                })
              }
              setChapterTexts(prev => ({ ...prev, [saved.id]: saved.text || '' }))
              if (!changedAfterSave) {
                dirtyRef.current = false
                setSaveStatus('saved')
                setConflict(null)
                setStaleLocalDraft(null)
                clearLocalDraft(targetBookId, saved.id)
              } else {
                setSaveStatus('unsaved')
              }
              setBookData((prev) => {
                if (!prev) return prev
                const nonWsWords = Array.from(String(saved.text || '').replace(/\s+/g, '')).length
                const nextChapters = (prev.chapters || []).map(c => c.id === saved.id ? { ...c, title: saved.title, volume: saved.volume, order: saved.order, revision: saved.revision, locked: saved.locked, words: nonWsWords } : c)
                const totalWords = nextChapters.reduce((sum, c) => sum + (c.words ?? 0), 0)
                return { ...prev, chapters: nextChapters, stats: { ...(prev.stats || {}), chapters: nextChapters.length, words: totalWords } }
              })
            }
            if (changedAfterSave) {
              setTimeout(() => {
                if (dirtyRef.current && chapterDraftRef.current?.id === targetChapterId) saveChapter(chapterDraftRef.current)
              }, 0)
            }
            return !changedAfterSave
          } else if (res.code === 'CONFLICT') {
            let remote = res.details?.current || null
            if (!remote) {
              const latest = await apiCall('chapter.get', { bookId: targetBookId, chapterId: draftToSave.id }, sessionId)
              if (latest.ok) remote = latest.data?.chapter || null
            }
            setConflict({ remote })
            setSaveStatus('conflict')
            return false
          } else {
            setSaveStatus('unsaved')
            showToast(res.message || t('errNetwork'), 'error')
            return false
          }
        } finally {
          busyRef.current = false
        }
      }

      function handleUpdateDraft(patch) {
        setChapterDraft((prev) => {
          if (!prev) return prev
          const next = { ...prev, ...patch }
          chapterDraftRef.current = next
          dirtyRef.current = true
          setSaveStatus('unsaved')
          const savedLocal = writeLocalDraft(bookIdRef.current, next.id, {
            title: next.title,
            volume: next.volume,
            order: next.order,
            text: next.text,
            summary: next.summary,
            notes: next.notes,
            baseRevision: next.revision,
          })
          setLocalStorageErr(!savedLocal.ok)
          if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
          saveTimerRef.current = setTimeout(() => {
            if (chapterDraftRef.current?.id === next.id && dirtyRef.current && !conflict) {
              saveChapter(chapterDraftRef.current)
            }
          }, 1200)
          return next
        })
      }

      async function handleResolveConflict(choice) {
        if (!chapterDraft) return
        if (choice === 'keep') {
          await saveChapter(chapterDraft, { force: true })
        } else if (choice === 'reload') {
          const remote = conflict?.remote
          setConflict(null)
          dirtyRef.current = false
          clearLocalDraft(bookId, chapterDraft.id)
          if (remote) {
            setChapterDraft(remote)
            setSaveStatus('saved')
          } else {
            await loadChapter(bookId, chapterDraft.id)
          }
        }
      }

      async function handleSelectChapter(id) {
        if (dirtyRef.current && chapterDraftRef.current && !conflict) {
          const saved = await saveChapter(chapterDraftRef.current)
          if (saved === false) return
        }
        setDrawerOpen(false)
        setView('chapters')
        setActiveChapterId(id)
        setChapterHistory({ open: false, loading: false, rolling: false, revisions: [] })
        await loadChapter(bookId, id)
      }

      async function handleCreateChapter() {
        if (!bookId) return
        const existing = bookData?.chapters || []
        const maxVol = existing.reduce((m, c) => Math.max(m, Number(c.volume) || 1), 1)
        const inVol = existing.filter(c => (Number(c.volume) || 1) === maxVol)
        const nextOrder = inVol.reduce((m, c) => Math.max(m, Number(c.order) || 0), 0) + 1
        const defaultTitle = isZh ? `第${nextOrder}章` : `Chapter ${nextOrder}`
        const res = await apiCall('chapter.save', { bookId, title: defaultTitle, volume: maxVol, order: nextOrder, text: '' }, sessionId)
        if (!res.ok) { showToast(res.message || t('errNetwork'), 'error'); return }
        const ch = res.data?.chapter
        setDrawerOpen(false)
        setView('chapters')
        await loadWorkbench(bookId, { silent: true })
        if (ch?.id) {
          setActiveChapterId(ch.id)
          setChapterDraft(ch)
          setChapterTexts(prev => ({ ...prev, [ch.id]: ch.text || '' }))
          dirtyRef.current = false
          setSaveStatus('saved')
        }
      }

      async function handleReorder(order) {
        if (!bookId) return
        const res = await apiCall('chapter.reorder', { bookId, order }, sessionId)
        if (!res.ok) { showToast(res.message || t('errNetwork'), 'error'); return }
        const updatedList = Array.isArray(res.data?.chapters) ? res.data.chapters : order
        const activeId = chapterDraftRef.current?.id
        const matched = activeId && Array.isArray(updatedList) ? updatedList.find(c => c.id === activeId) : null
        if (matched) {
          setChapterDraft(prev => {
            if (!prev || prev.id !== activeId) return prev
            const next = { ...prev, volume: matched.volume ?? prev.volume, order: matched.order ?? prev.order }
            chapterDraftRef.current = next
            return next
          })
        }
        await loadWorkbench(bookId, { silent: true })
      }

      async function handleToggleLock(chapterId, locked) {
        if (!bookId) return
        const res = await apiCall('chapter.lock', { bookId, chapterId, locked }, sessionId)
        if (!res.ok) { showToast(res.message || t('errNetwork'), 'error'); return }
        const updated = res.data?.chapter
        if (updated && chapterDraftRef.current?.id === chapterId) {
          setChapterDraft(prev => prev ? { ...prev, locked: updated.locked, revision: updated.revision } : prev)
        }
        await loadWorkbench(bookId, { silent: true })
      }

      async function handleDeleteChapter(chapterId) {
        if (!bookId) return
        const chObj = (bookData?.chapters || []).find(c => c.id === chapterId)
        setImpactState({ open: true, loading: true, kind: 'chapter', targetId: chapterId, label: chObj?.title || chapterId, preview: null })
        const pRes = await apiCall('impact.preview', { bookId, ids: [chapterId] }, sessionId)
        if (!pRes.ok) {
          setImpactState({ open: false, loading: false, kind: '', targetId: '', label: '', preview: null })
          showToast(pRes.message || t('errNetwork'), 'error')
          return
        }
        setImpactState({ open: true, loading: false, kind: 'chapter', targetId: chapterId, label: chObj?.title || chapterId, preview: pRes.data })
      }

      async function handleProtectChapter(chapterId, spans) {
        if (!bookId || !chapterId) return
        const res = await apiCall('chapter.protect', { bookId, chapterId, spans }, sessionId)
        if (!res.ok) { showToast(res.message || t('errNetwork'), 'error'); return }
        const updated = res.data?.chapter
        if (updated && chapterDraftRef.current?.id === chapterId) {
          setChapterDraft(prev => prev ? { ...prev, protectedSpans: updated.protectedSpans || [], revision: updated.revision } : prev)
        }
        showToast(t('protectSaved'), 'ok')
        await loadWorkbench(bookId, { silent: true })
      }

      // Candidate Drafts & Multi-Branch Actions (F05/F07/F08/F15)
      async function handleProposeDraft(args) {
        if (!bookId) return false
        const res = await apiCall('draft.propose', { bookId, ...args }, sessionId)
        if (!res.ok) { showToast(res.message || t('errNetwork'), 'error'); return false }
        showToast(t('draftProposedOk'), 'ok')
        await loadDrafts(bookId)
        return true
      }

      async function handleCompareDrafts(draftIds) {
        if (!bookId || !Array.isArray(draftIds) || draftIds.length < 2) return
        const res = await apiCall('draft.compare', { bookId, draftIds }, sessionId)
        if (!res.ok) { showToast(res.message || t('errNetwork'), 'error'); return }
        setDraftsState(prev => ({ ...prev, compareResult: res.data }))
      }

      async function handleApproveDraft(draftId, selectedIds) {
        if (!bookId || !draftId) return
        const res = await apiCall('draft.approve', {
          bookId,
          draftId,
          ...(Array.isArray(selectedIds) && selectedIds.length > 0 ? { selectedIds } : {}),
        }, sessionId)
        if (!res.ok) { showToast(res.message || t('errNetwork'), 'error'); return }
        showToast(t('draftApprovedOk'), 'ok')
        await Promise.all([loadWorkbench(bookId, { silent: true }), loadDrafts(bookId)])
        if (activeChapterId) await loadChapter(bookId, activeChapterId)
      }

      async function handleRejectDraft(draftId, reason) {
        if (!bookId || !draftId) return
        const res = await apiCall('draft.reject', { bookId, draftId, ...(reason ? { reason } : {}) }, sessionId)
        if (!res.ok) { showToast(res.message || t('errNetwork'), 'error'); return }
        showToast(t('draftRejectedOk'), 'ok')
        await loadDrafts(bookId)
      }

      async function handleRewriteDraft(draftId, changes, reason, branchLabel) {
        if (!bookId || !draftId) return false
        const res = await apiCall('draft.rewrite', {
          bookId,
          draftId,
          changes,
          ...(reason ? { reason } : {}),
          ...(branchLabel ? { branchLabel } : {}),
        }, sessionId)
        if (!res.ok) { showToast(res.message || t('errNetwork'), 'error'); return false }
        showToast(t('draftRewrittenOk'), 'ok')
        await loadDrafts(bookId)
        return true
      }

      async function handleRebaseDraft(draftId, dropDependencies) {
        if (!bookId || !draftId) return
        const res = await apiCall('draft.rebase', { bookId, draftId, ...(dropDependencies ? { dropDependencies: true } : {}) }, sessionId)
        if (!res.ok) { showToast(res.message || t('errNetwork'), 'error'); return }
        showToast(t('draftRebasedOk'), 'ok')
        await loadDrafts(bookId)
      }

      // Library Backups (F11)
      async function handleCreateBackup(label) {
        setBackupsState(prev => ({ ...prev, loading: true }))
        const res = await apiCall('backup.create', { ...(label ? { label } : {}) }, sessionId)
        if (!res.ok) {
          setBackupsState(prev => ({ ...prev, loading: false }))
          showToast(res.message || t('errNetwork'), 'error')
          return
        }
        await loadBackups()
      }

      async function handleRestoreBackup(backupId, targetDir) {
        setBackupsState(prev => ({ ...prev, loading: true }))
        const res = await apiCall('backup.restore', { backupId, ...(targetDir ? { targetDir } : {}) }, sessionId)
        setBackupsState(prev => ({ ...prev, loading: false }))
        if (!res.ok) { showToast(res.message || t('errNetwork'), 'error'); return }
        showToast(t('backupRestoredOk').replace('{n}', String(res.data?.bookCount ?? 0)), 'ok')
        await loadWorkbench(bookIdRef.current || '', { silent: true })
      }

      async function handleRestoreChapter(chapterId) {
        if (!bookId) return
        const res = await apiCall('chapter.restore', { bookId, chapterId }, sessionId)
        if (!res.ok) { showToast(res.message || t('errNetwork'), 'error'); return }
        await loadWorkbench(bookId, { silent: true })
        setView('chapters')
        setActiveChapterId(chapterId)
        await loadChapter(bookId, chapterId)
      }

      async function handleOpenChapterHistory(chapterId) {
        if (!bookId || !chapterId) return
        setChapterHistory({ open: true, loading: true, rolling: false, revisions: [] })
        const res = await apiCall('chapter.history', { bookId, chapterId }, sessionId)
        if (!res.ok) {
          setChapterHistory({ open: true, loading: false, rolling: false, revisions: [] })
          showToast(res.message || t('errNetwork'), 'error')
          return
        }
        setChapterHistory({ open: true, loading: false, rolling: false, revisions: res.data?.revisions || [] })
      }

      async function handleRollbackChapter(chapterId, revId) {
        if (!bookId || !chapterId || !revId) return
        setChapterHistory(prev => ({ ...prev, rolling: true }))
        const res = await apiCall('chapter.rollback', { bookId, chapterId, revId }, sessionId)
        if (!res.ok) {
          setChapterHistory(prev => ({ ...prev, rolling: false }))
          showToast(res.message || t('errNetwork'), 'error')
          return
        }
        const restored = res.data?.chapter
        if (restored) {
          setChapterDraft(restored)
          setChapterTexts(prev => ({ ...prev, [restored.id]: restored.text || '' }))
          dirtyRef.current = false
          setSaveStatus('saved')
          setConflict(null)
          clearLocalDraft(bookId, chapterId)
        }
        showToast(t('historyRestored'), 'ok')
        await handleOpenChapterHistory(chapterId)
        await loadWorkbench(bookId, { silent: true })
      }

      // Book Actions
      async function handleOpenBook(id, targetView = 'chapters') {
        if (!id || bookIdRef.current === id) return
        const current = chapterDraftRef.current
        if (dirtyRef.current && current && !conflict) {
          const saved = await saveChapter(current)
          if (saved === false) return
        }
        if (conflict) { showToast(t('errResolveConflictFirst'), 'error'); return }
        setBookId(id)
        bookIdRef.current = id
        setActiveChapterId('')
        setChapterDraft(null)
        setStaleLocalDraft(null)
        setChapterTexts({})
        setBookIdCopied(false)
        setDrawerOpen(false)
        dirtyRef.current = false
        setConflict(null)
        setBeatsBoard(null)
        setCharacterGraph(null)
        setForeshadowBoard(null)
        setTimelineBoard(null)
        setContextPack({ open: false, loading: false, task: '', data: null, copied: false, copyFallback: false })
        setSearchState({ loading: false, results: null })
        setReviewState({ loading: false, chapterId: '', data: null })
        setExportState({ loading: false, data: null })
        setChapterHistory({ open: false, loading: false, rolling: false, revisions: [] })
        setRecordHistory({ open: false, loading: false, rolling: false, record: null, revisions: [] })
        setDraftsState({ list: [], loading: false, compareResult: null })
        setMemoryHistory({ open: false, loading: false, rolling: false, revisions: [] })
        setImpactState({ open: false, loading: false, kind: '', targetId: '', label: '', preview: null })
        setView(targetView || 'chapters')
        await loadWorkbench(id, { silent: false, autoOpen: false })
      }

      async function handleCreateBook(args) {
        const res = await apiCall('book.create', { ...args, ...(sessionId ? { sessionId } : {}) }, sessionId)
        if (!res.ok) { showToast(res.message || t('errNetwork'), 'error'); return false }
        setCreatingBook(false)
        setCreateForm({ title: '', genre: isZh ? '玄幻' : 'Fantasy', summary: '', focus: true })
        const createdId = res.data?.book?.meta?.id || res.data?.book?.id
        if (createdId) await handleOpenBook(createdId)
        else await loadWorkbench('', { silent: false })
        return true
      }

      async function handleUpdateBook(args) {
        const res = await apiCall('book.update', args, sessionId)
        if (!res.ok) { showToast(res.message || t('errNetwork'), 'error'); return false }
        await loadWorkbench(bookIdRef.current || '', { silent: false })
        return true
      }

      async function handleFocusBook(id) {
        if (!id) return
        const res = await apiCall('book.focus', { bookId: id, ...(sessionId ? { sessionId } : {}) }, sessionId)
        if (!res.ok) { showToast(res.message || t('errNetwork'), 'error'); return }
        setFocusedBookId(res.data?.focusedBookId || id)
        showToast(t('focusSuccess'), 'ok')
      }

      async function handleExportBookJson(id) {
        if (!id) return
        const res = await apiCall('book.export', { bookId: id }, sessionId)
        if (!res.ok) { showToast(res.message || t('errNetwork'), 'error'); return }
        downloadTextFile(`${id}.novel.json`, JSON.stringify(res.data, null, 2), 'application/json;charset=utf-8')
      }

      async function handleImportBook(rawJson) {
        let parsed
        try {
          parsed = JSON.parse(rawJson)
        } catch {
          showToast(t('errBadJson'), 'error')
          return false
        }
        const args = parsed && typeof parsed === 'object' && 'package' in parsed
          ? { package: parsed.package, ...(parsed.checksum ? { checksum: parsed.checksum } : {}) }
          : { package: parsed }
        const res = await apiCall('book.import', args, sessionId)
        if (!res.ok) { showToast(res.message || t('errNetwork'), 'error'); return false }
        showToast(t('importSuccess'), 'ok')
        const importedId = res.data?.book?.meta?.id || res.data?.book?.id
        if (importedId) await handleOpenBook(importedId)
        else await loadWorkbench('', { silent: false })
        return true
      }

      async function handleDeleteBook(id) {
        const res = await apiCall('book.delete', { bookId: id }, sessionId)
        if (!res.ok) { showToast(res.message || t('errNetwork'), 'error'); return }
        if (bookId === id) {
          setBookId('')
          bookIdRef.current = ''
          setBookData(null)
          setChapterDraft(null)
          setView('home')
        }
        await loadWorkbench('', { silent: false })
      }

      async function copyCurrentBookId() {
        if (!bookId) return
        try {
          await globalThis.navigator?.clipboard?.writeText(bookId)
          setBookIdCopied(true)
          showToast(`${t('bookIdCopied')}: ${bookId}`, 'ok')
        } catch {
          showToast(t('copyFailed'), 'error')
        }
      }

      // Record Actions
      async function handleSaveRecord(payload) {
        if (!bookId) return false
        setBusy(true)
        try {
          const res = await apiCall('record.save', { bookId, ...payload }, sessionId)
          if (!res.ok) { showToast(res.message || t('errNetwork'), 'error'); return false }
          await loadWorkbench(bookId, { silent: true })
          await refreshViewBoards(bookId, view)
          return true
        } finally {
          setBusy(false)
        }
      }

      async function handleDeleteRecord(id) {
        if (!bookId || !id) return
        const recObj = (bookData?.records || []).find(r => r.id === id)
        setImpactState({ open: true, loading: true, kind: 'record', targetId: id, label: recObj?.title || id, preview: null })
        const pRes = await apiCall('impact.preview', { bookId, ids: [id] }, sessionId)
        if (!pRes.ok) {
          setImpactState({ open: false, loading: false, kind: '', targetId: '', label: '', preview: null })
          showToast(pRes.message || t('errNetwork'), 'error')
          return
        }
        setImpactState({ open: true, loading: false, kind: 'record', targetId: id, label: recObj?.title || id, preview: pRes.data })
      }

      async function handleConfirmImpactDelete(state) {
        if (!bookId || !state?.targetId || !state?.preview?.previewDigest) return
        const digest = state.preview.previewDigest
        if (state.kind === 'chapter') {
          const res = await apiCall('chapter.delete', { bookId, chapterId: state.targetId, previewDigest: digest }, sessionId)
          if (!res.ok) { showToast(res.message || t('errNetwork'), 'error'); return }
          if (activeChapterId === state.targetId) {
            setActiveChapterId('')
            setChapterDraft(null)
            dirtyRef.current = false
          }
        } else {
          const res = await apiCall('record.delete', { bookId, id: state.targetId, previewDigest: digest }, sessionId)
          if (!res.ok) { showToast(res.message || t('errNetwork'), 'error'); return }
        }
        setImpactState({ open: false, loading: false, kind: '', targetId: '', label: '', preview: null })
        await loadWorkbench(bookId, { silent: true })
        await refreshViewBoards(bookId, view)
      }

      async function handleConfirmRecord(id) {
        if (!bookId || !id) return
        const res = await apiCall('record.confirm', { bookId, id }, sessionId)
        if (!res.ok) { showToast(res.message || t('errNetwork'), 'error'); return }
        showToast(t('confirmSuggestionOk'), 'ok')
        await loadWorkbench(bookId, { silent: true })
      }

      async function handleOpenMemoryHistory() {
        if (!bookId) return
        setMemoryHistory({ open: true, loading: true, rolling: false, revisions: [] })
        const res = await apiCall('memory.history', { bookId }, sessionId)
        if (!res.ok) {
          setMemoryHistory({ open: true, loading: false, rolling: false, revisions: [] })
          showToast(res.message || t('errNetwork'), 'error')
          return
        }
        setMemoryHistory({ open: true, loading: false, rolling: false, revisions: res.data?.revisions || [] })
      }

      async function handleRollbackMemory(revId) {
        if (!bookId || !revId) return
        setMemoryHistory(prev => ({ ...prev, rolling: true }))
        const res = await apiCall('memory.rollback', { bookId, revId }, sessionId)
        if (!res.ok) {
          setMemoryHistory(prev => ({ ...prev, rolling: false }))
          showToast(res.message || t('errNetwork'), 'error')
          return
        }
        setMemoryMd(res.data?.memoryMd ?? '')
        memoryMdRef.current = res.data?.memoryMd ?? ''
        memoryDirtyRef.current = false
        setMemoryStatus('saved')
        showToast(t('historyRestored'), 'ok')
        await handleOpenMemoryHistory()
      }

      async function handleOpenRecordHistory(record) {
        if (!bookId || !record?.id) return
        setRecordHistory({ open: true, loading: true, rolling: false, record, revisions: [] })
        const res = await apiCall('record.history', { bookId, id: record.id }, sessionId)
        if (!res.ok) {
          setRecordHistory({ open: true, loading: false, rolling: false, record, revisions: [] })
          showToast(res.message || t('errNetwork'), 'error')
          return
        }
        setRecordHistory({ open: true, loading: false, rolling: false, record, revisions: res.data?.revisions || [] })
      }

      async function handleRollbackRecord(id, revId) {
        if (!bookId || !id || !revId) return
        setRecordHistory(prev => ({ ...prev, rolling: true }))
        const res = await apiCall('record.rollback', { bookId, id, revId }, sessionId)
        if (!res.ok) {
          setRecordHistory(prev => ({ ...prev, rolling: false }))
          showToast(res.message || t('errNetwork'), 'error')
          return
        }
        showToast(t('historyRestored'), 'ok')
        await loadWorkbench(bookId, { silent: true })
        await refreshViewBoards(bookId, view)
        await handleOpenRecordHistory(res.data?.record || recordHistory.record)
      }

      // Memory.md Auto-Save
      async function saveMemoryMdNow(textValue) {
        const targetBookId = bookIdRef.current
        if (!targetBookId) return
        if (memTimerRef.current) { clearTimeout(memTimerRef.current); memTimerRef.current = null }
        setMemoryStatus('saving')
        const res = await apiCall('memory.saveMd', { bookId: targetBookId, text: textValue }, sessionId)
        if (bookIdRef.current !== targetBookId) return
        if (!res.ok) {
          setMemoryStatus('unsaved')
          showToast(res.message || t('errNetwork'), 'error')
          return
        }
        memoryDirtyRef.current = false
        setMemoryStatus('saved')
      }

      function handleChangeMemoryMd(val) {
        setMemoryMd(val)
        memoryMdRef.current = val
        memoryDirtyRef.current = true
        setMemoryStatus('unsaved')
        if (memTimerRef.current) clearTimeout(memTimerRef.current)
        memTimerRef.current = setTimeout(() => {
          if (memoryDirtyRef.current) saveMemoryMdNow(memoryMdRef.current)
        }, 1200)
      }

      // Search / Review / AI Findings / Render Export
      async function handleRunSearch(params) {
        if (!bookId) return
        setSearchState({ loading: true, results: [], sources: [], omitted: [], budget: null, version: null })
        const res = await apiCall('search.query', { bookId, ...params }, sessionId)
        if (!res.ok) {
          setSearchState({ loading: false, results: [] })
          showToast(res.message || t('errNetwork'), 'error')
          return
        }
        setSearchState({
          loading: false,
          results: res.data?.results || [],
          sources: res.data?.sources || [],
          omitted: res.data?.omitted || [],
          budget: res.data?.budget ?? null,
          version: res.data?.version ?? null,
        })
      }

      async function handleRunReview(scopeOrOpts) {
        if (!bookId) return
        const isObj = scopeOrOpts && typeof scopeOrOpts === 'object'
        const chapterId = isObj ? (scopeOrOpts.chapterId || '') : (scopeOrOpts || '')
        const draftId = isObj ? (scopeOrOpts.draftId || '') : ''
        setReviewState(prev => ({ loading: true, chapterId, draftId, data: prev.data }))
        const res = await apiCall('review.run', {
          bookId,
          ...(chapterId ? { chapterId } : {}),
          ...(draftId ? { draftId } : {}),
        }, sessionId)
        if (!res.ok) {
          setReviewState({ loading: false, chapterId, draftId, data: null })
          showToast(res.message || t('errNetwork'), 'error')
          return
        }
        setReviewState({ loading: false, chapterId, draftId, data: res.data })
      }

      async function handleResolveFinding(findingId, resolved) {
        if (!bookId || !findingId) return
        const res = await apiCall('review.resolveFinding', { bookId, findingId, resolved }, sessionId)
        if (!res.ok) { showToast(res.message || t('errNetwork'), 'error'); return }
        await handleRunReview(reviewState.chapterId || undefined)
      }

      async function handleRunRenderExport(params) {
        if (!bookId) return
        setExportState({ loading: true, data: null })
        const res = await apiCall('render.export', { bookId, ...params }, sessionId)
        if (!res.ok) {
          setExportState({ loading: false, data: null })
          showToast(res.message || t('errNetwork'), 'error')
          return
        }
        setExportState({ loading: false, data: res.data })
      }

      function switchView(nextView) {
        setDrawerOpen(false)
        setView(nextView)
      }

      function handleJumpRecord(record) {
        if (!record) return
        setDrawerOpen(false)
        const token = ++focusTokenRef.current
        const tp = record.type
        if (tp === 'character' || tp === 'relation') {
          setViewFocus({ token, view: 'characters', recordId: record.id })
          setView('characters')
        } else if (WORLD_TYPES.includes(tp)) {
          setViewFocus({ token, view: 'world', recordId: record.id })
          setView('world')
        } else if (tp === 'thread') {
          setViewFocus({ token, view: 'plot', subTab: 'kanban', recordId: record.id })
          setView('plot')
        } else if (OUTLINE_TYPES.includes(tp)) {
          setViewFocus({ token, view: 'plot', subTab: 'outline', recordId: record.id })
          setView('plot')
        } else if (TIMELINE_TYPES.includes(tp)) {
          setViewFocus({ token, view: 'timeline', recordId: record.id })
          setView('timeline')
        } else {
          setViewFocus({ token, view: 'memory', recordId: record.id })
          setView('memory')
        }
      }

      function handleJumpResult(item) {
        if (!item) return
        if (item.type === 'chapter') {
          handleSelectChapter(item.id)
        } else {
          const resolved = (bookData?.records || []).find(r => r.id === item.id) || item
          handleJumpRecord(resolved)
        }
      }

      function handleReviewCurrentChapter(chapterId) {
        setView('review')
        handleRunReview(chapterId)
      }

      // Derived Studio Metrics
      const chapters = bookData?.chapters || []
      const deletedChapters = bookData?.deletedChapters || []
      const records = bookData?.records || []
      const totalChapters = bookData?.stats?.chapters ?? chapters.length
      const totalWords = bookData?.stats?.words ?? chapters.reduce((s, c) => s + (c.words ?? 0), 0)
      const totalRecords = bookData?.stats?.records ?? records.length
      const unresolvedThreads = bookData?.stats?.unresolvedThreads ?? records.filter(r => r.type === 'thread' && !r.resolved).length
      const characterCount = records.filter(r => r.type === 'character').length
      const worldCount = records.filter(r => WORLD_TYPES.includes(r.type)).length
      const plotCount = records.filter(r => r.type === 'thread' || OUTLINE_TYPES.includes(r.type)).length
      const timelineCount = records.filter(r => TIMELINE_TYPES.includes(r.type)).length
      const memorySectionCount = records.filter(r => ['summary', 'fact', 'state', 'note', 'style', 'brief', 'idea'].includes(r.type)).length
      const reviewWarningsCount = (reviewState.data?.warnings?.length ?? 0) + (reviewState.data?.aiFindings?.filter(f => !f.resolved).length ?? 0)
      const timelineWarnsCount = timelineBoard?.warnings?.length ?? 0
      const overdueForeshadows = foreshadowBoard?.stats?.overdue ?? 0
      const isCurrentFocused = Boolean(bookId && focusedBookId && bookId === focusedBookId)

      const filteredSidebarChapters = chapters.filter((ch) => {
        if (!chapterFilter.trim()) return true
        const q = chapterFilter.trim().toLowerCase()
        return String(ch.title || '').toLowerCase().includes(q) || String(ch.id || '').toLowerCase().includes(q)
      })
      const volumeGroups = groupChaptersByVolume(filteredSidebarChapters)

      const navBadges = bookData ? {
        chapters: totalChapters,
        characters: characterCount,
        world: worldCount,
        plot: plotCount,
        timeline: timelineCount,
        memory: memorySectionCount,
        ...(reviewState.data ? { review: reviewWarningsCount } : {}),
      } : {}

      const navAlerts = bookData ? {
        plot: unresolvedThreads > 0 || overdueForeshadows > 0,
        timeline: timelineWarnsCount > 0,
        review: reviewWarningsCount > 0,
      } : {}

      const activeNav = view === 'home'
        ? ['home', 'bookshelfTitle', 'home']
        : (NAV_ITEMS.find(([id]) => id === view) || NAV_ITEMS[0])

      const panelClass = `novel-panel${sidebarCollapsed ? ' is-sidebar-collapsed' : ''}${drawerOpen ? ' is-drawer-open' : ''}`
      const showWelcome = view === 'home'
      const VIEW_DESC_KEYS = {
        chapters: 'welcomeModChapters',
        plot: 'welcomeModPlot',
        timeline: 'welcomeModTimeline',
        characters: 'welcomeModCharacters',
        world: 'welcomeModWorld',
        memory: 'welcomeModMemory',
        discussion: 'discussionDesc',
        canvas: 'canvasDesc',
        logic: 'logicDesc',
        variables: 'variablesHint',
        agents: 'welcomeModAgents',
        skills: 'welcomeModAgents',
        workshop: 'welcomeModWorkshop',
        review: 'welcomeModReview',
      }
      const showEmptyBookCard = !showWelcome && !bookData && ['canvas', 'illustrations', 'chapters', 'characters', 'logic', 'variables', 'world', 'plot', 'timeline'].includes(view)

      return h('section', { className: panelClass, 'aria-label': t('title'), 'data-testid': 'novel-workbench' },
        h('style', null, WORKBENCH_CSS),

        // ── Left Studio Sidebar (256px <-> 56px Collapsible Rail) ──
        h('aside', { className: 'novel-sidebar', 'aria-label': t('sidebarNavLabel') },
          h('div', { className: 'novel-sidebar-head', 'data-window-drag': 'true' },
            h('button', {
              type: 'button',
              className: 'novel-brand',
              onClick: () => switchView('home'),
              title: t('navHome'),
            },
              h('span', { className: 'novel-brand-mark', 'aria-hidden': true }, h(NovelIcon, { size: 17 })),
              h('strong', { className: 'novel-brand-text' }, t('title')),
            ),
            h('button', {
              type: 'button',
              className: 'novel-sidebar-toggle novel-collapse-btn',
              title: sidebarCollapsed ? t('expandSidebar') : t('collapseSidebar'),
              'aria-label': sidebarCollapsed ? t('expandSidebar') : t('collapseSidebar'),
              'aria-expanded': !sidebarCollapsed,
              onClick: () => setSidebarCollapsed(prev => !prev),
            }, h(StudioIcon, { name: sidebarCollapsed ? 'panelLeftOpen' : 'panelLeftClose', size: 16 })),
            h('button', {
              type: 'button',
              className: 'novel-sidebar-toggle novel-drawer-close',
              title: t('closeDrawer'),
              'aria-label': t('closeDrawer'),
              onClick: () => setDrawerOpen(false),
            }, h(StudioIcon, { name: 'x', size: 16 })),
          ),

          h('div', { className: 'novel-sidebar-book' },
            h('select', {
              value: bookId,
              'aria-label': t('selectBookPlaceholder'),
              onChange: (e) => {
                const nextId = e.target.value
                setDrawerOpen(false)
                if (nextId) handleOpenBook(nextId)
                else setView('home')
              },
            },
              h('option', { value: '' }, t('selectBookPlaceholder')),
              books.map(b => h('option', { key: b.id, value: b.id }, `${b.title || b.id}${b.chapters != null ? ` · ${b.chapters}${t('chaptersStat')}` : ''}`)),
            ),
            h('div', { className: 'novel-sidebar-book-actions' },
              h('button', {
                type: 'button',
                className: `novel-sb-create${creatingBook ? ' novel-btn-accent' : ''}`,
                title: t('newBook'),
                'aria-expanded': creatingBook,
                onClick: () => { setDrawerOpen(false); setCreatingBook(v => !v) },
              }, h(StudioIcon, { name: creatingBook ? 'x' : 'plus', size: 14 }), h('span', { className: 'novel-sb-label' }, t('newBook'))),
              h('button', {
                type: 'button',
                className: `novel-sb-icon-btn${view === 'home' ? ' novel-btn-accent' : ''}`,
                title: t('navHome'),
                'aria-label': t('navHome'),
                onClick: () => switchView('home'),
              }, h(StudioIcon, { name: 'home', size: 14 })),
              h('button', {
                type: 'button',
                className: 'novel-sb-icon-btn',
                title: t('refresh'),
                'aria-label': t('refresh'),
                disabled: busy,
                onClick: () => loadWorkbench(bookId, { silent: false }),
              }, h(StudioIcon, { name: 'refresh', size: 14 })),
            ),
            bookId && h('div', { className: 'novel-sidebar-id-row' },
              h('button', {
                type: 'button',
                className: 'novel-id-chip',
                title: t('copyBookId'),
                onClick: () => copyCurrentBookId(),
              }, h(StudioIcon, { name: bookIdCopied ? 'check' : 'copy', size: 11 }), bookIdCopied ? t('bookIdCopied') : `#${bookId.slice(0, 10)}`),
              isCurrentFocused
                ? h('span', { className: 'novel-focus-chip is-focused', 'data-testid': 'ai-focus-badge' },
                    h('span', { className: 'novel-cap-dot is-ready' }),
                    t('aiFocused'),
                  )
                : h('button', {
                    type: 'button',
                    className: 'novel-focus-chip',
                    'data-testid': 'set-focus-btn',
                    onClick: () => handleFocusBook(bookId),
                  },
                    h('span', { className: 'novel-cap-dot' }),
                    t('setFocus'),
                  ),
            ),
          ),

          h('div', { className: 'novel-sidebar-scroll' },
            h(SidebarNav, {
              active: view,
              onChange: switchView,
              t,
              badges: navBadges,
              alerts: navAlerts,
            }),

            bookData && h('details', { className: 'novel-sidebar-chapters', open: true },
              h('summary', null,
                h('span', { className: 'novel-inline' },
                  h(StudioIcon, { name: 'layers', size: 13 }),
                  h('span', null, t('railChapters')),
                  h('span', { className: 'novel-nav-badge' }, chapters.length),
                ),
                h('button', {
                  type: 'button',
                  className: 'novel-icon-btn',
                  title: t('newChapter'),
                  'aria-label': t('newChapter'),
                  disabled: busy,
                  onClick: (e) => { e.preventDefault(); e.stopPropagation(); handleCreateChapter() },
                }, h(StudioIcon, { name: 'plus', size: 13 })),
              ),
              h('div', { className: 'novel-sidebar-chapters-body' },
                chapters.length > 4 && h('input', {
                  className: 'novel-sidebar-filter',
                  value: chapterFilter,
                  onChange: e => setChapterFilter(e.target.value),
                  placeholder: t('filterChapters'),
                }),
                volumeGroups.length === 0
                  ? h('small', { className: 'novel-muted' }, t('emptyChapters'))
                  : volumeGroups.map(({ volume, chapters: volChapters }) => h('div', { key: volume, className: 'novel-rail-vol' },
                      h('div', { className: 'novel-rail-vol-title' }, t('volumeTitleFmt').replace('{n}', String(volume))),
                      volChapters.map((ch, idx) => h('div', { key: ch.id, className: 'novel-tree-row' },
                        h('button', {
                          type: 'button',
                          className: view === 'chapters' && activeChapterId === ch.id ? 'novel-tree-btn active' : 'novel-tree-btn',
                          onClick: () => handleSelectChapter(ch.id),
                        },
                          h('span', { className: 'novel-tree-label' }, `#${ch.order || idx + 1} ${ch.title || ch.id}`),
                          h('span', { className: 'novel-tree-meta novel-num' },
                            ch.locked && h(StudioIcon, { name: 'lock', size: 11 }),
                            Array.isArray(ch.protectedSpans) && ch.protectedSpans.length > 0 && h(StudioIcon, { name: 'shield', size: 11 }),
                            ch.words ?? 0,
                          ),
                        ),
                        volChapters.length > 1 && h('div', { className: 'novel-tree-order' },
                          h('button', {
                            type: 'button',
                            className: 'novel-icon-btn',
                            title: t('moveUp'),
                            'aria-label': t('moveUp'),
                            disabled: busy || Boolean(chapterFilter.trim()) || idx === 0 || Boolean(ch.locked || volChapters[idx - 1]?.locked),
                            onClick: () => {
                              if (chapterFilter.trim()) return
                              const nextOrder = computeChapterReorder(chapters, volChapters, idx, idx - 1)
                              if (nextOrder) handleReorder(nextOrder)
                            },
                          }, h(StudioIcon, { name: 'chevronUp', size: 12 })),
                          h('button', {
                            type: 'button',
                            className: 'novel-icon-btn',
                            title: t('moveDown'),
                            'aria-label': t('moveDown'),
                            disabled: busy || Boolean(chapterFilter.trim()) || idx === volChapters.length - 1 || Boolean(ch.locked || volChapters[idx + 1]?.locked),
                            onClick: () => {
                              if (chapterFilter.trim()) return
                              const nextOrder = computeChapterReorder(chapters, volChapters, idx, idx + 1)
                              if (nextOrder) handleReorder(nextOrder)
                            },
                          }, h(StudioIcon, { name: 'chevronDown', size: 12 })),
                        ),
                      )),
                    )),

                deletedChapters.length > 0 && h('details', { className: 'novel-sidebar-recycle' },
                  h('summary', null,
                    h('span', { className: 'novel-inline' }, h(StudioIcon, { name: 'trash', size: 12 }), t('recycleBin')),
                    h('span', { className: 'novel-nav-badge' }, deletedChapters.length),
                  ),
                  deletedChapters.map(ch => h('div', { key: ch.id, className: 'novel-recycle-row' },
                    h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, ch.title || ch.id),
                    h('button', {
                      type: 'button',
                      className: 'novel-btn-sm',
                      onClick: () => handleRestoreChapter(ch.id),
                    }, h(StudioIcon, { name: 'rotateCcw', size: 11 }), t('restore')),
                  )),
                ),
              ),
            ),
          ),

          h('footer', { className: 'novel-sidebar-foot' },
            h('div', { className: 'novel-sidebar-foot-meta' },
              bookData
                ? h('button', {
                    type: 'button',
                    className: 'novel-version-chip novel-num',
                    onClick: () => switchView('chapters'),
                  }, `${totalChapters} ${t('chaptersStat')} · ${totalWords.toLocaleString()} ${t('wordsStat')}`)
                : h('span', { className: 'novel-muted' }, `${books.length} ${t('booksCount')}`),
              bookId && h('button', {
                type: 'button',
                className: 'novel-icon-btn',
                title: isCurrentFocused ? t('aiFocused') : t('setFocus'),
                'aria-label': isCurrentFocused ? t('aiFocused') : t('setFocus'),
                onClick: () => handleFocusBook(bookId),
              }, h('span', { className: `novel-cap-dot${isCurrentFocused ? ' is-ready' : ''}` })),
            ),
            h('button', {
              type: 'button',
              className: 'novel-foot-action',
              title: view === 'home' && bookId ? t('exportJson') : t('navHome'),
              onClick: () => (view === 'home' && bookId ? handleExportBookJson(bookId) : switchView('home')),
            },
              h(StudioIcon, { name: view === 'home' && bookId ? 'download' : 'home', size: 13 }),
              h('span', { className: 'novel-foot-action-text' }, view === 'home' && bookId ? t('exportJson') : t('bookshelfTitle')),
            ),
          ),
        ),

        h('div', {
          className: 'novel-sidebar-backdrop',
          'aria-hidden': true,
          onClick: () => setDrawerOpen(false),
        }),

        // ── Right Main Stage ──
        h('main', { className: 'novel-stage' },
          h('header', { className: 'novel-stage-head', 'data-window-drag': 'true' },
            h('div', { className: 'novel-stage-title-group' },
              h('button', {
                type: 'button',
                className: 'novel-sidebar-toggle novel-drawer-trigger',
                title: t('toggleDrawer'),
                'aria-label': t('toggleDrawer'),
                'aria-expanded': drawerOpen,
                onClick: () => setDrawerOpen(prev => !prev),
              }, h(StudioIcon, { name: 'menu', size: 16 })),
              sidebarCollapsed && h('button', {
                type: 'button',
                className: 'novel-sidebar-toggle novel-expand-btn',
                title: t('expandSidebar'),
                'aria-label': t('expandSidebar'),
                onClick: () => setSidebarCollapsed(false),
              }, h(StudioIcon, { name: 'panelLeftOpen', size: 16 })),
              h('span', { className: 'novel-stage-section-icon' },
                view !== 'home' ? h(StudioIcon, { name: activeNav[2], size: 16 }) : h(NovelIcon, { size: 18 }),
              ),
              h('h1', { className: 'novel-stage-title' }, view !== 'home' ? t(activeNav[1]) : t('title')),
              bookData && h('span', { className: 'novel-stage-book-pill' },
                `${bookData.meta?.title || bookId}${bookData.meta?.genre ? ` · ${bookData.meta.genre}` : ''}`,
              ),
            ),

            h('div', { className: 'novel-stage-actions' },
              bookData && h('button', {
                type: 'button',
                className: 'novel-kpi-pill is-secondary',
                onClick: () => switchView('chapters'),
              }, t('kpiWordsShort'), h('strong', null, totalWords.toLocaleString())),
              bookData && h('button', {
                type: 'button',
                className: 'novel-kpi-pill is-secondary',
                onClick: () => switchView('world'),
              }, t('kpiRecordsShort'), h('strong', null, totalRecords)),
              bookData && h('button', {
                type: 'button',
                className: `novel-kpi-pill${unresolvedThreads > 0 ? ' is-warn' : ''}`,
                onClick: () => {
                  setViewFocus({ token: ++focusTokenRef.current, view: 'plot', subTab: 'kanban' })
                  switchView('plot')
                },
              }, t('kpiThreadsShort'), h('strong', null, unresolvedThreads)),
              bookData && h('button', {
                type: 'button',
                className: `novel-kpi-pill${isCurrentFocused ? ' is-ok' : ''}`,
                onClick: () => handleFocusBook(bookId),
              },
                h('span', { className: `novel-cap-dot${isCurrentFocused ? ' is-ready' : ''}` }),
                isCurrentFocused ? t('aiFocused') : t('setFocus'),
              ),
              bookData && view === 'chapters' && h('button', {
                type: 'button',
                className: 'novel-btn-sm novel-btn-accent',
                disabled: busy,
                onClick: handleCreateChapter,
              }, h(StudioIcon, { name: 'plus', size: 13 }), t('newChapter')),
              bookData && ['characters', 'world', 'plot', 'timeline', 'memory'].includes(view) && h('button', {
                type: 'button',
                className: 'novel-btn-sm novel-btn-accent',
                disabled: busy,
                onClick: () => setCreateTrigger(n => n + 1),
              }, h(StudioIcon, { name: 'plus', size: 13 }), t('newRecord')),
              bookData && view === 'review' && h('button', {
                type: 'button',
                className: 'novel-btn-sm novel-btn-accent',
                disabled: reviewState.loading,
                onClick: () => handleRunReview(reviewState.chapterId || undefined),
              }, h(StudioIcon, { name: 'shieldCheck', size: 13 }), t('reviewRun')),
            ),
          ),

          h('div', { className: 'novel-narrow-bar' },
            h('div', { className: 'novel-narrow-book-row' },
              h('select', {
                value: bookId,
                'aria-label': t('selectBookPlaceholder'),
                onChange: (e) => {
                  const nextId = e.target.value
                  if (nextId) handleOpenBook(nextId)
                  else setView('home')
                },
              },
                h('option', { value: '' }, t('selectBookPlaceholder')),
                books.map(b => h('option', { key: b.id, value: b.id }, b.title || b.id)),
              ),
              h('button', {
                type: 'button',
                className: `novel-sb-icon-btn${creatingBook ? ' novel-btn-accent' : ''}`,
                title: t('newBook'),
                onClick: () => setCreatingBook(v => !v),
              }, h(StudioIcon, { name: creatingBook ? 'x' : 'plus', size: 14 })),
              h('button', {
                type: 'button',
                className: `novel-sb-icon-btn${view === 'home' ? ' novel-btn-accent' : ''}`,
                title: t('navHome'),
                onClick: () => switchView('home'),
              }, h(StudioIcon, { name: 'home', size: 14 })),
              h('button', {
                type: 'button',
                className: 'novel-sb-icon-btn',
                title: t('refresh'),
                disabled: busy,
                onClick: () => loadWorkbench(bookId, { silent: false }),
              }, h(StudioIcon, { name: 'refresh', size: 14 })),
            ),
            h(NarrowNav, {
              active: view,
              onChange: switchView,
              t,
              badges: navBadges,
              alerts: navAlerts,
            }),
          ),

          (creatingBook || toast || impactState.open) && h('div', { className: 'novel-banner-bar' },
            impactState.open && h(ImpactPreviewBanner, {
              impactState,
              onConfirm: handleConfirmImpactDelete,
              onCancel: () => setImpactState({ open: false, loading: false, kind: '', targetId: '', label: '', preview: null }),
              t,
            }),
            creatingBook && h('form', {
              className: 'novel-create-drawer',
              onSubmit: (e) => {
                e.preventDefault()
                if (!createForm.title.trim()) return
                handleCreateBook({
                  title: createForm.title.trim(),
                  genre: createForm.genre.trim(),
                  summary: createForm.summary.trim(),
                  focus: createForm.focus,
                })
              },
            },
              h('div', { className: 'novel-card-head' },
                h('strong', { className: 'novel-inline' }, h(StudioIcon, { name: 'sparkles', size: 15 }), t('createDrawerTitle')),
                h('button', { type: 'button', className: 'novel-btn-sm', onClick: () => setCreatingBook(false) },
                  h(StudioIcon, { name: 'x', size: 12 }), t('cancel'),
                ),
              ),
              h('div', { className: 'novel-grid' },
                h('label', { className: 'novel-field' },
                  t('bookTitle'),
                  h('input', {
                    value: createForm.title,
                    required: true,
                    placeholder: t('bookTitlePlaceholder'),
                    onChange: e => setCreateForm(prev => ({ ...prev, title: e.target.value })),
                  }),
                ),
                h('label', { className: 'novel-field' },
                  t('bookGenre'),
                  h('input', {
                    value: createForm.genre,
                    onChange: e => setCreateForm(prev => ({ ...prev, genre: e.target.value })),
                  }),
                ),
              ),
              h(GenreQuickPicks, {
                value: createForm.genre,
                isZh,
                onPick: genre => setCreateForm(prev => ({ ...prev, genre })),
                t,
              }),
              h('div', { className: 'novel-card-head' },
                h('label', { className: 'novel-check' },
                  h('input', {
                    type: 'checkbox',
                    checked: createForm.focus,
                    onChange: e => setCreateForm(prev => ({ ...prev, focus: e.target.checked })),
                  }),
                  t('focusOnCreate'),
                ),
                h('div', { className: 'novel-actions' },
                  h('button', { type: 'button', onClick: () => setCreatingBook(false) }, t('cancel')),
                  h('button', { className: 'novel-primary', type: 'submit', disabled: busy || !createForm.title.trim() },
                    h(StudioIcon, { name: 'plus', size: 14 }), t('createBtn'),
                  ),
                ),
              ),
            ),

            toast && h('div', {
              className: `novel-notice${toast.kind === 'error' ? ' novel-error' : toast.kind === 'ok' ? ' novel-ok' : ''}`,
              role: toast.kind === 'error' ? 'alert' : 'status',
            },
              h('span', { className: 'novel-inline' },
                h(StudioIcon, { name: toast.kind === 'error' ? 'alert' : 'check', size: 14 }),
                toast.text,
              ),
              h('button', { type: 'button', className: 'novel-icon-btn', onClick: () => setToast(null) },
                h(StudioIcon, { name: 'x', size: 12 }),
              ),
            ),
          ),

          h('div', { className: 'novel-stage-body' },
            showWelcome
              ? h(WelcomeStudio, {
                  books,
                  focusedBookId,
                  activeBookId: bookId,
                  isZh,
                  busy,
                  backupsState,
                  onLoadBackups: loadBackups,
                  onCreateBackup: handleCreateBackup,
                  onRestoreBackup: handleRestoreBackup,
                  onOpenBook: handleOpenBook,
                  onCreateBook: handleCreateBook,
                  onUpdateBook: handleUpdateBook,
                  onFocusBook: handleFocusBook,
                  onExportBook: handleExportBookJson,
                  onImportBook: handleImportBook,
                  onDeleteBook: handleDeleteBook,
                  onJumpModule: switchView,
                  t,
                })
              : showEmptyBookCard
                ? h(NoBookSelectedCard, {
                    iconName: activeNav[2],
                    title: t(activeNav[1]),
                    description: VIEW_DESC_KEYS[view] ? t(VIEW_DESC_KEYS[view]) : undefined,
                    books,
                    onCreateBookClick: () => setCreatingBook(true),
                    onOpenBookshelf: () => switchView('home'),
                    onOpenBook: (id) => handleOpenBook(id, view),
                    t,
                  })
              : view === 'canvas'
                ? h(CanvasView, {
                    bookId,
                    bookRecords: records,
                    sessionId,
                    onNotify: showToast,
                    onRefreshBook: () => loadWorkbench(bookId, { silent: true }),
                    t,
                  })
              : view === 'illustrations'
                ? h(IllustrationsView, {
                    bookId,
                    records,
                    chapters,
                    sessionId,
                    onNotify: showToast,
                    onRefreshBook: () => loadWorkbench(bookId, { silent: true }),
                    t,
                  })
              : view === 'market'
                ? h(MarketView, {
                    bookId,
                    sessionId,
                    onNotify: showToast,
                    onRefreshBook: () => bookId ? loadWorkbench(bookId, { silent: true }) : Promise.resolve(),
                    t,
                  })
              : view === 'variables'
                ? h(VariablesView, {
                    bookId,
                    chapters,
                    sessionId,
                    onNotify: showToast,
                    onRefreshBook: () => loadWorkbench(bookId, { silent: true }),
                    t,
                  })
              : view === 'logic'
                ? h(LogicView, {
                    bookId,
                    revision: bookData?.revision ?? 0,
                    sessionId,
                    onRefreshBook: () => loadWorkbench(bookId, { silent: true }),
                    onDeleteRecord: handleDeleteRecord,
                    onNotify: showToast,
                    t,
                  })
              : view === 'discussion'
                ? h(DiscussionView, {
                    bookId,
                    bookMeta: bookData?.meta || null,
                    sessionId,
                    onOpenBook: (id) => handleOpenBook(id, 'discussion'),
                    onRefreshBook: () => loadWorkbench(bookId, { silent: true }),
                    onNotify: showToast,
                    t,
                  })
              : view === 'chapters'
                ? h(ChaptersView, {
                    bookId,
                    chapters,
                    records,
                    activeChapterId,
                    chapterDraft,
                    saveStatus,
                    localStorageErr,
                    staleLocalDraft,
                    conflict,
                    historyState: chapterHistory,
                    contextPack,
                    draftsState,
                    focus: viewFocus,
                    onLoadDrafts: () => loadDrafts(bookId),
                    onProposeDraft: handleProposeDraft,
                    onCompareDrafts: handleCompareDrafts,
                    onApproveDraft: handleApproveDraft,
                    onRejectDraft: handleRejectDraft,
                    onRewriteDraft: handleRewriteDraft,
                    onRebaseDraft: handleRebaseDraft,
                    onProtectChapter: handleProtectChapter,
                    onBuildContextPack: handleBuildContextPack,
                    onCopyContextPack: handleCopyContextPack,
                    onCloseContextPack: () => setContextPack(prev => ({ ...prev, open: false })),
                    onSelectChapter: handleSelectChapter,
                    onCreateChapter: handleCreateChapter,
                    onUpdateDraft: handleUpdateDraft,
                    onSaveNow: () => chapterDraft ? saveChapter(chapterDraft) : Promise.resolve(false),
                    onToggleLock: handleToggleLock,
                    onDeleteChapter: handleDeleteChapter,
                    onOpenHistory: handleOpenChapterHistory,
                    onCloseHistory: () => setChapterHistory(prev => ({ ...prev, open: false })),
                    onRollbackChapter: handleRollbackChapter,
                    onResolveConflict: handleResolveConflict,
                    onRestoreStaleLocal: () => {
                      if (!chapterDraft || !staleLocalDraft) return
                      const merged = { ...chapterDraft, ...staleLocalDraft, revision: chapterDraft.revision, locked: chapterDraft.locked }
                      setChapterDraft(merged)
                      chapterDraftRef.current = merged
                      setStaleLocalDraft(null)
                      dirtyRef.current = true
                      setSaveStatus('unsaved')
                    },
                    onDiscardStaleLocal: () => {
                      if (chapterDraft) clearLocalDraft(bookId, chapterDraft.id)
                      setStaleLocalDraft(null)
                    },
                    onReviewChapter: handleReviewCurrentChapter,
                    onOpenRecord: handleJumpRecord,
                    sessionId,
                    onNotify: showToast,
                    onRefreshBook: () => loadWorkbench(bookId, { silent: true }),
                    t,
                  })
                : view === 'characters'
                  ? h(CharactersView, {
                      bookId,
                      sessionId,
                      records,
                      chapters,
                      characterGraph,
                      saving: busy,
                      recordHistory,
                      focus: viewFocus,
                      createTrigger,
                      onSaveRecord: handleSaveRecord,
                      onDeleteRecord: handleDeleteRecord,
                      onOpenRecordHistory: handleOpenRecordHistory,
                      onCloseRecordHistory: () => setRecordHistory(prev => ({ ...prev, open: false })),
                      onRollbackRecord: handleRollbackRecord,
                      onRefreshBook: () => loadWorkbench(bookId, { silent: true }),
                      onNotify: showToast,
                      t,
                    })
                  : view === 'world'
                    ? h(WorldView, {
                        records,
                        chapters,
                        typePlugins,
                        saving: busy,
                        recordHistory,
                        reviewState,
                        contextPack,
                        focus: viewFocus,
                        createTrigger,
                        onRunWorldReview: () => handleRunReview(),
                        onRunAiWorldCheck: () => handleBuildContextPack({ task: 'check' }),
                        onCopyContextPack: handleCopyContextPack,
                        onCloseContextPack: () => setContextPack(prev => ({ ...prev, open: false })),
                        onSaveRecord: handleSaveRecord,
                        onDeleteRecord: handleDeleteRecord,
                        onOpenRecordHistory: handleOpenRecordHistory,
                        onCloseRecordHistory: () => setRecordHistory(prev => ({ ...prev, open: false })),
                        onRollbackRecord: handleRollbackRecord,
                        onJumpResult: handleJumpResult,
                        t,
                      })
                    : view === 'plot'
                      ? h(PlotView, {
                          records,
                          chapters,
                          chapterTexts,
                          onLoadChapterText: loadChapterTextForQuote,
                          foreshadowBoard,
                          beatsBoard,
                          saving: busy,
                          recordHistory,
                          focus: viewFocus,
                          createTrigger,
                          onSaveRecord: handleSaveRecord,
                          onDeleteRecord: handleDeleteRecord,
                          onOpenRecordHistory: handleOpenRecordHistory,
                          onCloseRecordHistory: () => setRecordHistory(prev => ({ ...prev, open: false })),
                          onRollbackRecord: handleRollbackRecord,
                          onJumpChapter: handleSelectChapter,
                          t,
                        })
                      : view === 'timeline'
                        ? h(TimelineView, {
                            records,
                            chapters,
                            timelineBoard,
                            saving: busy,
                            recordHistory,
                            focus: viewFocus,
                            createTrigger,
                            onSaveRecord: handleSaveRecord,
                            onDeleteRecord: handleDeleteRecord,
                            onOpenRecordHistory: handleOpenRecordHistory,
                            onCloseRecordHistory: () => setRecordHistory(prev => ({ ...prev, open: false })),
                            onRollbackRecord: handleRollbackRecord,
                            onJumpChapter: handleSelectChapter,
                            onJumpCharacter: (charId) => {
                              setViewFocus({ token: ++focusTokenRef.current, view: 'characters', recordId: charId })
                              setView('characters')
                            },
                            t,
                          })
                        : view === 'memory'
                          ? h(MemoryView, {
                              bookId,
                              books,
                              sessionId,
                              memoryMd,
                              memoryStatus,
                              memoryHistory,
                              records,
                              chapters,
                              chapterTexts,
                              onLoadChapterText: loadChapterTextForQuote,
                              saving: busy,
                              recordHistory,
                              focus: viewFocus,
                              createTrigger,
                              onChangeMemoryMd: handleChangeMemoryMd,
                              onSaveMemoryMd: () => saveMemoryMdNow(memoryMd),
                              onOpenMemoryHistory: handleOpenMemoryHistory,
                              onCloseMemoryHistory: () => setMemoryHistory(prev => ({ ...prev, open: false })),
                              onRollbackMemory: handleRollbackMemory,
                              onConfirmRecord: handleConfirmRecord,
                              onSaveRecord: handleSaveRecord,
                              onDeleteRecord: handleDeleteRecord,
                              onOpenRecordHistory: handleOpenRecordHistory,
                              onCloseRecordHistory: () => setRecordHistory(prev => ({ ...prev, open: false })),
                              onRollbackRecord: handleRollbackRecord,
                              onJumpChapter: handleSelectChapter,
                              onCreateBookClick: () => setCreatingBook(true),
                              onOpenBookshelf: () => switchView('home'),
                              onOpenBook: (id) => handleOpenBook(id, 'memory'),
                              onNotify: showToast,
                              t,
                            })
                          : (view === 'agents' || view === 'skills')
                            ? h(AgentsView, {
                                key: view === 'skills' ? 'agents-skills-view' : 'agents-view-main',
                                bookId,
                                books,
                                sessionId,
                                chapters,
                                initialSubTab: view === 'skills' ? 'skills' : undefined,
                                onCreateBookClick: () => setCreatingBook(true),
                                onOpenBookshelf: () => switchView('home'),
                                onOpenBook: (id) => handleOpenBook(id, view === 'skills' ? 'skills' : 'agents'),
                                onRefreshBook: () => loadWorkbench(bookId, { silent: true }),
                                onOpenDrafts: (draftId) => {
                                  setViewFocus({ token: ++focusTokenRef.current, view: 'chapters', openDrafts: true, ...(draftId ? { draftId } : {}) })
                                  switchView('chapters')
                                  loadDrafts(bookId)
                                },
                                onNotify: showToast,
                                t,
                              })
                            : view === 'workshop'
                              ? h(WorkshopView, {
                                  bookId,
                                  books,
                                  bookMeta: bookData?.meta || null,
                                  sessionId,
                                  typePlugins,
                                  onRefreshBook: () => loadWorkbench(bookId, { silent: true }),
                                  onRefreshTypePlugins: loadTypePlugins,
                                  onOpenBook: (id) => handleOpenBook(id, bookId ? 'chapters' : 'workshop'),
                                  onCreateBook: handleCreateBook,
                                  onCreateBookClick: () => setCreatingBook(true),
                                  onOpenBookshelf: () => switchView('home'),
                                  onSaveRecord: handleSaveRecord,
                                  records,
                                  onNotify: showToast,
                                  t,
                                })
                              : h(ReviewView, {
                                  bookId,
                                  books,
                                  bookMeta: bookData?.meta || null,
                                  sessionId,
                                  chapters,
                                  draftsList: draftsState.list,
                                  backupsState,
                                  reviewState,
                                  searchState,
                                  exportState,
                                  contextPack,
                                  onRunReview: handleRunReview,
                                  onLaunchAiAudit: (chId) => handleBuildContextPack({ chapterId: chId, task: 'check' }),
                                  onResolveFinding: handleResolveFinding,
                                  onCopyContextPack: handleCopyContextPack,
                                  onCloseContextPack: () => setContextPack(prev => ({ ...prev, open: false })),
                                  onRunSearch: handleRunSearch,
                                  onClearSearch: () => setSearchState({ loading: false, results: null }),
                                  onRunRenderExport: handleRunRenderExport,
                                  onExportBookJson: handleExportBookJson,
                                  onLoadBackups: loadBackups,
                                  onCreateBackup: handleCreateBackup,
                                  onRestoreBackup: handleRestoreBackup,
                                  onRefreshBook: () => loadWorkbench(bookId, { silent: true }),
                                  onJumpResult: handleJumpResult,
                                  onCreateBookClick: () => setCreatingBook(true),
                                  onOpenBookshelf: () => switchView('home'),
                                  onOpenBook: (id) => handleOpenBook(id, 'review'),
                                  onNotify: showToast,
                                  t,
                                }),
          ),
        ),
      )
    }

    function NovelNavIcon({ size = 18 }) {
      return h(NovelIcon, { size })
    }

    // ─── DSH Cordis Client Plugin Registration ────────────────────────

    return {
      name: ID,
      inject: ['slots', 'locale', 'sidebarRightTabs'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }))
        const tt = ctx.locale.bind(NS)

        ctx.effect(() => ctx.sidebarRightTabs.register({
          id: ID,
          kind: KIND,
          priority: 'extension',
          title: () => tt('title'),
          keepMounted: true,
          guide: [{
            id: 'workbench',
            order: 45,
            title: () => tt('title'),
            description: () => tt('guideDesc'),
            icon: NovelNavIcon,
          }],
        }))

        ctx.effect(() => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: ID,
          order: 40,
          label: () => tt('title'),
        }, NovelNavIcon)))

        ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: ID,
          locale: NS,
        }, Workbench)))

        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab',
          key: ID,
          locale: NS,
        }, Workbench)))
      },
    }
  },
})
