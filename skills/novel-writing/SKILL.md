---
name: novel-writing
description: Draft, continue, expand, or polish novel chapters directly in Novel-Engine using context packs, style rules, character/world constraints, and CAS revision safety.
---

# Novel Writing Workflow

Use this workflow whenever drafting a new chapter, continuing an existing chapter, expanding a scene, or applying targeted line edits.

## Before Writing

1. Confirm the active book via `novel_books({ action: "list" })` if no book is focused yet.
2. Assemble structured context on demand via `novel_review({ action: "context_pack", args: { chapterId, task: "continue"|"expand"|"polish"|"draft", selection? } })`, or inspect targeted slices:
   - Outline/scene target & boards: `novel_outline({ action: "list" })`, `foreshadow_board`, `timeline_board`
   - World & character graph: `novel_world({ action: "list" })`, `character_graph`
   - Current or adjacent chapter prose: `novel_chapters({ action: "get", args: { chapterId } })`
   - Unresolved threads & style rules: `novel_memory({ action: "list" })`, `get_md`
3. Never guess or fabricate prior chapter content that you have not read.

## Writing & Editing Discipline

- **Candidate Drafts & Branch Trials**: Prefer `novel_drafts({ action: "propose", args: { changes: [...] } })` when proposing new chapters, rewrites, or multi-branch trials (`branchLabel`) so the author can inspect unified prose+memory diffs and approve, reject, or request rewrites in the workbench. Agents never approve drafts.
- **Direct Write with CAS Safety**: When updating an existing chapter directly, pass `expectedRevision` from the chapter you just read. If a `CONFLICT` is returned, re-read the latest chapter and merge carefully rather than blindly overwriting.
- **Preserve Untouched Text & Protected Spans**:
  - Use `mode: "append"` for continuations so earlier paragraphs remain intact.
  - Use `mode: "range"` with exact Unicode codepoint `span: [start, end]` for localized edits or polishing.
  - Respect both whole-chapter `LOCKED` guards and handwritten `PROTECTED_SPAN` ranges; never bypass protected spans.
- **Honor Constraints & Style Testing**: Avoid every banned word declared in global/book/chapter `style`, `rule`, or author-confirmed `brief` records, test scenes with `novel_studio({ action: "style_test", ... })`, and preserve consistent POV, character age, and knowledge boundaries.
- **Multi-Bot & Director Tasks**: When running orchestrated tasks via `novel_workflow` (`task_start`, `task_checkpoint`, `task_submit`), obey role permission ceilings and one-time step tickets.

## After Writing

- Run `novel_review({ action: "review", args: { chapterId } })` to check all 5 consistency categories (`world`, `character`, `timeline`, `plot`, `style`).
- Briefly summarize what changed, note any deviation from the outline, and remind the author that previous revisions are preserved in chapter history for 1-click rollback.
