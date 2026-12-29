---
name: novel-memory
description: Extract evidence-backed chapter summaries, story events, facts, character states, and 4-stage foreshadowing threads, and keep memory.md concise and accurate.
---

# Story Memory & Foreshadowing Workflow

Use this workflow after a chapter is written or revised to keep canonical memory synchronized with the actual manuscript.

## Grounding Rule

- Every `summary`, `event`, `fact`, `state`, and `thread` record must reflect **what actually happened in the prose**—never future plans, unconfirmed speculation, unconfirmed `brief`/`idea` suggestions (`fields.suggestion: true`), or review suggestions.
- Always attach `source: chapterId` and a verbatim `quote` excerpt from that chapter whenever recording canon memory; unverified quotes are flagged during review.
- When co-proposing chapter prose and extracted memory updates via `novel_drafts({ action: "propose", ... })`, they will only enter official memory once atomically approved by the author.

## Archiving a Finished Chapter

1. Read the chapter via `novel_chapters({ action: "get", args: { chapterId } })`.
2. Record structured memory items via `novel_memory({ action: "save", ... })`:
   - `summary`: Concise plot summary of the chapter.
   - `event`: Key plot turn with `fields: { era?, year?, participants?, dependsOn?, flashback? }` and character IDs in `refs` (automatically merged into `timeline_board`).
   - `fact`: Newly established canonical fact.
   - `state`: Updated character injury, location, allegiance, or emotional state.
   - `thread`: Foreshadowing tracked across `planted` / `developing` / `hinted` / `resolved` via `fields: { status, importance: "core"|"major"|"minor", targetChapter, revealChapter }` (setting `status: "resolved"` syncs `resolved: true`).
3. Update `memory.md` via `novel_memory({ action: "get_md" })` and `novel_memory({ action: "save_md", args: { text, expectedRevision } })` so high-level creative memory stays concise and accurate in the system prompt.
