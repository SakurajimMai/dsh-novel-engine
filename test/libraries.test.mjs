import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import { createNovelService } from '../dsh/core/service.js'
import { renderPromptTemplateContent } from '../dsh/core/libraries.js'

const HUMAN = { kind: 'human', confirm: true }
const AGENT = { kind: 'agent', confirm: false, sessionId: 'agent-lib' }

function makeTmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'novel-lib-'))
}

function makeRunner(text) {
  const calls = []
  const runner = async (req) => {
    calls.push(req)
    return { text, provider: 'mock', model: 'mock-model', usage: { inputTokens: 1, outputTokens: 2, totalTokens: 3 } }
  }
  runner.calls = calls
  return runner
}

test('prompt templates: versions, whitelist rendering, rollback, toggle, author gate, and use in AI assist/roundtable', async () => {
  const tmp = makeTmp()
  try {
    const runner = makeRunner('AI 结果正文，保持连贯。')
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib'), llmRunner: runner })
    const bookId = (await svc.dispatch({ action: 'book.create', args: { title: '模板测试' } }, HUMAN)).data.book.meta.id
    await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'ch_1', title: '第一章', text: '夜色沉沉。' } }, HUMAN)

    assert.equal(renderPromptTemplateContent('A {{title}} B {{unknown}}', { title: 'T' }).text, 'A T B {{unknown}}')
    const r = renderPromptTemplateContent('{{task}}|{{role}}|{{unknown}}', { task: 'continue', role: '写作' })
    assert.deepEqual(r.replaced.sort(), ['role', 'task'])
    assert.deepEqual(r.unknownPlaceholders, ['unknown'])

    // Agent cannot save template
    const agentSave = await svc.dispatch({ action: 'prompts.save', args: { name: 'x', task: 'continue', content: 'x' } }, AGENT)
    assert.equal(agentSave.code, 'CONFIRMATION_REQUIRED')

    const save1 = await svc.dispatch({
      action: 'prompts.save',
      args: { name: '冷峻续写', task: 'continue', role: '写作', content: '文风：冷峻克制。必须紧接以下内容续写：{{context}}{{instruction}}' },
    }, HUMAN)
    assert.equal(save1.ok, true, JSON.stringify(save1))
    const id = save1.data.template.id
    assert.equal(save1.data.template.currentVersion, 1)
    assert.equal(save1.data.template.versions.length, 1)

    const save2 = await svc.dispatch({ action: 'prompts.save', args: { id, name: '冷峻续写 v2', task: 'continue', content: '文风：冷峻克制（v2）。{{context}}' } }, HUMAN)
    assert.equal(save2.ok, true, JSON.stringify(save2))
    assert.equal(save2.data.template.currentVersion, 2)
    assert.equal(save2.data.template.versions.length, 2)

    const rendered = await svc.dispatch({ action: 'prompts.render', args: { id, version: 1, vars: { context: '前文', instruction: '更冷' } } }, HUMAN)
    assert.equal(rendered.ok, true, JSON.stringify(rendered))
    assert.equal(rendered.data.version, 1)
    assert.match(rendered.data.text, /前文更冷/)

    const rollback = await svc.dispatch({ action: 'prompts.rollback', args: { id, version: 1 } }, HUMAN)
    assert.equal(rollback.ok, true, JSON.stringify(rollback))
    assert.equal(rollback.data.template.currentVersion, 3)
    assert.equal(rollback.data.template.versions[2].content, save1.data.template.versions[0].content)
    assert.match(rollback.data.template.versions[2].note, /rollback/)

    // Assist uses the enabled template; template meta is recorded
    const assist = await svc.dispatch({ action: 'assist.run', args: { bookId, chapterId: 'ch_1', task: 'continue', instruction: '更冷' } }, HUMAN)
    assert.equal(assist.ok, true, JSON.stringify(assist))
    assert.match(runner.calls[0].system, /作者提示词模板：冷峻续写/)
    assert.equal(assist.data.meta.templateId, id)
    assert.equal(assist.data.meta.templateVersion, 3)

    // Disabled template is no longer injected
    const off = await svc.dispatch({ action: 'prompts.toggle', args: { id, enabled: false } }, HUMAN)
    assert.equal(off.ok, true)
    await svc.dispatch({ action: 'assist.run', args: { bookId, chapterId: 'ch_1', task: 'continue' } }, HUMAN)
    assert.doesNotMatch(runner.calls[1].system, /作者提示词模板：冷峻续写/)

    // Roundtable template
    const saveRt = await svc.dispatch({
      action: 'prompts.save',
      args: { name: '圆桌冷静派', task: 'roundtable', role: '审稿', content: '先泼冷水，再提风险。角色={{role}} 名称={{agentName}}' },
    }, HUMAN)
    assert.equal(saveRt.ok, true)
    const thread = await svc.dispatch({ action: 'discussion.create', args: { kind: 'outline', bookId, title: 'RT' } }, HUMAN)
    const rt = await svc.dispatch({ action: 'discussion.roundtable', args: { threadId: thread.data.thread.id, message: '请评估', roles: ['审稿', '规划'] } }, HUMAN)
    assert.equal(rt.ok, true, JSON.stringify(rt))
    assert.equal(rt.data.replies.length, 2)
    assert.match(runner.calls[2].system, /作者提示词模板：圆桌冷静派/)
    assert.match(runner.calls[2].system, /角色=审稿 名称=审稿/)
    assert.equal(rt.data.replies[0].meta.templateId, saveRt.data.template.id)
    assert.doesNotMatch(runner.calls[3].system, /作者提示词模板：圆桌冷静派/)

    // Secret and unknown placeholders/fields rejected
    const secret = await svc.dispatch({ action: 'prompts.save', args: { name: 'bad', task: 'review', content: 'api_key: sk-1234567890abcdef' } }, HUMAN)
    assert.equal(secret.code, 'SECRET')
    const badTask = await svc.dispatch({ action: 'prompts.save', args: { name: 'bad', task: 'nope', content: 'x' } }, HUMAN)
    assert.equal(badTask.code, 'INVALID')
    const del = await svc.dispatch({ action: 'prompts.delete', args: { id }, human: true }, HUMAN)
    assert.equal(del.ok, true)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('genre templates: built-ins, custom CRUD, suggestion-only apply requiring author confirm, disabled template', async () => {
  const tmp = makeTmp()
  try {
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib') })
    const bookId = (await svc.dispatch({ action: 'book.create', args: { title: '题材模板测试' } }, HUMAN)).data.book.meta.id
    const list = await svc.dispatch({ action: 'genres.list', args: {} }, HUMAN)
    assert.equal(list.ok, true)
    assert.ok(list.data.templates.some((t) => t.id === 'builtin:mystery' && t.builtIn === true))
    assert.ok(list.data.templates.some((t) => t.id === 'builtin:xuanhuan-upgrade'))

    // Apply built-in: creates a suggestion brief (not auto-confirmed, not in active prompt)
    const applied = await svc.dispatch({ action: 'genres.apply', args: { bookId, templateId: 'builtin:mystery' } }, HUMAN)
    assert.equal(applied.ok, true, JSON.stringify(applied))
    assert.equal(applied.data.record.type, 'brief')
    assert.equal(applied.data.record.fields.suggestion, true)
    assert.equal(applied.data.record.fields.templateId, 'builtin:mystery')
    const records = await svc.store.readRecords(bookId)
    assert.equal(records.brief_genre_template.fields.suggestion, true)

    // Suggested brief is excluded from prompt until author confirms
    const promptBefore = (await svc.dispatch({ action: 'context.pack', args: { bookId, task: 'continue' } }, HUMAN)).data.prompt
    assert.doesNotMatch(promptBefore, /题材模板建议：悬疑推理/)
    await svc.dispatch({ action: 'record.confirm', args: { bookId, id: 'brief_genre_template' } }, HUMAN)
    const promptAfter = (await svc.dispatch({ action: 'context.pack', args: { bookId, task: 'continue' } }, HUMAN)).data.prompt
    assert.match(promptAfter, /题材模板建议：悬疑推理/)

    // Custom template save requires author; agent rejected
    const agentSave = await svc.dispatch({ action: 'genres.save', args: { name: 'x', summary: 'x' } }, AGENT)
    assert.equal(agentSave.code, 'CONFIRMATION_REQUIRED')
    const custom = await svc.dispatch({
      action: 'genres.save',
      args: { name: '无限流', genre: '悬疑', summary: '副本闯关', structure: ['进入副本', '规则破解', '回归现实'], tropes: ['规则怪谈'], archetypes: ['冷静队长'], pacing: '每卷两个副本' },
    }, HUMAN)
    assert.equal(custom.ok, true, JSON.stringify(custom))
    const customId = custom.data.template.id
    assert.ok(!customId.startsWith('builtin:'))
    const appliedCustom = await svc.dispatch({ action: 'genres.apply', args: { bookId, templateId: customId } }, HUMAN)
    assert.equal(appliedCustom.ok, true)
    assert.equal(appliedCustom.data.record.fields.suggestion, true)
    assert.match(appliedCustom.data.record.text, /规则破解/)
    // Built-in cannot be deleted
    const delBuiltIn = await svc.dispatch({ action: 'genres.delete', args: { id: 'builtin:mystery' } }, HUMAN)
    assert.equal(delBuiltIn.code, 'DENIED')
    const delCustom = await svc.dispatch({ action: 'genres.delete', args: { id: customId } }, HUMAN)
    assert.equal(delCustom.ok, true)
    const missing = await svc.dispatch({ action: 'genres.apply', args: { bookId, templateId: 'builtin:missing' } }, HUMAN)
    assert.equal(missing.code, 'NOT_FOUND')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('cross-book samples: save from record, copy creates new ID in target book, source untouched, author gate, secrets and isolation', async () => {
  const tmp = makeTmp()
  try {
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib') })
    const b1 = (await svc.dispatch({ action: 'book.create', args: { title: '源书' } }, HUMAN)).data.book.meta.id
    const b2 = (await svc.dispatch({ action: 'book.create', args: { title: '目标书' } }, HUMAN)).data.book.meta.id
    await svc.dispatch({ action: 'record.save', args: { bookId: b1, id: 'char_src', type: 'character', title: '沈默', text: '殡仪馆化妆师', fields: { role: '主角', motivation: '寻找母亲死亡真相', personality: '克制敏锐' } } }, HUMAN)
    await svc.dispatch({ action: 'chapter.save', args: { bookId: b1, chapterId: 'ch_1', title: '第一章', text: '不应进入样本的正文。' } }, HUMAN)

    // Agent cannot save sample
    const agentSave = await svc.dispatch({ action: 'samples.save', args: { bookId: b1, recordId: 'char_src' } }, AGENT)
    assert.equal(agentSave.code, 'CONFIRMATION_REQUIRED')

    const saved = await svc.dispatch({ action: 'samples.save', args: { bookId: b1, recordId: 'char_src' } }, HUMAN)
    assert.equal(saved.ok, true, JSON.stringify(saved))
    const sample = saved.data.sample
    assert.equal(sample.kind, 'character')
    assert.equal(sample.title, '沈默')
    assert.equal(sample.sourceBookId, b1)
    assert.equal(sample.sourceRecordId, 'char_src')
    assert.doesNotMatch(JSON.stringify(sample), /不应进入样本的正文/)

    // Reject chapter record as sample and secret fields
    await svc.dispatch({ action: 'record.save', args: { bookId: b1, id: 'note_1', type: 'note', title: '备注', text: 'x' } }, HUMAN)
    const badKind = await svc.dispatch({ action: 'samples.save', args: { bookId: b1, recordId: 'note_1' } }, HUMAN)
    assert.equal(badKind.code, 'INVALID')
    const secretSample = await svc.dispatch({ action: 'samples.save', args: { kind: 'rule', title: 'bad', text: 'api_key: sk-1234567890abcdef' } }, HUMAN)
    assert.equal(secretSample.code, 'SECRET')

    // Copy into target book: new ID + sampleSource; original untouched
    assert.equal((await svc.dispatch({ action: 'samples.copyToBook', args: { bookId: b2, sampleId: sample.id } }, AGENT)).code, 'CONFIRMATION_REQUIRED')
    const copied = await svc.dispatch({ action: 'samples.copyToBook', args: { bookId: b2, sampleId: sample.id } }, HUMAN)
    assert.equal(copied.ok, true, JSON.stringify(copied))
    assert.notEqual(copied.data.record.id, 'char_src')
    assert.equal(copied.data.record.type, 'character')
    assert.equal(copied.data.record.title, '沈默')
    assert.equal(copied.data.record.fields.sampleSource.sampleId, sample.id)
    assert.equal(copied.data.record.fields.sampleSource.sourceBookId, b1)
    const b2Records = await svc.store.readRecords(b2)
    assert.ok(b2Records[copied.data.record.id])
    const b1Records = await svc.store.readRecords(b1)
    assert.equal(b1Records.char_src.title, '沈默')
    assert.equal(b1Records.char_src.fields.sampleSource, undefined)

    const list = await svc.dispatch({ action: 'samples.list', args: { kind: 'character' } }, HUMAN)
    assert.equal(list.data.samples.length, 1)
    const del = await svc.dispatch({ action: 'samples.delete', args: { id: sample.id } }, HUMAN)
    assert.equal(del.ok, true)
    assert.equal((await svc.dispatch({ action: 'samples.list', args: {} }, HUMAN)).data.samples.length, 0)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
