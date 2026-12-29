---
name: novel-review
description: Run 5-category automated and AI-driven consistency audits (world, character, timeline, plot, style), persist structured AI findings, and export clean reading manuscripts.
---

# Multi-Category & AI-Driven Consistency Review Workflow

Use this workflow when reviewing a drafted chapter, auditing a full book, or preparing for export.

## Review Procedure

1. Run deterministic multi-category diagnostics first:
   - `novel_review({ action: "review", args: { chapterId, draftId? } })` (omit `chapterId` for a full-book audit, or pass `draftId` to review a candidate draft without mutating official prose) — covers `world`, `character`, `timeline`, `plot`, and `style` plus open `aiFindings`.
   - Cross-check specialized boards as needed: `novel_world({ action: "character_graph" })`, `novel_outline({ action: "foreshadow_board" })`, `novel_outline({ action: "timeline_board" })`, `novel_outline({ action: "beats" })`, and `novel_workflow({ action: "impact_preview", args: { ids: [...] } })` before deleting or altering referenced records.
2. Optionally assemble a budgeted or version-scoped check pack via `novel_review({ action: "context_pack", args: { chapterId, task: "check", budget?, version? } })` and read target chapter text via `novel_chapters({ action: "get", args: { chapterId } })`.
3. Persist deep AI consistency findings (plot holes, out-of-character behavior, knowledge-boundary leaks, subtle world contradictions) via:
   - `novel_review({ action: "save_findings", args: { replaceOpen: true, findings: [{ category: "world"|"character"|"timeline"|"plot"|"style", severity: "error"|"warning"|"info", code, message, suggestion, chapterId, recordId, quote }] } })` (findings without `recordId` or `chapterId`+`quote` are automatically tagged `verified: false` / `待核实`).
4. Inspect or resolve findings via `list_findings` and `resolve_finding({ findingId, resolved: true })`.

## Reporting Standards

- **Cite Concrete Evidence**: Every issue must cite the chapter ID, verbatim quote, and conflicting record ID.
- **Label Uncertainty Explicitly**: Mark hypotheses lacking record support as **待核实 (needs author verification)**.
- **Read-Only First**: Save and report findings with concrete revision suggestions before altering prose unless the author asked you to fix them directly.
- **No Fabricated Facts**: Suggested rewrites must not invent props, lore rules, or motives absent from existing records.
