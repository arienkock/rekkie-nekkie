/**
 * Session plan of Delen met blokken (docs/division-blocks-practice.md).
 *
 * Not the selector: the route has a fixed rhythm. A fact family (you know
 * 4 × 5 = 20, so 20 : 5 = 4) comes first and returns, ladders (small →
 * large in one item) go up and down around how far she can reach, and in
 * between she explains it to Blokkie, and once a story asks her to find the
 * division herself. Divisors come mostly from the tables she already knows,
 * read from the graph's multiplication-table skills. The top rungs are her
 * school's level (Cijferend delen: 352 : 4, 848 : 8, estimated first).
 */
import type { LearnerSkillState, SkillId } from '../domain/types'
import {
  CHUNK_SKILL, COLUMN_SKILL, EXPLAIN_SKILL, FAMILY_SKILL, MAX_RUNG, RUNG_SKILL, STORY_SKILL, ZEROS_SKILL,
  explainVariant, familyVariant, ladderVariant, storyVariant, type BlokkenKind, type Rung,
} from '../generators/blokken'

export const BLOKKEN_PATTERN: readonly BlokkenKind[] = ['familie', 'ladder', 'explain', 'ladder', 'verhaal', 'familie', 'ladder', 'explain']

/** Offsets from her reach for the 1st, 2nd, 3rd ladder of a session: lower, a stretch, her reach. */
const LADDER_OFFSETS = [-1, 1, 0] as const

const confident = (s: LearnerSkillState | undefined) => !!s && (s.currentVerifiedLevel >= 1 || (s.exposureCount > 0 && s.masteryProbability >= 0.6))
const seen = (s: LearnerSkillState | undefined) => !!s && s.exposureCount > 0

/** The highest rung she is ready for, from the graph's own skill states. */
export function blokkenReach(states: Record<SkillId, LearnerSkillState>): Rung {
  const column = states[COLUMN_SKILL]
  const zeros = states[ZEROS_SKILL]
  const chunk = states[CHUNK_SKILL]
  const compute = states['DIV.REMAINDER.Compute']
  const inverse = states['DIV.FACT.Inverse']
  if (confident(column)) return 8
  if (seen(column) || (confident(chunk) && confident(zeros))) return 7
  if (confident(chunk)) return 6
  if (seen(chunk) || confident(compute)) return 4
  if (seen(compute) || confident(inverse)) return 3
  return 2
}

/**
 * Tables 2–10 she knows (Level 1+, or practised with p ≥ .7): the
 * multiplication her divisions are built on. Empty when fewer than two are
 * known, so the divisors then come from the whole range.
 */
export function knownTables(states: Record<SkillId, LearnerSkillState>): number[] {
  const known = [2, 3, 4, 5, 6, 7, 8, 9, 10].filter((n) => {
    const s = states[`MUL.FACT.T${n}`]
    return !!s && (s.currentVerifiedLevel >= 1 || (s.exposureCount > 0 && s.masteryProbability >= 0.7))
  })
  return known.length >= 2 ? known : []
}

/**
 * Her workbook's level (groep 6, Cijferend delen): ladders up to 848 : 8,
 * delen met nullen and 352 : 4 around it, stories with three-digit numbers.
 */
export const SCHOOL_REACH: Rung = 7

/** Story numbers at her level: a table fact early on, her school's sums at the top. */
export const storyRung = (reach: Rung): Rung => (reach >= 7 ? reach : reach === 6 ? 6 : reach >= 4 ? 4 : 3)

const clampRung = (n: number): Rung => Math.max(1, Math.min(MAX_RUNG, n)) as Rung

export interface BlokkenItem {
  kind: BlokkenKind
  skillId: SkillId
  variant: string
  explanationNl: string
}

/** The item at position `index` of a session that started with `reach` and `tables`. */
export function planBlokkenItem(index: number, reach: Rung, tables: readonly number[] = []): BlokkenItem {
  const kind = BLOKKEN_PATTERN[index % BLOKKEN_PATTERN.length]!
  if (kind === 'explain') {
    return { kind, skillId: EXPLAIN_SKILL, variant: explainVariant(tables), explanationNl: 'Blokkie leert ook delen. Leg het uit aan Blokkie!' }
  }
  if (kind === 'verhaal') {
    return { kind, skillId: STORY_SKILL, variant: storyVariant(storyRung(reach), tables), explanationNl: 'Een verhaaltje. Welke deelsom zit erin?' }
  }
  if (kind === 'familie') {
    return { kind, skillId: FAMILY_SKILL, variant: familyVariant(tables), explanationNl: 'Ken je de keersom, dan ken je de deelsom ook.' }
  }
  const ladderIndex = BLOKKEN_PATTERN.slice(0, index).filter((k) => k === 'ladder').length
  const top = clampRung(reach + LADDER_OFFSETS[ladderIndex % LADDER_OFFSETS.length]!)
  return {
    kind,
    skillId: RUNG_SKILL[top],
    variant: ladderVariant(top, tables),
    explanationNl: top > reach
      ? 'Van klein naar groot, en de laatste is extra groot. Probeer maar!'
      : 'Van klein naar groot: begin klein, eindig groot.',
  }
}
