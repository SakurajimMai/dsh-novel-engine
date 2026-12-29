import { randomBytes } from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { DomainError, assertSafeId } from './domain.js'

const MAX_HISTORY_ENTRIES = 200
const MAX_IDEMPOTENCY_ENTRIES = 500

export function defaultDataDir(env = process.env) {
  const configured = typeof env?.NOVEL_DATA_DIR === 'string' ? env.NOVEL_DATA_DIR.trim() : ''
  if (configured) return configured
  const home = (typeof env?.HOME === 'string' && env.HOME.trim())
    || (typeof env?.USERPROFILE === 'string' && env.USERPROFILE.trim())
    || os.homedir()
  return path.join(home, '.novel-engine', 'library')
}

async function atomicWriteFile(filePath, content) {
  const dir = path.dirname(filePath)
  await fs.mkdir(dir, { recursive: true })
  const tmpPath = `${filePath}.tmp.${process.pid}.${randomBytes(6).toString('hex')}`
  try {
    await fs.writeFile(tmpPath, content, 'utf8')
    await fs.rename(tmpPath, filePath)
  } catch (error) {
    await fs.rm(tmpPath, { force: true }).catch(() => {})
    throw error
  }
}

async function readJsonFile(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, 'utf8')
    return JSON.parse(raw)
  } catch (error) {
    if (error?.code === 'ENOENT') return fallback
    throw error
  }
}

async function readTextFile(filePath, fallback = '') {
  try {
    return await fs.readFile(filePath, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT') return fallback
    throw error
  }
}

export class NovelStore {
  constructor(options = {}) {
    const env = options.env ?? process.env
    const rawDir = options.dataDir !== undefined ? String(options.dataDir).trim() : defaultDataDir(env)
    if (!rawDir || !path.isAbsolute(rawDir)) {
      throw new DomainError('CONFIG', `dataDir must be an absolute path (got ${JSON.stringify(rawDir)})`)
    }
    this.dataDir = rawDir
    this._locks = new Map()
  }

  getDataDir() {
    return this.dataDir
  }

  async withLock(key, fn) {
    const previous = this._locks.get(key) || Promise.resolve()
    let release
    const current = new Promise((resolve) => {
      release = resolve
    })
    const tail = previous.then(() => current, () => current)
    this._locks.set(key, tail)
    await previous.catch(() => {})
    try {
      return await fn()
    } finally {
      release()
      if (this._locks.get(key) === tail) {
        this._locks.delete(key)
      }
    }
  }

  withLibraryLock(fn) {
    return this.withLock('__library__', fn)
  }

  withBookLock(bookId, fn) {
    const safeBookId = assertSafeId(bookId, 'bookId')
    return this.withLock(`book:${safeBookId}`, fn)
  }

  /** Global write journal for resumable image jobs; no API keys are stored here. */
  imageJobsPath() {
    return path.join(this.dataDir, 'image_jobs.json')
  }

  async readImageJobs() {
    const raw = await readJsonFile(this.imageJobsPath(), null)
    return raw && Array.isArray(raw.jobs) ? raw.jobs : []
  }

  async writeImageJobs(jobs) {
    await atomicWriteFile(this.imageJobsPath(), `${JSON.stringify({ version: 1, jobs: Array.isArray(jobs) ? jobs : [] }, null, 2)}\n`)
  }

  libraryPath() {
    return path.join(this.dataDir, 'library.json')
  }

  libraryIdempotencyPath() {
    return path.join(this.dataDir, 'idempotency.json')
  }

  bookDir(bookId) {
    const safeBookId = assertSafeId(bookId, 'bookId')
    return path.join(this.dataDir, 'books', safeBookId)
  }

  bookStatePath(bookId) {
    return path.join(this.bookDir(bookId), 'book.json')
  }

  memoryMdPath(bookId) {
    return path.join(this.bookDir(bookId), 'memory.md')
  }

  chapterIndexPath(bookId) {
    return path.join(this.bookDir(bookId), 'chapters', 'index.json')
  }

  chapterPath(bookId, chapterId) {
    const safeChapterId = assertSafeId(chapterId, 'chapterId')
    return path.join(this.bookDir(bookId), 'chapters', `${safeChapterId}.json`)
  }

  recordsPath(bookId) {
    return path.join(this.bookDir(bookId), 'records', 'index.json')
  }

  chapterHistoryPath(bookId, chapterId) {
    const safeChapterId = assertSafeId(chapterId, 'chapterId')
    return path.join(this.bookDir(bookId), 'history', 'chapters', `${safeChapterId}.json`)
  }

  recordHistoryPath(bookId, recordId) {
    const safeRecordId = assertSafeId(recordId, 'recordId')
    return path.join(this.bookDir(bookId), 'history', 'records', `${safeRecordId}.json`)
  }

  memoryHistoryPath(bookId) {
    return path.join(this.bookDir(bookId), 'history', 'memory.json')
  }

  bookIdempotencyPath(bookId) {
    return path.join(this.bookDir(bookId), 'idempotency.json')
  }

  aiFindingsPath(bookId) {
    return path.join(this.bookDir(bookId), 'ai_findings.json')
  }

  async readLibrary() {
    const raw = await readJsonFile(this.libraryPath(), null)
    if (!raw || typeof raw !== 'object') {
      return { version: 1, books: {}, focus: { default: null, sessions: {} } }
    }
    return {
      version: raw.version ?? 1,
      books: raw.books && typeof raw.books === 'object' ? raw.books : {},
      focus: {
        default: raw.focus?.default ?? null,
        sessions: raw.focus?.sessions && typeof raw.focus.sessions === 'object' ? raw.focus.sessions : {},
      },
    }
  }

  async writeLibrary(library) {
    await atomicWriteFile(this.libraryPath(), `${JSON.stringify(library, null, 2)}\n`)
  }

  async readBookState(bookId) {
    return readJsonFile(this.bookStatePath(bookId), null)
  }

  async writeBookState(bookId, state) {
    await atomicWriteFile(this.bookStatePath(bookId), `${JSON.stringify(state, null, 2)}\n`)
  }

  async readMemoryMd(bookId) {
    return readTextFile(this.memoryMdPath(bookId), '')
  }

  async writeMemoryMd(bookId, text) {
    await atomicWriteFile(this.memoryMdPath(bookId), String(text ?? ''))
  }

  async readChapterIndex(bookId) {
    const raw = await readJsonFile(this.chapterIndexPath(bookId), null)
    return raw?.chapters && typeof raw.chapters === 'object' ? raw.chapters : {}
  }

  async writeChapterIndex(bookId, chaptersMap) {
    await atomicWriteFile(this.chapterIndexPath(bookId), `${JSON.stringify({ chapters: chaptersMap }, null, 2)}\n`)
  }

  async readChapter(bookId, chapterId) {
    return readJsonFile(this.chapterPath(bookId, chapterId), null)
  }

  async writeChapter(bookId, chapter) {
    await atomicWriteFile(this.chapterPath(bookId, chapter.id), `${JSON.stringify(chapter, null, 2)}\n`)
  }

  async readAllChapters(bookId) {
    const index = await this.readChapterIndex(bookId)
    const ids = Object.keys(index)
    const chapters = []
    for (const id of ids) {
      const ch = await this.readChapter(bookId, id)
      if (ch) chapters.push(ch)
    }
    return chapters
  }

  async readRecords(bookId) {
    const raw = await readJsonFile(this.recordsPath(bookId), null)
    return raw?.records && typeof raw.records === 'object' ? raw.records : {}
  }

  async writeRecords(bookId, recordsMap) {
    await atomicWriteFile(this.recordsPath(bookId), `${JSON.stringify({ records: recordsMap }, null, 2)}\n`)
  }

  async readChapterHistory(bookId, chapterId) {
    const list = await readJsonFile(this.chapterHistoryPath(bookId, chapterId), [])
    return Array.isArray(list) ? list : []
  }

  async appendChapterHistory(bookId, chapterId, entry) {
    const list = await this.readChapterHistory(bookId, chapterId)
    const updated = [entry, ...list].slice(0, MAX_HISTORY_ENTRIES)
    await atomicWriteFile(this.chapterHistoryPath(bookId, chapterId), `${JSON.stringify(updated, null, 2)}\n`)
    return updated
  }

  async readRecordHistory(bookId, recordId) {
    const list = await readJsonFile(this.recordHistoryPath(bookId, recordId), [])
    return Array.isArray(list) ? list : []
  }

  async appendRecordHistory(bookId, recordId, entry) {
    const list = await this.readRecordHistory(bookId, recordId)
    const updated = [entry, ...list].slice(0, MAX_HISTORY_ENTRIES)
    await atomicWriteFile(this.recordHistoryPath(bookId, recordId), `${JSON.stringify(updated, null, 2)}\n`)
    return updated
  }

  async readMemoryHistory(bookId) {
    const list = await readJsonFile(this.memoryHistoryPath(bookId), [])
    return Array.isArray(list) ? list : []
  }

  async appendMemoryHistory(bookId, entry) {
    const list = await this.readMemoryHistory(bookId)
    const updated = [entry, ...list].slice(0, MAX_HISTORY_ENTRIES)
    await atomicWriteFile(this.memoryHistoryPath(bookId), `${JSON.stringify(updated, null, 2)}\n`)
    return updated
  }

  async readAiFindings(bookId) {
    const raw = await readJsonFile(this.aiFindingsPath(bookId), null)
    if (Array.isArray(raw)) return raw
    if (raw && Array.isArray(raw.findings)) return raw.findings
    return []
  }

  async writeAiFindings(bookId, findings) {
    const list = Array.isArray(findings) ? findings : []
    await atomicWriteFile(this.aiFindingsPath(bookId), `${JSON.stringify({ findings: list }, null, 2)}\n`)
  }

  async _readIdempotencyFile(filePath) {
    const raw = await readJsonFile(filePath, null)
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  }

  async _writeIdempotencyFile(filePath, map) {
    const entries = Object.entries(map)
    let trimmed = map
    if (entries.length > MAX_IDEMPOTENCY_ENTRIES) {
      entries.sort((a, b) => String(b[1]?.savedAt || '').localeCompare(String(a[1]?.savedAt || '')))
      trimmed = Object.fromEntries(entries.slice(0, MAX_IDEMPOTENCY_ENTRIES))
    }
    await atomicWriteFile(filePath, `${JSON.stringify(trimmed, null, 2)}\n`)
  }

  async getLibraryIdempotent(requestId, action) {
    if (!requestId) return null
    const map = await this._readIdempotencyFile(this.libraryIdempotencyPath())
    const entry = map[`${action}:${requestId}`]
    return entry ? entry.data : null
  }

  async setLibraryIdempotent(requestId, action, data) {
    if (!requestId) return
    const filePath = this.libraryIdempotencyPath()
    const map = await this._readIdempotencyFile(filePath)
    map[`${action}:${requestId}`] = { action, savedAt: new Date().toISOString(), data }
    await this._writeIdempotencyFile(filePath, map)
  }

  async getBookIdempotent(bookId, requestId, action) {
    if (!requestId) return null
    const map = await this._readIdempotencyFile(this.bookIdempotencyPath(bookId))
    const entry = map[`${action}:${requestId}`]
    return entry ? entry.data : null
  }

  async setBookIdempotent(bookId, requestId, action, data) {
    if (!requestId) return
    const filePath = this.bookIdempotencyPath(bookId)
    const map = await this._readIdempotencyFile(filePath)
    map[`${action}:${requestId}`] = { action, savedAt: new Date().toISOString(), data }
    await this._writeIdempotencyFile(filePath, map)
  }

  async deleteBookFiles(bookId) {
    await fs.rm(this.bookDir(bookId), { recursive: true, force: true })
  }

  async deleteChapterFile(bookId, chapterId) {
    await fs.rm(this.chapterPath(bookId, chapterId), { force: true })
  }

  // --- Book-level auxiliary JSON files ---
  bookAuxPath(bookId, filename) {
    return path.join(this.bookDir(bookId), filename)
  }

  async readDrafts(bookId) {
    const raw = await readJsonFile(this.bookAuxPath(bookId, 'drafts.json'), null)
    return raw && Array.isArray(raw.drafts) ? raw.drafts : []
  }

  async writeDrafts(bookId, drafts) {
    const list = Array.isArray(drafts) ? drafts : []
    await atomicWriteFile(this.bookAuxPath(bookId, 'drafts.json'), `${JSON.stringify({ drafts: list }, null, 2)}\n`)
  }

  async readSnapshots(bookId) {
    const raw = await readJsonFile(this.bookAuxPath(bookId, 'snapshots.json'), null)
    return raw && Array.isArray(raw.snapshots) ? raw.snapshots : []
  }

  async writeSnapshots(bookId, snapshots) {
    const list = Array.isArray(snapshots) ? snapshots : []
    await atomicWriteFile(this.bookAuxPath(bookId, 'snapshots.json'), `${JSON.stringify({ snapshots: list }, null, 2)}\n`)
  }

  async readTasks(bookId) {
    const raw = await readJsonFile(this.bookAuxPath(bookId, 'tasks.json'), null)
    return raw && Array.isArray(raw.tasks) ? raw.tasks : []
  }

  async writeTasks(bookId, tasks) {
    const list = Array.isArray(tasks) ? tasks : []
    await atomicWriteFile(this.bookAuxPath(bookId, 'tasks.json'), `${JSON.stringify({ tasks: list }, null, 2)}\n`)
  }

  async readStaff(bookId) {
    const raw = await readJsonFile(this.bookAuxPath(bookId, 'staff.json'), null)
    return raw && typeof raw.roles === 'object' && !Array.isArray(raw.roles) ? raw.roles : {}
  }

  async writeStaff(bookId, rolesMap) {
    await atomicWriteFile(this.bookAuxPath(bookId, 'staff.json'), `${JSON.stringify({ roles: rolesMap || {} }, null, 2)}\n`)
  }

  async readSkills(bookId) {
    const raw = await readJsonFile(this.bookAuxPath(bookId, 'skills.json'), null)
    return raw && Array.isArray(raw.skills) ? raw.skills : []
  }

  async writeSkills(bookId, skills) {
    const list = Array.isArray(skills) ? skills : []
    await atomicWriteFile(this.bookAuxPath(bookId, 'skills.json'), `${JSON.stringify({ skills: list }, null, 2)}\n`)
  }

  // --- Global managed Skill library (imported from GitHub or author-created) ---
  skillLibraryPath() {
    return path.join(this.dataDir, 'skills_library.json')
  }

  async readSkillLibrary() {
    const raw = await readJsonFile(this.skillLibraryPath(), null)
    return raw && Array.isArray(raw.skills) ? raw.skills : []
  }

  async writeSkillLibrary(skills) {
    const list = Array.isArray(skills) ? skills : []
    await atomicWriteFile(this.skillLibraryPath(), `${JSON.stringify({ skills: list }, null, 2)}\n`)
  }

  discussionsPath() {
    return path.join(this.dataDir, 'discussions.json')
  }

  async readDiscussions() {
    const raw = await readJsonFile(this.discussionsPath(), null)
    return raw && Array.isArray(raw.threads) ? raw.threads : []
  }

  async writeDiscussions(threads) {
    const list = Array.isArray(threads) ? threads : []
    await atomicWriteFile(this.discussionsPath(), `${JSON.stringify({ threads: list }, null, 2)}\n`)
  }

  managedSkillsRoot() {
    return path.join(this.dataDir, 'skills')
  }

  managedSkillDir(skillId) {
    return path.join(this.managedSkillsRoot(), assertSafeId(skillId, 'skillId'))
  }

  managedSkillPath(skillId) {
    return path.join(this.managedSkillDir(skillId), 'SKILL.md')
  }

  async writeManagedSkill(skillId, content) {
    const dir = this.managedSkillDir(skillId)
    await fs.mkdir(dir, { recursive: true, mode: 0o700 })
    const filePath = path.join(dir, 'SKILL.md')
    await atomicWriteFile(filePath, String(content))
    try { await fs.chmod(filePath, 0o600) } catch { /* best effort */ }
    return filePath
  }

  async deleteManagedSkill(skillId) {
    const dir = this.managedSkillDir(skillId)
    await fs.rm(dir, { recursive: true, force: true })
  }

  async readUsage(bookId) {
    const raw = await readJsonFile(this.bookAuxPath(bookId, 'usage.json'), null)
    return raw && Array.isArray(raw.entries) ? raw.entries : []
  }

  async writeUsage(bookId, entries) {
    const list = Array.isArray(entries) ? entries : []
    await atomicWriteFile(this.bookAuxPath(bookId, 'usage.json'), `${JSON.stringify({ entries: list }, null, 2)}\n`)
  }

  async readRefAuth(bookId) {
    const raw = await readJsonFile(this.bookAuxPath(bookId, 'ref_auth.json'), null)
    if (!raw || typeof raw !== 'object') {
      return { authorizedRefIds: [], notes: [], cache: {} }
    }
    return {
      authorizedRefIds: Array.isArray(raw.authorizedRefIds) ? raw.authorizedRefIds : [],
      notes: Array.isArray(raw.notes) ? raw.notes : [],
      cache: raw.cache && typeof raw.cache === 'object' ? raw.cache : {},
    }
  }

  async writeRefAuth(bookId, data) {
    await atomicWriteFile(this.bookAuxPath(bookId, 'ref_auth.json'), `${JSON.stringify(data, null, 2)}\n`)
  }

  promptTemplatesPath() {
    return path.join(this.dataDir, 'prompt_templates.json')
  }

  async readPromptTemplates() {
    const raw = await readJsonFile(this.promptTemplatesPath(), null)
    return raw && Array.isArray(raw.templates) ? raw.templates : []
  }

  async writePromptTemplates(templates) {
    const list = Array.isArray(templates) ? templates : []
    await atomicWriteFile(this.promptTemplatesPath(), `${JSON.stringify({ templates: list }, null, 2)}\n`)
  }

  genreTemplatesPath() {
    return path.join(this.dataDir, 'genre_templates.json')
  }

  async readGenreTemplates() {
    const raw = await readJsonFile(this.genreTemplatesPath(), null)
    return raw && Array.isArray(raw.templates) ? raw.templates : []
  }

  async writeGenreTemplates(templates) {
    const list = Array.isArray(templates) ? templates : []
    await atomicWriteFile(this.genreTemplatesPath(), `${JSON.stringify({ templates: list }, null, 2)}\n`)
  }

  worldSamplesPath() {
    return path.join(this.dataDir, 'world_samples.json')
  }

  async readWorldSamples() {
    const raw = await readJsonFile(this.worldSamplesPath(), null)
    return raw && Array.isArray(raw.samples) ? raw.samples : []
  }

  async writeWorldSamples(samples) {
    const list = Array.isArray(samples) ? samples : []
    await atomicWriteFile(this.worldSamplesPath(), `${JSON.stringify({ samples: list }, null, 2)}\n`)
  }

  illustrationsPath(bookId) {
    return path.join(this.bookDir(bookId), 'illustrations.json')
  }

  async readIllustrations(bookId) {
    return readJsonFile(this.illustrationsPath(bookId), null)
  }

  async writeIllustrations(bookId, doc) {
    await atomicWriteFile(this.illustrationsPath(bookId), `${JSON.stringify(doc, null, 2)}\n`)
  }

  illustrationsDir(bookId) {
    return path.join(this.bookDir(bookId), 'images')
  }

  illustrationFilePath(bookId, imageId, ext = 'png') {
    const safeId = assertSafeId(String(imageId || ''), 'imageId')
    const safeExt = /^(png|jpg|jpeg|webp|gif)$/i.test(ext) ? ext.toLowerCase() : 'png'
    return path.join(this.illustrationsDir(bookId), `${safeId}.${safeExt}`)
  }

  async writeIllustrationFile(bookId, imageId, ext, buffer) {
    const filePath = this.illustrationFilePath(bookId, imageId, ext)
    const dir = path.dirname(filePath)
    await fs.mkdir(dir, { recursive: true })
    const tmpPath = `${filePath}.tmp.${process.pid}.${randomBytes(6).toString('hex')}`
    try {
      await fs.writeFile(tmpPath, buffer)
      await fs.rename(tmpPath, filePath)
    } catch (error) {
      await fs.rm(tmpPath, { force: true }).catch(() => {})
      throw error
    }
    return filePath
  }

  async readIllustrationFile(bookId, imageId, ext = 'png') {
    return fs.readFile(this.illustrationFilePath(bookId, imageId, ext))
  }

  async deleteIllustrationFile(bookId, imageId, ext = 'png') {
    await fs.rm(this.illustrationFilePath(bookId, imageId, ext), { force: true })
  }

  async readImageProfiles() {
    const raw = await readJsonFile(path.join(this.dataDir, 'image_profiles.json'), null)
    return raw && typeof raw === 'object' ? raw : { version: 1, providers: [], defaultProviderId: null }
  }

  async writeImageProfiles(doc) {
    await atomicWriteFile(path.join(this.dataDir, 'image_profiles.json'), `${JSON.stringify({
      version: 1,
      providers: Array.isArray(doc?.providers) ? doc.providers : [],
      defaultProviderId: doc?.defaultProviderId || null,
    }, null, 2)}\n`)
  }

  marketRadarPath() {
    return path.join(this.dataDir, 'market_radar.json')
  }

  async readMarketRadar() {
    const raw = await readJsonFile(this.marketRadarPath(), null)
    if (!raw || typeof raw !== 'object') {
      return { version: 1, scans: [], reports: [], savedTopics: [] }
    }
    return {
      version: 1,
      scans: Array.isArray(raw.scans) ? raw.scans : [],
      reports: Array.isArray(raw.reports) ? raw.reports : [],
      savedTopics: Array.isArray(raw.savedTopics) ? raw.savedTopics : [],
    }
  }

  async writeMarketRadar(doc) {
    await atomicWriteFile(this.marketRadarPath(), `${JSON.stringify({
      version: 1,
      scans: Array.isArray(doc?.scans) ? doc.scans : [],
      reports: Array.isArray(doc?.reports) ? doc.reports : [],
      savedTopics: Array.isArray(doc?.savedTopics) ? doc.savedTopics : [],
    }, null, 2)}\n`)
  }

  async readGuide(bookId) {
    return readJsonFile(this.bookAuxPath(bookId, 'guide.json'), null)
  }

  async writeGuide(bookId, data) {
    await atomicWriteFile(this.bookAuxPath(bookId, 'guide.json'), `${JSON.stringify(data, null, 2)}\n`)
  }

  async readVariables(bookId) {
    return readJsonFile(this.bookAuxPath(bookId, 'variables.json'), null)
  }

  async writeVariables(bookId, data) {
    await atomicWriteFile(this.bookAuxPath(bookId, 'variables.json'), `${JSON.stringify(data, null, 2)}\n`)
  }

  async readCanvas(bookId) {
    return readJsonFile(this.bookAuxPath(bookId, 'canvas.json'), null)
  }

  async writeCanvas(bookId, data) {
    await atomicWriteFile(this.bookAuxPath(bookId, 'canvas.json'), `${JSON.stringify(data, null, 2)}\n`)
  }

  async readWizard(bookId) {
    return readJsonFile(this.bookAuxPath(bookId, 'wizard.json'), null)
  }

  async writeWizard(bookId, data) {
    await atomicWriteFile(this.bookAuxPath(bookId, 'wizard.json'), `${JSON.stringify(data, null, 2)}\n`)
  }

  async readLegacyJobs(bookId) {
    const raw = await readJsonFile(this.bookAuxPath(bookId, 'legacy_jobs.json'), null)
    return raw && typeof raw.jobs === 'object' && !Array.isArray(raw.jobs) ? raw.jobs : {}
  }

  async writeLegacyJobs(bookId, jobs) {
    await atomicWriteFile(this.bookAuxPath(bookId, 'legacy_jobs.json'), `${JSON.stringify({ jobs: jobs || {} }, null, 2)}\n`)
  }

  async readShort(bookId) {
    return readJsonFile(this.bookAuxPath(bookId, 'short.json'), null)
  }

  async writeShort(bookId, data) {
    await atomicWriteFile(this.bookAuxPath(bookId, 'short.json'), `${JSON.stringify(data, null, 2)}\n`)
  }

  async readInterviews(bookId) {
    const raw = await readJsonFile(this.bookAuxPath(bookId, 'interviews.json'), null)
    return raw && Array.isArray(raw.turns) ? raw.turns : []
  }

  async writeInterviews(bookId, turns) {
    const list = Array.isArray(turns) ? turns : []
    await atomicWriteFile(this.bookAuxPath(bookId, 'interviews.json'), `${JSON.stringify({ turns: list }, null, 2)}\n`)
  }

  // --- Library-level stores ---
  backupsDir() {
    return path.join(this.dataDir, 'backups')
  }

  backupIndexPath() {
    return path.join(this.backupsDir(), 'index.json')
  }

  backupFilePath(backupId) {
    const safeId = assertSafeId(backupId, 'backupId')
    return path.join(this.backupsDir(), `${safeId}.json`)
  }

  async readBackupIndex() {
    const raw = await readJsonFile(this.backupIndexPath(), null)
    return raw && Array.isArray(raw.backups) ? raw.backups : []
  }

  async writeBackupIndex(backups) {
    await atomicWriteFile(this.backupIndexPath(), `${JSON.stringify({ backups: backups || [] }, null, 2)}\n`)
  }

  async writeBackupFile(backupId, archive) {
    await atomicWriteFile(this.backupFilePath(backupId), `${JSON.stringify(archive, null, 2)}\n`)
  }

  async readBackupRaw(backupId) {
    return readTextFile(this.backupFilePath(backupId), null)
  }

  async readModels() {
    const raw = await readJsonFile(path.join(this.dataDir, 'models.json'), null)
    if (!raw || typeof raw !== 'object') {
      return { testedModels: [], configured: false, updatedAt: null }
    }
    return {
      testedModels: Array.isArray(raw.testedModels) ? raw.testedModels : [],
      configured: Boolean(raw.configured),
      updatedAt: raw.updatedAt ?? null,
    }
  }

  async writeModels(data) {
    await atomicWriteFile(path.join(this.dataDir, 'models.json'), `${JSON.stringify(data, null, 2)}\n`)
  }

  async readGlobalStyles() {
    const raw = await readJsonFile(path.join(this.dataDir, 'global_styles.json'), null)
    return raw && Array.isArray(raw.rules) ? raw.rules : []
  }

  async writeGlobalStyles(rules) {
    await atomicWriteFile(path.join(this.dataDir, 'global_styles.json'), `${JSON.stringify({ rules: rules || [] }, null, 2)}\n`)
  }

  referencesDir() {
    return path.join(this.dataDir, 'references')
  }

  referenceIndexPath() {
    return path.join(this.referencesDir(), 'index.json')
  }

  referenceFilePath(refId) {
    const safeId = assertSafeId(refId, 'refId')
    return path.join(this.referencesDir(), `${safeId}.json`)
  }

  async readReferenceIndex() {
    const raw = await readJsonFile(this.referenceIndexPath(), null)
    return raw && typeof raw.references === 'object' && !Array.isArray(raw.references) ? raw.references : {}
  }

  async writeReferenceIndex(map) {
    await atomicWriteFile(this.referenceIndexPath(), `${JSON.stringify({ references: map || {} }, null, 2)}\n`)
  }

  async readReference(refId) {
    return readJsonFile(this.referenceFilePath(refId), null)
  }

  async writeReference(ref) {
    await atomicWriteFile(this.referenceFilePath(ref.id), `${JSON.stringify(ref, null, 2)}\n`)
  }

  async readTypePlugins() {
    const raw = await readJsonFile(path.join(this.dataDir, 'type_plugins.json'), null)
    return raw && typeof raw.plugins === 'object' && !Array.isArray(raw.plugins) ? raw.plugins : {}
  }

  async writeTypePlugins(plugins) {
    await atomicWriteFile(path.join(this.dataDir, 'type_plugins.json'), `${JSON.stringify({ plugins: plugins || {} }, null, 2)}\n`)
  }

  async readExecPlugins() {
    const raw = await readJsonFile(path.join(this.dataDir, 'exec_plugins.json'), null)
    return raw && typeof raw.plugins === 'object' && !Array.isArray(raw.plugins) ? raw.plugins : {}
  }

  async writeExecPlugins(plugins) {
    await atomicWriteFile(path.join(this.dataDir, 'exec_plugins.json'), `${JSON.stringify({ plugins: plugins || {} }, null, 2)}\n`)
  }
}

export function createNovelStore(options = {}) {
  return new NovelStore(options)
}
