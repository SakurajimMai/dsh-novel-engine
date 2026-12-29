---
name: novel-world
description: Maintain deep character profiles, relationship graphs, and 4-pillar worldbuilding (rules/abilities, history, places, culture/factions) with contradiction checking in Novel-Engine.
---

# Worldbuilding & Character Consistency Workflow

Use this workflow when designing or updating world lore, history, culture, power systems, locations, factions, characters, and relationships.

## Record Types (`novel_world`)

- **Rules & Power (`rule`, `ability`)**: Hard world laws, magic/tech constraints, prerequisites, costs, `ban` terms, and `contradictions` terms checked automatically during review.
- **History (`history`)**: Eras, dynasties, wars, turning points (`era`, `region`, `contradictions`).
- **Geography (`place`)**: Regions, landmarks, atmosphere, strategic relevance (`region`, `contradictions`).
- **Culture & Factions (`culture`, `faction`)**: Customs, religions, languages, organizations, hierarchies, rivalries (`region`, `scope`, `contradictions`).
- **Deep Characters (`character`)**: Populate rich `fields`:
  - `alias` (title/epithet to disambiguate duplicate names), `role`, `age`, `birthYear` (numeric year linked to automatic timeline age calculation), `appearance`, `personality`, `backstory`, `motivation`, `growth`, `tags`.
- **Relationships (`relation`)**: Directed or bidirectional edge connecting two character IDs via `fields: { endpoint1, endpoint2, label, category, affinity: "ally"|"rival"|"family"|"romance"|"neutral" }` (and `refs: [charA, charB]`).

## Maintenance Rules

1. Inspect existing cards (`novel_world({ action: "list" })`) and the relationship graph (`novel_world({ action: "character_graph" })`) before adding duplicates.
2. Distinguish characters who share a name by stable IDs and explicit `alias`.
3. Fill `birthYear` whenever timeline age tracking matters so pre-birth paradoxes are caught automatically.
4. Preserve existing `fields` on update and check `novel_review({ action: "search", args: { keyword: id } })` before deleting referenced records.
5. Every edit to a world or character record snapshots revision history (`history` / `rollback`).
