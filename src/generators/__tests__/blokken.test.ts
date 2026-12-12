import { describe, expect, it } from 'vitest'
import { generateExercise } from '../index'
import { CHUNK_SKILL, EXPLAIN_SKILL, LADDERS, RUNG_SKILL, ladderVariant, type Rung } from '../blokken'
import type { GeneratedExercise, ScaffoldTier } from '../../domain/types'

const TIERS: ScaffoldTier[] = ['S0', 'S1', 'S2', 'S3']

/** Like the session runner: a constraint failure retries with a fresh seed. */
function ladder(top: Rung, tier: ScaffoldTier, seed: string): GeneratedExercise {
  for (let attempt = 0; ; attempt++) {
    try {
      return generateExercise({ seed: `${seed}:${attempt}`, tier, band: 'standard', purpose: 'growth', primarySkillId: RUNG_SKILL[top], variant: ladderVariant(top) })
    } catch (e) {
      if (attempt >= 5) throw e
    }
  }
}
const explain = (tier: ScaffoldTier, seed: string) =>
  generateExercise({ seed, tier, band: 'standard', purpose: 'growth', primarySkillId: EXPLAIN_SKILL, variant: 'explain' })

const problem = (ex: GeneratedExercise, i: number) => {
  const [N, d] = ex.steps[i]!.solutionNl.split(' = ')[0]!.split(' : ').map(Number)
  const e = ex.steps[i]!.expected as { quotient: string; remainder: string }
  return { N: N!, d: d!, q: Number(e.quotient), r: Number(e.remainder) }
}

describe('Delen met blokken: ladders', () => {
  it('climb from small to large in one item, restarting small every time', () => {
    for (const top of [1, 2, 3, 4, 5] as const) {
      for (const tier of TIERS) {
        for (let i = 0; i < 30; i++) {
          const ex = ladder(top, tier, `l:${top}:${tier}:${i}`)
          expect(ex.steps).toHaveLength(LADDERS[top].length)
          for (let k = 1; k < ex.steps.length; k++) expect(problem(ex, k).N).toBeGreaterThan(problem(ex, k - 1).N)
          const first = problem(ex, 0)
          expect(first.N).toBeLessThanOrEqual(25)
          expect(first.r).toBe(0)
          for (let k = 0; k < ex.steps.length; k++) {
            const { N, d, q, r } = problem(ex, k)
            expect(N).toBe(q * d + r)
            expect(r).toBeGreaterThanOrEqual(0)
            expect(r).toBeLessThan(d)
            expect(ex.steps[k]!.skillTarget.skillId).toBe(RUNG_SKILL[LADDERS[top][k]!])
          }
          const last = problem(ex, ex.steps.length - 1)
          if (top >= 4) expect(last.q).toBeGreaterThanOrEqual(11)
          if (top === 5) expect(last.q).toBeGreaterThanOrEqual(21)
        }
      }
    }
  })

  it('give one observation per supporting skill (lower rungs on another skill appear once)', () => {
    for (const top of [1, 2, 3, 4, 5] as const) {
      const ex = ladder(top, 'S1', `once:${top}`)
      const supporting = ex.steps.filter((s) => s.skillTarget.skillId !== ex.primarySkillId).map((s) => s.skillTarget.skillId)
      expect(new Set(supporting).size).toBe(supporting.length)
    }
  })

  it('show blocks to build at S0/S1, a loose pile at S2 and nothing on the test format', () => {
    const modes = (tier: ScaffoldTier) => ladder(3, tier, `m:${tier}`).steps.map((s) => s.widget?.props.mode ?? null)
    expect(modes('S0')).toEqual(['guided', 'guided', 'guided'])
    expect(modes('S1')).toEqual(['build', 'build', 'build'])
    expect(modes('S2')).toEqual(['pile', 'pile', 'pile'])
    expect(modes('S3')).toEqual([null, null, null])
    expect(ladder(3, 'S3', 'bare').instructionNl).toBe('Reken uit.')
  })

  it('call a rest that is too large by its name, without giving the answer', () => {
    const ex = ladder(3, 'S2', 'too-large')
    const step = ex.steps[2]!
    const { d, q, r } = problem(ex, 2)
    if (q < 2) return
    const result = step.validate({ quotient: String(q - 1), remainder: String(r + d) })
    expect(result.isCorrect).toBe(false)
    expect(result.misconceptionId).toBe('MC.DIV.RemainderTooLarge')
    expect(result.feedbackNl).not.toContain(`${q} rest`)
    expect(step.validate({ quotient: String(q), remainder: '' }).invalidFormat).toBe(true)
  })

  it('rarely need a second seed to climb', () => {
    let failures = 0
    for (let i = 0; i < 300; i++) {
      try { generateExercise({ seed: `climb:${i}`, tier: 'S1', band: 'standard', purpose: 'growth', primarySkillId: RUNG_SKILL[1], variant: ladderVariant(1) }) } catch { failures++ }
    }
    expect(failures).toBeLessThan(30)
  })

  it('refuse a ladder whose top is another skill', () => {
    expect(() => generateExercise({ seed: 'x', tier: 'S0', band: 'standard', purpose: 'growth', primarySkillId: 'DIV.REMAINDER.Compute', variant: ladderVariant(5) })).toThrow()
  })

  it('leave the curriculum generators alone without the variant', () => {
    const ex = generateExercise({ seed: 'plain', tier: 'S0', band: 'standard', purpose: 'growth', primarySkillId: 'DIV.REMAINDER.Compute' })
    expect(ex.archetypeId).toBe('division-remainder')
    expect(generateExercise({ seed: 'c', tier: 'S2', band: 'harder', purpose: 'growth', primarySkillId: CHUNK_SKILL }).steps).toHaveLength(1)
  })
})

describe('Delen met blokken: explaining to Blokkie', () => {
  it('starts with two choices and grows: three, four, then a whole explanation in steps', () => {
    for (let i = 0; i < 40; i++) {
      const counts = TIERS.map((t) => explain(t, `e:${t}:${i}`).steps.map((s) => s.answerType.kind === 'choice' ? s.answerType.options.length : 0))
      expect(counts).toEqual([[2], [3], [4], [4, 4, 4]])
    }
  })

  it('Blokkie answers every choice: thanks for the right one, a reason for each wrong one', () => {
    for (const tier of TIERS) {
      for (let i = 0; i < 40; i++) {
        const ex = explain(tier, `reply:${tier}:${i}`)
        expect(ex.steps.every((s) => s.widget?.type === 'blokkie')).toBe(true)
        for (const step of ex.steps) {
          if (step.answerType.kind !== 'choice') throw new Error('choice expected')
          for (const option of step.answerType.options) {
            const result = step.validate(option)
            expect(result.isCorrect).toBe(option === step.expected)
            expect(result.feedbackNl).toMatch(/^Blokkie: "/)
            expect(result.feedbackNl).not.toContain('anders uitleggen')
          }
        }
      }
    }
  })

  it('gives no length cue from S1 on: the right answer is not usually the longest', () => {
    for (const tier of ['S1', 'S2', 'S3'] as const) {
      let longest = 0
      let total = 0
      for (let i = 0; i < 200; i++) {
        for (const step of explain(tier, `len:${tier}:${i}`).steps) {
          if (step.answerType.kind !== 'choice') continue
          const others = step.answerType.options.filter((o) => o !== step.expected)
          total++
          if (others.every((o) => o.length < String(step.expected).length)) longest++
        }
      }
      expect(longest / total, tier).toBeLessThan(0.5)
    }
  })

  it('is deterministic from the seed', () => {
    expect(explain('S2', 'same').fingerprint).toBe(explain('S2', 'same').fingerprint)
    expect(ladder(4, 'S1', 'same').fingerprint).toBe(ladder(4, 'S1', 'same').fingerprint)
  })
})
