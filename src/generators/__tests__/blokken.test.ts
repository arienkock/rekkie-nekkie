import { describe, expect, it } from 'vitest'
import { generateExercise } from '../index'
import { CHUNK_SKILL, EXPLAIN_SKILL, LADDERS, RUNG_SKILL, STORY_SKILL, blokkenUnits, chunks, divisionEstimate, familyVariant, ladderVariant, storyVariant, type Rung } from '../blokken'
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

  it('fade from blocks to numbers: blocks at S0, the table strip at S1, the strip after a hint at S2, nothing at S3', () => {
    const pictures = (tier: ScaffoldTier) => ladder(3, tier, `m:${tier}`).steps.map((s) => s.widget ? `${s.widget.type}:${s.widget.props.mode}` : null)
    expect(pictures('S0')).toEqual(Array(3).fill('block-towers:guided'))
    expect(pictures('S1')).toEqual(Array(3).fill('times-strip:open'))
    expect(pictures('S2')).toEqual(Array(3).fill('times-strip:hidden'))
    expect(pictures('S3')).toEqual([null, null, null])
    expect(ladder(3, 'S3', 'bare').instructionNl).toBe('Reken uit.')
  })

  it('give each rung its own hints, about the multiplication of that sum, without the answer up front', () => {
    for (const top of [2, 3, 5] as const) {
      const ex = ladder(top, 'S2', `hints:${top}`)
      for (let k = 0; k < ex.steps.length; k++) {
        const { N, d, q } = problem(ex, k)
        const hints = ex.steps[k]!.hintsNl!
        expect(hints).toHaveLength(3)
        expect(hints[0]).toContain(`${d}`)
        expect(hints[0]).toContain(`${N}`)
        expect(hints.join(' ')).toContain('×')
        if (q < 10) expect(hints[0]).not.toContain(`${q} × ${d}`)
      }
      // Different rungs, different hints.
      expect(new Set(ex.steps.map((s) => s.hintsNl![0])).size).toBe(ex.steps.length)
    }
  })

  it('prefer the tables she knows as divisors', () => {
    let known = 0
    let total = 0
    for (let i = 0; i < 100; i++) {
      const ex = generateExercise({ seed: `known:${i}`, tier: 'S1', band: 'standard', purpose: 'growth', primarySkillId: RUNG_SKILL[3], variant: ladderVariant(3, [2, 5]) })
      for (let k = 0; k < ex.steps.length; k++) { total++; if ([2, 5].includes(problem(ex, k).d)) known++ }
    }
    expect(known / total).toBeGreaterThan(0.6)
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

describe('Delen met blokken: fact families', () => {
  const fam = (tier: ScaffoldTier, seed: string, tables = [3, 5, 10]) =>
    generateExercise({ seed, tier, band: 'standard', purpose: 'growth', primarySkillId: 'DIV.FACT.Inverse', variant: familyVariant(tables) })

  it('turn a known multiplication into its divisions, then fade to divisions only', () => {
    for (let i = 0; i < 30; i++) {
      const s0 = fam('S0', `f0:${i}`)
      expect(s0.instructionNl).toMatch(/^Je kent \d+ × \d+ = \d+/)
      expect(s0.steps).toHaveLength(2)
      expect(s0.steps.every((s) => s.widget?.type === 'fact-family')).toBe(true)
      const s1 = fam('S1', `f1:${i}`)
      expect(s1.steps[0]!.promptNl).toMatch(/^□ × \d+ = \d+$/)
      expect(s1.steps).toHaveLength(3)
      const s2 = fam('S2', `f2:${i}`)
      expect(s2.steps.every((s) => s.widget?.props.mode === 'hidden')).toBe(true)
      expect(fam('S3', `f3:${i}`).steps.every((s) => !s.widget)).toBe(true)
      for (const ex of [s0, s1, s2]) {
        for (const step of ex.steps) {
          expect(step.validate(step.expected).isCorrect).toBe(true)
          expect(step.hintsNl).toHaveLength(3)
        }
      }
    }
  })

  it('answer a wrong division with the multiplication it would mean', () => {
    const ex = fam('S2', 'wrong')
    const step = ex.steps[0]!
    const [N, d] = step.promptNl.replace(' =', '').split(' : ').map(Number)
    const q = Number(step.expected)
    const wrong = step.validate(String(q + 1))
    expect(wrong.feedbackNl).toBe(`${q + 1} × ${d} = ${(q + 1) * d!}, niet ${N}. Welk getal keer ${d} is ${N}?`)
  })

  it('list every sum in the fingerprint, so a session can avoid repeats', () => {
    const ex = fam('S0', 'units')
    expect(blokkenUnits(ex.fingerprint)).toHaveLength(2)
    expect(blokkenUnits(ladder(5, 'S1', 'units').fingerprint)).toHaveLength(4)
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

describe('Delen met blokken: up to her school level (Cijferend delen)', () => {
  /** The division sums of a ladder, one per rung (a rung's last step at S0's step by step). */
  const sums = (ex: GeneratedExercise) => ex.steps
    .filter((s) => /^rung\d+(-som)?$/.test(s.id))
    .map((s) => {
      const [N, d] = s.solutionNl.match(/^(\d+) : (\d+)/)!.slice(1).map(Number)
      const e = s.expected
      const q = typeof e === 'object' && e ? Number((e as { quotient: string }).quotient) : Number(e)
      return { N: N!, d: d!, q }
    })

  it('climb to three-digit numbers: delen met nullen, then 352 : 4, then 848 : 8', () => {
    for (const top of [6, 7, 8] as const) {
      for (const tier of TIERS) {
        for (let i = 0; i < 20; i++) {
          const ex = ladder(top, tier, `school:${top}:${tier}:${i}`)
          const s = sums(ex)
          expect(s).toHaveLength(LADDERS[top].length)
          for (let k = 1; k < s.length; k++) expect(s[k]!.N).toBeGreaterThan(s[k - 1]!.N)
          const last = s[s.length - 1]!
          expect(last.q * last.d).toBe(last.N)
          expect(last.N).toBeLessThanOrEqual(999)
          if (top === 6) expect(last.N % 10).toBe(0)
          if (top === 7) { expect(last.N).toBeGreaterThanOrEqual(100); expect(last.q).toBeGreaterThanOrEqual(21); expect(last.q).toBeLessThan(100) }
          if (top === 8) expect(last.q).toBeGreaterThanOrEqual(101)
        }
      }
    }
  })

  it('answer with one number as in her workbook, and estimate the big one first (not on the test page)', () => {
    for (const tier of TIERS) {
      const ex = ladder(7, tier, `est:${tier}`)
      const top = ex.steps.filter((s) => /^rung3/.test(s.id))
      expect(top[top.length - 1]!.answerType.kind).toBe('integer')
      expect(ex.steps.some((s) => s.skillTarget.skillId === 'DIV.ESTIMATE.Friendly')).toBe(tier !== 'S3')
    }
    const supporting = (ex: GeneratedExercise) => ex.steps.filter((s) => s.skillTarget.role === 'supporting').map((s) => s.skillTarget.skillId)
    for (const top of [6, 7, 8] as const) {
      for (const tier of TIERS) {
        const ids = supporting(ladder(top, tier, `once-school:${top}:${tier}`))
        expect(new Set(ids).size).toBe(ids.length)
      }
    }
  })

  it('accepts estimates with passende getallen, the book\'s way too', () => {
    expect(divisionEstimate({ N: 352, d: 4, q: 88, r: 0 }).accepted).toEqual(expect.arrayContaining([80, 90]))
    expect(divisionEstimate({ N: 352, d: 4, q: 88, r: 0 }).canonical).toBe(90)
    expect(divisionEstimate({ N: 848, d: 8, q: 106, r: 0 }).accepted).toContain(100)
    expect(divisionEstimate({ N: 848, d: 8, q: 106, r: 0 }).accepted).not.toContain(200)
    expect(divisionEstimate({ N: 414, d: 3, q: 138, r: 0 }).accepted).toEqual(expect.arrayContaining([100, 140]))
    const step = ladder(7, 'S1', 'estimate-step').steps.find((s) => s.skillTarget.skillId === 'DIV.ESTIMATE.Friendly')!
    expect(step.validate(step.expected).isCorrect).toBe(true)
    expect(step.hintsNl).toHaveLength(3)
  })

  it('takes the chunks one at a time the first time, a zero in the answer included', () => {
    expect(chunks({ q: 106 }).map((c) => c.k)).toEqual([100, 6])
    expect(chunks({ q: 88 }).map((c) => c.k)).toEqual([80, 8])
    for (let i = 0; i < 20; i++) {
      const ex = ladder(8, 'S0', `chunks:${i}`)
      const last = sums(ex).pop()!
      const steps = ex.steps.filter((s) => /^rung4-\d$/.test(s.id))
      expect(steps.map((s) => Number(s.expected))).toEqual(chunks(last).map((c) => c.k))
      expect(steps.every((s) => s.widget?.type === 'column-division')).toBe(true)
      const first = steps[0]!
      const k = Number(first.expected)
      expect(first.validate(String(k + 100)).feedbackNl).toContain('meer dan')
      if (k > 100) expect(first.validate(String(k - 100)).feedbackNl).toContain('nog meer')
      expect(first.validate(String(k - 1)).isCorrect).toBe(false)
    }
  })

  it('hints delen met nullen with the table fact without the zeros', () => {
    const ex = ladder(6, 'S2', 'zeros')
    const step = ex.steps[ex.steps.length - 1]!
    const { N, d } = sums(ex).pop()!
    expect(step.hintsNl![0]).toContain(`${N} : ${d}`)
    expect(step.hintsNl![0]).toContain(`${N / 10} :`)
  })
})

describe('Delen met blokken: verhaaltjes with the 4-step plan', () => {
  const tale = (tier: ScaffoldTier, seed: string, rung: Rung = 7) =>
    generateExercise({ seed, tier, band: 'standard', purpose: 'growth', primarySkillId: STORY_SKILL, variant: storyVariant(rung) })

  it('asks what to calculate, estimates, answers and checks with a multiplication', () => {
    const ex = tale('S0', 'story')
    expect(ex.steps.map((s) => s.id)).toEqual(['som', 'schat', 'antwoord', 'klopt'])
    expect(ex.instructionNl).toContain('stappenplan')
    const [som, , antwoord, klopt] = ex.steps
    const q = Number(antwoord!.expected)
    expect(String(som!.expected)).toMatch(/^\d+ : \d+$/)
    expect(String(klopt!.expected)).toContain(`${q} ×`)
    expect(som!.validate(som!.answerType.kind === 'choice' ? som!.answerType.options.find((o) => o.includes('×'))! : '').feedbackNl).toContain('deelsom')
    for (const s of ex.steps) expect(s.validate(s.expected).isCorrect).toBe(true)
  })

  it('is a bare story on the test page, and small numbers early on', () => {
    expect(tale('S3', 'bare').steps.map((s) => s.id)).toEqual(['antwoord'])
    for (let i = 0; i < 20; i++) expect(Number(tale('S1', `small:${i}`, 3).steps.find((s) => s.id === 'antwoord')!.expected)).toBeLessThan(10)
    expect(blokkenUnits(tale('S1', 'units').fingerprint)).toHaveLength(1)
  })
})
