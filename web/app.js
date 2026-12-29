// Novel-Engine 本地中文创作工作台 — 严格遵循 contract:1 与 web_server.py 契约
// 仅调用 Web 可信作者入口开放的操作（见 WEB_API.md）；任务执行操作留在 DSH/本地 CLI 入口

const API_URL = "/api";
const CLIENT_HEADER = "workspace";

const ERROR_GUIDANCE = {
  STALE: {
    title: "基线冲突（STALE）",
    detail: "正式稿版本已更新，当前编辑或提案所依据的基线已过期。请先同步最新正式稿并对照差异，再重新生成待审提案。",
  },
  TERMINAL: {
    title: "提案已终态（TERMINAL）",
    detail: "该提案已处于终态（已批准、已拒绝或已被替代），不可重复操作。",
  },
  CONFIRM_DELETE: {
    title: "需要删章二次确认（CONFIRM_DELETE）",
    detail: "删除章节必须在右侧勾选确认待删章节 ID 后，再明确点击批准。",
  },
  LOCKED: {
    title: "章节受保护或已锁定（LOCKED）",
    detail: "已锁定的章节须先提交并批准独立解锁提案；受保护区间的原文禁止改动或删除。",
  },
  ORDER: {
    title: "卷章序号冲突（ORDER）",
    detail: "同卷内章序必须为正整数且不可重复，请调整卷号或章序后重试。",
  },
  EMPTY: {
    title: "无有效变更（EMPTY）",
    detail: "提交内容与当前正式稿完全一致，或正文为空白，无法生成待审提案。",
  },
  DEPENDENCY: {
    title: "存在引用依赖（DEPENDENCY）",
    detail: "目标记录仍被其他记录引用，或引用了不存在的记录。请先处理受影响的关联记录。",
  },
  TYPE: {
    title: "记录类型不可变更（TYPE）",
    detail: "同一记录 ID 不可更改其类型，请使用新的记录 ID。",
  },
  EVIDENCE: {
    title: "记忆引文校验失败（EVIDENCE）",
    detail: "记忆记录必须关联存在的章节，且引文须为章节原文的精确片段。",
  },
  SECRET: {
    title: "检测到敏感凭据（SECRET）",
    detail: "禁止在作品记录中写入密钥、令牌或密码类字段与文本。",
  },
  KEY_REUSED: {
    title: "幂等键冲突（KEY_REUSED）",
    detail: "同一请求幂等键被用于不同载荷，请重新发起操作。",
  },
  CONFIRMATION_REQUIRED: {
    title: "确认通道未开启（CONFIRMATION_REQUIRED）",
    detail: "当前 Harness 未授予作者确认能力（confirm=false），提案停留在待审状态，禁止代批。",
  },
  CAPABILITY: {
    title: "能力缺失（CAPABILITY）",
    detail: "当前宿主未提供该操作所需能力。",
  },
  DENIED: {
    title: "权限不足或操作未开放（DENIED）",
    detail: "当前身份或本地服务端未开放该操作，或无权访问目标作品。",
  },
  ORIGIN: {
    title: "来源或请求头校验未通过（ORIGIN）",
    detail: "请通过本机 http://127.0.0.1:8765/ 访问，并携带 X-Novel-Client: workspace 请求头。",
  },
  CONTRACT: {
    title: "契约版本不兼容（CONTRACT）",
    detail: "请求协议版本不被后端支持，请确认后端支持 contract:1。",
  },
  STORE: {
    title: "存储暂不可用（STORE）",
    detail: "本地 SQLite 书库访问失败，可使用原幂等键重试。",
  },
  INVALID: {
    title: "请求参数无效（INVALID）",
    detail: "请检查记录 ID、卷章序号、范围区间与必填字段是否合法。",
  },
  FIELD: {
    title: "自定义字段校验失败（FIELD）",
    detail: "该资料类型的必需字段缺失，或字段值不符合声明的类型、范围、长度、枚举或数组限制。",
  },
  BUDGET: {
    title: "模型用量达到限额（BUDGET）",
    detail: "当前任务或章节的已知模型用量已达到限额，任务已暂停。请核对用量明细，设置更高的新额度后从检查点继续。",
  },
  NETWORK: {
    title: "本地服务通信失败",
    detail: "无法连接到 127.0.0.1:8765 的 /api 接口，请确认 web_server.py 正在运行，然后使用原幂等键重试。",
  },
};

const RECORD_TYPE_LABELS = {
  chapter: "正文",
  volume: "卷纲",
  outline: "章纲",
  scene: "场景",
  plan: "计划",
  beat: "爽点",
  summary: "摘要",
  event: "事件",
  fact: "事实",
  state: "人物状态",
  thread: "伏笔",
  character: "人物",
  relation: "关系",
  rule: "规则",
  place: "地点",
  faction: "势力",
  ability: "能力",
  idea: "创意",
  brief: "立项",
  style: "文风规则",
  note: "笔记",
};

const BUILTIN_RECORD_TYPES = [
  "brief", "idea", "note", "rule", "place", "faction", "ability",
  "character", "relation", "volume", "outline", "scene", "plan", "beat",
  "chapter", "style", "summary", "event", "fact", "state", "thread",
];
const BUILTIN_RECORD_TYPE_SET = new Set(BUILTIN_RECORD_TYPES);
const MEMORY_TYPES = new Set(["summary", "event", "fact", "state", "thread"]);
const RECORD_GROUPS = {
  setup: ["brief", "idea", "style", "note"],
  world: ["rule", "place", "faction", "ability"],
  cast: ["character", "relation"],
  plan: ["volume", "outline", "scene", "plan", "beat", "chapter"],
  memory: ["summary", "event", "fact", "state", "thread"],
};

const STATUS_LABELS = {
  pending: "待审 (pending)",
  approved: "已批准 (approved)",
  rejected: "已拒绝 (rejected)",
  superseded: "已重写替代 (superseded)",
};

function createEmptyAnalysisState() {
  return {
    review: null,
    versionCompare: null,
    draftCompare: null,
    beats: null,
    impact: null,
    styleTest: null,
    audit: null,
    usage: null,
  };
}

function createEmptyWizardState() {
  return {
    mode: "guided",
    inspiration: "",
    references: [],
    candidates: [],
    selected: null,
    draft: {},
  };
}

function createEmptyLegacyState() {
  return {
    chapters: [],
    imported: false,
    candidates: [],
    batches: [],
    draft: null,
  };
}

// Application State (100% live backend state; zero mock data)
const state = {
  locale: "zh",
  harness: null,
  books: [],
  references: [],
  activeBookId: null,
  latestVersion: 0,
  viewedVersion: 0,
  bookData: null,       // open response for viewedVersion
  latestBookData: null, // open response for latest official version
  selectedChapterId: null,
  isCreatingChapter: false,
  editMode: "replace",  // "replace" | "append" | "range"
  editorDirty: false,
  activeCenterTab: "editor", // "editor" | "readback" | "bible" | "render" | "analysis" | "toolbox"
  activeNavTab: "chapters",  // "chapters" | "search"
  draftIdsByBook: new Map(), // Map<bookId, string[]> of draft IDs created/queried in this session
  drafts: [],                // Live draft responses for activeBookId
  tasks: [],
  activeTask: null,
  activeDraft: null,
  deleteConfirmSet: new Set(),
  changeSelectionDraft: null,
  selectedChangeIds: new Set(),
  conflict: null,
  lastRetryablePayload: null,
  staleCompare: null,        // { officialVer, officialText, localText }
  searchResults: null,       // Latest search response for activeBookId
  logs: [],
  bookSwitchSeq: 0,

  bible: {
    group: "all",
    type: "all",
    keyword: "",
    unresolvedOnly: false,
    selectedId: null,
    isCreating: false,
    impact: null,
  },
  renderResult: null,
  exportPackage: null,
  activeAnalysisTab: "review",
  analysis: createEmptyAnalysisState(),
  activeToolboxTab: "wizard",
  wizardState: createEmptyWizardState(),
  legacy: createEmptyLegacyState(),
  researchResult: null,
};

// DOM References
const $ = (id) => document.getElementById(id);

const els = {
  activeBookBar: $("activeBookBar"),
  versionPickerWrap: $("versionPickerWrap"),
  versionSelect: $("versionSelect"),
  harnessPill: $("harnessPill"),
  harnessPillText: $("harnessPillText"),
  btnToggleLanguage: $("btnToggleLanguage"),
  btnRefreshAll: $("btnRefreshAll"),
  btnToggleLog: $("btnToggleLog"),
  logCount: $("logCount"),
  globalBanner: $("globalBanner"),

  btnOpenCreateBook: $("btnOpenCreateBook"),
  btnOpenImportBook: $("btnOpenImportBook"),
  btnEmptyCreateBook: $("btnEmptyCreateBook"),
  bookList: $("bookList"),

  tabNavChapters: $("tabNavChapters"),
  tabNavSearch: $("tabNavSearch"),
  chapterCount: $("chapterCount"),
  otherRecordCount: $("otherRecordCount"),
  btnNewChapter: $("btnNewChapter"),
  chapterList: $("chapterList"),
  searchPanel: $("searchPanel"),
  officialSearchForm: $("officialSearchForm"),
  inputSearchKeyword: $("inputSearchKeyword"),
  btnRunSearch: $("btnRunSearch"),
  searchMeta: $("searchMeta"),
  searchResultList: $("searchResultList"),

  tabEditor: $("tabEditor"),
  tabReadback: $("tabReadback"),
  tabBible: $("tabBible"),
  tabRenderBook: $("tabRenderBook"),
  tabAnalysis: $("tabAnalysis"),
  tabToolbox: $("tabToolbox"),
  workspaceMeta: $("workspaceMeta"),
  conflictBanner: $("conflictBanner"),
  historyBanner: $("historyBanner"),
  historyVersionLabel: $("historyVersionLabel"),
  btnBackLatest: $("btnBackLatest"),
  btnRollbackToVersion: $("btnRollbackToVersion"),

  paneEditor: $("paneEditor"),
  paneReadback: $("paneReadback"),
  paneBible: $("paneBible"),
  paneRenderBook: $("paneRenderBook"),
  paneAnalysis: $("paneAnalysis"),
  paneToolbox: $("paneToolbox"),

  editorEmptyState: $("editorEmptyState"),
  editorForm: $("editorForm"),
  inputChapterId: $("inputChapterId"),
  inputVolume: $("inputVolume"),
  inputOrder: $("inputOrder"),
  inputChapterTitle: $("inputChapterTitle"),
  editModeRow: $("editModeRow"),
  btnToggleLock: $("btnToggleLock"),
  btnProposeDelete: $("btnProposeDelete"),
  chapterProtectionNotice: $("chapterProtectionNotice"),
  rangeControls: $("rangeControls"),
  inputSpanStart: $("inputSpanStart"),
  inputSpanEnd: $("inputSpanEnd"),
  btnPickRangeFromOfficial: $("btnPickRangeFromOfficial"),
  rangeMetaHint: $("rangeMetaHint"),
  officialRangePicker: $("officialRangePicker"),
  rangeSelectedSlice: $("rangeSelectedSlice"),
  editorTextLabel: $("editorTextLabel"),
  editorCharCount: $("editorCharCount"),
  inputChapterText: $("inputChapterText"),
  editorBaselineChip: $("editorBaselineChip"),
  editorDirtyChip: $("editorDirtyChip"),
  localDraftChip: $("localDraftChip"),
  btnFormatText: $("btnFormatText"),
  btnResetEditor: $("btnResetEditor"),
  btnSubmitProposal: $("btnSubmitProposal"),

  staleComparePanel: $("staleComparePanel"),
  btnCloseStaleCompare: $("btnCloseStaleCompare"),
  staleOfficialVer: $("staleOfficialVer"),
  staleOfficialText: $("staleOfficialText"),
  staleLocalText: $("staleLocalText"),

  readbackSheet: $("readbackSheet"),
  inputRenderVolume: $("inputRenderVolume"),
  inputRenderStart: $("inputRenderStart"),
  inputRenderEnd: $("inputRenderEnd"),
  chkRenderMarkdown: $("chkRenderMarkdown"),
  chkRenderNotes: $("chkRenderNotes"),
  btnRunRender: $("btnRunRender"),
  btnDownloadManuscript: $("btnDownloadManuscript"),
  btnDownloadNotes: $("btnDownloadNotes"),
  btnExportPackage: $("btnExportPackage"),
  btnDownloadPackage: $("btnDownloadPackage"),
  exportChecksumDisplay: $("exportChecksumDisplay"),
  renderStatus: $("renderStatus"),
  renderWarnings: $("renderWarnings"),
  renderOutput: $("renderOutput"),
  renderNotesPanel: $("renderNotesPanel"),
  renderNotesOutput: $("renderNotesOutput"),

  // Story Bible
  bibleGroupFilter: $("bibleGroupFilter"),
  bibleTypeFilter: $("bibleTypeFilter"),
  bibleKeywordFilter: $("bibleKeywordFilter"),
  chkBibleUnresolved: $("chkBibleUnresolved"),
  bibleCountLabel: $("bibleCountLabel"),
  btnNewBibleRecord: $("btnNewBibleRecord"),
  bibleRecordList: $("bibleRecordList"),
  bibleDetailEmpty: $("bibleDetailEmpty"),
  bibleDetailWrap: $("bibleDetailWrap"),
  bibleLinksCard: $("bibleLinksCard"),
  bibleLinksList: $("bibleLinksList"),
  btnBibleImpact: $("btnBibleImpact"),
  bibleImpactBox: $("bibleImpactBox"),
  bibleForm: $("bibleForm"),
  inputBibleId: $("inputBibleId"),
  selectBibleType: $("selectBibleType"),
  bibleCustomTypeWrap: $("bibleCustomTypeWrap"),
  inputBibleCustomType: $("inputBibleCustomType"),
  inputBibleTitle: $("inputBibleTitle"),
  bibleBriefFields: $("bibleBriefFields"),
  inputBriefGenre: $("inputBriefGenre"),
  inputBriefAudience: $("inputBriefAudience"),
  inputBriefLength: $("inputBriefLength"),
  inputBriefPov: $("inputBriefPov"),
  inputBriefBan: $("inputBriefBan"),
  chkBriefSuggestion: $("chkBriefSuggestion"),
  bibleOrderFields: $("bibleOrderFields"),
  inputBibleVolume: $("inputBibleVolume"),
  inputBibleOrder: $("inputBibleOrder"),
  bibleRelationFields: $("bibleRelationFields"),
  selectRelCharA: $("selectRelCharA"),
  selectRelCharB: $("selectRelCharB"),
  bibleBeatFields: $("bibleBeatFields"),
  selectBeatSetup: $("selectBeatSetup"),
  selectBeatGoal: $("selectBeatGoal"),
  selectBeatActual: $("selectBeatActual"),
  bibleMemoryFields: $("bibleMemoryFields"),
  selectBibleSource: $("selectBibleSource"),
  bibleThreadResolvedWrap: $("bibleThreadResolvedWrap"),
  chkBibleResolved: $("chkBibleResolved"),
  inputBibleQuote: $("inputBibleQuote"),
  btnPickBibleQuote: $("btnPickBibleQuote"),
  bibleSourcePreview: $("bibleSourcePreview"),
  bibleStyleFields: $("bibleStyleFields"),
  chkBibleEnabled: $("chkBibleEnabled"),
  inputBibleScene: $("inputBibleScene"),
  bibleStyleSourceWrap: $("bibleStyleSourceWrap"),
  selectBibleStyleSource: $("selectBibleStyleSource"),
  inputBibleBan: $("inputBibleBan"),
  inputBibleContradictions: $("inputBibleContradictions"),
  inputBiblePrefs: $("inputBiblePrefs"),
  inputBibleText: $("inputBibleText"),
  inputBibleRefs: $("inputBibleRefs"),
  inputBibleExtraJson: $("inputBibleExtraJson"),
  btnBibleToggleLock: $("btnBibleToggleLock"),
  btnBibleDelete: $("btnBibleDelete"),
  btnBibleOpenChapter: $("btnBibleOpenChapter"),
  btnSubmitBibleProposal: $("btnSubmitBibleProposal"),

  // Analysis
  subAnalysisReview: $("subAnalysisReview"),
  subAnalysisCompare: $("subAnalysisCompare"),
  subAnalysisBeats: $("subAnalysisBeats"),
  subAnalysisImpact: $("subAnalysisImpact"),
  subAnalysisStyle: $("subAnalysisStyle"),
  subAnalysisAudit: $("subAnalysisAudit"),
  selectReviewTarget: $("selectReviewTarget"),
  btnRunReview: $("btnRunReview"),
  reviewSummary: $("reviewSummary"),
  reviewResultList: $("reviewResultList"),
  selectCompareFrom: $("selectCompareFrom"),
  compareToLabel: $("compareToLabel"),
  btnRunVersionCompare: $("btnRunVersionCompare"),
  versionCompareResult: $("versionCompareResult"),
  compareDraftPicker: $("compareDraftPicker"),
  btnRunDraftCompare: $("btnRunDraftCompare"),
  draftCompareResult: $("draftCompareResult"),
  inputBeatsVolume: $("inputBeatsVolume"),
  btnRunBeats: $("btnRunBeats"),
  beatsSummary: $("beatsSummary"),
  beatsWarnings: $("beatsWarnings"),
  beatsVolumeCards: $("beatsVolumeCards"),
  beatsDetailList: $("beatsDetailList"),
  inputImpactIds: $("inputImpactIds"),
  btnRunImpact: $("btnRunImpact"),
  impactSummary: $("impactSummary"),
  impactRecordPicker: $("impactRecordPicker"),
  impactResultList: $("impactResultList"),
  selectStyleTarget: $("selectStyleTarget"),
  inputStyleScene: $("inputStyleScene"),
  inputStyleText: $("inputStyleText"),
  inputStyleRevision: $("inputStyleRevision"),
  btnRunStyleTest: $("btnRunStyleTest"),
  styleTestResult: $("styleTestResult"),
  inputUsageRole: $("inputUsageRole"),
  inputUsageChapter: $("inputUsageChapter"),
  btnRunUsage: $("btnRunUsage"),
  usageTotals: $("usageTotals"),
  usageTableWrap: $("usageTableWrap"),
  btnRunAudit: $("btnRunAudit"),
  auditTableWrap: $("auditTableWrap"),

  // Toolbox
  subToolboxWizard: $("subToolboxWizard"),
  subToolboxLegacy: $("subToolboxLegacy"),
  subToolboxResearch: $("subToolboxResearch"),
  selectWizardMode: $("selectWizardMode"),
  btnSaveWizard: $("btnSaveWizard"),
  btnProposeFromWizard: $("btnProposeFromWizard"),
  inputWizardInspiration: $("inputWizardInspiration"),
  wizardRefPicker: $("wizardRefPicker"),
  btnAddWizardCandidate: $("btnAddWizardCandidate"),
  wizardCandidatesList: $("wizardCandidatesList"),
  inputWizGenre: $("inputWizGenre"),
  inputWizAudience: $("inputWizAudience"),
  inputWizLength: $("inputWizLength"),
  inputWizPov: $("inputWizPov"),
  inputWizBan: $("inputWizBan"),
  wizardStatusMeta: $("wizardStatusMeta"),
  inputLegacyFile: $("inputLegacyFile"),
  btnLegacyPreview: $("btnLegacyPreview"),
  inputLegacyText: $("inputLegacyText"),
  legacyChaptersCard: $("legacyChaptersCard"),
  legacyChapterCount: $("legacyChapterCount"),
  btnLegacyImport: $("btnLegacyImport"),
  legacyChaptersList: $("legacyChaptersList"),
  legacyExtractCard: $("legacyExtractCard"),
  btnLegacyCommit: $("btnLegacyCommit"),
  legacySessionMeta: $("legacySessionMeta"),
  inputLegacyBatch: $("inputLegacyBatch"),
  inputLegacyCandId: $("inputLegacyCandId"),
  selectLegacyCandType: $("selectLegacyCandType"),
  selectLegacyCandSource: $("selectLegacyCandSource"),
  inputLegacyCandPara: $("inputLegacyCandPara"),
  inputLegacyCandText: $("inputLegacyCandText"),
  inputLegacyCandQuote: $("inputLegacyCandQuote"),
  btnLegacyExtract: $("btnLegacyExtract"),
  inputRefFile: $("inputRefFile"),
  referenceImportForm: $("referenceImportForm"),
  inputRefTitle: $("inputRefTitle"),
  inputRefGenre: $("inputRefGenre"),
  inputRefChars: $("inputRefChars"),
  inputRefText: $("inputRefText"),
  btnImportReference: $("btnImportReference"),
  btnRunResearch: $("btnRunResearch"),
  researchRefPicker: $("researchRefPicker"),
  inputResearchChars: $("inputResearchChars"),
  researchResultList: $("researchResultList"),

  // Import Package Modal
  importBookModal: $("importBookModal"),
  btnCloseImportBook: $("btnCloseImportBook"),
  btnCancelImportBook: $("btnCancelImportBook"),
  importBookForm: $("importBookForm"),
  inputImportPackageFile: $("inputImportPackageFile"),
  importFileName: $("importFileName"),
  inputImportPackageJson: $("inputImportPackageJson"),
  importBookError: $("importBookError"),
  btnConfirmImportBook: $("btnConfirmImportBook"),

  btnToggleDraftList: $("btnToggleDraftList"),
  draftListCount: $("draftListCount"),
  draftHistoryPanel: $("draftHistoryPanel"),
  inputDraftLookup: $("inputDraftLookup"),
  btnLookupDraft: $("btnLookupDraft"),
  draftHistoryList: $("draftHistoryList"),
  taskListCount: $("taskListCount"),
  taskHistoryList: $("taskHistoryList"),
  taskRecoveryDetail: $("taskRecoveryDetail"),

  proposalEmpty: $("proposalEmpty"),
  proposalDetail: $("proposalDetail"),
  propStatusBadge: $("propStatusBadge"),
  propBaseTag: $("propBaseTag"),
  propBookLabel: $("propBookLabel"),
  propDraftId: $("propDraftId"),
  propPreviewHash: $("propPreviewHash"),
  propParentLabel: $("propParentLabel"),
  propParentVal: $("propParentVal"),
  propParentId: $("propParentId"),
  propAffected: $("propAffected"),
  propStaleAlert: $("propStaleAlert"),
  propStaleMsg: $("propStaleMsg"),
  btnStaleRecoverFromProp: $("btnStaleRecoverFromProp"),
  btnRebaseDraft: $("btnRebaseDraft"),
  propWarningsBox: $("propWarningsBox"),
  propWarningsCount: $("propWarningsCount"),
  propWarningsList: $("propWarningsList"),
  propChangesCount: $("propChangesCount"),
  propChangesList: $("propChangesList"),
  deleteConfirmBox: $("deleteConfirmBox"),
  deleteConfirmList: $("deleteConfirmList"),
  decisionBar: $("decisionBar"),
  btnApproveDraft: $("btnApproveDraft"),
  btnRejectDraft: $("btnRejectDraft"),
  btnRewriteDraft: $("btnRewriteDraft"),
  btnLoadDraftToEditor: $("btnLoadDraftToEditor"),
  decisionNote: $("decisionNote"),

  logDrawer: $("logDrawer"),
  logList: $("logList"),
  btnClearLog: $("btnClearLog"),
  btnCloseLog: $("btnCloseLog"),

  createBookModal: $("createBookModal"),
  btnCloseCreateBook: $("btnCloseCreateBook"),
  btnCancelCreateBook: $("btnCancelCreateBook"),
  createBookForm: $("createBookForm"),
  inputBookTitle: $("inputBookTitle"),
  inputBookGenre: $("inputBookGenre"),
  createBookError: $("createBookError"),
  btnConfirmCreateBook: $("btnConfirmCreateBook"),

  toastContainer: $("toastContainer"),
};

// Utilities
function genKey() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  return `k-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function shortId(id, len = 8) {
  if (!id) return "";
  return id.length > len ? `${id.slice(0, len)}…` : id;
}

function captureBookContext(bookId = state.activeBookId) {
  return { bookId, seq: state.bookSwitchSeq };
}

function isCurrentBookContext(context) {
  return Boolean(context?.bookId)
    && state.activeBookId === context.bookId
    && state.bookSwitchSeq === context.seq;
}

const I18N = {
  zh: {
    title: "Novel-Engine · 中文创作工作台",
    brandSub: "中文创作工作台",
    sync: "同步状态",
    libraryTitle: "作品库",
    newBook: "+ 新建作品",
    importPackage: "导入",
    newChapter: "+ 新建章节",
    search: "检索",
    searchPlaceholder: "检索正式版关键词…",
    tabEditor: "章节编辑与制稿",
    tabReadback: "正式稿回读",
    tabBible: "立项与设定集",
    tabRender: "阅读稿与交换",
    tabAnalysis: "审阅与分析",
    tabToolbox: "创作工具箱",
    rollback: "基于此版本生成回滚待审稿",
    backLatest: "返回最新正式版",
    format: "整理排版",
    resetEditor: "还原为正式稿",
    submitProposal: "生成待审提案",
    proposalTitle: "提案差异与审批",
    lookup: "查询",
    approve: "批准写入正式稿",
    reject: "拒绝提案",
    rewrite: "仅采纳所选变更并生成关联新稿",
    loadDraft: "载入此稿到编辑器重新制稿",
  },
  en: {
    title: "Novel-Engine · Writing workspace",
    brandSub: "Local writing workspace",
    sync: "Sync",
    libraryTitle: "Library",
    newBook: "+ New book",
    importPackage: "Import",
    newChapter: "+ New chapter",
    search: "Search",
    searchPlaceholder: "Search official version…",
    tabEditor: "Draft & edit",
    tabReadback: "Official readback",
    tabBible: "Story Bible",
    tabRender: "Render & exchange",
    tabAnalysis: "Review & analysis",
    tabToolbox: "Toolbox",
    rollback: "Create rollback draft from this version",
    backLatest: "Back to latest",
    format: "Format",
    resetEditor: "Reset to official",
    submitProposal: "Create review draft",
    proposalTitle: "Draft diff & approval",
    lookup: "Look up",
    approve: "Approve to official",
    reject: "Reject draft",
    rewrite: "Adopt selected changes as linked draft",
    loadDraft: "Load this draft in editor",
  },
};

const LOCAL_DRAFT_PREFIX = "novel-engine:draft:v1:";

function storageGet(key) {
  try { return window.localStorage.getItem(key); } catch { return null; }
}

function storageSet(key, value) {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function storageRemove(key) {
  try { window.localStorage.removeItem(key); } catch { /* storage unavailable */ }
}

function applyLocale() {
  const dictionary = I18N[state.locale] || I18N.zh;
  document.title = dictionary.title || I18N.zh.title;
  document.documentElement.lang = state.locale === "en" ? "en" : "zh-CN";
  document.querySelectorAll("[data-i18n]").forEach((node) => {
    const key = node.dataset.i18n;
    if (dictionary[key]) node.textContent = dictionary[key];
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((node) => {
    const key = node.dataset.i18nPlaceholder;
    if (dictionary[key]) node.placeholder = dictionary[key];
  });
  if (els.btnToggleLanguage) {
    els.btnToggleLanguage.textContent = state.locale === "en" ? "中文" : "EN";
    els.btnToggleLanguage.title = state.locale === "en"
      ? "Switch interface language to Chinese"
      : "切换界面语言为英文";
  }
}

function localDraftKey() {
  if (!state.activeBookId) return null;
  const target = state.isCreatingChapter ? "new" : (state.selectedChapterId || "none");
  return `${LOCAL_DRAFT_PREFIX}${state.activeBookId}:${target}`;
}

function saveLocalDraft() {
  const key = localDraftKey();
  if (!key) return false;
  const payload = {
    text: els.inputChapterText.value,
    title: els.inputChapterTitle.value,
    volume: els.inputVolume.value,
    order: els.inputOrder.value,
    mode: state.editMode,
    isCreating: state.isCreatingChapter,
  };
  const saved = storageSet(key, JSON.stringify(payload));
  if (els.localDraftChip) {
    els.localDraftChip.textContent = saved
      ? (state.locale === "en" ? "Local draft saved" : "本地草稿已保存")
      : (state.locale === "en" ? "Local save failed — copy or export your text" : "本地保存失败，请复制或导出正文");
    els.localDraftChip.hidden = false;
  }
  return saved;
}

function restoreLocalDraft() {
  const key = localDraftKey();
  if (!key) return false;
  const raw = storageGet(key);
  if (!raw) return false;
  let saved;
  try { saved = JSON.parse(raw); } catch { return false; }
  if (!saved || typeof saved.text !== "string") return false;
  const restored = saved.text !== els.inputChapterText.value
    || (saved.title ?? "") !== els.inputChapterTitle.value
    || (saved.volume ?? "") !== els.inputVolume.value
    || (saved.order ?? "") !== els.inputOrder.value;
  if (!restored) return false;
  els.inputChapterTitle.value = saved.title ?? els.inputChapterTitle.value;
  els.inputVolume.value = saved.volume ?? els.inputVolume.value;
  els.inputOrder.value = saved.order ?? els.inputOrder.value;
  els.inputChapterText.value = saved.text;
  if (saved.mode && ["replace", "append", "range"].includes(saved.mode) && !state.isCreatingChapter) {
    setEditModeRadio(saved.mode);
  }
  state.editorDirty = true;
  if (els.localDraftChip) {
    els.localDraftChip.textContent = state.locale === "en" ? "Local draft restored" : "已恢复本地草稿";
    els.localDraftChip.hidden = false;
  }
  return true;
}

function clearLocalDraft() {
  const key = localDraftKey();
  if (key) storageRemove(key);
  if (els.localDraftChip) els.localDraftChip.hidden = true;
}

function normalizePlainText(text) {
  return String(text ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function formatEditorText() {
  const before = els.inputChapterText.value;
  const after = normalizePlainText(before);
  if (after === before) {
    toast(state.locale === "en" ? "Text is already tidy." : "正文排版已整理。", "info");
    return;
  }
  els.inputChapterText.value = after;
  state.editorDirty = true;
  updateEditorMeta();
  saveLocalDraft();
  toast(state.locale === "en" ? "Formatting applied." : "已整理段落空行与行尾空格。", "success");
}

function toast(message, type = "info") {
  while (els.toastContainer.children.length >= 2) {
    els.toastContainer.firstElementChild.remove();
  }
  const node = document.createElement("div");
  node.className = `toast ${type}`;
  node.textContent = message;
  els.toastContainer.appendChild(node);
  setTimeout(() => {
    node.classList.add("fade-out");
    setTimeout(() => node.remove(), 220);
  }, 2600);
}

// Contract API Transport
async function apiCall(payload) {
  const reqBody = { contract: 1, ...payload };
  const started = performance.now();
  let httpStatus = 0;
  let data = null;

  try {
    const resp = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Novel-Client": CLIENT_HEADER,
      },
      body: JSON.stringify(reqBody),
    });
    httpStatus = resp.status;
    const text = await resp.text();
    try {
      data = JSON.parse(text);
    } catch {
      data = {
        contract: 1,
        status: "error",
        code: "INVALID",
        reason: `HTTP ${resp.status}: 非 JSON 响应`,
        retryable: false,
      };
    }
    if (!resp.ok && data && data.status !== "error") {
      data = {
        contract: 1,
        status: "error",
        code: "INVALID",
        reason: `HTTP ${resp.status}: ${data.reason || "请求被拒绝"}`,
        retryable: resp.status >= 500,
      };
    }
  } catch (err) {
    data = {
      contract: 1,
      status: "error",
      code: "NETWORK",
      reason: err instanceof Error ? err.message : String(err),
      retryable: true,
    };
  }

  const ms = Math.round(performance.now() - started);
  recordLog({
    time: new Date().toLocaleTimeString("zh-CN", { hour12: false }),
    op: reqBody.op,
    httpStatus,
    ms,
    req: reqBody,
    res: data,
  });
  return data;
}

function recordLog(entry) {
  state.logs.unshift(entry);
  if (state.logs.length > 80) state.logs.pop();
  els.logCount.textContent = String(state.logs.length);
  renderLogs();
}

function renderLogs() {
  if (!state.logs.length) {
    els.logList.innerHTML = `<div class="empty-hint">暂无通信记录</div>`;
    return;
  }
  els.logList.innerHTML = state.logs
    .map((item) => {
      const isErr = item.res?.status === "error";
      const ver = item.res?.version !== null && item.res?.version !== undefined ? ` · v${item.res.version}` : "";
      const statusText = isErr
        ? `error (${item.res.code || "ERR"})`
        : `${item.res?.status || "ok"}${ver}`;
      return `
        <div class="log-entry">
          <div class="log-entry-head">
            <span class="log-op">${escapeHtml(item.op)}</span>
            <span class="${isErr ? "log-status-err" : "log-status-ok"}">${escapeHtml(statusText)}</span>
            <span>HTTP ${item.httpStatus || "ERR"} · ${item.ms}ms</span>
            <span class="log-time">${escapeHtml(item.time)}</span>
          </div>
          <pre class="log-json">REQ: ${escapeHtml(JSON.stringify(item.req))}</pre>
          <pre class="log-json">RES: ${escapeHtml(JSON.stringify(item.res))}</pre>
        </div>
      `;
    })
    .join("");
}

// Line-level LCS Diff Engine
function computeLineDiff(beforeText, afterText) {
  const a = beforeText === null || beforeText === undefined ? [] : String(beforeText).split("\n");
  const b = afterText === null || afterText === undefined ? [] : String(afterText).split("\n");

  if (!a.length && !b.length) return [];
  if (!a.length) return b.map((line) => ({ type: "add", text: line }));
  if (!b.length) return a.map((line) => ({ type: "del", text: line }));

  if (a.length * b.length > 250000) {
    return [
      ...a.map((line) => ({ type: "del", text: line })),
      ...b.map((line) => ({ type: "add", text: line })),
    ];
  }

  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const out = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push({ type: "ctx", text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: "del", text: a[i] });
      i++;
    } else {
      out.push({ type: "add", text: b[j] });
      j++;
    }
  }
  while (i < m) out.push({ type: "del", text: a[i++] });
  while (j < n) out.push({ type: "add", text: b[j++] });
  return out;
}

// Record Helpers
function getOrderedChapters(bookData) {
  if (!bookData || !bookData.records) return [];
  const rows = Object.values(bookData.records).filter((r) => r.type === "chapter");
  rows.sort((x, y) => {
    const vx = x.volume ?? 1;
    const vy = y.volume ?? 1;
    if (vx !== vy) return vx - vy;
    if (x.order !== y.order) return x.order - y.order;
    return String(x.id).localeCompare(String(y.id));
  });
  return rows;
}

function getLatestChapter(id) {
  return state.latestBookData?.records?.[id] || null;
}

function getViewedChapter(id) {
  return state.bookData?.records?.[id] || null;
}

function getDeletedChapterIds(draft) {
  if (!draft || !Array.isArray(draft.changes)) return [];
  return draft.changes
    .filter((item) => !item.after && item.before && item.before.type === "chapter")
    .map((item) => item.id);
}

function rememberDraftId(bookId, draftId) {
  if (!bookId || !draftId) return;
  const list = state.draftIdsByBook.get(bookId) || [];
  const next = [draftId, ...list.filter((id) => id !== draftId)].slice(0, 30);
  state.draftIdsByBook.set(bookId, next);
}

// Conflict / Error Surface
function clearConflict() {
  state.conflict = null;
  state.lastRetryablePayload = null;
  els.conflictBanner.hidden = true;
  els.conflictBanner.innerHTML = "";
}

function showConflict(res, options = {}) {
  const code = res?.code || "INVALID";
  const info = ERROR_GUIDANCE[code] || {
    title: `操作失败（${code}）`,
    detail: res?.reason || "未知错误",
  };
  state.conflict = { code, res, options };
  state.lastRetryablePayload = res?.retryable && options.retryPayload ? options.retryPayload : null;

  const reasonText = res?.reason && res.reason !== code ? `后端说明：${res.reason}` : "";
  const retryText = res?.retryable ? "（可沿用原幂等键重试）" : "";

  const actionBtns = [];
  if (code === "STALE") {
    actionBtns.push(
      `<button type="button" class="btn btn-primary btn-xs" data-conflict-action="sync-stale">同步最新正式稿并对照差异</button>`
    );
  }
  if (state.lastRetryablePayload) {
    actionBtns.push(
      `<button type="button" class="btn btn-primary btn-xs" data-conflict-action="retry-idempotent">沿用原幂等键重试</button>`
    );
  }
  if (code === "LOCKED" && options.chapterId && getLatestChapter(options.chapterId)?.locked) {
    actionBtns.push(
      `<button type="button" class="btn btn-secondary btn-xs" data-conflict-action="unlock-chapter" data-chapter-id="${escapeHtml(options.chapterId)}">生成独立解锁提案</button>`
    );
  }
  if (code === "TERMINAL" && state.activeDraft?.draft) {
    actionBtns.push(
      `<button type="button" class="btn btn-secondary btn-xs" data-conflict-action="refresh-draft">刷新提案状态</button>`
    );
  }
  actionBtns.push(
    `<button type="button" class="btn btn-ghost btn-xs" data-conflict-action="dismiss">关闭提示</button>`
  );

  els.conflictBanner.innerHTML = `
    <div class="conflict-banner-top">
      <div>
        <span class="conflict-code">${escapeHtml(code)}</span>
        <strong>${escapeHtml(info.title)}</strong>${escapeHtml(retryText)}
        <div class="conflict-detail">
          ${escapeHtml(info.detail)}${reasonText ? ` · ${escapeHtml(reasonText)}` : ""}
        </div>
      </div>
    </div>
    <div class="conflict-actions">${actionBtns.join("")}</div>
  `;
  els.conflictBanner.hidden = false;
}

// Harness Handshake
async function handshake() {
  const res = await apiCall({ op: "hello" });
  if (res.status === "error") {
    state.harness = null;
    els.harnessPill.className = "harness-pill error";
    els.harnessPillText.textContent = `连接失败 (${res.code})`;
    els.globalBanner.className = "global-banner error";
    els.globalBanner.innerHTML = `<span>无法协商契约（${escapeHtml(res.code)}）：${escapeHtml(res.reason)}</span>`;
    els.globalBanner.hidden = false;
    return false;
  }

  state.harness = res;
  const caps = res.capabilities || {};
  const degraded = res.degraded || [];
  const confirmOk = caps.confirm === true;

  if (!confirmOk) {
    els.harnessPill.className = "harness-pill degraded";
    els.harnessPillText.textContent = "contract:1 · 确认关闭";
    els.globalBanner.className = "global-banner";
    els.globalBanner.innerHTML = `<span>当前模式：<code>${escapeHtml(res.mode)}</code>，范围：<code>${escapeHtml(String(res.scope))}</code>。作者确认能力未开启（<code>confirm=false</code>），提案仅可停留在待审状态。</span>`;
    els.globalBanner.hidden = false;
  } else {
    els.harnessPill.className = "harness-pill ok";
    els.harnessPillText.textContent = `contract:1 · ${res.mode || "poll"} · 确认就绪`;
    els.globalBanner.hidden = true;
  }

  els.harnessPill.title = `协议: contract ${res.contract}\n模式: ${res.mode}\n范围: ${JSON.stringify(res.scope)}\n能力: ${JSON.stringify(caps)}\n降级项: ${degraded.join(", ") || "无"}`;
  renderProposal();
  return true;
}

// Books Management
async function loadBooks(keepSelection = true, context = null) {
  const seq = context?.seq ?? state.bookSwitchSeq;
  const bookId = context?.bookId ?? state.activeBookId;
  const res = await apiCall({ op: "list" });
  if (seq !== state.bookSwitchSeq) return false;
  if (keepSelection && bookId && state.activeBookId !== bookId) return false;
  if (res.status === "error") {
    els.bookList.innerHTML = `<div class="empty-hint">加载失败：${escapeHtml(res.code)} - ${escapeHtml(res.reason)}</div>`;
    showConflict(res);
    return;
  }
  state.books = res.books || [];
  state.references = res.references || [];
  renderBookList();
  renderReferencePickers();

  if (keepSelection && bookId) {
    const stillExists = state.books.some((b) => b.book === bookId);
    if (!stillExists) {
      resetBookContext();
    }
  }
  return true;
}

function resetBookContext() {
  state.activeBookId = null;
  state.latestVersion = 0;
  state.viewedVersion = 0;
  state.bookData = null;
  state.latestBookData = null;
  state.selectedChapterId = null;
  state.isCreatingChapter = false;
  state.editorDirty = false;
  state.drafts = [];
  state.tasks = [];
  state.activeTask = null;
  state.activeDraft = null;
  state.deleteConfirmSet.clear();
  state.changeSelectionDraft = null;
  state.selectedChangeIds.clear();
  state.staleCompare = null;
  state.searchResults = null;
  state.bible.selectedId = null;
  state.bible.isCreating = false;
  state.bible.impact = null;
  state.renderResult = null;
  state.exportPackage = null;
  state.analysis = createEmptyAnalysisState();
  state.wizardState = createEmptyWizardState();
  state.legacy = createEmptyLegacyState();
  state.researchResult = null;
  clearConflict();
  renderAll();
}

function hydrateWizardFromBook(openRes) {
  const wiz = openRes?.wizard;
  if (wiz && typeof wiz === "object") {
    state.wizardState = {
      mode: wiz.mode === "free" ? "free" : "guided",
      inspiration: typeof wiz.inspiration === "string" ? wiz.inspiration : "",
      references: Array.isArray(wiz.references) ? [...wiz.references] : [],
      candidates: Array.isArray(wiz.candidates) ? wiz.candidates.map((c) => ({ ...c })) : [],
      selected: wiz.selected || null,
      draft: wiz.draft && typeof wiz.draft === "object" ? { ...wiz.draft } : {},
    };
  } else {
    state.wizardState = createEmptyWizardState();
  }
}

async function selectBook(bookId, opts = {}) {
  const { preserveDraftId = null, preserveChapterId = null, switchToReadback = false } = opts;
  const seq = ++state.bookSwitchSeq;
  const isSwitching = state.activeBookId !== bookId;

  if (isSwitching) {
    // Strict cross-book isolation: clear every piece of previous book UI state
    state.activeBookId = bookId;
    state.latestVersion = 0;
    state.viewedVersion = 0;
    state.bookData = null;
    state.latestBookData = null;
    state.selectedChapterId = null;
    state.isCreatingChapter = false;
    state.editorDirty = false;
    state.drafts = [];
    state.tasks = [];
    state.activeTask = null;
    state.activeDraft = null;
    state.deleteConfirmSet.clear();
    state.changeSelectionDraft = null;
    state.selectedChangeIds.clear();
    state.staleCompare = null;
    state.searchResults = null;
    state.bible.selectedId = null;
    state.bible.isCreating = false;
    state.bible.impact = null;
    state.renderResult = null;
    state.exportPackage = null;
    state.analysis = createEmptyAnalysisState();
    state.wizardState = createEmptyWizardState();
    state.legacy = createEmptyLegacyState();
    state.researchResult = null;
    els.inputSearchKeyword.value = "";
    clearConflict();
    renderAll();
  }

  const openRes = await apiCall({ op: "open", book: bookId, params: {} });
  if (seq !== state.bookSwitchSeq) return;

  if (openRes.status === "error") {
    showConflict(openRes);
    return;
  }

  state.latestVersion = openRes.version;
  state.viewedVersion = openRes.version;
  state.latestBookData = openRes;
  state.bookData = openRes;
  state.renderResult = null;
  state.exportPackage = null;
  hydrateWizardFromBook(openRes);

  const listItem = state.books.find((b) => b.book === bookId);
  if (listItem) listItem.version = openRes.version;

  const chapters = getOrderedChapters(openRes);
  if (preserveChapterId && openRes.records[preserveChapterId]?.type === "chapter") {
    state.selectedChapterId = preserveChapterId;
    state.isCreatingChapter = false;
  } else if (!isSwitching && state.selectedChapterId && openRes.records[state.selectedChapterId]) {
    // Keep existing selection
  } else if (chapters.length > 0) {
    state.selectedChapterId = chapters[0].id;
    state.isCreatingChapter = false;
  } else {
    state.selectedChapterId = null;
    state.isCreatingChapter = false;
  }

  if (isSwitching || !state.editorDirty) {
    loadEditorFromSelectedChapter();
  }

  if (switchToReadback) {
    switchCenterTab("readback");
  }
  renderAll();
  await refreshKnownDrafts(bookId, seq, preserveDraftId);
  await refreshTasks(bookId, seq);

  if (state.activeNavTab === "search") {
    await runOfficialSearch();
  }
  if (state.activeCenterTab === "render") {
    await runBackendRender();
  }
}

async function openHistoricalVersion(version) {
  if (!state.activeBookId) return;
  const seq = state.bookSwitchSeq;
  const res = await apiCall({
    op: "open",
    book: state.activeBookId,
    params: { version },
  });
  if (seq !== state.bookSwitchSeq) return;
  if (res.status === "error") {
    showConflict(res);
    return;
  }
  state.viewedVersion = res.version;
  state.bookData = res;
  state.renderResult = null;
  state.exportPackage = null;
  state.bible.impact = null;
  if (res.version === state.latestVersion) {
    state.latestBookData = res;
  }

  const chapters = getOrderedChapters(res);
  if (!state.selectedChapterId || !res.records[state.selectedChapterId]) {
    state.selectedChapterId = chapters[0]?.id || null;
  }
  renderAll();
  if (state.activeNavTab === "search") {
    await runOfficialSearch();
  }
  if (state.activeCenterTab === "render") {
    await runBackendRender();
  }
}

async function refreshKnownDrafts(bookId, seq, preferredDraftId = null) {
  const listing = await apiCall({ op: "drafts", book: bookId, params: { limit: 100 } });
  if (seq !== state.bookSwitchSeq) return;
  if (listing.status === "error") {
    showConflict(listing);
    return;
  }
  state.drafts = listing.drafts || [];

  let activeId = null;
  if (preferredDraftId) {
    activeId = preferredDraftId;
  } else if (state.activeDraft) {
    activeId = state.drafts.some((d) => d.draft === state.activeDraft.draft)
      ? state.activeDraft.draft
      : null;
  }
  if (!activeId) {
    activeId = state.drafts.find((d) => d.status === "pending")?.draft
      || state.drafts[0]?.draft || null;
  }

  if (activeId) {
    const full = await apiCall({ op: "draft", book: bookId, params: { draft: activeId } });
    if (seq !== state.bookSwitchSeq) return;
    if (full.status === "error") {
      state.activeDraft = null;
      showConflict(full);
    } else {
      state.activeDraft = full;
      if (!state.drafts.some((d) => d.draft === full.draft)) {
        state.drafts.unshift(full);
      }
    }
  } else {
    state.activeDraft = null;
  }

  state.deleteConfirmSet.clear();
  renderDraftHistory();
  renderProposal();
  renderComparePickers();
}

// F07 DSH → Web Client-Side Hash Deep-Linking (#book=<bookId>&draft=<draftId>)
function parseLocationHash(hashStr) {
  const raw = typeof hashStr === "string"
    ? hashStr
    : (typeof window !== "undefined" && window.location && typeof window.location.hash === "string"
      ? window.location.hash
      : "");
  const cleaned = raw.startsWith("#") ? raw.slice(1) : raw;
  if (!cleaned) return { bookId: null, draftId: null };
  try {
    const params = new URLSearchParams(cleaned);
    const bookId = (params.get("book") || "").trim() || null;
    const draftId = (params.get("draft") || "").trim() || null;
    return { bookId, draftId };
  } catch {
    return { bookId: null, draftId: null };
  }
}

async function applyHashDeepLink(hashStr) {
  const { bookId, draftId } = parseLocationHash(hashStr);
  if (!bookId) return false;

  if (state.activeBookId === bookId && state.bookData) {
    if (draftId) {
      const context = captureBookContext(bookId);
      const res = await apiCall({ op: "draft", book: bookId, params: { draft: draftId } });
      if (!isCurrentBookContext(context)) return true;
      if (res.status === "error") {
        showConflict(res);
        return true;
      }
      rememberDraftId(bookId, res.draft);
      state.activeDraft = res;
      state.deleteConfirmSet.clear();
      const idx = state.drafts.findIndex((d) => d.draft === res.draft);
      if (idx >= 0) state.drafts[idx] = res;
      else state.drafts.unshift(res);
      renderDraftHistory();
      renderProposal();
      toast(
        state.locale === "en"
          ? `Opened draft ${shortId(res.draft)} from link — verify diff before approving or rejecting.`
          : `已按链接定位提案 ${shortId(res.draft)}，请人工核对差异后决定批准或拒绝。`,
        "info"
      );
    }
    return true;
  }

  await selectBook(bookId, { preserveDraftId: draftId });
  if (state.activeBookId === bookId && state.bookData) {
    toast(
      state.locale === "en"
        ? `Opened book ${shortId(bookId)}${draftId ? ` & draft ${shortId(draftId)}` : ""} from link.`
        : `已按链接定位作品 ${shortId(bookId)}${draftId ? ` 与提案 ${shortId(draftId)}` : ""}，绝不自动审批。`,
      "info"
    );
  }
  return true;
}

async function refreshTasks(bookId, seq) {
  const listing = await apiCall({ op: "tasks", book: bookId, params: { limit: 100 } });
  if (seq !== state.bookSwitchSeq) return;
  if (listing.status === "error") {
    showConflict(listing);
    return;
  }
  state.tasks = listing.tasks || [];
  const activeId = state.activeTask?.task;
  const selected = state.tasks.find((task) => task.task === activeId)
    || state.tasks.find((task) => ["running", "paused", "stale"].includes(task.status))
    || state.tasks[0]
    || null;
  state.activeTask = selected && activeId === selected.task
    ? { ...state.activeTask, ...selected }
    : selected;
  renderTaskHistory();
}

function renderTaskHistory() {
  els.taskListCount.textContent = String(state.tasks.length);
  if (!state.tasks.length) {
    els.taskHistoryList.innerHTML = `<div class="empty-hint">暂无创作任务</div>`;
    els.taskRecoveryDetail.hidden = true;
    els.taskRecoveryDetail.textContent = "";
    return;
  }
  els.taskHistoryList.innerHTML = state.tasks.map((task) => {
    const active = state.activeTask?.task === task.task;
    const totalSteps = task.total_steps ?? task.route?.length ?? 0;
    const terminal = ["pending", "completed", "rejected", "superseded", "cancelled"].includes(task.status);
    const progress = terminal ? totalSteps : Math.min(task.step + 1, totalSteps);
    return `
      <button type="button" class="draft-history-item ${active ? "active" : ""}" data-task-id="${escapeHtml(task.task)}">
        <span>
          <code>${escapeHtml(shortId(task.task, 10))}</code>
          <span class="draft-item-ver">${escapeHtml(task.role || "已结束")} · ${progress}/${totalSteps}</span>
        </span>
        <span class="status-badge ${escapeHtml(task.status)}">${escapeHtml(task.status)}</span>
      </button>
    `;
  }).join("");

  const task = state.activeTask;
  if (!task) {
    els.taskRecoveryDetail.hidden = true;
    return;
  }
  els.taskRecoveryDetail.hidden = false;
  const totalSteps = task.total_steps ?? task.route?.length ?? 0;
  const lines = [
    `任务 ${task.task}`,
    `状态：${task.status}；当前角色：${task.role || "已结束"}；进度：${task.step}/${totalSteps}`,
    `目标章节：${task.target || "—"}${task.goal ? `；目标：${task.goal}` : ""}`,
  ];
  if (task.assistant) {
    const skillCount = Array.isArray(task.assistant.skills) ? task.assistant.skills.length : 0;
    lines.push(`当前助手：${task.assistant.name || task.role}（模型：${task.assistant.model || "—"}，Skill：${skillCount}）`);
  }
  if (task.usage) {
    lines.push(`已知用量：整次 ${task.usage.task_known ?? 0} / 当章 ${task.usage.chapter_known ?? 0} / 未知 ${task.usage.unknown ?? 0}`);
  }
  if (task.failure) lines.push(`失败原因：${task.failure}`);
  if (task.budget_exceeded) lines.push(`触发预算限额：${JSON.stringify(task.budget_exceeded)}`);
  if (task.draft) lines.push(`关联草稿：${task.draft}`);
  lines.push(`可执行下一步：${(task.next || []).join("、") || "无"}`);
  lines.push("Web 仅提供只读恢复信息（model=false, resume=false）；请用 DSH/本地 CLI 的 checkpoint 获取最新票据后继续、取消或处理草稿。");
  els.taskRecoveryDetail.textContent = lines.join("\n");
}

// Official Version Search (uses allowed op: "search")
async function runOfficialSearch(e) {
  if (e) e.preventDefault();
  if (!state.activeBookId) return;

  const context = captureBookContext();
  const keyword = els.inputSearchKeyword.value.trim();
  const params = { version: state.viewedVersion };
  if (keyword) params.keyword = keyword;

  els.searchMeta.textContent = `正在检索正式版 v${state.viewedVersion}…`;
  const res = await apiCall({
    op: "search",
    book: context.bookId,
    params,
  });
  if (!isCurrentBookContext(context)) return;

  if (res.status === "error") {
    els.searchMeta.textContent = `检索失败 (${res.code})`;
    els.searchResultList.innerHTML = `<div class="empty-hint">${escapeHtml(res.reason)}</div>`;
    return;
  }

  state.searchResults = res;
  renderSearchResults();
}

function renderSearchResults() {
  if (!state.activeBookId) {
    els.searchResultList.innerHTML = `<div class="empty-hint">请先选择作品</div>`;
    return;
  }
  const res = state.searchResults;
  if (!res) {
    els.searchMeta.textContent = `检索范围：正式版 v${state.viewedVersion}（仅正式记录）`;
    els.searchResultList.innerHTML = `<div class="empty-hint">输入关键词或点击「检索」查询正式版记录</div>`;
    return;
  }

  const records = res.records || [];
  const omitted = res.omitted || [];
  els.searchMeta.textContent = `正式版 v${res.version}：命中 ${records.length} 条${omitted.length ? `（超预算省略 ${omitted.length} 条）` : ""}`;

  if (!records.length) {
    els.searchResultList.innerHTML = `<div class="empty-hint">无匹配正式记录</div>`;
    return;
  }

  els.searchResultList.innerHTML = records
    .map((rec) => {
      const typeLabel = RECORD_TYPE_LABELS[rec.type] || rec.type;
      const extra = rec.source ? `来源章: ${rec.source}` : rec.type === "chapter" ? `第${rec.volume ?? 1}卷 · 第${rec.order}章` : "";
      const attrs = rec.type === "chapter"
        ? `data-search-chapter-id="${escapeHtml(rec.id)}" data-search-record-id="${escapeHtml(rec.id)}" data-search-record-type="${escapeHtml(rec.type)}"`
        : `data-search-record-id="${escapeHtml(rec.id)}" data-search-record-type="${escapeHtml(rec.type)}"`;
      return `
        <button type="button" class="record-item" ${attrs}>
          <div class="record-item-head">
            <span class="record-type-tag">${escapeHtml(typeLabel)}</span>
            <code>${escapeHtml(rec.id)}</code>
          </div>
          ${extra ? `<div class="record-extra">${escapeHtml(extra)}</div>` : ""}
          <div class="record-item-text">${escapeHtml(rec.text || "")}</div>
        </button>
      `;
    })
    .join("");
}

// Create Book Modal
function openCreateBookModal() {
  els.createBookError.hidden = true;
  els.createBookError.textContent = "";
  els.inputBookTitle.value = "";
  els.inputBookGenre.value = "幻想";
  els.createBookModal.hidden = false;
  els.inputBookTitle.focus();
}

function closeCreateBookModal() {
  els.createBookModal.hidden = true;
}

async function handleCreateBookSubmit(e) {
  e.preventDefault();
  const title = els.inputBookTitle.value.trim();
  const genre = els.inputBookGenre.value.trim() || "其他";
  if (!title) {
    els.createBookError.textContent = "请输入作品名称。";
    els.createBookError.hidden = false;
    return;
  }

  els.btnConfirmCreateBook.disabled = true;
  const res = await apiCall({
    op: "create",
    base: 0,
    key: genKey(),
    params: { title, genre },
  });
  els.btnConfirmCreateBook.disabled = false;

  if (res.status === "error") {
    els.createBookError.textContent = `${res.code}: ${res.reason}`;
    els.createBookError.hidden = false;
    return;
  }

  closeCreateBookModal();
  toast(`已创建作品《${res.title}》（ID: ${shortId(res.book)}）`, "success");
  await loadBooks(false);
  await selectBook(res.book);
  startNewChapterMode();
}

// Chapter Editor State Management
function suggestNextChapterDefaults() {
  const chapters = getOrderedChapters(state.latestBookData);
  const last = chapters[chapters.length - 1];
  const volume = last ? (last.volume ?? 1) : 1;
  const sameVolOrders = chapters
    .filter((c) => (c.volume ?? 1) === volume)
    .map((c) => c.order);
  const order = sameVolOrders.length ? Math.max(...sameVolOrders) + 1 : 1;

  const existingIds = new Set(Object.keys(state.latestBookData?.records || {}));
  let suffix = order;
  let id = `ch-${volume}-${suffix}`;
  while (existingIds.has(id)) {
    suffix++;
    id = `ch-${volume}-${suffix}`;
  }
  return { id, volume, order, title: `第${order}章 ` };
}

function startNewChapterMode() {
  if (!state.activeBookId) return;
  state.isCreatingChapter = true;
  state.selectedChapterId = null;
  state.editMode = "replace";
  state.editorDirty = false;
  clearConflict();

  const defaults = suggestNextChapterDefaults();
  els.inputChapterId.value = defaults.id;
  els.inputChapterId.readOnly = false;
  els.inputVolume.value = String(defaults.volume);
  els.inputOrder.value = String(defaults.order);
  els.inputChapterTitle.value = defaults.title;
  els.inputChapterText.value = "";

  setEditModeRadio("replace");
  restoreLocalDraft();
  updateRangePreview();
  updateEditorMeta();
  switchCenterTab("editor");
  renderAll();
  els.inputChapterTitle.focus();
}

function selectChapter(chapterId) {
  state.selectedChapterId = chapterId;
  state.isCreatingChapter = false;
  state.editMode = "replace";
  state.editorDirty = false;
  state.staleCompare = null;
  clearConflict();
  loadEditorFromSelectedChapter();
  renderAll();
}

function loadEditorFromSelectedChapter() {
  const ch = getLatestChapter(state.selectedChapterId);
  if (!ch) return;
  els.inputChapterId.value = ch.id;
  els.inputChapterId.readOnly = true;
  els.inputVolume.value = String(ch.volume ?? 1);
  els.inputOrder.value = String(ch.order);
  els.inputChapterTitle.value = ch.title ?? "";

  setEditModeRadio("replace");
  state.editMode = "replace";
  els.inputChapterText.value = ch.text ?? "";
  els.officialRangePicker.value = ch.text ?? "";
  els.inputSpanStart.value = "0";
  els.inputSpanEnd.value = String(Math.min(10, (ch.text || "").length));
  state.editorDirty = false;
  updateRangePreview();
  updateEditorMeta();
  if (restoreLocalDraft()) {
    updateRangePreview();
    updateEditorMeta();
  }
}

function setEditModeRadio(mode) {
  state.editMode = mode;
  document.querySelectorAll('input[name="editMode"]').forEach((radio) => {
    radio.checked = radio.value === mode;
  });
}

function handleEditModeChange(newMode) {
  const ch = getLatestChapter(state.selectedChapterId);
  state.editMode = newMode;
  if (!ch) return;

  if (newMode === "replace") {
    els.editorTextLabel.textContent = "候选正文（整章替换）";
    els.inputChapterText.placeholder = "输入完整章节正文……";
    els.inputChapterText.value = ch.text ?? "";
  } else if (newMode === "append") {
    els.editorTextLabel.textContent = "续写内容（将追加到正式稿末尾）";
    els.inputChapterText.placeholder = "输入要追加到当前正式稿末尾的新段落……";
    els.inputChapterText.value = "";
  } else if (newMode === "range") {
    els.editorTextLabel.textContent = "局部替换文本（将替换上方选定区间）";
    els.inputChapterText.placeholder = "输入用于替换 [起始位置, 结束位置) 区间的新文本……";
    els.officialRangePicker.value = ch.text ?? "";
    const textLen = (ch.text || "").length;
    const start = Math.max(0, Math.min(Number(els.inputSpanStart.value) || 0, textLen));
    const end = Math.max(start, Math.min(Number(els.inputSpanEnd.value) || textLen, textLen));
    els.inputSpanStart.value = String(start);
    els.inputSpanEnd.value = String(end);
    els.inputChapterText.value = (ch.text || "").slice(start, end);
    updateRangePreview();
  }
  renderEditorControls();
  updateEditorMeta();
}

function updateRangePreview() {
  const ch = getLatestChapter(state.selectedChapterId);
  const official = ch?.text || "";
  const len = official.length;
  els.rangeMetaHint.textContent = `正式稿共 ${len} 字（合法范围 0..${len}）`;

  const start = parseInt(els.inputSpanStart.value, 10);
  const end = parseInt(els.inputSpanEnd.value, 10);
  if (Number.isNaN(start) || Number.isNaN(end) || start < 0 || end < start || end > len) {
    els.rangeSelectedSlice.textContent = `区间无效：需满足 0 ≤ 起始 ≤ 结束 ≤ ${len}`;
    els.rangeSelectedSlice.classList.add("invalid");
    return;
  }
  els.rangeSelectedSlice.classList.remove("invalid");
  const slice = official.slice(start, end);
  els.rangeSelectedSlice.textContent =
    start === end
      ? `将在第 ${start} 字处插入新文本（不删除原有字符）`
      : `待替换原文 [${start}, ${end})（${end - start} 字）：「${slice}」`;
}

function updateEditorMeta() {
  const text = els.inputChapterText.value;
  els.editorCharCount.textContent = `${text.length} 字`;
  els.editorDirtyChip.hidden = !state.editorDirty;
  els.editorBaselineChip.textContent = `提交基线：v${state.latestVersion}`;
}

function buildCurrentChapterPatch() {
  const id = els.inputChapterId.value.trim();
  const volume = parseInt(els.inputVolume.value, 10);
  const order = parseInt(els.inputOrder.value, 10);
  const title = els.inputChapterTitle.value;
  const text = els.inputChapterText.value;

  if (!id) throw new Error("请填写章节记录 ID。");
  if (!Number.isInteger(volume) || volume < 1) throw new Error("卷号必须为正整数。");
  if (!Number.isInteger(order) || order < 1) throw new Error("章序必须为正整数。");
  if (!text.trim()) throw new Error("正文内容不能为空白。");

  const existing = getLatestChapter(id);

  if (state.isCreatingChapter || !existing) {
    const patch = { id, type: "chapter", volume, order, text };
    if (title.trim()) patch.title = title.trim();
    return patch;
  }

  if (state.editMode === "replace") {
    const patch = { id, type: "chapter", volume, order, text };
    if (title.trim() || existing.title !== undefined) {
      patch.title = title.trim();
    }
    return patch;
  }

  if (state.editMode === "append") {
    const patch = { id, mode: "append", text };
    if (volume !== (existing.volume ?? 1)) patch.volume = volume;
    if (order !== existing.order) patch.order = order;
    if (title.trim() !== (existing.title ?? "")) patch.title = title.trim();
    return patch;
  }

  // range mode
  const start = parseInt(els.inputSpanStart.value, 10);
  const end = parseInt(els.inputSpanEnd.value, 10);
  const maxLen = (existing.text || "").length;
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || end > maxLen) {
    throw new Error(`局部替换区间 [${start}, ${end}) 越界，合法范围为 0..${maxLen}。`);
  }
  const patch = { id, mode: "range", span: [start, end], text };
  if (volume !== (existing.volume ?? 1)) patch.volume = volume;
  if (order !== existing.order) patch.order = order;
  if (title.trim() !== (existing.title ?? "")) patch.title = title.trim();
  return patch;
}

async function submitProposePayload(reqPayload, chapterId, localTextSnapshot) {
  const context = captureBookContext(reqPayload.book);
  els.btnSubmitProposal.disabled = true;
  const res = await apiCall(reqPayload);
  els.btnSubmitProposal.disabled = false;
  if (!isCurrentBookContext(context)) return;

  if (res.status === "error") {
    showConflict(res, {
      chapterId,
      localTextSnapshot,
      retryPayload: reqPayload,
    });
    if (res.code === "STALE") {
      toast("基线已过期（STALE），请先同步最新正式稿", "error");
    }
    return;
  }

  clearConflict();
  state.editorDirty = false;
  clearLocalDraft();
  state.activeDraft = res;
  state.deleteConfirmSet.clear();
  rememberDraftId(context.bookId, res.draft);

  toast(`已生成待审提案（${shortId(res.draft)}），请在右侧核对差异后明确批准或拒绝。`, "success");
  await refreshKnownDrafts(context.bookId, context.seq, res.draft);
  if (!isCurrentBookContext(context)) return;
  renderAll();
}

async function handleSubmitProposal(e) {
  e.preventDefault();
  if (!state.activeBookId) return;
  clearConflict();

  let patch;
  try {
    patch = buildCurrentChapterPatch();
  } catch (err) {
    showConflict({ code: "INVALID", reason: err.message, retryable: false });
    return;
  }

  const reqPayload = {
    op: "propose",
    book: state.activeBookId,
    base: state.latestVersion,
    key: genKey(),
    params: { changes: [patch] },
  };
  await submitProposePayload(reqPayload, patch.id, els.inputChapterText.value);
}

async function proposeLockToggle(chapterId, lockValue) {
  if (!state.activeBookId) return;
  clearConflict();
  const context = captureBookContext();
  const reqPayload = {
    op: "propose",
    book: context.bookId,
    base: state.latestVersion,
    key: genKey(),
    params: { changes: [{ id: chapterId, locked: lockValue }] },
  };
  const res = await apiCall(reqPayload);
  if (!isCurrentBookContext(context)) return;
  if (res.status === "error") {
    showConflict(res, { chapterId, retryPayload: reqPayload });
    return;
  }
  state.activeDraft = res;
  state.deleteConfirmSet.clear();
  rememberDraftId(context.bookId, res.draft);
  toast(lockValue ? "已生成锁定章节提案，请在右侧审批。" : "已生成独立解锁提案，请在右侧审批。", "success");
  await refreshKnownDrafts(context.bookId, context.seq, res.draft);
  if (!isCurrentBookContext(context)) return;
  renderAll();
}

async function proposeDeleteChapter(chapterId) {
  if (!state.activeBookId) return;
  clearConflict();
  const context = captureBookContext();
  const reqPayload = {
    op: "propose",
    book: context.bookId,
    base: state.latestVersion,
    key: genKey(),
    params: { changes: [{ id: chapterId, delete: true }] },
  };
  const res = await apiCall(reqPayload);
  if (!isCurrentBookContext(context)) return;
  if (res.status === "error") {
    showConflict(res, { chapterId, retryPayload: reqPayload });
    return;
  }
  state.activeDraft = res;
  state.deleteConfirmSet.clear();
  rememberDraftId(context.bookId, res.draft);
  toast("已生成删章待审提案，批准前须在右侧勾选二次确认。", "warn");
  await refreshKnownDrafts(context.bookId, context.seq, res.draft);
  if (!isCurrentBookContext(context)) return;
  renderAll();
}

// Explicit Author Decision Handlers (NO Auto-Approval!)
async function executeApprove(reqPayload, draft) {
  if (!hasCompleteDraftSelection(draft)) {
    toast("部分变更未勾选，已阻止整稿批准；请先生成关联新稿。", "warn");
    return;
  }
  const context = captureBookContext(reqPayload.book);
  els.btnApproveDraft.disabled = true;
  els.btnRejectDraft.disabled = true;
  els.btnRewriteDraft.disabled = true;

  const res = await apiCall(reqPayload);
  if (!isCurrentBookContext(context)) return;

  if (res.status === "error") {
    if (res.code === "STALE" || res.code === "TERMINAL") {
      const latestOpen = await apiCall({ op: "open", book: context.bookId, params: {} });
      if (!isCurrentBookContext(context)) return;
      if (latestOpen.status !== "error") {
        const wasViewingLatest = state.viewedVersion === state.latestVersion;
        state.latestVersion = latestOpen.version;
        state.latestBookData = latestOpen;
        if (wasViewingLatest) {
          state.viewedVersion = latestOpen.version;
          state.bookData = latestOpen;
        }
      }
      await refreshKnownDrafts(context.bookId, context.seq, draft.draft);
      if (!isCurrentBookContext(context)) return;
    }
    showConflict(res, { draft, retryPayload: reqPayload });
    renderAll();
    return;
  }

  const firstChangedChapter = (draft.changes || []).find(
    (c) => c.after && c.after.type === "chapter"
  );

  toast(`提案已批准！正式稿已更新至 v${res.version}，正在回读最新正式稿。`, "success");
  state.editorDirty = false;
  state.staleCompare = null;

  await loadBooks(true, context);
  if (!isCurrentBookContext(context)) return;
  await selectBook(context.bookId, {
    preserveDraftId: draft.draft,
    preserveChapterId: firstChangedChapter?.id || state.selectedChapterId,
    switchToReadback: Boolean(firstChangedChapter),
  });
}

function hasCompleteDraftSelection(draft) {
  const changes = draft?.changes || [];
  return changes.length > 0 && changes.every((item) => state.selectedChangeIds.has(item.id));
}

async function handleApproveDraft() {
  const draft = state.activeDraft;
  if (!draft || !state.activeBookId) return;
  clearConflict();
  ensureRewriteSelection(draft);
  if (!hasCompleteDraftSelection(draft)) {
    toast("当前仅勾选了部分变更。请先生成关联新稿，再核对并批准，不能按原稿整稿批准。", "warn");
    return;
  }

  const deletedChapterIds = getDeletedChapterIds(draft);
  const confirmDelete = Array.from(state.deleteConfirmSet);

  const params = {
    draft: draft.draft,
    preview: draft.preview,
  };
  if (deletedChapterIds.length > 0 && confirmDelete.length > 0) {
    params.confirm_delete = confirmDelete;
  }

  const reqPayload = {
    op: "approve",
    book: state.activeBookId,
    base: draft.base,
    key: genKey(),
    params,
  };
  await executeApprove(reqPayload, draft);
}

async function executeReject(reqPayload, draft) {
  const context = captureBookContext(reqPayload.book);
  els.btnApproveDraft.disabled = true;
  els.btnRejectDraft.disabled = true;
  els.btnRewriteDraft.disabled = true;

  const res = await apiCall(reqPayload);
  if (!isCurrentBookContext(context)) return;

  if (res.status === "error") {
    if (res.code === "STALE" || res.code === "TERMINAL") {
      const latestOpen = await apiCall({ op: "open", book: context.bookId, params: {} });
      if (!isCurrentBookContext(context)) return;
      if (latestOpen.status !== "error") {
        const wasViewingLatest = state.viewedVersion === state.latestVersion;
        state.latestVersion = latestOpen.version;
        state.latestBookData = latestOpen;
        if (wasViewingLatest) {
          state.viewedVersion = latestOpen.version;
          state.bookData = latestOpen;
        }
      }
      await refreshKnownDrafts(context.bookId, context.seq, draft.draft);
      if (!isCurrentBookContext(context)) return;
    }
    showConflict(res, { draft, retryPayload: reqPayload });
    renderAll();
    return;
  }

  toast(`已拒绝提案（${shortId(draft.draft)}），正式稿保持 v${res.version} 未受影响。`, "info");

  await selectBook(context.bookId, {
    preserveDraftId: draft.draft,
    preserveChapterId: state.selectedChapterId,
  });
}

async function handleRejectDraft() {
  const draft = state.activeDraft;
  if (!draft || !state.activeBookId) return;
  clearConflict();

  const reqPayload = {
    op: "reject",
    book: state.activeBookId,
    base: draft.base,
    key: genKey(),
    params: {
      draft: draft.draft,
      preview: draft.preview,
    },
  };
  await executeReject(reqPayload, draft);
}

async function handleRewriteDraft() {
  const draft = state.activeDraft;
  if (!draft || !state.activeBookId) return;
  const selected = (draft.changes || []).filter((item) => state.selectedChangeIds.has(item.id));
  if (!selected.length) {
    toast("请至少勾选一项要保留的变更，再生成关联新稿。", "warn");
    return;
  }
  clearConflict();

  // rewrite 接收相对正式稿的完整新 changes；未勾选的差异项自然被舍弃。
  const changes = selected.map((item) => (item.after ? item.after : { id: item.id, delete: true }));
  const context = captureBookContext();
  const reqPayload = {
    op: "rewrite",
    book: context.bookId,
    base: draft.base,
    key: genKey(),
    params: {
      draft: draft.draft,
      preview: draft.preview,
      changes,
    },
  };
  const res = await apiCall(reqPayload);
  if (!isCurrentBookContext(context)) return;
  if (res.status === "error") {
    showConflict(res, { draft, retryPayload: reqPayload });
    renderAll();
    return;
  }

  state.activeDraft = res;
  state.deleteConfirmSet.clear();
  state.changeSelectionDraft = null;
  state.selectedChangeIds.clear();
  rememberDraftId(context.bookId, res.draft);
  toast(`已生成关联新稿 ${shortId(res.draft)}（原稿保留为 superseded）。`, "success");
  await refreshKnownDrafts(context.bookId, context.seq, res.draft);
  if (!isCurrentBookContext(context)) return;
  renderAll();
}

async function handleRollbackToVersion() {
  if (!state.activeBookId || state.viewedVersion === state.latestVersion) return;
  clearConflict();
  const targetVersion = state.viewedVersion;
  const context = captureBookContext();
  const reqPayload = {
    op: "rollback",
    book: context.bookId,
    base: state.latestVersion,
    key: genKey(),
    params: { version: targetVersion },
  };
  const res = await apiCall(reqPayload);
  if (!isCurrentBookContext(context)) return;
  if (res.status === "error") {
    showConflict(res, { retryPayload: reqPayload });
    renderAll();
    return;
  }
  state.activeDraft = res;
  state.deleteConfirmSet.clear();
  state.changeSelectionDraft = null;
  state.selectedChangeIds.clear();
  rememberDraftId(context.bookId, res.draft);
  toast(`已基于历史版本 v${targetVersion} 生成回滚待审稿，请核对差异后批准或拒绝。`, "success");
  await refreshKnownDrafts(context.bookId, context.seq, res.draft);
  if (!isCurrentBookContext(context)) return;
  renderAll();
}

async function handleRebaseDraft() {
  const draft = state.activeDraft;
  if (!draft || !state.activeBookId || draft.status !== "pending") return;
  clearConflict();
  const context = captureBookContext();
  const reqPayload = {
    op: "rebase",
    book: context.bookId,
    base: state.latestVersion,
    key: genKey(),
    params: { draft: draft.draft, preview: draft.preview },
  };
  const res = await apiCall(reqPayload);
  if (!isCurrentBookContext(context)) return;
  if (res.status === "error") {
    showConflict(res, { draft, retryPayload: reqPayload });
    renderAll();
    return;
  }
  state.activeDraft = res;
  state.deleteConfirmSet.clear();
  state.changeSelectionDraft = null;
  state.selectedChangeIds.clear();
  rememberDraftId(context.bookId, res.draft);
  toast(`已按正式版 v${state.latestVersion} 重制，生成关联新稿 ${shortId(res.draft)}；原稿保留为 superseded。`, "success");
  await refreshKnownDrafts(context.bookId, context.seq, res.draft);
  if (!isCurrentBookContext(context)) return;
  renderAll();
}

function loadDraftToEditor(draft) {
  if (!draft) return;
  const chapterChange = (draft.changes || []).find(
    (c) => (c.after && c.after.type === "chapter") || (c.before && c.before.type === "chapter")
  );
  if (!chapterChange || !chapterChange.after) {
    toast("该提案不含可编辑的章节正文。", "warn");
    return;
  }

  const target = chapterChange.after;
  const existsInLatest = Boolean(getLatestChapter(target.id));

  if (existsInLatest) {
    state.isCreatingChapter = false;
    state.selectedChapterId = target.id;
    els.inputChapterId.readOnly = true;
  } else {
    state.isCreatingChapter = true;
    state.selectedChapterId = null;
    els.inputChapterId.readOnly = false;
  }

  els.inputChapterId.value = target.id;
  els.inputVolume.value = String(target.volume ?? 1);
  els.inputOrder.value = String(target.order ?? 1);
  els.inputChapterTitle.value = target.title ?? "";
  setEditModeRadio("replace");
  els.inputChapterText.value = target.text ?? "";
  state.editorDirty = true;
  saveLocalDraft();

  switchCenterTab("editor");
  renderAll();
  els.inputChapterText.focus();
  toast(`已将提案 ${shortId(draft.draft)} 正文载入编辑器，可修改后基于 v${state.latestVersion} 重新生成提案。`, "info");
}

// Stale Recovery Flow (Preserves Author Work!)
async function recoverFromStale(sourceDraft = null) {
  if (!state.activeBookId) return;
  const context = captureBookContext();

  let localText = els.inputChapterText.value;
  let targetChapterId = els.inputChapterId.value.trim() || state.selectedChapterId;

  if (sourceDraft) {
    const chChange = (sourceDraft.changes || []).find(
      (c) => c.after && c.after.type === "chapter"
    );
    if (chChange) {
      targetChapterId = chChange.id;
      localText = chChange.after.text || "";
    }
  } else if (state.conflict?.options?.localTextSnapshot !== undefined) {
    localText = state.conflict.options.localTextSnapshot;
  }

  const openRes = await apiCall({ op: "open", book: context.bookId, params: {} });
  if (!isCurrentBookContext(context)) return;
  if (openRes.status === "error") {
    showConflict(openRes);
    return;
  }

  state.latestVersion = openRes.version;
  state.viewedVersion = openRes.version;
  state.latestBookData = openRes;
  state.bookData = openRes;
  clearConflict();

  await loadBooks(true, context);
  if (!isCurrentBookContext(context)) return;
  await refreshKnownDrafts(context.bookId, context.seq, state.activeDraft?.draft);
  if (!isCurrentBookContext(context)) return;

  const latestOfficialChapter = targetChapterId ? openRes.records[targetChapterId] : null;
  if (latestOfficialChapter && latestOfficialChapter.type === "chapter") {
    state.selectedChapterId = targetChapterId;
    state.isCreatingChapter = false;
    els.inputChapterId.value = latestOfficialChapter.id;
    els.inputChapterId.readOnly = true;
    els.inputVolume.value = String(latestOfficialChapter.volume ?? 1);
    els.inputOrder.value = String(latestOfficialChapter.order);
    els.inputChapterTitle.value = latestOfficialChapter.title ?? "";
    setEditModeRadio("replace");
    els.inputChapterText.value = localText;
    state.editorDirty = true;

    state.staleCompare = {
      officialVer: `v${openRes.version}`,
      officialText: latestOfficialChapter.text || "",
      localText,
    };
  } else if (sourceDraft) {
    const chChange = (sourceDraft.changes || []).find((c) => c.after && c.after.type === "chapter");
    if (chChange) {
      state.isCreatingChapter = true;
      state.selectedChapterId = null;
      els.inputChapterId.value = chChange.after.id;
      els.inputChapterId.readOnly = false;
      els.inputVolume.value = String(chChange.after.volume ?? 1);
      els.inputOrder.value = String(chChange.after.order ?? 1);
      els.inputChapterTitle.value = chChange.after.title ?? "";
      setEditModeRadio("replace");
      els.inputChapterText.value = chChange.after.text || "";
      state.editorDirty = true;
      state.staleCompare = {
        officialVer: `v${openRes.version}（尚无该章节）`,
        officialText: "（最新正式稿中无此章节记录）",
        localText: chChange.after.text || "",
      };
    }
  }

  switchCenterTab("editor");
  renderAll();
  toast(`已同步至最新正式稿 v${openRes.version}，本地编辑内容已保留供对照合并。`, "info");
}

// =========================================================================
// File Download & Parse Helpers
// =========================================================================
function downloadTextFile(filename, content, mime = "text/plain;charset=utf-8") {
  if (typeof Blob === "undefined" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    return false;
  }
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  if (typeof a.click === "function") a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

function splitListInput(raw) {
  return String(raw || "")
    .split(/[\n,，、]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

// =========================================================================
// F16 Real Backend Render Export & F13 Package Export/Import
// =========================================================================
function formatRenderWarnings(warnings) {
  if (!Array.isArray(warnings) || !warnings.length) return [];
  return warnings.map((w) => {
    if (w === "MISSING") return "MISSING：所选范围内存在缺章或无正式正文";
    if (Array.isArray(w) && w.length === 2) return `第 ${w[0]} 卷第 ${w[1]} 章序号不连续`;
    return typeof w === "string" ? w : JSON.stringify(w);
  });
}

async function runBackendRender() {
  if (!state.activeBookId || !state.bookData) {
    renderFullBookOfficial();
    return null;
  }
  const context = captureBookContext();
  const params = {
    version: state.viewedVersion,
    markdown: Boolean(els.chkRenderMarkdown?.checked),
    notes: Boolean(els.chkRenderNotes?.checked),
  };
  const volRaw = String(els.inputRenderVolume?.value || "").trim();
  const startRaw = String(els.inputRenderStart?.value || "").trim();
  const endRaw = String(els.inputRenderEnd?.value || "").trim();
  if (volRaw) {
    const vol = parseInt(volRaw, 10);
    if (!Number.isInteger(vol) || vol < 1) {
      showConflict({ code: "INVALID", reason: "卷号必须为正整数", retryable: false });
      return null;
    }
    params.volume = vol;
  }
  if (startRaw) {
    const start = parseInt(startRaw, 10);
    if (!Number.isInteger(start) || start < 1) {
      showConflict({ code: "INVALID", reason: "起始章序必须为正整数", retryable: false });
      return null;
    }
    params.start = start;
  }
  if (endRaw) {
    const end = parseInt(endRaw, 10);
    if (!Number.isInteger(end) || end < 0) {
      showConflict({ code: "INVALID", reason: "结束章序必须为非负整数", retryable: false });
      return null;
    }
    params.end = end;
  }

  els.renderStatus.textContent = `正在从后端生成正式版 v${state.viewedVersion} 阅读稿…`;
  const res = await apiCall({ op: "render", book: context.bookId, params });
  if (!isCurrentBookContext(context)) return null;
  if (res.status === "error") {
    showConflict(res);
    els.renderStatus.textContent = `生成失败 (${res.code})`;
    return null;
  }
  state.renderResult = {
    version: res.version ?? state.viewedVersion,
    markdown: params.markdown,
    notesIncluded: params.notes,
    text: res.text || "",
    notes: res.notes || [],
    notes_text: res.notes_text || "",
    warnings: res.warnings || [],
  };
  renderFullBookOfficial();
  return res;
}

function renderFullBookOfficial() {
  if (!state.activeBookId || !state.bookData) {
    els.renderStatus.textContent = "";
    els.renderWarnings.hidden = true;
    els.renderOutput.innerHTML = `<div class="empty-hint">选择作品后可按卷章范围调用后端生成正式阅读稿与独立作者笔记。</div>`;
    if (els.renderNotesPanel) els.renderNotesPanel.hidden = true;
    if (els.btnDownloadManuscript) els.btnDownloadManuscript.disabled = true;
    if (els.btnDownloadNotes) els.btnDownloadNotes.hidden = true;
    renderExportBar();
    return;
  }

  renderExportBar();

  const rr = state.renderResult;
  if (!rr) {
    const chapters = getOrderedChapters(state.bookData);
    els.renderStatus.textContent = `正式版 v${state.viewedVersion} · 共 ${chapters.length} 章（点击「生成阅读稿」调用后端 render）`;
    els.renderWarnings.hidden = true;
    els.renderOutput.innerHTML = `<div class="empty-hint">点击上方「生成阅读稿 (render)」按卷章范围生成 TXT / Markdown 正式阅读稿与作者笔记。</div>`;
    if (els.renderNotesPanel) els.renderNotesPanel.hidden = true;
    if (els.btnDownloadManuscript) els.btnDownloadManuscript.disabled = true;
    if (els.btnDownloadNotes) els.btnDownloadNotes.hidden = true;
    return;
  }

  const fmtLabel = rr.markdown ? "Markdown" : "TXT";
  els.renderStatus.textContent = `正式版 v${rr.version} · ${fmtLabel} · ${rr.text.length} 字${rr.notes.length ? ` · 笔记 ${rr.notes.length} 条` : ""}`;

  const warningLines = formatRenderWarnings(rr.warnings);
  if (warningLines.length > 0) {
    els.renderWarnings.textContent = `导出提示：${warningLines.join("；")}`;
    els.renderWarnings.hidden = false;
  } else {
    els.renderWarnings.hidden = true;
  }

  if (rr.text) {
    els.renderOutput.textContent = rr.text;
    if (els.btnDownloadManuscript) {
      els.btnDownloadManuscript.disabled = false;
      els.btnDownloadManuscript.textContent = rr.markdown ? "下载正文 (.md)" : "下载正文 (.txt)";
    }
  } else {
    els.renderOutput.innerHTML = `<div class="empty-hint">所选范围内暂无正式章节正文。</div>`;
    if (els.btnDownloadManuscript) els.btnDownloadManuscript.disabled = true;
  }

  if (rr.notes_text) {
    if (els.renderNotesPanel) els.renderNotesPanel.hidden = false;
    if (els.renderNotesOutput) els.renderNotesOutput.textContent = rr.notes_text;
    if (els.btnDownloadNotes) els.btnDownloadNotes.hidden = false;
  } else {
    if (els.renderNotesPanel) els.renderNotesPanel.hidden = true;
    if (els.btnDownloadNotes) els.btnDownloadNotes.hidden = true;
  }
}

function renderExportBar() {
  const pkg = state.exportPackage;
  if (els.btnExportPackage) els.btnExportPackage.disabled = !state.activeBookId;
  if (pkg && pkg.book === state.activeBookId) {
    if (els.btnDownloadPackage) els.btnDownloadPackage.hidden = false;
    if (els.exportChecksumDisplay) {
      els.exportChecksumDisplay.hidden = false;
      els.exportChecksumDisplay.textContent = `SHA256: ${shortId(pkg.checksum, 16)}`;
      els.exportChecksumDisplay.title = pkg.checksum;
    }
  } else {
    if (els.btnDownloadPackage) els.btnDownloadPackage.hidden = true;
    if (els.exportChecksumDisplay) els.exportChecksumDisplay.hidden = true;
  }
}

async function handleExportPackage() {
  if (!state.activeBookId) return;
  clearConflict();
  const context = captureBookContext();
  const res = await apiCall({
    op: "export",
    book: context.bookId,
    params: { version: state.viewedVersion },
  });
  if (!isCurrentBookContext(context)) return null;
  if (res.status === "error") {
    showConflict(res);
    return null;
  }
  state.exportPackage = {
    book: context.bookId,
    version: res.version ?? state.viewedVersion,
    package: res.package,
    checksum: res.checksum,
  };
  renderExportBar();
  toast(`已导出正式版 v${state.exportPackage.version} 数据包，校验和 ${shortId(res.checksum, 12)}`, "success");
  return res;
}

function openImportBookModal() {
  if (!els.importBookModal) return;
  els.importBookError.hidden = true;
  els.importBookError.textContent = "";
  els.inputImportPackageJson.value = "";
  els.importFileName.textContent = "支持 Novel-Engine 导出的 {\"package\", \"checksum\"} 文件";
  els.importBookModal.hidden = false;
  els.inputImportPackageJson.focus();
}

function closeImportBookModal() {
  if (els.importBookModal) els.importBookModal.hidden = true;
}

async function handleImportBookSubmit(e) {
  if (e) e.preventDefault();
  const raw = String(els.inputImportPackageJson?.value || "").trim();
  if (!raw) {
    els.importBookError.textContent = "请上传或粘贴数据包 JSON 内容。";
    els.importBookError.hidden = false;
    return null;
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    els.importBookError.textContent = `JSON 格式无效：${err.message}`;
    els.importBookError.hidden = false;
    return null;
  }
  const pkg = parsed?.package;
  const checksum = parsed?.checksum;
  if (!pkg || typeof pkg !== "object" || typeof checksum !== "string" || !checksum.trim()) {
    els.importBookError.textContent = "数据包须包含 package 对象与 checksum 字符串。";
    els.importBookError.hidden = false;
    return null;
  }
  if (els.btnConfirmImportBook) els.btnConfirmImportBook.disabled = true;
  const res = await apiCall({
    op: "import",
    base: 0,
    key: genKey(),
    params: { package: pkg, checksum },
  });
  if (els.btnConfirmImportBook) els.btnConfirmImportBook.disabled = false;

  if (res.status === "error") {
    els.importBookError.textContent = `${res.code}: ${res.reason}`;
    els.importBookError.hidden = false;
    return res;
  }
  closeImportBookModal();
  toast(
    res.draft
      ? `已导入新作品（ID: ${shortId(res.book)}），并生成待审提案 ${shortId(res.draft)}，请在右侧核对后批准。`
      : `已导入空作品（ID: ${shortId(res.book)}）。`,
    "success"
  );
  await loadBooks(false);
  await selectBook(res.book, { preserveDraftId: res.draft || null });
  return res;
}

// =========================================================================
// All-Record Story Bible (F02/F03/F04/F08/F12/F20/F23)
// =========================================================================
function getBookCustomTypes(bookData) {
  const records = Object.values(bookData?.records || {});
  const custom = new Set();
  for (const rec of records) {
    if (rec?.type && !BUILTIN_RECORD_TYPE_SET.has(rec.type)) {
      custom.add(rec.type);
    }
  }
  return Array.from(custom).sort();
}

function getAllAvailableRecordTypes(bookData) {
  return [...BUILTIN_RECORD_TYPES, ...getBookCustomTypes(bookData)];
}

function getFilteredBibleRecords() {
  const records = Object.values(state.bookData?.records || {});
  const group = state.bible.group || "all";
  const typeFilter = state.bible.type || "all";
  const kw = String(state.bible.keyword || "").trim().toLowerCase();
  const unresolvedOnly = Boolean(state.bible.unresolvedOnly);

  return records
    .filter((rec) => {
      if (group === "custom") {
        if (BUILTIN_RECORD_TYPE_SET.has(rec.type)) return false;
      } else if (group !== "all") {
        const groupTypes = RECORD_GROUPS[group] || [];
        if (!groupTypes.includes(rec.type)) return false;
      }
      if (typeFilter !== "all" && rec.type !== typeFilter) return false;
      if (unresolvedOnly && (rec.type !== "thread" || rec.resolved)) return false;
      if (kw) {
        const hay = `${rec.id || ""} ${rec.type || ""} ${rec.title || ""} ${rec.text || ""}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.type !== b.type) return String(a.type).localeCompare(String(b.type));
      if (a.order !== undefined && b.order !== undefined && a.order !== b.order) {
        return (a.volume ?? 1) - (b.volume ?? 1) || a.order - b.order;
      }
      return String(a.id).localeCompare(String(b.id));
    });
}

function populateBibleTypeSelects() {
  const allTypes = getAllAvailableRecordTypes(state.bookData);
  const customSet = new Set(getBookCustomTypes(state.bookData));
  if (els.bibleTypeFilter) {
    const prev = state.bible.type || "all";
    els.bibleTypeFilter.innerHTML = [
      `<option value="all">全部类型</option>`,
      ...allTypes.map((t) => {
        const label = RECORD_TYPE_LABELS[t] ? `${RECORD_TYPE_LABELS[t]} (${t})` : `${t} [F12]`;
        return `<option value="${escapeHtml(t)}" ${t === prev ? "selected" : ""}>${escapeHtml(label)}</option>`;
      }),
    ].join("");
  }
  if (els.selectBibleType) {
    const currentVal = els.selectBibleType.value;
    els.selectBibleType.innerHTML = [
      ...allTypes.map((t) => {
        const label = customSet.has(t)
          ? `${t} [自定义 F12]`
          : `${RECORD_TYPE_LABELS[t] || t} (${t})`;
        return `<option value="${escapeHtml(t)}">${escapeHtml(label)}</option>`;
      }),
      `<option value="__custom__">+ 自定义插件类型 (F12)…</option>`,
    ].join("");
    if (currentVal && (allTypes.includes(currentVal) || currentVal === "__custom__")) {
      els.selectBibleType.value = currentVal;
    }
  }
}

function populateRecordDropdowns() {
  const records = Object.values(state.bookData?.records || {});
  const chapters = getOrderedChapters(state.bookData);
  const characters = records
    .filter((r) => r.type === "character")
    .sort((a, b) => String(a.id).localeCompare(String(b.id)));

  const chOpts = [
    `<option value="">（无 / 不指定）</option>`,
    ...chapters.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(`第${c.volume ?? 1}卷第${c.order}章 ${c.title || c.id} (${c.id})`)}</option>`),
  ].join("");

  const charOpts = [
    `<option value="">（选择人物）</option>`,
    ...characters.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(`${c.title || c.id} (${c.id})`)}</option>`),
  ].join("");

  [els.selectBeatSetup, els.selectBeatGoal, els.selectBeatActual, els.selectBibleSource, els.selectBibleStyleSource]
    .forEach((sel) => {
      if (!sel) return;
      const cur = sel.value;
      sel.innerHTML = chOpts;
      if (cur) sel.value = cur;
    });

  [els.selectRelCharA, els.selectRelCharB].forEach((sel) => {
    if (!sel) return;
    const cur = sel.value;
    sel.innerHTML = charOpts;
    if (cur) sel.value = cur;
  });
}

function syncBibleTypeFields(typeVal) {
  const isCustomInput = typeVal === "__custom__";
  if (els.bibleCustomTypeWrap) els.bibleCustomTypeWrap.hidden = !isCustomInput;
  if (els.bibleBriefFields) els.bibleBriefFields.hidden = !["brief", "idea"].includes(typeVal);
  if (els.bibleOrderFields) els.bibleOrderFields.hidden = !["chapter", "volume", "outline"].includes(typeVal);
  if (els.bibleRelationFields) els.bibleRelationFields.hidden = typeVal !== "relation";
  if (els.bibleBeatFields) els.bibleBeatFields.hidden = typeVal !== "beat";
  if (els.bibleMemoryFields) els.bibleMemoryFields.hidden = !MEMORY_TYPES.has(typeVal);
  if (els.bibleThreadResolvedWrap) els.bibleThreadResolvedWrap.hidden = typeVal !== "thread";
  if (els.bibleStyleFields) els.bibleStyleFields.hidden = !["style", "rule"].includes(typeVal);
  if (els.bibleStyleSourceWrap) els.bibleStyleSourceWrap.hidden = typeVal !== "style";
  if (els.btnBibleOpenChapter) {
    els.btnBibleOpenChapter.hidden = state.bible.isCreating || typeVal !== "chapter";
  }
}

function updateBibleSourcePreview() {
  if (!els.bibleSourcePreview || !els.selectBibleSource) return;
  const chId = els.selectBibleSource.value;
  const ch = chId ? state.latestBookData?.records?.[chId] || state.bookData?.records?.[chId] : null;
  els.bibleSourcePreview.value = ch?.text || "";
}

function renderBible() {
  if (!els.bibleRecordList) return;
  if (els.btnNewBibleRecord) els.btnNewBibleRecord.disabled = !state.activeBookId;

  if (!state.activeBookId || !state.bookData) {
    if (els.bibleCountLabel) els.bibleCountLabel.textContent = "0 条";
    els.bibleRecordList.innerHTML = `<div class="empty-hint">请先选择作品以浏览立项、人物、设定、大纲与记忆。</div>`;
    if (els.bibleDetailEmpty) els.bibleDetailEmpty.hidden = false;
    if (els.bibleDetailWrap) els.bibleDetailWrap.hidden = true;
    return;
  }

  populateBibleTypeSelects();
  populateRecordDropdowns();

  const items = getFilteredBibleRecords();
  if (els.bibleCountLabel) els.bibleCountLabel.textContent = `${items.length} 条`;

  if (!items.length) {
    els.bibleRecordList.innerHTML = `<div class="empty-hint">当前筛选条件下暂无正式记录，可调整筛选或点击「+ 新建设定记录」。</div>`;
  } else {
    els.bibleRecordList.innerHTML = items.map((rec) => {
      const active = !state.bible.isCreating && state.bible.selectedId === rec.id;
      const typeLabel = RECORD_TYPE_LABELS[rec.type] || `${rec.type} [F12]`;
      const badges = [];
      if (rec.locked) badges.push(`<span class="bible-badge danger">已锁</span>`);
      if (rec.suggestion) badges.push(`<span class="bible-badge warn">模型建议</span>`);
      if (rec.type === "thread") {
        badges.push(rec.resolved
          ? `<span class="bible-badge ok">已回收</span>`
          : `<span class="bible-badge warn">未回收</span>`);
      }
      if ((rec.type === "style" || rec.type === "rule") && rec.enabled === false) {
        badges.push(`<span class="bible-badge">已停用</span>`);
      }
      return `
        <button type="button" class="bible-item ${active ? "active" : ""}" data-bible-id="${escapeHtml(rec.id)}">
          <div class="bible-item-head">
            <span class="record-type-tag">${escapeHtml(typeLabel)}</span>
            <code>${escapeHtml(rec.id)}</code>
            ${badges.join("")}
          </div>
          ${rec.title ? `<div class="bible-item-title">${escapeHtml(rec.title)}</div>` : ""}
          <div class="bible-item-snippet">${escapeHtml(rec.text || "")}</div>
        </button>
      `;
    }).join("");
  }

  const hasDetail = state.bible.isCreating
    || Boolean(state.bible.selectedId && state.bookData.records?.[state.bible.selectedId]);
  if (els.bibleDetailEmpty) els.bibleDetailEmpty.hidden = hasDetail;
  if (els.bibleDetailWrap) els.bibleDetailWrap.hidden = !hasDetail;

  if (hasDetail && !state.bible.isCreating) {
    renderBibleLinksCard(state.bookData.records[state.bible.selectedId]);
  } else if (els.bibleLinksCard) {
    els.bibleLinksCard.hidden = true;
  }
}

function renderBibleLinksCard(rec) {
  if (!rec || !els.bibleLinksCard || !els.bibleLinksList) return;
  const rows = state.bookData?.records || {};
  const outgoing = new Set();
  for (const id of rec.refs || []) outgoing.add(id);
  if (rec.source) outgoing.add(rec.source);
  for (const k of ["setup", "goal", "actual"]) {
    if (rec[k]) outgoing.add(rec[k]);
  }
  const incoming = [];
  for (const other of Object.values(rows)) {
    if (other.id === rec.id) continue;
    const links = [...(other.refs || []), ...(other.source ? [other.source] : [])];
    if (links.includes(rec.id)) incoming.push(other);
  }

  els.bibleLinksCard.hidden = false;
  const chips = [];
  for (const id of outgoing) {
    const target = rows[id];
    const label = target ? `${RECORD_TYPE_LABELS[target.type] || target.type}:${target.title || id}` : id;
    chips.push(`<button type="button" class="link-chip" data-jump-record-id="${escapeHtml(id)}">→ ${escapeHtml(label)}</button>`);
  }
  for (const other of incoming) {
    const label = `${RECORD_TYPE_LABELS[other.type] || other.type}:${other.title || other.id}`;
    chips.push(`<button type="button" class="link-chip incoming" data-jump-record-id="${escapeHtml(other.id)}">← ${escapeHtml(label)}</button>`);
  }
  els.bibleLinksList.innerHTML = chips.length
    ? chips.join("")
    : `<span class="muted-text">暂无关联引用记录</span>`;

  if (state.bible.impact && state.bible.impact.recordId === rec.id && els.bibleImpactBox) {
    const imp = state.bible.impact.data;
    const affected = imp.affected || [];
    els.bibleImpactBox.hidden = false;
    els.bibleImpactBox.innerHTML = affected.length
      ? `<strong>影响预览（基线 v${imp.baseline} · 摘要 ${escapeHtml(shortId(imp.preview, 10))}）：共 ${affected.length} 条记录依赖此项</strong>`
        + `<div class="chip-list" style="margin-top:6px;">${affected.map((a) => `<button type="button" class="link-chip" data-jump-record-id="${escapeHtml(a.id)}">${escapeHtml(`${RECORD_TYPE_LABELS[a.type] || a.type}:${a.id}`)}</button>`).join("")}</div>`
      : `<strong>影响预览（基线 v${imp.baseline}）：当前无其他正式记录直接依赖此项。</strong>`;
  } else if (els.bibleImpactBox) {
    els.bibleImpactBox.hidden = true;
  }
}

function loadBibleFormFromRecord(rec) {
  if (!rec) return;
  populateBibleTypeSelects();
  populateRecordDropdowns();

  els.inputBibleId.value = rec.id;
  els.inputBibleId.readOnly = true;
  els.selectBibleType.value = rec.type;
  els.selectBibleType.disabled = true;
  if (els.inputBibleCustomType) els.inputBibleCustomType.value = "";
  els.inputBibleTitle.value = rec.title || "";
  els.inputBibleText.value = rec.text || "";
  els.inputBibleRefs.value = (rec.refs || []).join(", ");

  // Type-specific fields
  els.inputBriefGenre.value = rec.genre || "";
  els.inputBriefAudience.value = rec.audience || "";
  els.inputBriefLength.value = rec.length || "";
  els.inputBriefPov.value = rec.pov || "";
  els.inputBriefBan.value = Array.isArray(rec.ban)
    ? rec.ban.join(", ")
    : typeof rec.ban === "string"
      ? rec.ban
      : "";
  els.chkBriefSuggestion.checked = rec.suggestion === true;

  els.inputBibleVolume.value = String(rec.volume ?? 1);
  els.inputBibleOrder.value = String(rec.order ?? 1);

  els.selectRelCharA.value = rec.type === "relation" ? (rec.refs?.[0] || "") : "";
  els.selectRelCharB.value = rec.type === "relation" ? (rec.refs?.[1] || "") : "";

  els.selectBeatSetup.value = rec.setup || "";
  els.selectBeatGoal.value = rec.goal || "";
  els.selectBeatActual.value = rec.actual || "";

  els.selectBibleSource.value = MEMORY_TYPES.has(rec.type) ? (rec.source || "") : "";
  els.inputBibleQuote.value = rec.quote || "";
  els.chkBibleResolved.checked = rec.resolved === true;
  updateBibleSourcePreview();

  els.chkBibleEnabled.checked = rec.enabled !== false;
  els.inputBibleScene.value = rec.scene || "";
  els.selectBibleStyleSource.value = rec.type === "style" ? (rec.source || "") : "";
  els.inputBibleBan.value = Array.isArray(rec.ban) ? rec.ban.join(", ") : "";
  els.inputBibleContradictions.value = Array.isArray(rec.contradictions) ? rec.contradictions.join(", ") : "";
  els.inputBiblePrefs.value = rec.preferences && Object.keys(rec.preferences).length
    ? JSON.stringify(rec.preferences)
    : "";

  const knownKeys = new Set([
    "id", "type", "title", "text", "refs", "locked", "protected",
    "genre", "audience", "length", "pov", "ban", "suggestion",
    "volume", "order", "setup", "goal", "actual",
    "source", "quote", "resolved", "enabled", "scene", "contradictions", "preferences",
  ]);
  const extra = {};
  for (const [k, v] of Object.entries(rec)) {
    if (!knownKeys.has(k)) extra[k] = v;
  }
  els.inputBibleExtraJson.value = Object.keys(extra).length ? JSON.stringify(extra, null, 2) : "";

  syncBibleTypeFields(rec.type);

  if (els.btnBibleToggleLock) {
    els.btnBibleToggleLock.hidden = false;
    els.btnBibleToggleLock.textContent = rec.locked ? "独立解锁提案" : "锁定提案";
  }
  if (els.btnBibleDelete) {
    els.btnBibleDelete.hidden = false;
    els.btnBibleDelete.disabled = Boolean(rec.locked || (rec.protected && rec.protected.length));
  }
}

function selectBibleRecord(recordId) {
  const rec = state.bookData?.records?.[recordId];
  if (!rec) return;
  state.bible.selectedId = recordId;
  state.bible.isCreating = false;
  state.bible.impact = null;
  loadBibleFormFromRecord(rec);
  renderBible();
}

function startNewBibleRecord() {
  if (!state.activeBookId) return;
  state.bible.isCreating = true;
  state.bible.selectedId = null;
  state.bible.impact = null;
  populateBibleTypeSelects();
  populateRecordDropdowns();

  const defaultType = state.bible.type && state.bible.type !== "all" ? state.bible.type : "character";
  els.inputBibleId.value = "";
  els.inputBibleId.readOnly = false;
  els.selectBibleType.disabled = false;
  els.selectBibleType.value = defaultType;
  if (els.inputBibleCustomType) els.inputBibleCustomType.value = "";
  els.inputBibleTitle.value = "";
  els.inputBibleText.value = "";
  els.inputBibleRefs.value = "";
  els.inputBriefGenre.value = "";
  els.inputBriefAudience.value = "";
  els.inputBriefLength.value = "";
  els.inputBriefPov.value = "";
  els.inputBriefBan.value = "";
  els.chkBriefSuggestion.checked = false;
  els.inputBibleVolume.value = "1";
  els.inputBibleOrder.value = "1";
  els.selectRelCharA.value = "";
  els.selectRelCharB.value = "";
  els.selectBeatSetup.value = "";
  els.selectBeatGoal.value = "";
  els.selectBeatActual.value = "";
  els.selectBibleSource.value = "";
  els.inputBibleQuote.value = "";
  els.chkBibleResolved.checked = false;
  els.bibleSourcePreview.value = "";
  els.chkBibleEnabled.checked = true;
  els.inputBibleScene.value = "";
  els.selectBibleStyleSource.value = "";
  els.inputBibleBan.value = "";
  els.inputBibleContradictions.value = "";
  els.inputBiblePrefs.value = "";
  els.inputBibleExtraJson.value = "";

  if (els.btnBibleToggleLock) els.btnBibleToggleLock.hidden = true;
  if (els.btnBibleDelete) els.btnBibleDelete.hidden = true;
  syncBibleTypeFields(defaultType);
  renderBible();
  els.inputBibleId.focus();
}

function buildBiblePatchFromForm() {
  const id = els.inputBibleId.value.trim();
  if (!id) throw new Error("请填写记录 ID。");
  if (id.startsWith("global:")) throw new Error("记录 ID 不得以保留前缀 global: 开头。");

  const existing = !state.bible.isCreating ? state.latestBookData?.records?.[id] : null;
  let recType = existing ? existing.type : els.selectBibleType.value;
  if (recType === "__custom__") {
    recType = String(els.inputBibleCustomType?.value || "").trim();
  }
  if (!recType) throw new Error("请选择或填写记录类型。");

  // Preserve unknown fields from existing record on edit
  const patch = existing ? { ...existing, id, type: recType } : { id, type: recType };

  const title = els.inputBibleTitle.value.trim();
  if (title) patch.title = title;
  else if ("title" in patch) patch.title = "";

  const text = els.inputBibleText.value;
  const refs = splitListInput(els.inputBibleRefs.value);
  if (refs.length) patch.refs = refs;
  else if (!existing) delete patch.refs;
  else patch.refs = [];

  if (["brief", "idea"].includes(recType)) {
    const genre = els.inputBriefGenre.value.trim();
    const audience = els.inputBriefAudience.value.trim();
    const length = els.inputBriefLength.value.trim();
    const pov = els.inputBriefPov.value.trim();
    const ban = els.inputBriefBan.value.trim();
    if (genre) patch.genre = genre;
    if (audience) patch.audience = audience;
    if (length) patch.length = length;
    if (pov) patch.pov = pov;
    if (ban) {
      patch.ban = existing && Array.isArray(existing.ban) ? splitListInput(ban) : ban;
    } else if (existing && "ban" in existing) {
      patch.ban = Array.isArray(existing.ban) ? [] : "";
    }
    patch.suggestion = Boolean(els.chkBriefSuggestion.checked);
    if (text.trim()) {
      patch.text = text;
    } else if (genre || audience || length || pov || ban) {
      delete patch.text;
    } else {
      throw new Error("立项/创意请填写正文或至少一项结构化字段。");
    }
  } else {
    if (!text.trim()) throw new Error("内容正文 (text) 不能为空白。");
    patch.text = text;
  }

  if (["chapter", "volume", "outline"].includes(recType)) {
    const vol = parseInt(els.inputBibleVolume.value, 10);
    const ord = parseInt(els.inputBibleOrder.value, 10);
    if (!Number.isInteger(vol) || vol < 1) throw new Error("卷号必须为正整数。");
    if (!Number.isInteger(ord) || ord < 1) throw new Error("顺序必须为正整数。");
    patch.volume = vol;
    patch.order = ord;
  }

  if (recType === "relation") {
    const a = els.selectRelCharA.value;
    const b = els.selectRelCharB.value;
    if (!a || !b || a === b) {
      throw new Error("人物关系必须选择两位不同的人物端点。");
    }
    patch.refs = [a, b];
  }

  if (recType === "beat") {
    const beatRefs = new Set(patch.refs || []);
    const setup = els.selectBeatSetup.value;
    const goal = els.selectBeatGoal.value;
    const actual = els.selectBeatActual.value;
    if (setup) { patch.setup = setup; beatRefs.add(setup); } else delete patch.setup;
    if (goal) { patch.goal = goal; beatRefs.add(goal); } else delete patch.goal;
    if (actual) { patch.actual = actual; beatRefs.add(actual); } else delete patch.actual;
    patch.refs = Array.from(beatRefs);
  }

  if (MEMORY_TYPES.has(recType)) {
    const src = els.selectBibleSource.value;
    const quote = els.inputBibleQuote.value.trim();
    if (!src) throw new Error("记忆与伏笔记录必须关联来源章节 (source)。");
    if (!quote) throw new Error("记忆与伏笔记录必须提供来源章原文引文 (quote)。");
    patch.source = src;
    patch.quote = quote;
    if (recType === "thread") {
      patch.resolved = Boolean(els.chkBibleResolved.checked);
    }
  }

  if (["style", "rule"].includes(recType)) {
    patch.enabled = Boolean(els.chkBibleEnabled.checked);
    const scene = els.inputBibleScene.value.trim();
    if (scene) patch.scene = scene;
    else delete patch.scene;
    const banList = splitListInput(els.inputBibleBan.value);
    const contraList = splitListInput(els.inputBibleContradictions.value);
    if (banList.length) patch.ban = banList;
    else if (existing && "ban" in existing) patch.ban = [];
    if (contraList.length) patch.contradictions = contraList;
    else if (existing && "contradictions" in existing) patch.contradictions = [];
    const prefsRaw = els.inputBiblePrefs.value.trim();
    if (prefsRaw) {
      let prefsObj;
      try { prefsObj = JSON.parse(prefsRaw); } catch { throw new Error("文风偏好 (preferences) 必须是合法 JSON 对象。"); }
      if (!prefsObj || typeof prefsObj !== "object" || Array.isArray(prefsObj)) {
        throw new Error("文风偏好 (preferences) 必须是 JSON 对象。");
      }
      patch.preferences = prefsObj;
    } else if (existing && "preferences" in existing) {
      patch.preferences = {};
    }
    if (recType === "style") {
      const styleSource = els.selectBibleStyleSource.value;
      if (styleSource) patch.source = styleSource;
      else if (!existing) delete patch.source;
    }
  }

  const extraRaw = String(els.inputBibleExtraJson?.value || "").trim();
  if (extraRaw) {
    let extraObj;
    try { extraObj = JSON.parse(extraRaw); } catch { throw new Error("扩展字段 JSON 格式无效。"); }
    if (!extraObj || typeof extraObj !== "object" || Array.isArray(extraObj)) {
      throw new Error("扩展字段必须是 JSON 对象。");
    }
    Object.assign(patch, extraObj);
    patch.id = id;
    patch.type = recType;
  }

  return patch;
}

async function handleBibleSubmit(e) {
  if (e) e.preventDefault();
  if (!state.activeBookId) return null;
  clearConflict();
  let patch;
  try {
    patch = buildBiblePatchFromForm();
  } catch (err) {
    showConflict({ code: "INVALID", reason: err.message, retryable: false });
    return null;
  }
  const context = captureBookContext();
  const reqPayload = {
    op: "propose",
    book: context.bookId,
    base: state.latestVersion,
    key: genKey(),
    params: { changes: [patch] },
  };
  if (els.btnSubmitBibleProposal) els.btnSubmitBibleProposal.disabled = true;
  const res = await apiCall(reqPayload);
  if (els.btnSubmitBibleProposal) els.btnSubmitBibleProposal.disabled = false;
  if (!isCurrentBookContext(context)) return null;

  if (res.status === "error") {
    showConflict(res, { retryPayload: reqPayload });
    return res;
  }
  state.activeDraft = res;
  state.deleteConfirmSet.clear();
  rememberDraftId(context.bookId, res.draft);
  toast(`已生成设定待审提案（${shortId(res.draft)}），请在右侧核对差异后审批。`, "success");
  await refreshKnownDrafts(context.bookId, context.seq, res.draft);
  if (!isCurrentBookContext(context)) return res;
  renderAll();
  return res;
}

async function handleBibleImpact() {
  if (!state.activeBookId || !state.bible.selectedId) return null;
  const recordId = state.bible.selectedId;
  const context = captureBookContext();
  const res = await apiCall({
    op: "impact",
    book: context.bookId,
    params: { version: state.viewedVersion, ids: [recordId] },
  });
  if (!isCurrentBookContext(context)) return null;
  if (res.status === "error") {
    showConflict(res);
    return res;
  }
  state.bible.impact = { recordId, data: res };
  renderBible();
  return res;
}

async function handleBibleToggleLock() {
  if (!state.activeBookId || !state.bible.selectedId) return;
  const rec = state.latestBookData?.records?.[state.bible.selectedId];
  if (!rec) return;
  await proposeLockToggle(rec.id, !rec.locked);
}

async function handleBibleDelete() {
  if (!state.activeBookId || !state.bible.selectedId) return;
  const rec = state.latestBookData?.records?.[state.bible.selectedId];
  if (!rec) return;
  await proposeDeleteChapter(rec.id);
}

// =========================================================================
// F06 / F11 / F15 / F20 / F23 / F24 Author Review & Analysis Tools
// =========================================================================
function switchAnalysisTab(subTab) {
  state.activeAnalysisTab = subTab;
  document.querySelectorAll("[data-analysis-tab]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.analysisTab === subTab);
  });
  const map = {
    review: els.subAnalysisReview,
    compare: els.subAnalysisCompare,
    beats: els.subAnalysisBeats,
    impact: els.subAnalysisImpact,
    style: els.subAnalysisStyle,
    audit: els.subAnalysisAudit,
  };
  for (const [k, node] of Object.entries(map)) {
    if (node) node.hidden = k !== subTab;
  }
  renderAnalysisControls();
}

function renderComparePickers() {
  if (els.selectCompareFrom) {
    const cur = els.selectCompareFrom.value;
    const opts = [];
    for (let v = 0; v <= state.latestVersion; v++) {
      opts.push(`<option value="${v}">v${v}</option>`);
    }
    els.selectCompareFrom.innerHTML = opts.join("");
    if (cur && Number(cur) <= state.latestVersion) els.selectCompareFrom.value = cur;
    else els.selectCompareFrom.value = String(Math.max(0, state.viewedVersion - 1));
  }
  if (els.compareToLabel) {
    els.compareToLabel.textContent = `→ 正式版 v${state.viewedVersion}`;
  }
  if (els.compareDraftPicker) {
    if (!state.drafts.length) {
      els.compareDraftPicker.innerHTML = `<div class="empty-hint">暂无可对比的草稿</div>`;
    } else {
      els.compareDraftPicker.innerHTML = state.drafts.map((d) => `
        <label class="checkbox-inline">
          <input type="checkbox" class="chkCompareDraft" value="${escapeHtml(d.draft)}">
          <span><code>${escapeHtml(shortId(d.draft, 8))}</code> (${escapeHtml(d.status)} · v${d.base})</span>
        </label>
      `).join("");
    }
  }
}

function renderAnalysisControls() {
  const chapters = getOrderedChapters(state.bookData);
  const chOpts = [
    `<option value="">全书章节</option>`,
    ...chapters.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(`第${c.volume ?? 1}卷第${c.order}章 ${c.title || c.id} (${c.id})`)}</option>`),
  ].join("");

  [els.selectReviewTarget, els.selectStyleTarget].forEach((sel) => {
    if (!sel) return;
    const cur = sel.value;
    sel.innerHTML = chOpts;
    if (cur) sel.value = cur;
  });

  renderComparePickers();

  if (els.impactRecordPicker) {
    const records = Object.values(state.bookData?.records || {}).sort((a, b) => String(a.id).localeCompare(String(b.id)));
    if (!records.length) {
      els.impactRecordPicker.innerHTML = `<div class="empty-hint">当前作品暂无正式记录</div>`;
    } else {
      els.impactRecordPicker.innerHTML = records.map((r) => `
        <label class="checkbox-inline">
          <input type="checkbox" class="chkImpactRecord" value="${escapeHtml(r.id)}">
          <span><code>${escapeHtml(r.id)}</code> (${escapeHtml(RECORD_TYPE_LABELS[r.type] || r.type)})</span>
        </label>
      `).join("");
    }
  }

  renderReviewResult();
  renderVersionCompareResult();
  renderDraftCompareResult();
  renderBeatsResult();
  renderImpactResult();
  renderStyleTestResult();
  renderUsageResult();
  renderAuditResult();
}

async function runReview() {
  if (!state.activeBookId) return null;
  clearConflict();
  const context = captureBookContext();
  const target = els.selectReviewTarget?.value || "";
  const params = { version: state.viewedVersion };
  if (target) params.target = target;
  const res = await apiCall({ op: "review", book: context.bookId, params });
  if (!isCurrentBookContext(context)) return null;
  if (res.status === "error") {
    showConflict(res);
    return res;
  }
  state.analysis.review = res;
  renderReviewResult();
  return res;
}

function renderReviewResult() {
  if (!els.reviewResultList) return;
  const res = state.analysis.review;
  if (!res) {
    if (els.reviewSummary) els.reviewSummary.textContent = "";
    els.reviewResultList.innerHTML = `<div class="empty-hint">点击「运行连贯性审稿」检查规则、人物状态、伏笔与文风冲突。审稿只读不写入正式稿。</div>`;
    return;
  }
  const warnings = res.warnings || [];
  const verifiedCount = warnings.filter((w) => w.verified).length;
  if (els.reviewSummary) {
    els.reviewSummary.textContent = `v${res.version}：共 ${warnings.length} 条（有正式依据 ${verifiedCount} · 待核实 ${warnings.length - verifiedCount}）`;
  }
  if (!warnings.length) {
    els.reviewResultList.innerHTML = `<div class="empty-hint">未发现连贯性或文风冲突。</div>`;
    return;
  }
  els.reviewResultList.innerHTML = warnings.map((w) => {
    const cls = w.verified ? "verified" : "unverified";
    const loc = w.paragraph ? `第 ${w.paragraph} 段` : w.conflict ? `偏好冲突: ${w.conflict}` : "";
    const detail = w.fragment
      ? `命中「${w.fragment}」· ${w.advice || ""}`
      : w.conflict
        ? `规则 ${w.rule} 与 ${w.previous} 在「${w.conflict}」上冲突`
        : w.advice || JSON.stringify(w);
    const sourcesHtml = (w.sources || []).map((s) => `<button type="button" class="link-chip" data-jump-record-id="${escapeHtml(s)}">${escapeHtml(s)}</button>`).join("");
    return `
      <div class="issue-card ${cls}">
        <div class="warning-head">
          <strong>${escapeHtml(w.chapter || "")} ${escapeHtml(loc)}</strong>
          <span class="warning-assess ${w.verified ? "verified" : ""}">${escapeHtml(w.assessment || (w.verified ? "有正式依据" : "待核实"))}</span>
        </div>
        ${w.sentence ? `<div class="muted-text">原句：「${escapeHtml(w.sentence)}」</div>` : ""}
        <div>${escapeHtml(detail)}</div>
        <div class="chip-list">
          <span class="muted-text">依据：<code>${escapeHtml(w.rule || "")}</code></span>
          ${sourcesHtml}
        </div>
      </div>
    `;
  }).join("");
}

async function runVersionCompare() {
  if (!state.activeBookId) return null;
  clearConflict();
  const context = captureBookContext();
  const from = parseInt(els.selectCompareFrom?.value || "0", 10);
  const res = await apiCall({
    op: "compare",
    book: context.bookId,
    params: { version: state.viewedVersion, from },
  });
  if (!isCurrentBookContext(context)) return null;
  if (res.status === "error") {
    showConflict(res);
    return res;
  }
  state.analysis.versionCompare = { from, to: res.version ?? state.viewedVersion, changes: res.changes || [] };
  renderVersionCompareResult();
  return res;
}

function renderVersionCompareResult() {
  if (!els.versionCompareResult) return;
  const cmp = state.analysis.versionCompare;
  if (!cmp) {
    els.versionCompareResult.innerHTML = `<div class="empty-hint">选择历史版本与当前视角版本对比正式变更。</div>`;
    return;
  }
  if (!cmp.changes.length) {
    els.versionCompareResult.innerHTML = `<div class="empty-hint">v${cmp.from} 与 v${cmp.to} 之间无记录差异。</div>`;
    return;
  }
  els.versionCompareResult.innerHTML = cmp.changes.map((item) => renderReadonlyDiffCard(item)).join("");
}

function renderReadonlyDiffCard(item) {
  const before = item.before;
  const after = item.after;
  const rec = after || before || {};
  const opType = !before ? "add" : !after ? "del" : "mod";
  const opLabel = opType === "add" ? "新增" : opType === "del" ? "删除" : "修改";
  const typeLabel = RECORD_TYPE_LABELS[rec.type] || rec.type || "记录";
  const lines = computeLineDiff(before?.text ?? null, after?.text ?? null);
  const diffHtml = lines.map((line) => {
    const sign = line.type === "add" ? "+" : line.type === "del" ? "-" : " ";
    return `<div class="diff-line ${line.type}"><span class="diff-line-sign">${sign}</span><span>${escapeHtml(line.text || " ")}</span></div>`;
  }).join("");
  return `
    <div class="diff-card">
      <div class="diff-card-head">
        <div class="diff-card-id">
          <span class="op-pill ${opType}">${opLabel}</span>
          <code>${escapeHtml(item.id)}</code>
        </div>
        <div class="diff-card-tags">
          <span class="kind-pill">${escapeHtml(typeLabel)}</span>
          ${item.memory ? `<span class="kind-pill memory-pill">记忆</span>` : ""}
        </div>
      </div>
      <div class="diff-lines">${diffHtml || `<div class="diff-line ctx"><span class="diff-line-sign"> </span><span>（正文未变动）</span></div>`}</div>
    </div>
  `;
}

async function runDraftCompare(explicitIds = null) {
  if (!state.activeBookId) return null;
  clearConflict();
  const ids = Array.isArray(explicitIds)
    ? explicitIds
    : Array.from(document.querySelectorAll(".chkCompareDraft:checked")).map((cb) => cb.value);
  if (ids.length < 2) {
    toast("请至少勾选 2 份草稿进行分支对比。", "warn");
    return null;
  }
  const context = captureBookContext();
  const res = await apiCall({
    op: "compare",
    book: context.bookId,
    params: { drafts: ids },
  });
  if (!isCurrentBookContext(context)) return null;
  if (res.status === "error") {
    showConflict(res);
    return res;
  }
  state.analysis.draftCompare = res;
  renderDraftCompareResult();
  return res;
}

function renderDraftCompareResult() {
  if (!els.draftCompareResult) return;
  const cmp = state.analysis.draftCompare;
  if (!cmp) {
    els.draftCompareResult.innerHTML = "";
    return;
  }
  const summaryCards = (cmp.drafts || []).map((d) => `
    <div class="kpi-card">
      <div><code>${escapeHtml(shortId(d.draft, 10))}</code> <span class="status-badge ${escapeHtml(d.status)}">${escapeHtml(d.status)}</span></div>
      <span>基线 v${d.base} · 变更 ${d.changes} 项 · 提示 ${(d.warnings || []).length}</span>
      <button type="button" class="btn btn-ghost btn-xs" data-open-draft-id="${escapeHtml(d.draft)}">在审批栏打开</button>
    </div>
  `).join("");
  const conflicts = cmp.conflicts || [];
  const recEntries = Object.entries(cmp.records || {}).map(([recId, byDraft]) => {
    const isConflict = conflicts.includes(recId);
    const branchesHtml = Object.entries(byDraft).map(([dId, diffObj]) => `
      <div style="margin-top:6px;">
        <div class="muted-text">分支 <code>${escapeHtml(shortId(dId, 10))}</code>：</div>
        ${renderReadonlyDiffCard({ id: recId, before: diffObj.before, after: diffObj.after, memory: diffObj.memory })}
      </div>
    `).join("");
    return `
      <div class="issue-card ${isConflict ? "unverified" : "verified"}">
        <div class="warning-head">
          <strong>记录 <code>${escapeHtml(recId)}</code></strong>
          <span class="bible-badge ${isConflict ? "warn" : "ok"}">${isConflict ? "分支存在内容差异" : "变更一致"}</span>
        </div>
        ${branchesHtml}
      </div>
    `;
  }).join("");
  els.draftCompareResult.innerHTML = `
    <div class="muted-text">同基线检查：${cmp.same_base ? `一致（v${cmp.base}）` : "存在不同基线"} · 冲突记录：${conflicts.length ? escapeHtml(conflicts.join(", ")) : "无"}</div>
    <div class="kpi-grid">${summaryCards}</div>
    ${recEntries}
  `;
}

async function runBeats() {
  if (!state.activeBookId) return null;
  clearConflict();
  const context = captureBookContext();
  const params = { version: state.viewedVersion };
  const volRaw = String(els.inputBeatsVolume?.value || "").trim();
  if (volRaw) {
    const vol = parseInt(volRaw, 10);
    if (!Number.isInteger(vol) || vol < 1) {
      showConflict({ code: "INVALID", reason: "卷号必须为正整数", retryable: false });
      return null;
    }
    params.volume = vol;
  }
  const res = await apiCall({ op: "beats", book: context.bookId, params });
  if (!isCurrentBookContext(context)) return null;
  if (res.status === "error") {
    showConflict(res);
    return res;
  }
  state.analysis.beats = res;
  renderBeatsResult();
  return res;
}

function renderBeatsResult() {
  if (!els.beatsDetailList) return;
  const res = state.analysis.beats;
  if (!res) {
    if (els.beatsSummary) els.beatsSummary.textContent = "";
    if (els.beatsWarnings) els.beatsWarnings.hidden = true;
    if (els.beatsVolumeCards) els.beatsVolumeCards.innerHTML = "";
    els.beatsDetailList.innerHTML = `<div class="empty-hint">点击「刷新节奏看板」查看各卷铺垫章、目标章、实际章与延期提示。</div>`;
    return;
  }
  const beats = res.beats || [];
  const volumes = res.volumes || [];
  const warnings = res.warnings || [];
  if (els.beatsSummary) {
    els.beatsSummary.textContent = `v${res.version}：共 ${volumes.length} 卷 · ${beats.length} 个爽点节点`;
  }
  if (els.beatsWarnings) {
    if (warnings.length) {
      els.beatsWarnings.hidden = false;
      els.beatsWarnings.textContent = "节奏预警：" + warnings.map((w) =>
        w.code === "LATE"
          ? `${w.beat} 延期 ${w.gap} 章兑现`
          : w.code === "UNFULFILLED"
            ? `${w.beat} 超过目标章 ${w.goal} 尚未兑现`
            : JSON.stringify(w)
      ).join("；");
    } else {
      els.beatsWarnings.hidden = true;
    }
  }
  if (els.beatsVolumeCards) {
    els.beatsVolumeCards.innerHTML = volumes.map((v) => `
      <div class="kpi-card">
        <strong>第 ${v.volume} 卷</strong>
        <span>章节 ${v.chapters.length} · 节点 ${v.beats.length}</span>
        <span>计划 ${v.planned.length} · 已兑现 ${v.fulfilled.length} · 逾期 ${v.overdue.length} · 待排 ${v.unscheduled.length}</span>
      </div>
    `).join("");
  }
  if (!beats.length) {
    els.beatsDetailList.innerHTML = `<div class="empty-hint">暂无 beat 类型爽点节点，可在「立项与设定集」新建 beat 记录。</div>`;
    return;
  }
  els.beatsDetailList.innerHTML = beats.map((b) => {
    const statusCls = b.status === "fulfilled" ? "ok" : b.status === "overdue" ? "danger" : "warn";
    const setupStr = b.plan?.setup ? `第${b.plan.setup.order}章 (${b.plan.setup.id})` : "—";
    const goalStr = b.plan?.goal ? `第${b.plan.goal.order}章 (${b.plan.goal.id})` : "—";
    const actualStr = b.actual?.chapter ? `第${b.actual.chapter.order}章 (${b.actual.chapter.id})` : "未发生";
    return `
      <div class="issue-card ${b.status === "fulfilled" ? "verified" : "unverified"}">
        <div class="warning-head">
          <strong><code>${escapeHtml(b.record.id)}</code> ${escapeHtml(b.record.title || "")}</strong>
          <span class="bible-badge ${statusCls}">${escapeHtml(b.status)}</span>
        </div>
        <div>${escapeHtml(b.record.text || "")}</div>
        <div class="muted-text">
          计划：铺垫 ${escapeHtml(setupStr)} → 目标 ${escapeHtml(goalStr)}（计划间隔：${b.planned_gap ?? "—"}）
          ｜ 实际：${escapeHtml(actualStr)}（偏差：${b.actual_gap ?? "—"}）
        </div>
      </div>
    `;
  }).join("");
}

async function runImpact() {
  if (!state.activeBookId) return null;
  clearConflict();
  const checked = Array.from(document.querySelectorAll(".chkImpactRecord:checked")).map((cb) => cb.value);
  const typed = splitListInput(els.inputImpactIds?.value || "");
  const ids = Array.from(new Set([...checked, ...typed]));
  if (!ids.length) {
    toast("请先勾选或输入至少一条记录 ID。", "warn");
    return null;
  }
  const context = captureBookContext();
  const res = await apiCall({
    op: "impact",
    book: context.bookId,
    params: { version: state.viewedVersion, ids },
  });
  if (!isCurrentBookContext(context)) return null;
  if (res.status === "error") {
    showConflict(res);
    return res;
  }
  state.analysis.impact = res;
  renderImpactResult();
  return res;
}

function renderImpactResult() {
  if (!els.impactResultList) return;
  const res = state.analysis.impact;
  if (!res) {
    if (els.impactSummary) els.impactSummary.textContent = "";
    els.impactResultList.innerHTML = `<div class="empty-hint">勾选或输入要改动的设定/角色/章节 ID，预览受影响的章纲、正文与记忆。</div>`;
    return;
  }
  const affected = res.affected || [];
  if (els.impactSummary) {
    els.impactSummary.textContent = `基线 v${res.baseline} · 受影响 ${affected.length} 条 · 摘要 ${shortId(res.preview, 12)}`;
  }
  if (!affected.length) {
    els.impactResultList.innerHTML = `<div class="empty-hint">所选记录（${escapeHtml((res.ids || []).join(", "))}）暂无下游依赖记录。</div>`;
    return;
  }
  els.impactResultList.innerHTML = affected.map((item) => `
    <div class="issue-card unverified">
      <div class="warning-head">
        <span><span class="record-type-tag">${escapeHtml(RECORD_TYPE_LABELS[item.type] || item.type)}</span> <code>${escapeHtml(item.id)}</code> ${escapeHtml(item.title || "")}</span>
        <button type="button" class="link-chip" data-jump-record-id="${escapeHtml(item.id)}">查看记录</button>
      </div>
      <div class="muted-text">依赖：${(item.depends_on || []).map((d) => `<code>${escapeHtml(d)}</code>`).join(" ")}</div>
      <div>${escapeHtml(item.text || "")}</div>
    </div>
  `).join("");
}

async function runStyleTest() {
  if (!state.activeBookId) return null;
  clearConflict();
  const text = String(els.inputStyleText?.value || "");
  if (!text.trim()) {
    toast("请输入待测正文 (text)。", "warn");
    return null;
  }
  const params = { version: state.viewedVersion, text };
  const revision = String(els.inputStyleRevision?.value || "");
  const target = els.selectStyleTarget?.value || "";
  const scene = String(els.inputStyleScene?.value || "").trim();
  if (revision.trim()) params.revision = revision;
  if (target) params.target = target;
  if (scene) params.scene = scene;

  const context = captureBookContext();
  const res = await apiCall({ op: "style_test", book: context.bookId, params });
  if (!isCurrentBookContext(context)) return null;
  if (res.status === "error") {
    showConflict(res);
    return res;
  }
  state.analysis.styleTest = res;
  renderStyleTestResult();
  return res;
}

function renderStyleTestResult() {
  if (!els.styleTestResult) return;
  const res = state.analysis.styleTest;
  if (!res) {
    els.styleTestResult.innerHTML = "";
    return;
  }
  const rules = res.rules || [];
  const hits = res.hits || [];
  const rulesHtml = rules.length
    ? rules.map((r) => `<span class="bible-badge">${escapeHtml(`${r.id} [${r.scope} v${r.version}]`)}</span>`).join(" ")
    : `<span class="muted-text">当前范围内无启用的文风/规则</span>`;

  const renderHits = (list) => list.length
    ? list.map((h) => `
      <div class="issue-card ${h.verified ? "verified" : "unverified"}">
        <div class="warning-head">
          <strong>${escapeHtml(h.paragraph ? `第 ${h.paragraph} 段` : h.conflict ? `偏好冲突: ${h.conflict}` : "")}</strong>
          <span class="warning-assess ${h.verified ? "verified" : ""}">${escapeHtml(h.assessment || "")}</span>
        </div>
        <div>${escapeHtml(h.fragment ? `命中「${h.fragment}」· ${h.advice || ""}` : h.conflict ? `${h.rule} vs ${h.previous}` : h.advice || "")}</div>
        <div class="muted-text">规则：<code>${escapeHtml(h.rule || "")}</code></div>
      </div>
    `).join("")
    : `<div class="empty-hint">无规则命中。</div>`;

  let compareHtml = "";
  if (res.comparison) {
    const c = res.comparison;
    compareHtml = `
      <div class="analysis-card">
        <h4>修订前后对比</h4>
        <div class="kpi-grid">
          <div class="kpi-card"><strong>${(c.resolved || []).length}</strong><span>已消除命中 (resolved)</span></div>
          <div class="kpi-card"><strong>${(c.remaining || []).length}</strong><span>仍然残留 (remaining)</span></div>
          <div class="kpi-card"><strong>${(c.introduced || []).length}</strong><span>新引入命中 (introduced)</span></div>
        </div>
      </div>
    `;
  }

  els.styleTestResult.innerHTML = `
    <div class="analysis-card">
      <h4>生效规则 (${rules.length})</h4>
      <div class="chip-list">${rulesHtml}</div>
    </div>
    <div class="analysis-card">
      <h4>待测文本命中 (${hits.length})</h4>
      ${renderHits(hits)}
    </div>
    ${compareHtml}
  `;
}

async function runUsage() {
  if (!state.activeBookId) return null;
  clearConflict();
  const params = {};
  const role = String(els.inputUsageRole?.value || "").trim();
  const chapter = String(els.inputUsageChapter?.value || "").trim();
  if (role) params.role = role;
  if (chapter) params.chapter = chapter;
  const context = captureBookContext();
  const res = await apiCall({ op: "usage", book: context.bookId, params });
  if (!isCurrentBookContext(context)) return null;
  if (res.status === "error") {
    showConflict(res);
    return res;
  }
  state.analysis.usage = res;
  renderUsageResult();
  return res;
}

function renderUsageResult() {
  if (!els.usageTableWrap) return;
  const res = state.analysis.usage;
  if (!res) {
    if (els.usageTotals) els.usageTotals.innerHTML = "";
    els.usageTableWrap.innerHTML = `<div class="empty-hint">点击「刷新用量」查询按书、章、角色与步骤记录的调用明细。</div>`;
    return;
  }
  const totals = res.totals || { known: 0, unknown: 0, count: 0 };
  if (els.usageTotals) {
    els.usageTotals.innerHTML = `
      <div class="kpi-card"><strong>${totals.count}</strong><span>总调用次数</span></div>
      <div class="kpi-card"><strong>${totals.known}</strong><span>已知总用量 (tokens)</span></div>
      <div class="kpi-card"><strong>${totals.unknown}</strong><span>缺失用量标未知</span></div>
    `;
  }
  const entries = res.entries || [];
  if (!entries.length) {
    els.usageTableWrap.innerHTML = `<div class="empty-hint">暂无调用明细记录。</div>`;
    return;
  }
  els.usageTableWrap.innerHTML = `
    <table class="data-table">
      <thead><tr><th>#</th><th>任务</th><th>步</th><th>角色/助手</th><th>模型</th><th>章节</th><th>类型</th><th>用量</th></tr></thead>
      <tbody>
        ${entries.map((e) => `
          <tr>
            <td>${e.seq}</td>
            <td><code>${escapeHtml(shortId(e.task, 8))}</code></td>
            <td>${e.step}</td>
            <td>${escapeHtml(e.role || "")} / ${escapeHtml(e.assistant || "")}</td>
            <td><code>${escapeHtml(e.model || "")}</code></td>
            <td><code>${escapeHtml(e.chapter || "")}</code></td>
            <td>${escapeHtml(e.kind || "")}</td>
            <td>${e.cost === null || e.cost === undefined ? "未知" : e.cost}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

async function runAudit() {
  if (!state.activeBookId) return null;
  clearConflict();
  const context = captureBookContext();
  const res = await apiCall({ op: "audit", book: context.bookId, params: {} });
  if (!isCurrentBookContext(context)) return null;
  if (res.status === "error") {
    showConflict(res);
    return res;
  }
  state.analysis.audit = res;
  renderAuditResult();
  return res;
}

function renderAuditResult() {
  if (!els.auditTableWrap) return;
  const res = state.analysis.audit;
  if (!res) {
    els.auditTableWrap.innerHTML = `<div class="empty-hint">点击「加载审计日志」查看所有写操作、审批与版本变更轨迹。</div>`;
    return;
  }
  const events = [...(res.events || [])].reverse();
  if (!events.length) {
    els.auditTableWrap.innerHTML = `<div class="empty-hint">暂无审计事件。</div>`;
    return;
  }
  els.auditTableWrap.innerHTML = `
    <table class="data-table">
      <thead><tr><th>#</th><th>操作</th><th>版本</th><th>执行者</th><th>草稿</th><th>任务</th><th>请求摘要</th></tr></thead>
      <tbody>
        ${events.map((ev) => `
          <tr>
            <td>${ev.seq}</td>
            <td><code>${escapeHtml(ev.op)}</code></td>
            <td>v${ev.version}</td>
            <td>${escapeHtml(ev.actor || "")}</td>
            <td>${ev.draft ? `<code>${escapeHtml(shortId(ev.draft, 8))}</code>` : "—"}</td>
            <td>${ev.task ? `<code>${escapeHtml(shortId(ev.task, 8))}</code>` : "—"}</td>
            <td><code>${escapeHtml(shortId(ev.request, 10))}</code></td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

// =========================================================================
// F14 / F18 / F19 Author Workflows Toolbox
// =========================================================================
function switchToolboxTab(subTab) {
  state.activeToolboxTab = subTab;
  document.querySelectorAll("[data-toolbox-tab]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.toolboxTab === subTab);
  });
  if (els.subToolboxWizard) els.subToolboxWizard.hidden = subTab !== "wizard";
  if (els.subToolboxLegacy) els.subToolboxLegacy.hidden = subTab !== "legacy";
  if (els.subToolboxResearch) els.subToolboxResearch.hidden = subTab !== "research";
  renderToolbox();
}

function renderReferencePickers() {
  const refs = state.references || [];
  if (els.wizardRefPicker) {
    const selectedSet = new Set(state.wizardState.references || []);
    els.wizardRefPicker.innerHTML = refs.length
      ? refs.map((r) => `
        <label class="checkbox-inline">
          <input type="checkbox" class="chkWizardRef" value="${escapeHtml(r.reference)}" ${selectedSet.has(r.reference) ? "checked" : ""}>
          <span>${escapeHtml(r.title)} (${r.chapters}章/${r.paragraphs}段)</span>
        </label>
      `).join("")
      : `<div class="empty-hint">暂无已导入的参考书（可在「参考书研究」中导入）</div>`;
  }
  if (els.researchRefPicker) {
    els.researchRefPicker.innerHTML = refs.length
      ? refs.map((r) => `
        <label class="checkbox-inline">
          <input type="checkbox" class="chkResearchRef" value="${escapeHtml(r.reference)}">
          <span>${escapeHtml(r.title)} <code>${escapeHtml(shortId(r.reference, 8))}</code> (${r.chapters}章/${r.paragraphs}段)</span>
        </label>
      `).join("")
      : `<div class="empty-hint">暂无已导入的参考书，请先在上方导入只读参考资料。</div>`;
  }
}

function renderToolbox() {
  renderReferencePickers();
  renderWizard();
  renderLegacyPanel();
  renderResearchResult();
}

// --- F18 Wizard ---
function syncWizardInputsToState() {
  if (!els.selectWizardMode) return;
  state.wizardState.mode = els.selectWizardMode.value === "free" ? "free" : "guided";
  state.wizardState.inspiration = els.inputWizardInspiration?.value || "";
  state.wizardState.draft = {
    ...(state.wizardState.draft || {}),
    genre: els.inputWizGenre?.value || "",
    audience: els.inputWizAudience?.value || "",
    length: els.inputWizLength?.value || "",
    pov: els.inputWizPov?.value || "",
    ban: els.inputWizBan?.value || "",
  };
  const checkedRefs = Array.from(document.querySelectorAll(".chkWizardRef:checked")).map((cb) => cb.value);
  if (els.wizardRefPicker && state.references.length) {
    state.wizardState.references = checkedRefs;
  }
}

function renderWizard() {
  if (!els.wizardCandidatesList) return;
  const w = state.wizardState;
  if (els.selectWizardMode) els.selectWizardMode.value = w.mode || "guided";
  if (els.inputWizardInspiration) els.inputWizardInspiration.value = w.inspiration || "";
  if (els.inputWizGenre) els.inputWizGenre.value = w.draft?.genre || "";
  if (els.inputWizAudience) els.inputWizAudience.value = w.draft?.audience || "";
  if (els.inputWizLength) els.inputWizLength.value = w.draft?.length || "";
  if (els.inputWizPov) els.inputWizPov.value = w.draft?.pov || "";
  if (els.inputWizBan) els.inputWizBan.value = w.draft?.ban || "";

  const candidates = w.candidates || [];
  if (!candidates.length) {
    els.wizardCandidatesList.innerHTML = `<div class="empty-hint">点击「+ 添加方案」拟定多个候选书名、冲突与读者定位，选定后再生成立项待审稿。</div>`;
  } else {
    els.wizardCandidatesList.innerHTML = candidates.map((c, idx) => {
      const selected = w.selected === c.id;
      return `
        <div class="wizard-candidate-row ${selected ? "selected" : ""}" data-wiz-idx="${idx}">
          <div class="analysis-card-head">
            <label class="checkbox-inline">
              <input type="radio" name="wizardSelected" value="${escapeHtml(c.id)}" ${selected ? "checked" : ""}>
              <strong>方案 ${escapeHtml(c.id)}</strong>
            </label>
            <button type="button" class="btn btn-danger-ghost btn-xs" data-wiz-remove="${idx}">移除</button>
          </div>
          <div class="field-row">
            <label class="field field-sm"><span>候选书名</span><input type="text" data-wiz-field="title" data-wiz-idx="${idx}" value="${escapeHtml(c.title || "")}"></label>
            <label class="field field-grow"><span>核心冲突</span><input type="text" data-wiz-field="conflict" data-wiz-idx="${idx}" value="${escapeHtml(c.conflict || "")}"></label>
            <label class="field field-sm"><span>读者定位</span><input type="text" data-wiz-field="audience" data-wiz-idx="${idx}" value="${escapeHtml(c.audience || "")}"></label>
          </div>
        </div>
      `;
    }).join("");
  }

  if (els.wizardStatusMeta) {
    els.wizardStatusMeta.textContent = state.activeBookId
      ? `模式：${w.mode === "free" ? "自由协作" : "分步引导"} · 候选方案 ${candidates.length} 个 · 当前选定：${w.selected || "未选定"}`
      : "请先选择一本作品。";
  }
}

async function handleSaveWizard() {
  if (!state.activeBookId) return null;
  clearConflict();
  syncWizardInputsToState();
  const w = state.wizardState;
  const params = {
    mode: w.mode,
    inspiration: w.inspiration,
    draft: w.draft,
  };
  if (w.references && w.references.length) {
    params.references = w.references;
  }
  const validCandidates = (w.candidates || []).filter(
    (c) => c.id && c.title?.trim() && c.conflict?.trim() && c.audience?.trim()
  );
  if (validCandidates.length) {
    params.candidates = validCandidates.map((c) => ({
      id: c.id,
      title: c.title.trim(),
      conflict: c.conflict.trim(),
      audience: c.audience.trim(),
    }));
    if (w.selected && validCandidates.some((c) => c.id === w.selected)) {
      params.selected = w.selected;
    }
  }
  const context = captureBookContext();
  const res = await apiCall({
    op: "wizard",
    book: context.bookId,
    base: state.latestVersion,
    key: genKey(),
    params,
  });
  if (!isCurrentBookContext(context)) return null;
  if (res.status === "error") {
    showConflict(res);
    return res;
  }
  hydrateWizardFromBook({ wizard: res.wizard });
  if (state.latestBookData) state.latestBookData.wizard = res.wizard;
  renderWizard();
  toast("已保存开书向导私有草稿（未写入正式设定）。", "success");
  return res;
}

async function handleProposeFromWizard() {
  if (!state.activeBookId) return null;
  clearConflict();
  syncWizardInputsToState();
  const w = state.wizardState;
  const chosen = (w.candidates || []).find((c) => c.id === w.selected);
  if (!chosen) {
    toast("请先在候选方案中选定一个方案，再生成立项提案。", "warn");
    return null;
  }
  const draftFields = w.draft || {};
  const briefPatch = {
    id: "brief-main",
    type: "brief",
    title: chosen.title || state.latestBookData?.title || "作品立项",
    genre: (draftFields.genre || state.latestBookData?.genre || "其他").trim(),
    text: `书名定位：${chosen.title}\n核心冲突：${chosen.conflict}\n目标读者：${draftFields.audience || chosen.audience}${draftFields.ban ? `\n禁写项：${draftFields.ban}` : ""}`,
  };
  const audienceVal = (draftFields.audience || chosen.audience || "").trim();
  if (audienceVal) briefPatch.audience = audienceVal;
  if (draftFields.length && draftFields.length.trim()) briefPatch.length = draftFields.length.trim();
  if (draftFields.pov && draftFields.pov.trim()) briefPatch.pov = draftFields.pov.trim();
  if (draftFields.ban && draftFields.ban.trim()) briefPatch.ban = draftFields.ban.trim();
  const ideaPatch = {
    id: "idea-main",
    type: "idea",
    title: chosen.title,
    text: `${chosen.conflict}${w.inspiration ? `\n灵感来源：${w.inspiration}` : ""}`,
  };
  const context = captureBookContext();
  const reqPayload = {
    op: "propose",
    book: context.bookId,
    base: state.latestVersion,
    key: genKey(),
    params: { changes: [briefPatch, ideaPatch] },
  };
  const res = await apiCall(reqPayload);
  if (!isCurrentBookContext(context)) return null;
  if (res.status === "error") {
    showConflict(res, { retryPayload: reqPayload });
    return res;
  }
  state.activeDraft = res;
  state.deleteConfirmSet.clear();
  rememberDraftId(context.bookId, res.draft);
  toast(`已按选定方案生成立项待审提案（${shortId(res.draft)}），请在右侧审批。`, "success");
  await refreshKnownDrafts(context.bookId, context.seq, res.draft);
  if (!isCurrentBookContext(context)) return res;
  renderAll();
  return res;
}

// --- F19 Legacy Import ---
async function handleLegacyPreview() {
  if (!state.activeBookId) return null;
  clearConflict();
  const text = String(els.inputLegacyText?.value || "");
  if (!text.trim()) {
    toast("请先粘贴或上传旧稿正文。", "warn");
    return null;
  }
  const context = captureBookContext();
  const res = await apiCall({
    op: "legacy_preview",
    book: context.bookId,
    params: { text },
  });
  if (!isCurrentBookContext(context)) return null;
  if (res.status === "error") {
    showConflict(res);
    return res;
  }
  state.legacy = {
    chapters: (res.chapters || []).map((c) => ({ ...c })),
    imported: false,
    candidates: [],
    batches: [],
    draft: null,
  };
  renderLegacyPanel();
  toast(`已识别 ${state.legacy.chapters.length} 个旧稿章节，请核对卷章边界后导入会话。`, "info");
  return res;
}

function renderLegacyPanel() {
  if (!els.legacyChaptersCard || !els.legacyChaptersList) return;
  const chapters = state.legacy.chapters || [];
  els.legacyChaptersCard.hidden = !chapters.length;
  if (els.legacyChapterCount) els.legacyChapterCount.textContent = String(chapters.length);
  els.legacyChaptersList.innerHTML = chapters.map((ch, idx) => `
    <div class="legacy-chapter-row" data-legacy-idx="${idx}">
      <div class="field-row">
        <label class="field field-sm"><span>章节 ID</span><input type="text" data-legacy-field="id" data-legacy-idx="${idx}" value="${escapeHtml(ch.id)}"></label>
        <label class="field field-xs"><span>卷</span><input type="number" min="1" data-legacy-field="volume" data-legacy-idx="${idx}" value="${ch.volume}"></label>
        <label class="field field-xs"><span>序</span><input type="number" min="1" data-legacy-field="order" data-legacy-idx="${idx}" value="${ch.order}"></label>
        <label class="field field-grow"><span>标题</span><input type="text" data-legacy-field="title" data-legacy-idx="${idx}" value="${escapeHtml(ch.title || "")}"></label>
      </div>
      <textarea rows="2" data-legacy-field="text" data-legacy-idx="${idx}">${escapeHtml(ch.text || "")}</textarea>
    </div>
  `).join("");

  if (els.legacyExtractCard) {
    els.legacyExtractCard.hidden = !state.legacy.imported;
  }
  if (els.selectLegacyCandSource) {
    const prev = els.selectLegacyCandSource.value;
    els.selectLegacyCandSource.innerHTML = chapters.map((c) =>
      `<option value="${escapeHtml(c.id)}">${escapeHtml(`${c.title || c.id} (${c.id}, ${c.paragraphs || 1}段)`)}</option>`
    ).join("");
    if (prev) els.selectLegacyCandSource.value = prev;
  }
  if (els.legacySessionMeta) {
    els.legacySessionMeta.textContent = state.legacy.imported
      ? `已导入 ${chapters.length} 章 · 已提取候选资料 ${state.legacy.candidates.length} 条 · 已完成批次：${state.legacy.batches.join(", ") || "无"}`
      : "";
  }
}

async function handleLegacyImport() {
  if (!state.activeBookId || !state.legacy.chapters.length) return null;
  clearConflict();
  const chapters = state.legacy.chapters.map((ch) => ({
    id: String(ch.id || "").trim(),
    volume: parseInt(ch.volume, 10) || 1,
    order: parseInt(ch.order, 10) || 1,
    title: String(ch.title || "").trim(),
    text: String(ch.text || ""),
  }));
  const context = captureBookContext();
  const res = await apiCall({
    op: "legacy_import",
    book: context.bookId,
    base: state.latestVersion,
    key: genKey(),
    params: { chapters },
  });
  if (!isCurrentBookContext(context)) return null;
  if (res.status === "error") {
    showConflict(res);
    return res;
  }
  state.legacy = {
    chapters: (res.chapters || []).map((c) => ({ ...c })),
    imported: true,
    candidates: res.candidates || [],
    batches: res.batches || [],
    draft: res.draft || null,
  };
  renderLegacyPanel();
  toast(`已导入 ${state.legacy.chapters.length} 章到旧稿接续会话，可分批提取资料或直接生成待审提案。`, "success");
  return res;
}

async function handleLegacyExtract() {
  if (!state.activeBookId || !state.legacy.imported) return null;
  clearConflict();
  const batch = String(els.inputLegacyBatch?.value || "").trim();
  const id = String(els.inputLegacyCandId?.value || "").trim();
  const type = els.selectLegacyCandType?.value || "character";
  const source = els.selectLegacyCandSource?.value || "";
  const paragraph = parseInt(els.inputLegacyCandPara?.value || "1", 10);
  const text = String(els.inputLegacyCandText?.value || "").trim();
  const quote = String(els.inputLegacyCandQuote?.value || "").trim();

  if (!batch || !id || !source || !text || !Number.isInteger(paragraph) || paragraph < 1) {
    toast("请完整填写批次 ID、候选 ID、来源章、段号与说明。", "warn");
    return null;
  }
  const cand = { id, type, source, paragraph, text };
  if (quote) cand.quote = quote;

  const context = captureBookContext();
  const res = await apiCall({
    op: "legacy_extract",
    book: context.bookId,
    base: state.latestVersion,
    key: genKey(),
    params: { batch, candidates: [cand] },
  });
  if (!isCurrentBookContext(context)) return null;
  if (res.status === "error") {
    showConflict(res);
    return res;
  }
  state.legacy.candidates = res.candidates || [];
  state.legacy.batches = res.batches || [];
  if (els.inputLegacyBatch) els.inputLegacyBatch.value = `batch-${state.legacy.batches.length + 1}`;
  if (els.inputLegacyCandId) els.inputLegacyCandId.value = "";
  if (els.inputLegacyCandText) els.inputLegacyCandText.value = "";
  if (els.inputLegacyCandQuote) els.inputLegacyCandQuote.value = "";
  renderLegacyPanel();
  toast(`批次 ${batch} 提取成功，累计 ${state.legacy.candidates.length} 条候选资料。`, "success");
  return res;
}

async function handleLegacyCommit() {
  if (!state.activeBookId || !state.legacy.imported) return null;
  clearConflict();
  const context = captureBookContext();
  const res = await apiCall({
    op: "legacy_commit",
    book: context.bookId,
    base: state.latestVersion,
    key: genKey(),
    params: {},
  });
  if (!isCurrentBookContext(context)) return null;
  if (res.status === "error") {
    showConflict(res);
    return res;
  }
  state.legacy.draft = res.draft;
  state.activeDraft = res;
  state.deleteConfirmSet.clear();
  rememberDraftId(context.bookId, res.draft);
  toast(`已生成旧稿接续待审提案（${shortId(res.draft)}），请在右侧核对后审批。`, "success");
  await refreshKnownDrafts(context.bookId, context.seq, res.draft);
  if (!isCurrentBookContext(context)) return res;
  renderAll();
  return res;
}

// --- F14 Reference Research ---
async function handleReferenceImport(e) {
  if (e) e.preventDefault();
  clearConflict();
  const title = String(els.inputRefTitle?.value || "").trim();
  const genre = String(els.inputRefGenre?.value || "参考").trim() || "参考";
  const text = String(els.inputRefText?.value || "");
  const characters = splitListInput(els.inputRefChars?.value || "");
  if (!title || !text.trim()) {
    toast("请填写参考书名与原文内容。", "warn");
    return null;
  }
  const params = { title, genre, text };
  if (characters.length) params.characters = characters;
  const res = await apiCall({
    op: "reference_import",
    base: 0,
    key: genKey(),
    params,
  });
  if (res.status === "error") {
    showConflict(res);
    return res;
  }
  if (els.inputRefTitle) els.inputRefTitle.value = "";
  if (els.inputRefChars) els.inputRefChars.value = "";
  if (els.inputRefText) els.inputRefText.value = "";
  toast(`已导入只读参考书《${res.title}》（${res.chapters}章/${res.paragraphs}段）。`, "success");
  await loadBooks(true);
  return res;
}

async function handleRunResearch(explicitRefs = null) {
  if (!state.activeBookId) {
    toast("请先在左侧选择目标作品，再运行参考书研究。", "warn");
    return null;
  }
  clearConflict();
  const references = Array.isArray(explicitRefs)
    ? explicitRefs
    : Array.from(document.querySelectorAll(".chkResearchRef:checked")).map((cb) => cb.value);
  if (!references.length) {
    toast("请至少勾选一本授权参考书（未勾选资料不参与分析）。", "warn");
    return null;
  }
  const dimensions = Array.from(document.querySelectorAll(".chkResearchDim:checked")).map((cb) => cb.value);
  const chars = splitListInput(els.inputResearchChars?.value || "");
  const params = {
    references,
    dimensions: dimensions.length ? dimensions : ["character", "pacing", "structure"],
  };
  if (chars.length) params.characters = chars;

  const context = captureBookContext();
  const res = await apiCall({ op: "research", book: context.bookId, params });
  if (!isCurrentBookContext(context)) return null;
  if (res.status === "error") {
    showConflict(res);
    return res;
  }
  state.researchResult = res;
  renderResearchResult();
  return res;
}

function renderResearchResult() {
  if (!els.researchResultList) return;
  const res = state.researchResult;
  if (!res) {
    els.researchResultList.innerHTML = `<div class="empty-hint">勾选参考书后运行对比研究；结果附带原书与段落出处，与正式设定严格分离。</div>`;
    return;
  }
  const notes = res.notes || [];
  const omitted = res.omitted || [];
  if (!notes.length) {
    els.researchResultList.innerHTML = `<div class="empty-hint">所选参考书与维度下无研究笔记${omitted.length ? `（未命中 ${omitted.length} 项）` : ""}。</div>`;
    return;
  }
  const notesHtml = notes.map((n) => {
    const citesHtml = (n.sources || []).map((c) => `
      <div class="muted-text">出处：${escapeHtml(n.reference_title || c.reference)} · ${escapeHtml(c.chapter_title || c.chapter)} 第 ${c.paragraph} 段 — 「${escapeHtml(c.quote || "")}」</div>
    `).join("");
    return `
      <div class="issue-card verified">
        <div class="warning-head">
          <strong>${escapeHtml(n.reference_title || n.reference)} · ${escapeHtml(n.dimension)}</strong>
          <span class="bible-badge">研究笔记（非正式设定）</span>
        </div>
        <div>${escapeHtml(n.text || "")}</div>
        ${citesHtml}
      </div>
    `;
  }).join("");
  const omittedHtml = omitted.length
    ? `<div class="muted-text">未命中项：${omitted.map((o) => `${escapeHtml(o.character || "")} (${escapeHtml(o.reason || "")})`).join("、")}</div>`
    : "";
  els.researchResultList.innerHTML = notesHtml + omittedHtml;
}

// Jump helper from links/search/review/impact
function jumpToRecord(recordId) {
  const rec = state.bookData?.records?.[recordId];
  if (!rec) return;
  if (rec.type === "chapter") {
    selectChapter(rec.id);
    switchCenterTab("readback");
  } else {
    switchCenterTab("bible");
    selectBibleRecord(rec.id);
  }
}

// Lookup Draft Manually by ID (uses allowed op: "draft")
async function handleLookupDraft() {
  const id = els.inputDraftLookup.value.trim();
  if (!id || !state.activeBookId) return;
  clearConflict();
  const context = captureBookContext();
  const res = await apiCall({
    op: "draft",
    book: context.bookId,
    params: { draft: id },
  });
  if (!isCurrentBookContext(context)) return;
  if (res.status === "error") {
    showConflict(res);
    return;
  }
  rememberDraftId(context.bookId, res.draft);
  state.activeDraft = res;
  const idx = state.drafts.findIndex((d) => d.draft === res.draft);
  if (idx >= 0) {
    state.drafts[idx] = res;
  } else {
    state.drafts.unshift(res);
  }
  state.deleteConfirmSet.clear();
  renderDraftHistory();
  renderProposal();
  toast(`已载入提案 ${shortId(res.draft)}`, "info");
}

// UI Tab Switching
function switchCenterTab(tab) {
  state.activeCenterTab = tab;
  const tabMap = {
    editor: [els.tabEditor, els.paneEditor],
    readback: [els.tabReadback, els.paneReadback],
    bible: [els.tabBible, els.paneBible],
    render: [els.tabRenderBook, els.paneRenderBook],
    analysis: [els.tabAnalysis, els.paneAnalysis],
    toolbox: [els.tabToolbox, els.paneToolbox],
  };
  for (const [key, [btn, pane]] of Object.entries(tabMap)) {
    const active = key === tab;
    if (btn) {
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    }
    if (pane) pane.hidden = !active;
  }

  if (tab === "readback") {
    renderOfficialReadback();
  } else if (tab === "bible") {
    renderBible();
  } else if (tab === "render") {
    if (state.activeBookId && state.bookData && !state.renderResult) {
      runBackendRender();
    } else {
      renderFullBookOfficial();
    }
  } else if (tab === "analysis") {
    renderAnalysisControls();
  } else if (tab === "toolbox") {
    renderToolbox();
  }
}

function switchNavTab(tab) {
  state.activeNavTab = tab;
  els.tabNavChapters.classList.toggle("active", tab === "chapters");
  els.tabNavChapters.setAttribute("aria-selected", String(tab === "chapters"));
  els.tabNavSearch.classList.toggle("active", tab === "search");
  els.tabNavSearch.setAttribute("aria-selected", String(tab === "search"));

  els.chapterList.hidden = tab !== "chapters";
  els.searchPanel.hidden = tab !== "search";

  if (tab === "search" && state.activeBookId && !state.searchResults) {
    runOfficialSearch();
  }
}

// Render Functions
function renderAll() {
  renderTopBar();
  renderBookList();
  renderChapterList();
  renderEditorControls();
  renderOfficialReadback();
  renderBible();
  renderFullBookOfficial();
  renderAnalysisControls();
  renderToolbox();
  renderDraftHistory();
  renderTaskHistory();
  renderProposal();
}

function renderTopBar() {
  if (!state.activeBookId || !state.bookData) {
    els.activeBookBar.innerHTML = `<span class="book-crumb-empty">未选择作品</span>`;
    els.versionPickerWrap.hidden = true;
    els.historyBanner.hidden = true;
    els.workspaceMeta.textContent = "";
    return;
  }

  els.activeBookBar.innerHTML = `
    <span class="book-crumb-title" title="${escapeHtml(state.bookData.title)}">${escapeHtml(state.bookData.title)}</span>
    <span class="book-crumb-tag">${escapeHtml(state.bookData.genre || "其他")}</span>
    <span class="book-crumb-id" title="Book ID: ${escapeHtml(state.activeBookId)}">#${escapeHtml(shortId(state.activeBookId, 8))}</span>
  `;

  els.versionPickerWrap.hidden = false;
  const opts = [];
  for (let v = state.latestVersion; v >= 0; v--) {
    const label = v === state.latestVersion ? `v${v}（最新）` : `v${v}（历史）`;
    opts.push(`<option value="${v}" ${v === state.viewedVersion ? "selected" : ""}>${label}</option>`);
  }
  els.versionSelect.innerHTML = opts.join("");

  const isHistorical = state.viewedVersion !== state.latestVersion;
  els.historyBanner.hidden = !isHistorical;
  if (isHistorical) {
    els.historyVersionLabel.textContent = `v${state.viewedVersion}`;
  }

  const chapterCount = getOrderedChapters(state.bookData).length;
  els.workspaceMeta.textContent = `正式版 v${state.viewedVersion} · ${chapterCount} 章`;
}

function renderBookList() {
  if (!state.books.length) {
    els.bookList.innerHTML = `<div class="empty-hint">书库为空，点击上方「+ 新建作品」开书。</div>`;
    return;
  }

  els.bookList.innerHTML = state.books
    .map((b) => {
      const active = b.book === state.activeBookId;
      return `
        <button type="button" class="book-item ${active ? "active" : ""}" data-book-id="${escapeHtml(b.book)}" role="option" aria-selected="${active}">
          <div class="book-item-top">
            <span class="book-item-title" title="${escapeHtml(b.title)}">${escapeHtml(b.title)}</span>
            <span class="book-item-ver">v${b.version}</span>
          </div>
          <div class="book-item-meta">
            <span>${escapeHtml(b.genre || "其他")}</span>
            <span class="book-item-id" title="${escapeHtml(b.book)}">${escapeHtml(shortId(b.book, 8))}</span>
          </div>
        </button>
      `;
    })
    .join("");
}

function renderChapterList() {
  els.btnNewChapter.disabled = !state.activeBookId;

  if (!state.activeBookId || !state.bookData) {
    els.chapterCount.textContent = "0";
    els.otherRecordCount.textContent = "0";
    els.chapterList.innerHTML = `<div class="empty-hint">请先选择或创建一本作品</div>`;
    return;
  }

  const chapters = getOrderedChapters(state.bookData);
  const totalRecords = Object.keys(state.bookData.records || {}).length;
  els.chapterCount.textContent = String(chapters.length);
  els.otherRecordCount.textContent = String(totalRecords);

  if (!chapters.length) {
    els.chapterList.innerHTML = `<div class="empty-hint">正式版 v${state.viewedVersion} 暂无章节，点击「+ 新建章节」开始写作。</div>`;
    return;
  }

  els.chapterList.innerHTML = chapters
    .map((ch) => {
      const active = !state.isCreatingChapter && state.selectedChapterId === ch.id;
      const vol = ch.volume ?? 1;
      const displayTitle = ch.title ? ch.title : `第${ch.order}章`;
      const charLen = (ch.text || "").length;
      return `
        <button type="button" class="chapter-item ${active ? "active" : ""}" data-chapter-id="${escapeHtml(ch.id)}">
          <div class="chapter-item-top">
            <span class="chapter-item-order">第${vol}卷 · 第${ch.order}章</span>
            ${ch.locked ? `<span class="badge-lock">已锁</span>` : ""}
          </div>
          <div class="chapter-item-title" title="${escapeHtml(displayTitle)}">${escapeHtml(displayTitle)}</div>
          <div class="chapter-item-meta">
            <code>${escapeHtml(ch.id)}</code>
            <span>${charLen} 字</span>
          </div>
        </button>
      `;
    })
    .join("");
}

function renderEditorControls() {
  const hasBook = Boolean(state.activeBookId);
  const hasForm = hasBook && (state.isCreatingChapter || Boolean(state.selectedChapterId));

  els.editorEmptyState.hidden = hasForm;
  els.editorForm.hidden = !hasForm;

  if (!hasBook) {
    els.btnEmptyCreateBook.hidden = false;
  } else if (!hasForm) {
    els.btnEmptyCreateBook.hidden = true;
    els.editorEmptyState.querySelector("h3").textContent = `《${state.bookData?.title || "当前作品"}》尚无章节`;
    els.editorEmptyState.querySelector("p").textContent =
      "点击左侧「+ 新建章节」撰写第一章。所有修改都会先生成待审提案，经你确认差异并批准后才写入正式稿。";
  }

  if (state.staleCompare) {
    els.staleComparePanel.hidden = false;
    els.staleOfficialVer.textContent = state.staleCompare.officialVer;
    els.staleOfficialText.textContent = state.staleCompare.officialText;
    els.staleLocalText.textContent = state.staleCompare.localText;
  } else {
    els.staleComparePanel.hidden = true;
  }

  if (!hasForm) return;

  const existing = !state.isCreatingChapter ? getLatestChapter(state.selectedChapterId) : null;
  els.editModeRow.hidden = !existing;
  els.rangeControls.hidden = !existing || state.editMode !== "range";

  if (existing) {
    els.btnToggleLock.textContent = existing.locked ? "解锁章节（独立提案）" : "锁定章节";
    els.btnProposeDelete.disabled = Boolean(existing.locked || (existing.protected && existing.protected.length));

    const notices = [];
    if (existing.locked) {
      notices.push("该章节当前处于锁定状态（locked=true），须先生成并批准独立解锁提案，才可修改正文或删除。");
    }
    if (existing.protected && existing.protected.length) {
      const spans = existing.protected.map(([a, b]) => `[${a}, ${b})`).join("、");
      notices.push(`存在手稿保护区间 ${spans}，修改不得变动保护区间内的原文。`);
    }
    if (notices.length) {
      els.chapterProtectionNotice.textContent = notices.join(" ");
      els.chapterProtectionNotice.hidden = false;
    } else {
      els.chapterProtectionNotice.hidden = true;
    }

    if (state.editMode === "replace") {
      els.editorTextLabel.textContent = "候选正文（整章改写）";
    } else if (state.editMode === "append") {
      els.editorTextLabel.textContent = "续写内容（将追加到正式稿末尾）";
    } else {
      els.editorTextLabel.textContent = "局部替换文本（将替换上方选定区间）";
    }
  } else {
    els.chapterProtectionNotice.hidden = true;
    els.editorTextLabel.textContent = "新章节候选正文";
  }

  updateEditorMeta();
}

function renderOfficialReadback() {
  if (!state.activeBookId || !state.bookData) {
    els.readbackSheet.innerHTML = `<div class="empty-hint">请先选择作品与章节以回读正式稿。</div>`;
    return;
  }

  const ch = getViewedChapter(state.selectedChapterId);
  if (!ch) {
    els.readbackSheet.innerHTML = `<div class="empty-hint">正式版 v${state.viewedVersion} 中尚未选中有效章节。请从左侧章节目录选择。</div>`;
    return;
  }

  const vol = ch.volume ?? 1;
  const title = ch.title || `第${ch.order}章`;
  const paragraphs = String(ch.text || "").split(/\n+/);
  const customKeys = Object.keys(ch).filter(
    (k) => !["id", "type", "volume", "order", "title", "text", "locked", "protected", "refs"].includes(k)
  );

  els.readbackSheet.innerHTML = `
    <div class="readback-header">
      <div class="readback-badges">
        <span class="official-seal">正式稿回读 · v${state.viewedVersion}</span>
        <span class="book-crumb-tag">第${vol}卷 · 第${ch.order}章</span>
        ${ch.locked ? `<span class="badge-lock">已锁定</span>` : ""}
      </div>
      <h1 class="readback-title">${escapeHtml(title)}</h1>
      <div class="readback-submeta">
        <span>记录 ID：<code>${escapeHtml(ch.id)}</code></span>
        <span>正文字数：${(ch.text || "").length} 字</span>
        <span>来源版本：正式版 v${state.viewedVersion}${state.viewedVersion === state.latestVersion ? "（最新）" : "（历史快照）"}</span>
        ${customKeys.length ? `<span>扩展字段：${escapeHtml(customKeys.join(", "))}</span>` : ""}
      </div>
    </div>
    <div class="readback-prose">
      ${paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}
    </div>
    <div class="readback-footer-actions">
      <button type="button" class="btn btn-secondary btn-sm" id="btnEditFromReadback">前往编辑此章（生成新提案）</button>
    </div>
  `;

  const editBtn = $("btnEditFromReadback");
  if (editBtn) {
    editBtn.addEventListener("click", () => {
      if (state.viewedVersion !== state.latestVersion) {
        openHistoricalVersion(state.latestVersion).then(() => {
          loadEditorFromSelectedChapter();
          switchCenterTab("editor");
        });
      } else {
        loadEditorFromSelectedChapter();
        switchCenterTab("editor");
      }
    });
  }
}

function renderDraftHistory() {
  els.draftListCount.textContent = String(state.drafts.length);
  if (!state.drafts.length) {
    els.draftHistoryList.innerHTML = `<div class="empty-hint">暂无提案记录，可输入 Draft ID 查询</div>`;
    return;
  }

  els.draftHistoryList.innerHTML = state.drafts
    .map((d) => {
      const active = state.activeDraft?.draft === d.draft;
      const isStale = d.status === "pending" && d.base !== state.latestVersion;
      const badgeClass = d.status || "pending";
      return `
        <button type="button" class="draft-history-item ${active ? "active" : ""}" data-draft-id="${escapeHtml(d.draft)}">
          <span>
            <code>${escapeHtml(shortId(d.draft, 10))}</code>
            <span class="draft-item-ver">v${d.base}${isStale ? " 过期" : ""}</span>
          </span>
          <span class="status-badge ${badgeClass}">${escapeHtml(d.status)}</span>
        </button>
      `;
    })
    .join("");
}

function ensureRewriteSelection(draft) {
  const ids = new Set((draft.changes || []).map((item) => item.id));
  if (state.changeSelectionDraft !== draft.draft) {
    state.changeSelectionDraft = draft.draft;
    state.selectedChangeIds = new Set(ids);
    return;
  }
  for (const id of Array.from(state.selectedChangeIds)) {
    if (!ids.has(id)) state.selectedChangeIds.delete(id);
  }
}

function renderProposal() {
  const draft = state.activeDraft;
  if (!draft) {
    els.proposalEmpty.hidden = false;
    els.proposalDetail.hidden = true;
    return;
  }

  ensureRewriteSelection(draft);
  els.proposalEmpty.hidden = true;
  els.proposalDetail.hidden = false;

  const isPending = draft.status === "pending";
  const isStale = isPending && draft.base !== state.latestVersion;
  const confirmEnabled = state.harness?.capabilities?.confirm === true;

  els.propStatusBadge.className = `status-badge ${draft.status}`;
  els.propStatusBadge.textContent = STATUS_LABELS[draft.status] || draft.status;

  els.propBaseTag.className = `proposal-base-tag ${isStale ? "stale" : ""}`;
  els.propBaseTag.textContent = isStale
    ? `基线 v${draft.base} ≠ 当前 v${state.latestVersion}`
    : `基线 v${draft.base}（当前正式版 v${state.latestVersion}）`;

  const bookTitle = state.latestBookData?.title || "";
  els.propBookLabel.innerHTML = `${escapeHtml(bookTitle)} <code>${escapeHtml(shortId(draft.book || state.activeBookId, 8))}</code>`;
  els.propDraftId.textContent = draft.draft;
  els.propPreviewHash.textContent = draft.preview || "";
  els.propPreviewHash.title = draft.preview || "";

  if (draft.parent) {
    els.propParentLabel.hidden = false;
    els.propParentVal.hidden = false;
    els.propParentId.textContent = draft.parent;
  } else {
    els.propParentLabel.hidden = true;
    els.propParentVal.hidden = true;
  }

  const affected = draft.affected || [];
  els.propAffected.innerHTML = affected.length
    ? affected.map((id) => `<code>${escapeHtml(id)}</code>`).join(" ")
    : `<span class="muted-text">无</span>`;

  if (isStale) {
    els.propStaleAlert.hidden = false;
    els.propStaleMsg.textContent = `此提案基于正式版 v${draft.base} 生成，但当前最新正式版已推进至 v${state.latestVersion}。直接批准将被后端以 STALE 阻断；请刷新最新正式稿并重新制稿。`;
  } else {
    els.propStaleAlert.hidden = true;
  }

  // Review Warnings
  const warnings = draft.warnings || [];
  els.propWarningsCount.textContent = String(warnings.length);
  if (warnings.length > 0) {
    els.propWarningsBox.hidden = false;
    els.propWarningsList.innerHTML = warnings
      .map((w) => {
        const verifiedClass = w.verified ? "verified" : "";
        const location = w.paragraph ? `第 ${w.paragraph} 段` : w.conflict ? `偏好冲突: ${w.conflict}` : "";
        const detail = w.fragment
          ? `命中「${w.fragment}」· ${w.advice || ""}`
          : w.conflict
            ? `规则 ${w.rule} 与 ${w.previous} 在「${w.conflict}」上冲突`
            : w.advice || JSON.stringify(w);
        return `
          <li class="warning-item">
            <div class="warning-head">
              <strong>${escapeHtml(w.chapter || "")} ${escapeHtml(location)}</strong>
              <span class="warning-assess ${verifiedClass}">${escapeHtml(w.assessment || "待核实")}</span>
            </div>
            <div>${escapeHtml(detail)}</div>
            <div class="warning-source">
              依据：<code>${escapeHtml(w.rule || "")}</code>
              ${w.sources?.length ? `（正式来源：${w.sources.map((s) => escapeHtml(s)).join(", ")}）` : ""}
            </div>
          </li>
        `;
      })
      .join("");
  } else {
    els.propWarningsBox.hidden = true;
  }

  // Changes Diff Cards
  const changes = draft.changes || [];
  els.propChangesCount.textContent = String(changes.length);
  els.propChangesList.innerHTML = changes
    .map((item) => renderDiffCard(item, state.selectedChangeIds.has(item.id)))
    .join("");

  // Explicit Delete Confirmation for Deleted Chapters
  const deletedChapterIds = getDeletedChapterIds(draft);
  if (isPending && deletedChapterIds.length > 0) {
    els.deleteConfirmBox.hidden = false;
    els.deleteConfirmList.innerHTML = deletedChapterIds
      .map((id) => {
        const checked = state.deleteConfirmSet.has(id);
        return `
          <label class="delete-confirm-item">
            <input type="checkbox" data-confirm-delete-id="${escapeHtml(id)}" ${checked ? "checked" : ""}>
            <span>确认永久删除章节 <code>${escapeHtml(id)}</code></span>
          </label>
        `;
      })
      .join("");
  } else {
    els.deleteConfirmBox.hidden = true;
    els.deleteConfirmList.innerHTML = "";
  }

  // Decision Buttons State
  const hasEditableChapter = changes.some((c) => c.after && c.after.type === "chapter");
  const allDeletesConfirmed = deletedChapterIds.every((id) => state.deleteConfirmSet.has(id));
  const allChangesSelected = hasCompleteDraftSelection(draft);
  els.btnApproveDraft.disabled = !isPending || isStale || !confirmEnabled
    || !allDeletesConfirmed || !allChangesSelected;
  els.btnRejectDraft.disabled = !isPending || isStale || !confirmEnabled;
  els.btnRewriteDraft.disabled = !isPending || isStale || !confirmEnabled || state.selectedChangeIds.size === 0;
  els.btnRebaseDraft.disabled = !isStale || !confirmEnabled;
  els.btnLoadDraftToEditor.disabled = !hasEditableChapter;

  if (!isPending) {
    els.decisionNote.textContent = `该提案已处于终态（${STATUS_LABELS[draft.status] || draft.status}），不可再次审批。`;
  } else if (!confirmEnabled) {
    els.decisionNote.textContent = "当前 Harness 未启用 confirm 通道，提案停留在待审，不可批准或拒绝。";
  } else if (deletedChapterIds.length > 0 && !allDeletesConfirmed) {
    els.decisionNote.textContent = "请先勾选上方删章二次确认，再执行批准。";
  } else if (isStale) {
    els.decisionNote.textContent = "该提案基线已落后，批准、拒绝与重写已禁用；请点击 rebase 按最新正式版重制，或载入编辑器手动重新制稿。";
  } else if (!allChangesSelected) {
    els.decisionNote.textContent = `当前仅勾选 ${state.selectedChangeIds.size}/${changes.length} 项，不能按原稿整稿批准；请先生成关联新稿。`;
  } else {
    els.decisionNote.textContent = `所有变更均需作者核对作品、基线与差异后手动点击批准；已勾选 ${state.selectedChangeIds.size}/${changes.length} 项，可仅采纳所选变更生成关联新稿。`;
  }
}

function renderDiffCard(item, selected = true) {
  const before = item.before;
  const after = item.after;
  const rec = after || before || {};
  const opType = !before ? "add" : !after ? "del" : "mod";
  const opLabel = opType === "add" ? "新增" : opType === "del" ? "删除" : "修改";
  const typeLabel = RECORD_TYPE_LABELS[rec.type] || rec.type || "记录";

  const metaDiffs = [];
  const metaKeys = new Set([
    ...Object.keys(before || {}),
    ...Object.keys(after || {}),
  ]);
  metaKeys.delete("text");
  metaKeys.delete("id");
  metaKeys.delete("type");

  for (const key of Array.from(metaKeys).sort()) {
    const bv = before?.[key];
    const av = after?.[key];
    if (JSON.stringify(bv) !== JSON.stringify(av)) {
      const bStr = bv === undefined ? "无" : JSON.stringify(bv);
      const aStr = av === undefined ? "无" : JSON.stringify(av);
      metaDiffs.push(`<div>字段 <code>${escapeHtml(key)}</code>：${escapeHtml(bStr)} → <strong>${escapeHtml(aStr)}</strong></div>`);
    }
  }

  const lines = computeLineDiff(before?.text ?? null, after?.text ?? null);
  const diffLinesHtml = lines
    .map((line) => {
      const sign = line.type === "add" ? "+" : line.type === "del" ? "-" : " ";
      return `<div class="diff-line ${line.type}"><span class="diff-line-sign">${sign}</span><span>${escapeHtml(line.text || " ")}</span></div>`;
    })
    .join("");

  return `
    <div class="diff-card">
      <div class="diff-card-head">
        <div class="diff-card-id">
          <label class="diff-select" title="勾选后可在重写时保留此变更">
            <input type="checkbox" data-change-select-id="${escapeHtml(item.id)}" ${selected ? "checked" : ""}>
            <span>保留</span>
          </label>
          <span class="op-pill ${opType}">${opLabel}</span>
          <code>${escapeHtml(item.id)}</code>
        </div>
        <div class="diff-card-tags">
          <span class="kind-pill">${escapeHtml(typeLabel)}</span>
          ${item.memory ? `<span class="kind-pill memory-pill">记忆</span>` : ""}
        </div>
      </div>
      ${metaDiffs.length ? `<div class="diff-meta-changes">${metaDiffs.join("")}</div>` : ""}
      <div class="diff-lines">${diffLinesHtml || `<div class="diff-line ctx"><span class="diff-line-sign"> </span><span>（正文未变动）</span></div>`}</div>
    </div>
  `;
}

// Event Wiring
function bindEvents() {
  // Top Bar
  els.btnRefreshAll.addEventListener("click", async () => {
    await handshake();
    await loadBooks(true);
    if (state.activeBookId) {
      await selectBook(state.activeBookId, {
        preserveDraftId: state.activeDraft?.draft,
        preserveChapterId: state.selectedChapterId,
      });
    }
    toast("已从后端同步最新书库状态", "info");
  });

  els.versionSelect.addEventListener("change", () => {
    const v = parseInt(els.versionSelect.value, 10);
    if (!Number.isNaN(v)) openHistoricalVersion(v);
  });

  els.btnBackLatest.addEventListener("click", () => {
    openHistoricalVersion(state.latestVersion);
  });

  els.btnRollbackToVersion.addEventListener("click", handleRollbackToVersion);

  els.btnToggleLog.addEventListener("click", () => {
    const nextHidden = !els.logDrawer.hidden;
    els.logDrawer.hidden = nextHidden;
    els.btnToggleLog.setAttribute("aria-expanded", String(!nextHidden));
  });

  els.btnToggleLanguage.addEventListener("click", () => {
    state.locale = state.locale === "en" ? "zh" : "en";
    storageSet("novel-engine:locale", state.locale);
    applyLocale();
  });

  els.btnCloseLog.addEventListener("click", () => {
    els.logDrawer.hidden = true;
    els.btnToggleLog.setAttribute("aria-expanded", "false");
  });

  els.btnClearLog.addEventListener("click", () => {
    state.logs = [];
    els.logCount.textContent = "0";
    renderLogs();
  });

  // Create Book Modal & F13 Import Modal
  els.btnOpenCreateBook.addEventListener("click", openCreateBookModal);
  els.btnEmptyCreateBook.addEventListener("click", openCreateBookModal);
  els.btnCloseCreateBook.addEventListener("click", closeCreateBookModal);
  els.btnCancelCreateBook.addEventListener("click", closeCreateBookModal);
  els.createBookModal.addEventListener("click", (e) => {
    if (e.target === els.createBookModal) closeCreateBookModal();
  });
  els.createBookForm.addEventListener("submit", handleCreateBookSubmit);

  els.btnOpenImportBook?.addEventListener("click", openImportBookModal);
  els.btnCloseImportBook?.addEventListener("click", closeImportBookModal);
  els.btnCancelImportBook?.addEventListener("click", closeImportBookModal);
  els.importBookModal?.addEventListener("click", (e) => {
    if (e.target === els.importBookModal) closeImportBookModal();
  });
  els.inputImportPackageFile?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (els.importFileName) els.importFileName.textContent = file.name;
    file.text().then((content) => {
      if (els.inputImportPackageJson) els.inputImportPackageJson.value = content;
    }).catch(() => {
      toast("读取文件失败", "error");
    });
  });
  els.importBookForm?.addEventListener("submit", handleImportBookSubmit);

  // Left Rail Book, Chapter & Search
  els.bookList.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-book-id]");
    if (!btn) return;
    selectBook(btn.dataset.bookId);
  });

  els.chapterList.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-chapter-id]");
    if (!btn) return;
    selectChapter(btn.dataset.chapterId);
  });

  els.searchResultList.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-search-record-id], [data-search-chapter-id]");
    if (!btn) return;
    const recId = btn.dataset.searchRecordId || btn.dataset.searchChapterId;
    if (recId) jumpToRecord(recId);
  });

  els.officialSearchForm.addEventListener("submit", runOfficialSearch);

  els.btnNewChapter.addEventListener("click", startNewChapterMode);

  els.tabNavChapters.addEventListener("click", () => switchNavTab("chapters"));
  els.tabNavSearch.addEventListener("click", () => switchNavTab("search"));

  // Center Workspace Tabs
  els.tabEditor.addEventListener("click", () => switchCenterTab("editor"));
  els.tabReadback.addEventListener("click", () => switchCenterTab("readback"));
  els.tabBible?.addEventListener("click", () => switchCenterTab("bible"));
  els.tabRenderBook.addEventListener("click", () => switchCenterTab("render"));
  els.tabAnalysis?.addEventListener("click", () => switchCenterTab("analysis"));
  els.tabToolbox?.addEventListener("click", () => switchCenterTab("toolbox"));

  // F07 Hash deep-link listener
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("hashchange", () => {
      applyHashDeepLink();
    });
  }

  // Story Bible Events
  els.bibleGroupFilter?.addEventListener("change", () => {
    state.bible.group = els.bibleGroupFilter.value;
    renderBible();
  });
  els.bibleTypeFilter?.addEventListener("change", () => {
    state.bible.type = els.bibleTypeFilter.value;
    renderBible();
  });
  els.bibleKeywordFilter?.addEventListener("input", () => {
    state.bible.keyword = els.bibleKeywordFilter.value;
    renderBible();
  });
  els.chkBibleUnresolved?.addEventListener("change", () => {
    state.bible.unresolvedOnly = els.chkBibleUnresolved.checked;
    renderBible();
  });
  els.btnNewBibleRecord?.addEventListener("click", startNewBibleRecord);
  els.bibleRecordList?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-bible-id]");
    if (!btn) return;
    selectBibleRecord(btn.dataset.bibleId);
  });
  els.bibleLinksCard?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-jump-record-id]");
    if (!btn) return;
    jumpToRecord(btn.dataset.jumpRecordId);
  });
  els.btnBibleImpact?.addEventListener("click", handleBibleImpact);
  els.selectBibleType?.addEventListener("change", () => {
    syncBibleTypeFields(els.selectBibleType.value);
  });
  els.selectBibleSource?.addEventListener("change", updateBibleSourcePreview);
  els.btnPickBibleQuote?.addEventListener("click", () => {
    const ta = els.bibleSourcePreview;
    if (!ta) return;
    const start = ta.selectionStart ?? 0;
    const end = ta.selectionEnd ?? 0;
    const slice = ta.value.slice(start, end).trim();
    if (!slice) {
      toast("请先在下方来源章原文中划选一段文字。", "warn");
      return;
    }
    els.inputBibleQuote.value = slice;
  });
  els.bibleForm?.addEventListener("submit", handleBibleSubmit);
  els.btnBibleToggleLock?.addEventListener("click", handleBibleToggleLock);
  els.btnBibleDelete?.addEventListener("click", handleBibleDelete);
  els.btnBibleOpenChapter?.addEventListener("click", () => {
    if (!state.bible.selectedId) return;
    selectChapter(state.bible.selectedId);
    switchCenterTab("editor");
  });

  // F16 Render & F13 Export Events
  els.btnRunRender?.addEventListener("click", runBackendRender);
  els.chkRenderMarkdown?.addEventListener("change", runBackendRender);
  els.chkRenderNotes?.addEventListener("change", runBackendRender);
  els.btnDownloadManuscript?.addEventListener("click", () => {
    if (!state.renderResult?.text) return;
    const ext = state.renderResult.markdown ? "md" : "txt";
    const title = (state.bookData?.title || state.activeBookId || "manuscript").replace(/[\\/:*?"<>|]/g, "_");
    downloadTextFile(`${title}-v${state.renderResult.version}.${ext}`, state.renderResult.text);
  });
  els.btnDownloadNotes?.addEventListener("click", () => {
    if (!state.renderResult?.notes_text) return;
    const ext = state.renderResult.markdown ? "md" : "txt";
    const title = (state.bookData?.title || state.activeBookId || "manuscript").replace(/[\\/:*?"<>|]/g, "_");
    downloadTextFile(`${title}-v${state.renderResult.version}-notes.${ext}`, state.renderResult.notes_text);
  });
  els.btnExportPackage?.addEventListener("click", handleExportPackage);
  els.btnDownloadPackage?.addEventListener("click", () => {
    if (!state.exportPackage) return;
    const title = (state.exportPackage.package?.title || state.activeBookId || "book").replace(/[\\/:*?"<>|]/g, "_");
    const body = JSON.stringify({
      package: state.exportPackage.package,
      checksum: state.exportPackage.checksum,
    }, null, 2);
    downloadTextFile(`${title}-v${state.exportPackage.version}.novel.json`, body, "application/json;charset=utf-8");
  });

  // Analysis Sub-tabs & Actions
  document.querySelectorAll("[data-analysis-tab]").forEach((btn) => {
    btn.addEventListener("click", () => switchAnalysisTab(btn.dataset.analysisTab));
  });
  els.btnRunReview?.addEventListener("click", runReview);
  els.btnRunVersionCompare?.addEventListener("click", runVersionCompare);
  els.btnRunDraftCompare?.addEventListener("click", () => runDraftCompare());
  els.btnRunBeats?.addEventListener("click", runBeats);
  els.btnRunImpact?.addEventListener("click", runImpact);
  els.btnRunStyleTest?.addEventListener("click", runStyleTest);
  els.btnRunUsage?.addEventListener("click", runUsage);
  els.btnRunAudit?.addEventListener("click", runAudit);

  els.paneAnalysis?.addEventListener("click", async (e) => {
    const jumpBtn = e.target.closest("[data-jump-record-id]");
    if (jumpBtn) {
      jumpToRecord(jumpBtn.dataset.jumpRecordId);
      return;
    }
    const openDraftBtn = e.target.closest("[data-open-draft-id]");
    if (openDraftBtn && state.activeBookId) {
      const context = captureBookContext();
      const res = await apiCall({ op: "draft", book: context.bookId, params: { draft: openDraftBtn.dataset.openDraftId } });
      if (!isCurrentBookContext(context)) return;
      if (res.status === "error") {
        showConflict(res);
        return;
      }
      state.activeDraft = res;
      state.deleteConfirmSet.clear();
      renderDraftHistory();
      renderProposal();
    }
  });

  // Toolbox Sub-tabs & Actions
  document.querySelectorAll("[data-toolbox-tab]").forEach((btn) => {
    btn.addEventListener("click", () => switchToolboxTab(btn.dataset.toolboxTab));
  });
  els.selectWizardMode?.addEventListener("change", () => {
    syncWizardInputsToState();
    renderWizard();
  });
  els.btnAddWizardCandidate?.addEventListener("click", () => {
    syncWizardInputsToState();
    const n = state.wizardState.candidates.length + 1;
    const id = `plan-${n}`;
    state.wizardState.candidates.push({ id, title: "", conflict: "", audience: "" });
    if (!state.wizardState.selected) state.wizardState.selected = id;
    renderWizard();
  });
  els.wizardCandidatesList?.addEventListener("input", (e) => {
    const idx = Number(e.target.dataset?.wizIdx);
    const field = e.target.dataset?.wizField;
    if (!Number.isInteger(idx) || !field || !state.wizardState.candidates[idx]) return;
    state.wizardState.candidates[idx][field] = e.target.value;
  });
  els.wizardCandidatesList?.addEventListener("change", (e) => {
    if (e.target.name === "wizardSelected") {
      state.wizardState.selected = e.target.value;
      renderWizard();
    }
  });
  els.wizardCandidatesList?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-wiz-remove]");
    if (!btn) return;
    syncWizardInputsToState();
    const idx = Number(btn.dataset.wizRemove);
    if (!Number.isInteger(idx) || !state.wizardState.candidates[idx]) return;
    const removed = state.wizardState.candidates.splice(idx, 1)[0];
    if (state.wizardState.selected === removed?.id) {
      state.wizardState.selected = state.wizardState.candidates[0]?.id || null;
    }
    renderWizard();
  });
  els.btnSaveWizard?.addEventListener("click", handleSaveWizard);
  els.btnProposeFromWizard?.addEventListener("click", handleProposeFromWizard);

  // F19 Legacy Import Events
  els.inputLegacyFile?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then((content) => {
      if (els.inputLegacyText) els.inputLegacyText.value = content;
    }).catch(() => toast("读取旧稿文件失败", "error"));
  });
  els.btnLegacyPreview?.addEventListener("click", handleLegacyPreview);
  els.legacyChaptersList?.addEventListener("input", (e) => {
    const idx = Number(e.target.dataset?.legacyIdx);
    const field = e.target.dataset?.legacyField;
    if (!Number.isInteger(idx) || !field || !state.legacy.chapters[idx]) return;
    state.legacy.chapters[idx][field] = (field === "volume" || field === "order")
      ? (parseInt(e.target.value, 10) || 1)
      : e.target.value;
  });
  els.btnLegacyImport?.addEventListener("click", handleLegacyImport);
  els.btnLegacyExtract?.addEventListener("click", handleLegacyExtract);
  els.btnLegacyCommit?.addEventListener("click", handleLegacyCommit);

  // F14 Reference Research Events
  els.inputRefFile?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then((content) => {
      if (els.inputRefText) els.inputRefText.value = content;
      if (els.inputRefTitle && !els.inputRefTitle.value.trim()) {
        els.inputRefTitle.value = file.name.replace(/\.[^.]+$/, "");
      }
    }).catch(() => toast("读取参考文件失败", "error"));
  });
  els.referenceImportForm?.addEventListener("submit", handleReferenceImport);
  els.btnRunResearch?.addEventListener("click", () => handleRunResearch());

  // Conflict Banner Actions
  els.conflictBanner.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-conflict-action]");
    if (!btn) return;
    const action = btn.dataset.conflictAction;
    if (action === "dismiss") {
      clearConflict();
    } else if (action === "sync-stale") {
      recoverFromStale(state.conflict?.options?.draft || null);
    } else if (action === "retry-idempotent" && state.lastRetryablePayload) {
      const payload = state.lastRetryablePayload;
      const opts = state.conflict?.options || {};
      clearConflict();
      if (payload.op === "propose") {
        await submitProposePayload(payload, opts.chapterId, opts.localTextSnapshot);
      } else if (payload.op === "approve" && opts.draft) {
        await executeApprove(payload, opts.draft);
      } else if (payload.op === "reject" && opts.draft) {
        await executeReject(payload, opts.draft);
      }
    } else if (action === "unlock-chapter") {
      proposeLockToggle(btn.dataset.chapterId, false);
    } else if (action === "refresh-draft" && state.activeBookId) {
      refreshKnownDrafts(state.activeBookId, state.bookSwitchSeq, state.activeDraft?.draft);
      clearConflict();
    }
  });

  // Editor Inputs
  document.querySelectorAll('input[name="editMode"]').forEach((radio) => {
    radio.addEventListener("change", (e) => {
      if (e.target.checked) handleEditModeChange(e.target.value);
    });
  });

  els.inputSpanStart.addEventListener("input", updateRangePreview);
  els.inputSpanEnd.addEventListener("input", updateRangePreview);

  els.btnPickRangeFromOfficial.addEventListener("click", () => {
    const ta = els.officialRangePicker;
    const start = ta.selectionStart ?? 0;
    const end = ta.selectionEnd ?? 0;
    els.inputSpanStart.value = String(start);
    els.inputSpanEnd.value = String(end);
    els.inputChapterText.value = ta.value.slice(start, end);
    updateRangePreview();
    updateEditorMeta();
    els.inputChapterText.focus();
  });

  [els.inputChapterId, els.inputVolume, els.inputOrder, els.inputChapterTitle, els.inputChapterText].forEach((input) => {
    input.addEventListener("input", () => {
      state.editorDirty = true;
      updateEditorMeta();
      saveLocalDraft();
    });
  });

  els.inputChapterText.addEventListener("paste", (e) => {
    const clipboard = e.clipboardData;
    if (!clipboard) return;
    let text = clipboard.getData("text/plain");
    if (!text) {
      const html = clipboard.getData("text/html");
      if (!html) return;
      try {
        const doc = new DOMParser().parseFromString(html, "text/html");
        doc.body.querySelectorAll("br").forEach((node) => node.replaceWith("\n"));
        doc.body.querySelectorAll("p,div,li,blockquote,h1,h2,h3,h4,h5,h6").forEach((node) => node.append("\n"));
        text = doc.body.textContent || "";
      } catch {
        return;
      }
    }
    if (!text) return;
    e.preventDefault();
    const clean = normalizePlainText(text);
    const start = els.inputChapterText.selectionStart ?? 0;
    const end = els.inputChapterText.selectionEnd ?? start;
    const value = els.inputChapterText.value;
    els.inputChapterText.value = value.slice(0, start) + clean + value.slice(end);
    const caret = start + clean.length;
    els.inputChapterText.selectionStart = caret;
    els.inputChapterText.selectionEnd = caret;
    state.editorDirty = true;
    updateEditorMeta();
    saveLocalDraft();
  });

  els.btnFormatText.addEventListener("click", formatEditorText);

  document.addEventListener("keydown", (e) => {
    const modifier = e.ctrlKey || e.metaKey;
    if (!modifier) return;
    const key = e.key.toLowerCase();
    if (key === "s") {
      e.preventDefault();
      const saved = saveLocalDraft();
      toast(saved
        ? (state.locale === "en" ? "Local draft saved." : "本地草稿已保存。")
        : (state.locale === "en" ? "Local save failed. Copy or export your text." : "本地保存失败，请复制或导出正文。"),
      saved ? "info" : "error");
    } else if (key === "enter" && !e.shiftKey && !e.altKey && !els.editorForm.hidden) {
      e.preventDefault();
      els.editorForm.requestSubmit();
    } else if (e.shiftKey && key === "f" && !els.editorForm.hidden) {
      e.preventDefault();
      formatEditorText();
    }
  });

  els.btnResetEditor.addEventListener("click", () => {
    clearConflict();
    state.staleCompare = null;
    clearLocalDraft();
    if (state.isCreatingChapter) {
      startNewChapterMode();
    } else {
      loadEditorFromSelectedChapter();
      renderEditorControls();
    }
  });

  els.editorForm.addEventListener("submit", handleSubmitProposal);

  els.btnToggleLock.addEventListener("click", () => {
    const ch = getLatestChapter(state.selectedChapterId);
    if (!ch) return;
    proposeLockToggle(ch.id, !ch.locked);
  });

  els.btnProposeDelete.addEventListener("click", () => {
    const ch = getLatestChapter(state.selectedChapterId);
    if (!ch) return;
    proposeDeleteChapter(ch.id);
  });

  els.btnCloseStaleCompare.addEventListener("click", () => {
    state.staleCompare = null;
    renderEditorControls();
  });

  // Full Book Official Readback Tab (bound above with runBackendRender)

  // Right Rail: Draft History & Lookup
  els.btnToggleDraftList.addEventListener("click", () => {
    els.draftHistoryPanel.hidden = !els.draftHistoryPanel.hidden;
  });

  els.btnLookupDraft.addEventListener("click", handleLookupDraft);
  els.inputDraftLookup.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleLookupDraft();
    }
  });

  els.draftHistoryList.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-draft-id]");
    if (!btn || !state.activeBookId) return;
    const dId = btn.dataset.draftId;
    const context = captureBookContext();
    const res = await apiCall({ op: "draft", book: context.bookId, params: { draft: dId } });
    if (!isCurrentBookContext(context)) return;
    if (res.status === "error") {
      showConflict(res);
      return;
    }
    state.activeDraft = res;
    state.deleteConfirmSet.clear();
    const idx = state.drafts.findIndex((d) => d.draft === res.draft);
    if (idx >= 0) state.drafts[idx] = res;
    renderDraftHistory();
    renderProposal();
  });

  els.taskHistoryList.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-task-id]");
    if (!btn || !state.activeBookId) return;
    const taskId = btn.dataset.taskId;
    const context = captureBookContext();
    const res = await apiCall({ op: "checkpoint", book: context.bookId, params: { task: taskId } });
    if (!isCurrentBookContext(context)) return;
    if (res.status === "error") {
      showConflict(res);
      return;
    }
    state.activeTask = res;
    renderTaskHistory();
  });

  // Stale recovery inside Proposal
  els.btnStaleRecoverFromProp.addEventListener("click", () => {
    recoverFromStale(state.activeDraft);
  });
  els.btnRebaseDraft.addEventListener("click", handleRebaseDraft);

  // Delete confirmation checkboxes
  els.deleteConfirmList.addEventListener("change", (e) => {
    const cb = e.target.closest("[data-confirm-delete-id]");
    if (!cb) return;
    const id = cb.dataset.confirmDeleteId;
    if (cb.checked) {
      state.deleteConfirmSet.add(id);
    } else {
      state.deleteConfirmSet.delete(id);
    }
    renderProposal();
  });

  // Partial rewrite selection checkboxes
  els.propChangesList.addEventListener("change", (e) => {
    const cb = e.target.closest("[data-change-select-id]");
    if (!cb) return;
    const id = cb.dataset.changeSelectId;
    if (cb.checked) {
      state.selectedChangeIds.add(id);
    } else {
      state.selectedChangeIds.delete(id);
    }
    renderProposal();
  });

  // Explicit Decision Buttons
  els.btnApproveDraft.addEventListener("click", handleApproveDraft);
  els.btnRejectDraft.addEventListener("click", handleRejectDraft);
  els.btnRewriteDraft.addEventListener("click", handleRewriteDraft);
  els.btnLoadDraftToEditor.addEventListener("click", () => loadDraftToEditor(state.activeDraft));
}

// Bootstrap
async function init() {
  state.locale = storageGet("novel-engine:locale") === "en" ? "en" : "zh";
  applyLocale();
  bindEvents();
  const ok = await handshake();
  if (ok) {
    await loadBooks(false);
    const hashTarget = parseLocationHash();
    if (hashTarget.bookId) {
      await applyHashDeepLink();
    } else if (state.books.length > 0) {
      await selectBook(state.books[0].book);
    } else {
      renderAll();
    }
  } else {
    renderAll();
  }
}

if (!globalThis.__NOVEL_TEST__) init();
