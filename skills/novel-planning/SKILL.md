---
name: novel-planning
description: Plan volumes, chapter outlines, scenes, pacing beats, 4-stage foreshadowing kanban, and chronological timelines with auto-age and paradox checks in Novel-Engine.
---

# Novel Planning, Foreshadowing & Timeline Workflow

Use this workflow when structuring volumes, chapter outlines, scenes, payoff beats, foreshadowing arcs, or story timelines.

## Separating Plan from Fact

- Records stored via `novel_outline` (`volume`, `outline`, `scene`, `plan`, `beat`, `timeline`) organize authorial plans and chronological structure.
- Never write unfilmed plans into `summary`, `fact`, or `state` memory records until the corresponding chapter prose actually exists.

## Outlines & Pacing Beats

1. Inspect existing chapters (`novel_chapters({ action: "list" })`) and outlines (`novel_outline({ action: "list" })`).
2. For each `outline` or `scene`, capture scene goal, protagonist motivation, core conflict, turning point, and chapter-end hook.
3. Track `beat` records with `setup`, `goal`, and `actual` chapter IDs, and inspect `novel_outline({ action: "beats" })` for `overdue` or `late` payoffs.

## 4-Stage Foreshadowing Kanban

- Inspect `novel_outline({ action: "foreshadow_board" })` to view all `thread` records across four columns: `planted` → `developing` → `hinted` → `resolved`.
- Advance thread stages via `novel_memory({ action: "save", args: { id, fields: { status, importance, targetChapter, revealChapter } } })`. Setting `status: "resolved"` automatically syncs `resolved: true`.
- Resolve `overdue` alerts when the manuscript progresses past `targetChapter` without a reveal.

## Visual Timeline & Paradox Prevention

- Create chronological `timeline` records via `novel_outline({ action: "save", args: { type: "timeline", title, source, order, fields: { era, year, dateLabel, location, participants: [charId], dependsOn: [eventId], flashback: false } } })`.
- Inspect `novel_outline({ action: "timeline_board" })` to verify chronological ordering, automatic participant ages (`year - birthYear`), and zero `CHARACTER_PRE_BIRTH`, `CAUSAL_INVERSION`, or `CHAPTER_CHRONOLOGY` warnings.
