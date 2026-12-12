/**
 * Session plan of Delen met blokken (docs/division-blocks-practice.md).
 *
 * Not the selector: the route has a fixed rhythm. Ladders (small → large in
 * one item) alternate with explaining to Blokkie, and the ladders' tops go
 * up and down around how far she can reach: one lower, her reach, one lower,
 * one higher (a stretch), her reach. Every ladder starts small again.
 */
import type { LearnerSkillState, SkillId } from '../domain/types'
import { CHUNK_SKILL, EXPLAIN_SKILL, EXPLAIN_VARIANT, MAX_RUNG, RUNG_SKILL, ladderVariant, type Rung } from '../generators/blokken'

export type BlokkenKind = 'ladder' | 'explain'

export const BLOKKEN_PATTERN: readonly BlokkenKind[] = ['ladder', 'explain', 'ladder', 'ladder', 'explain', 'ladder', 'explain', 'ladder']

/** Offsets from her reach for the 1st, 2nd, … ladder of a session. */
const LADDER_OFFSETS = [-1, 0, -1, 1, 0] as const

const confident = (s: LearnerSkillState | undefined) => !!s && (s.currentVerifiedLevel >= 1 || (s.exposureCount > 0 && s.masteryProbability >= 0.6))
const seen = (s: LearnerSkillState | undefined) => !!s && s.exposureCount > 0

/** The highest rung she is ready for, from the graph's own skill states. */
export function blokkenReach(states: Record<SkillId, LearnerSkillState>): Rung {
  const chunk = states[CHUNK_SKILL]
  const compute = states['DIV.REMAINDER.Compute']
  const inverse = states['DIV.FACT.Inverse']
  if (confident(chunk)) return 5
  if (seen(chunk) || confident(compute)) return 4
  if (seen(compute) || confident(inverse)) return 3
  return 2
}

const clampRung = (n: number): Rung => Math.max(1, Math.min(MAX_RUNG, n)) as Rung

export interface BlokkenItem {
  kind: BlokkenKind
  skillId: SkillId
  variant: string
  explanationNl: string
}

/** The item at position `index` of a session that started with `reach`. */
export function planBlokkenItem(index: number, reach: Rung): BlokkenItem {
  const kind = BLOKKEN_PATTERN[index % BLOKKEN_PATTERN.length]!
  if (kind === 'explain') {
    return { kind, skillId: EXPLAIN_SKILL, variant: EXPLAIN_VARIANT, explanationNl: 'Blokkie leert ook delen. Leg het uit aan Blokkie!' }
  }
  const ladderIndex = BLOKKEN_PATTERN.slice(0, index).filter((k) => k === 'ladder').length
  const top = clampRung(reach + LADDER_OFFSETS[ladderIndex % LADDER_OFFSETS.length]!)
  const stretch = top > reach
  return {
    kind,
    skillId: RUNG_SKILL[top],
    variant: ladderVariant(top),
    explanationNl: stretch
      ? 'Van klein naar groot, en de laatste is extra groot. Probeer maar!'
      : 'Van klein naar groot: begin klein, eindig groot.',
  }
}
