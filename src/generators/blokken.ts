/**
 * Delen met blokken: a focused division route (docs/division-blocks-practice.md).
 *
 * The aim is the bridge from multiplication she knows (4 × 5 = 20) to
 * division (20 : 5), and from counting blocks to thinking in numbers.
 * Three item kinds, all regenerable from their recipe:
 *  - familie ('familie'): a fact family. You know 4 × 5 = 20, so you know
 *    20 : 5 and 20 : 4 too. Built from tables she already knows.
 *  - ladder ('ladder:<top>'): three or four divisions from small to large in
 *    one item, always starting small again.
 *  - explain ('explain'): Blokkie, a block character learning the same
 *    thing, asks; she picks the explanation. Two choices at S0, three at
 *    S1, four at S2 (spot Blokkie's mistake), a whole explanation at S3.
 *  - verhaal ('verhaal:<rung>'): a division in a story, with the book's
 *    4-step plan: wat moet je uitrekenen, schat, reken uit, klopt het?
 *
 * The ladder's top rungs are her school's level (groep 6, Cijferend delen):
 * delen met nullen (720 : 9), then 3-digit numbers in chunks of hundreds,
 * tens and ones (352 : 4 = 80 + 8, 848 : 8 = 100 + 6), estimated first.
 *
 * Support fades from blocks to numbers (per tier, per rung):
 *  S0 blocks, each tower labelled with its multiplication (5, 10, 15 …),
 *  S1 no blocks: the table strip (1 × 5 = 5 … 10 × 5 = 50) to find the
 *     largest product that fits,
 *  S2 numbers only, the strip after a hint,
 *  S3 the bare sum.
 * Every step has its own hints, which walk through the multiplication.
 *
 * A variant may end in ";t=2.5.10": the tables she knows, preferred as
 * divisors. Item fingerprints list each sum ("blokken:ladder:20/5,23/5"), so
 * the session can avoid repeating a sum in any item.
 */
import type { GeneratedExercise, GeneratedStep, SkillId, StepValidation, WidgetSpec } from '../domain/types'
import { BOOK } from '../domain/book-wording'
import { SeededRng } from '../engine/rng'
import type { GeneratorContext } from './types'
import { parseIntAnswer } from './types'
import { choiceStep, estimateStep, makeExercise } from './kit'

export const CHUNK_SKILL = 'DIV.REMAINDER.Chunk'
export const EXPLAIN_SKILL = 'DIV.REMAINDER.Explain'
export const FAMILY_SKILL = 'DIV.FACT.Inverse'
export const ZEROS_SKILL = 'DIV.SCALE.CancelFactor'
export const COLUMN_SKILL = 'DIV.COLUMN.Partial'
export const ESTIMATE_SKILL = 'DIV.ESTIMATE.Friendly'
export const STORY_SKILL = 'DIV.CONTEXT.FourStep'
/** Skills only this route serves: never part of Rekenen or a lesson. */
export const BLOKKEN_ONLY_SKILLS: SkillId[] = [CHUNK_SKILL, EXPLAIN_SKILL, ESTIMATE_SKILL, COLUMN_SKILL, STORY_SKILL]
export const isBlokkenOnlySkill = (id: string) => BLOKKEN_ONLY_SKILLS.includes(id)

export type Rung = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8
export const MAX_RUNG: Rung = 8
/** Rungs answered with one number, as in her workbook: no rest. */
const isExactRung = (rung: Rung) => rung >= 6

/** The skill each rung gives evidence on. */
export const RUNG_SKILL: Record<Rung, SkillId> = {
  1: 'DIV.FACT.Inverse',
  2: 'DIV.REMAINDER.Compute',
  3: 'DIV.REMAINDER.Compute',
  4: CHUNK_SKILL,
  5: CHUNK_SKILL,
  6: ZEROS_SKILL,
  7: COLUMN_SKILL,
  8: COLUMN_SKILL,
}

/**
 * Rungs of a ladder by its top. Every ladder starts small. Lower rungs on
 * another skill appear once, so one item gives one observation per skill.
 */
export const LADDERS: Record<Rung, Rung[]> = {
  1: [1, 1, 1],
  2: [1, 2, 2],
  3: [1, 2, 3],
  4: [1, 3, 4],
  5: [1, 3, 4, 5],
  6: [1, 3, 6],
  7: [1, 6, 7],
  8: [1, 6, 7, 8],
}

// ---- Variants ----

export type BlokkenKind = 'ladder' | 'familie' | 'explain' | 'verhaal'
export interface BlokkenVariant { kind: BlokkenKind; top: Rung | null; tables: number[] }

const withTables = (base: string, tables: readonly number[] = []) => (tables.length ? `${base};t=${tables.join('.')}` : base)
export const ladderVariant = (top: Rung, tables?: readonly number[]) => withTables(`ladder:${top}`, tables)
export const familyVariant = (tables?: readonly number[]) => withTables('familie', tables)
export const explainVariant = (tables?: readonly number[]) => withTables('explain', tables)
export const storyVariant = (rung: Rung, tables?: readonly number[]) => withTables(`verhaal:${rung}`, tables)
export const EXPLAIN_VARIANT = 'explain'

export function parseBlokkenVariant(variant: string | undefined): BlokkenVariant | null {
  const m = variant?.match(/^(?:(ladder|verhaal):([1-8])|(familie|explain))(?:;t=((?:10|[2-9])(?:\.(?:10|[2-9]))*))?$/)
  if (!m) return null
  const tables = m[4] ? [...new Set(m[4].split('.').map(Number))].sort((a, b) => a - b) : []
  const kind = (m[1] ?? m[3]) as BlokkenKind
  return { kind, top: m[2] ? (Number(m[2]) as Rung) : null, tables }
}

export const parseLadderTop = (variant: string | undefined) => parseBlokkenVariant(variant)?.top ?? null
export const isBlokkenVariant = (variant: string | undefined) => parseBlokkenVariant(variant) !== null

/** The sums an item contains ("20/5"), or the Blokkie question it asks, for repeat checks. */
export function blokkenUnits(fingerprint: string): string[] {
  // "blokken:12/3,17/5" is the previous version's ladder fingerprint.
  const m = fingerprint.match(/^blokken:(?:[a-z]+:)?(.*)$/)
  return m ? m[1]!.split(',').filter(Boolean) : []
}

// ---- Numbers ----

export interface DivisionProblem { N: number; d: number; q: number; r: number }

/** A divisor in [lo, hi]: mostly one of her known tables, sometimes any. */
function divisor(rng: SeededRng, lo: number, hi: number, tables: readonly number[]): number {
  const known = tables.filter((t) => t >= lo && t <= hi)
  return known.length && rng.next() < 0.75 ? rng.pick(known) : rng.int(lo, hi)
}

/** A division of the rung's size. Rung 1 is exact; higher rungs mostly leave a rest. */
export function rungProblem(rng: SeededRng, rung: Rung, tables: readonly number[] = []): DivisionProblem {
  const make = (d: number, q: number, r: number) => ({ N: q * d + r, d, q, r })
  const rest = (d: number, zeroChance: number) => (rng.next() < zeroChance ? 0 : rng.int(1, d - 1))
  switch (rung) {
    case 1: return make(divisor(rng, 2, 5, tables), rng.int(2, 5), 0)
    case 2: { const d = divisor(rng, 2, 5, tables); return make(d, rng.int(2, 5), rng.int(1, d - 1)) }
    case 3: { const d = divisor(rng, 3, 9, tables); return make(d, rng.int(3, 9), rest(d, 0.15)) }
    case 4: { const d = divisor(rng, 2, 6, tables); return make(d, rng.int(11, 19), rest(d, 0.15)) }
    case 5: { const d = divisor(rng, 3, 9, tables); return make(d, rng.int(21, 39), rest(d, 0.15)) }
    case 6: {
      // Delen met nullen: 720 : 9 = 80 or 490 : 70 = 7, from a table fact.
      const b = divisor(rng, 2, 9, tables)
      const a = rng.int(2, 9)
      return rng.next() < 0.5 ? make(b, 10 * a, 0) : make(10 * b, a, 0)
    }
    case 7: {
      // A three-digit number, a two-digit answer: 352 : 4 = 88.
      const d = divisor(rng, 3, 9, tables)
      return make(d, rng.int(Math.max(21, Math.ceil(100 / d)), Math.min(99, Math.floor(999 / d))), 0)
    }
    case 8: {
      // A three-digit answer, often with a zero in it: 848 : 8 = 106, 627 : 3 = 209.
      const d = divisor(rng, 2, 9, tables)
      const hi = Math.floor(999 / d)
      let q = rng.int(101, hi)
      if (rng.next() < 0.4) q = Math.floor(q / 100) * 100 + rng.int(1, 9)
      if (q % 10 === 0) q += 1
      return make(d, Math.min(q, hi), 0)
    }
  }
}

/** The chunks of a division, one per place: 88 → 80 and 8; 106 → 100 and 6. */
export function chunks({ q }: { q: number }): Array<{ place: number; k: number }> {
  const places = q >= 100 ? [100, 10, 1] : q >= 10 ? [10, 1] : [1]
  return places.map((place) => ({ place, k: (Math.floor(q / place) % 10) * place })).filter((c) => c.k > 0)
}

/** 106 or 209: a place without a chunk, the classic trap of cijferend delen. */
const zeroInQuotient = (p: { q: number }) => p.q >= 100 && chunks(p).length < 3
const placeName = (place: number) => (place === 100 ? 'honderdtallen' : 'tientallen')
const firstThree = (place: number, d: number) => `${place} × ${d} = ${place * d}, ${2 * place} × ${d} = ${2 * place * d}, ${3 * place} × ${d} = ${3 * place * d}`

/**
 * Estimates that count (the book: "Bij het schatten gebruik je passende
 * getallen"): the dividend made a multiple of d·10 or d·100 below or above
 * (352 : 4 ≈ 360 : 4 = 90), and any round number close to the answer, which
 * also lets both numbers change, as the book does (352 : 4 ≈ 400 : 5 = 80).
 */
export function divisionEstimate({ N, d, q }: DivisionProblem): { P: number; canonical: number; accepted: number[] } {
  const m = q >= 100 ? 100 : 10
  const unit = d * m
  const lo = Math.floor(N / unit) * unit
  const hi = lo + unit
  const P = lo > 0 && N - lo <= hi - N ? lo : hi
  const canonical = P / d
  const close = (v: number, within: number) => v > 0 && Math.abs(v - q) <= within * q
  const accepted = new Set([canonical, ...[lo / d, hi / d].filter((v) => close(v, 0.35))])
  for (let v = m; v <= 2 * q; v += m) if (close(v, 0.2)) accepted.add(v)
  // Big answers may be estimated finer too: 414 : 3 ≈ 420 : 3 = 140.
  if (m === 100) for (let v = 10; v <= 2 * q; v += 10) if (close(v, 0.1)) accepted.add(v)
  return { P, canonical, accepted: [...accepted].sort((a, b) => a - b) }
}

const MATERIALS = [
  { id: 'gras', nl: 'grasblokken' },
  { id: 'steen', nl: 'steenblokken' },
  { id: 'hout', nl: 'houtblokken' },
  { id: 'zand', nl: 'zandblokken' },
  { id: 'ijs', nl: 'ijsblokken' },
] as const
type Material = (typeof MATERIALS)[number]

// ---- Pictures that fade: blocks → table strip → nothing ----

/** How the block picture behaves: 'guided' builds with her, 'built' shows the result. */
export type TowerMode = 'guided' | 'built'
/** The table strip: 'open' to use, 'hidden' until a hint, 'solved' after the answer. */
export type StripMode = 'open' | 'hidden' | 'solved'

export function towerWidget(p: DivisionProblem, material: string, mode: TowerMode): WidgetSpec {
  return { type: 'block-towers', props: { total: p.N, size: p.d, material, mode } }
}

export function stripWidget(p: DivisionProblem, mode: StripMode): WidgetSpec {
  return { type: 'times-strip', props: { total: p.N, size: p.d, mode } }
}

/** The workbook's layout of cijferend delen: the chunks so far, and the answer when `done`. */
export function columnWidget(p: DivisionProblem, shown: number, done = false): WidgetSpec {
  return { type: 'column-division', props: { total: p.N, size: p.d, shown, done } }
}

function rungWidget(p: DivisionProblem, material: string, tier: GeneratorContext['tier'], rung: Rung): WidgetSpec | null {
  switch (tier) {
    // Hundreds of blocks help nobody: from delen met nullen on, the strip.
    case 'S0': return rung >= 6 ? stripWidget(p, 'open') : towerWidget(p, material, 'guided')
    case 'S1': return stripWidget(p, 'open')
    case 'S2': return stripWidget(p, 'hidden')
    case 'S3': return null
  }
}

/** "157 : 6: eerst 20 × 6 = 120, dan 6 × 6 = 36, en 1 over. Samen 26 rest 1." */
export function chunkExplanation(p: DivisionProblem): string {
  const { N, d, q, r } = p
  const cs = chunks(p)
  if (q < 10) return r ? `${N} : ${d} = ${q} rest ${r}, want ${q} × ${d} = ${q * d} en er blijven ${r} over.` : `${N} : ${d} = ${q}, want ${q} × ${d} = ${N}.`
  const answer = r ? `${q} rest ${r}` : `${q}`
  if (cs.length === 1) return `${N} : ${d} = ${answer}, want ${q} × ${d} = ${q * d}${r ? ` en er blijven ${r} over` : ''}.`
  const parts = cs.map((c) => `${c.k} × ${d} = ${c.k * d}`)
  return `${N} : ${d}: eerst ${parts[0]}, dan ${parts.slice(1).join(', dan ')}${r ? `, en ${r} over` : ''}. Samen ${cs.map((c) => c.k).join(' + ')} = ${answer}.`
}

/** Delen met nullen: the table fact without the zeros, then the zeros. */
function zeroHints({ N, d, q }: DivisionProblem): string[] {
  const n = N / 10
  if (d % 10 === 0) {
    return [
      `Kijk naar ${N} : ${d} zonder nullen: ${n} : ${d / 10} = ?`,
      `Haal bij allebei een nul weg: ${N} : ${d} is net zoveel als ${n} : ${d / 10}.`,
      `${q} × ${d} = ${N}.`,
    ]
  }
  return [
    `Kijk naar ${N} : ${d} zonder de nul: ${n} : ${d} = ?`,
    `${n} : ${d} = ${q / 10}. ${N} is 10 keer zoveel als ${n}, dus de uitkomst ook.`,
    `${q} × ${d} = ${N}.`,
  ]
}

/** Hints that walk through the multiplication of this one sum, shallow to deep. */
export function divisionHints(p: DivisionProblem): string[] {
  const { N, d, q, r } = p
  if (q >= 10) {
    const [first, ...rest] = chunks(p)
    const left = N - first!.k * d
    return [
      `Begin met ${placeName(first!.place)}: ${firstThree(first!.place, d)}. Welke past nog in ${N}?`,
      `${first!.k} × ${d} = ${first!.k * d}. Dan blijven er ${left} over.${left >= d ? ` Hoe vaak past ${d} in ${left}?` : ''}`,
      rest.length
        ? `${rest.map((c) => `${c.k} × ${d} = ${c.k * d}`).join(', ')}. Samen ${[first!, ...rest].map((c) => c.k).join(' + ')} = ${q} keer ${d}.${r ? ' Hoeveel blijft er dan nog over?' : ''}`
        : r ? `Er past geen ${d} meer in ${left}: dat is de rest.` : `Dus ${N} : ${d} = ?`,
    ]
  }
  const near = [q - 1, q, q + 1].filter((k) => k >= 1).map((k) => `${k} × ${d} = ${k * d}`).join(', ')
  return [
    r === 0
      ? `Je kent de tafel van ${d}. Welk getal keer ${d} is ${N}? □ × ${d} = ${N}`
      : `Hoe vaak past ${d} in ${N}? Zoek in de tafel van ${d} het grootste getal dat niet boven ${N} komt.`,
    r === 0 ? `De tafel van ${d}: ${near}. Welke is precies ${N}?` : `De tafel van ${d}: ${near}. Welke is het grootst zonder boven ${N} te komen?`,
    r === 0 ? `${q} × ${d} = ${N}. Dus ${N} : ${d} = ?` : `${q} × ${d} = ${q * d}. Hoeveel blijft er dan over van ${N}?`,
  ]
}

function rungStep({ id, p, material, skill, role, tier, rung }: {
  id: string; p: DivisionProblem; material: Material; skill: SkillId; role: 'primary' | 'supporting'; tier: GeneratorContext['tier']; rung: Rung
}): GeneratedStep {
  const { N, d, q, r } = p
  if (isExactRung(rung)) {
    // As in her workbook: one number, no rest.
    return {
      id,
      promptNl: tier === 'S0' || tier === 'S1'
        ? `${N} : ${d} = ? ${rung === 6 ? 'Kijk naar de nullen.' : `Begin met ${placeName(chunks(p)[0]!.place)}.`}`
        : `${N} : ${d} =`,
      answerType: { kind: 'integer' },
      solutionNl: chunkExplanation(p),
      skillTarget: { skillId: skill, role },
      revealsAnswer: true,
      expected: q,
      widget: rungWidget(p, material.id, tier, rung),
      hintsNl: rung === 6 ? zeroHints(p) : divisionHints(p),
      validate: divideValidator(N, d, q),
    }
  }
  const blocks = tier === 'S0'
  return {
    id,
    promptNl: blocks ? `${N} ${material.nl}, torens van ${d}. ${N} : ${d} =`
      : tier === 'S1' ? `${N} : ${d} = ? Zoek in de tafel van ${d}.` : `${N} : ${d} =`,
    answerType: blocks ? { kind: 'quotient-remainder', quotientUnit: 'torens' } : { kind: 'quotient-remainder' },
    solutionNl: `${N} : ${d} = ${q} rest ${r}, want ${q} × ${d} = ${q * d}`,
    skillTarget: { skillId: skill, role },
    revealsAnswer: true,
    expected: { quotient: String(q), remainder: String(r) },
    widget: rungWidget(p, material.id, tier, rung),
    hintsNl: divisionHints(p),
    validate(answer) {
      const a = (answer && typeof answer === 'object' ? answer : {}) as Record<string, string | number>
      const qa = parseIntAnswer(String(a.quotient ?? ''))
      const ra = parseIntAnswer(String(a.remainder ?? ''))
      if (qa === null || ra === null) {
        return { isCorrect: false, feedbackNl: 'Vul beide hokjes in: de uitkomst en de rest (0 als er niets over is).', misconceptionId: null, invalidFormat: true }
      }
      if (qa === q && ra === r) {
        return { isCorrect: true, feedbackNl: `Goed! ${q} × ${d}${r ? ` + ${r}` : ''} = ${N}.`, misconceptionId: null }
      }
      if (qa * d > N) {
        return { isCorrect: false, feedbackNl: `${qa} × ${d} = ${qa * d}. Dat is meer dan ${N}.`, misconceptionId: null }
      }
      if (ra >= d) {
        return { isCorrect: false, feedbackNl: `Rest ${ra} is te veel: daar past nog een keer ${d} in!`, misconceptionId: 'MC.DIV.RemainderTooLarge' }
      }
      if (qa === q) {
        return { isCorrect: false, feedbackNl: `De uitkomst klopt: ${q} × ${d} = ${q * d}. Hoeveel blijft er over van ${N}?`, misconceptionId: null }
      }
      return { isCorrect: false, feedbackNl: `${qa} × ${d} = ${qa * d}. Er blijft ${N - qa * d} over: past daar nog een keer ${d} in?`, misconceptionId: null }
    },
  }
}

/** Every rung has more blocks than the one before. Same-size rungs are drawn together and put in order. */
function climbingProblems(rng: SeededRng, rungs: readonly Rung[], tables: readonly number[]): DivisionProblem[] {
  const problems: DivisionProblem[] = []
  for (let k = 0; k < rungs.length;) {
    const rung = rungs[k]!
    const run = rungs.slice(k).findIndex((r) => r !== rung)
    const size = run === -1 ? rungs.length - k : run
    const below = problems[problems.length - 1]?.N ?? 0
    const drawn: DivisionProblem[] = []
    for (let i = 0; i < 200 && drawn.length < size; i++) {
      const p = rungProblem(rng, rung, tables)
      if (p.N > below && !drawn.some((o) => o.N === p.N)) drawn.push(p)
    }
    if (drawn.length < size) throw new Error('blokken: ladder does not climb')
    problems.push(...drawn.sort((a, b) => a.N - b.N))
    k += size
  }
  return problems
}

const sumKey = (p: { N: number; d: number }) => `${p.N}/${p.d}`

/** "Schat eerst het antwoord": a number, as in her workbook. */
function estimateDivision(id: string, p: DivisionProblem, role: 'primary' | 'supporting' = 'supporting', label = ''): GeneratedStep {
  const { N, d, q } = p
  const { P, canonical, accepted } = divisionEstimate(p)
  const m = q >= 100 ? 100 : 10
  return {
    ...estimateStep({
      id, prompt: `${label}Schat eerst het antwoord. ${N} : ${d} ≈`, skill: ESTIMATE_SKILL, role,
      solution: `${N} : ${d} ≈ ${P} : ${d} = ${canonical}`, accepted, canonical, exact: q,
      how: `${N} is ongeveer ${P}, en ${P} : ${d} = ${canonical}.`,
    }),
    hintsNl: [
      `Maak van ${N} een passend getal: een getal uit de tafel van ${d} met ${m === 100 ? 'twee nullen' : 'een nul'} erachter.`,
      `${N} is ongeveer ${P}. Zonder ${m === 100 ? 'nullen' : 'nul'}: ${P / m} : ${d} = ${canonical / m}.`,
      `${P} : ${d} = ${canonical}.`,
    ],
  }
}

/**
 * Cijferend delen step by step (S0), laid out as in her workbook: a chunk of
 * hundreds or tens first, then what is left, then add the chunks up.
 */
function columnSteps(idBase: string, p: DivisionProblem, skill: SkillId, role: 'primary' | 'supporting'): GeneratedStep[] {
  const { N, d, q } = p
  const cs = chunks(p)
  let left = N
  const steps: GeneratedStep[] = cs.map((c, i) => {
    const before = left
    left -= c.k * d
    const after = left
    const choose = c.place > 1 ? ` Kies ${c.place}, ${2 * c.place}, ${3 * c.place} …` : ''
    const digit = c.k / c.place
    const near = [digit - 1, digit, digit + 1].filter((j) => j >= 1 && j <= 9)
      .map((j) => `${j * c.place} × ${d} = ${j * c.place * d}`).join(', ')
    return {
      id: `${idBase}-${i + 1}`,
      promptNl: i === 0
        ? `${N} : ${d}. Begin met ${placeName(c.place)}: hoe vaak past ${d} in ${N}?${choose}`
        : `Er ${before === 1 ? 'blijft' : 'blijven'} ${before} over. Hoe vaak past ${d} in ${before}?${choose}`,
      answerType: { kind: 'integer' },
      solutionNl: `${c.k} × ${d} = ${c.k * d}`,
      skillTarget: { skillId: skill, role },
      revealsAnswer: true,
      expected: c.k,
      widget: columnWidget(p, i),
      hintsNl: c.place > 1
        ? [
            `Denk aan de tafel van ${d}, met ${c.place === 100 ? 'twee nullen' : 'een nul'} erachter: ${c.place} × ${d} = ${c.place * d}.`,
            `${near}. Welke past nog in ${before}?`,
            `${c.k} × ${d} = ${c.k * d} past nog in ${before}.`,
          ]
        : [`Zoek in de tafel van ${d}: welke past nog in ${before}?`, `${near}.`, `${c.k} × ${d} = ${c.k * d}.`],
      validate(answer) {
        const v = parseIntAnswer(answer as string | number)
        if (v === null) return { isCorrect: false, feedbackNl: 'Vul een heel getal in.', misconceptionId: null, invalidFormat: true }
        if (v === c.k) return { isCorrect: true, feedbackNl: `Ja: ${c.k} × ${d} = ${c.k * d}. Er ${after === 1 ? 'blijft' : 'blijven'} ${after} over.`, misconceptionId: null }
        if (v * d > before) return { isCorrect: false, feedbackNl: `${v} × ${d} = ${v * d}. Dat is meer dan ${before}.`, misconceptionId: null }
        if (c.place > 1 && v % c.place !== 0) return { isCorrect: false, feedbackNl: `Kies een rond getal: ${c.place}, ${2 * c.place}, ${3 * c.place} …`, misconceptionId: null }
        return { isCorrect: false, feedbackNl: `${v} × ${d} = ${v * d} past, maar er past nog meer. Probeer een groter getal.`, misconceptionId: null }
      },
    }
  })
  const ks = cs.map((c) => c.k)
  steps.push({
    id: `${idBase}-som`,
    promptNl: `Tel op wat rechts staat. ${N} : ${d} =`,
    answerType: { kind: 'integer' },
    solutionNl: chunkExplanation(p),
    skillTarget: { skillId: skill, role },
    revealsAnswer: true,
    expected: q,
    widget: columnWidget(p, cs.length),
    hintsNl: [`Rechts staat hoe vaak ${d} erin paste: ${ks.join(' en ')}.`, `Tel ze op: ${ks.join(' + ')} = ?`, `${ks.join(' + ')} = ${q}.`],
    validate: divideValidator(N, d, q),
  })
  return steps
}

function ladder(ctx: GeneratorContext, rng: SeededRng, top: Rung, tables: readonly number[]): GeneratedExercise {
  if (RUNG_SKILL[top] !== ctx.primarySkillId) throw new Error(`blokken: ladder ${top} is not ${ctx.primarySkillId}`)
  const rungs = LADDERS[top]
  const material = rng.pick(MATERIALS)
  const problems = climbingProblems(rng, rungs, tables)
  const steps = problems.flatMap((p, i) => {
    const rung = rungs[i]!
    const skill = RUNG_SKILL[rung]
    const role = skill === ctx.primarySkillId ? 'primary' : 'supporting'
    const id = `rung${i + 1}`
    // The big one at school level: estimate first (not on the test page),
    // and the first time the chunks one by one.
    if (rung >= 7 && i === problems.length - 1 && ctx.tier !== 'S3') {
      return [
        estimateDivision(`${id}-schat`, p),
        ...(ctx.tier === 'S0' ? columnSteps(id, p, skill, role) : [rungStep({ id, p, material, skill, role, tier: ctx.tier, rung })]),
      ]
    }
    return [rungStep({ id, p, material, skill, role, tier: ctx.tier, rung })]
  })
  const last = problems[problems.length - 1]!
  return makeExercise(ctx, rng, {
    archetypeId: 'blokken-ladder',
    instructionNl: ctx.tier === 'S3' ? BOOK.rekenUit
      : top >= 7 ? 'Van klein naar groot. Bij de grote som: schat eerst het antwoord.'
        : ctx.tier === 'S0' && top < 6 ? 'Bouw torens. Bij elke toren staat de keersom: 1 ×, 2 ×, 3 × … Van klein naar groot!'
          : 'Delen is terugrekenen met de tafel: hoe vaak past het erin? Van klein naar groot!',
    steps,
    widget: null,
    supportingSkillIds: [...new Set(steps.map((s) => s.skillTarget.skillId).filter((id) => id !== ctx.primarySkillId))],
    representation: ctx.tier === 'S0' && top < 6 ? 'manipulative' : ctx.tier === 'S1' ? 'pictorial' : 'symbolic',
    variationTags: [`ladder:${top}`, last.r === 0 ? 'exact' : 'non-exact', ...(zeroInQuotient(last) ? ['zero-in-quotient'] : [])],
    explanationNl: problems.map(chunkExplanation).concat(top >= 6
      ? 'Controleer met een keersom: uitkomst × deler = het getal waarmee je begon.'
      : 'De rest is altijd kleiner dan het getal waardoor je deelt.'),
    hintsNl: [],
    fingerprint: `blokken:ladder:${problems.map(sumKey).join(',')}`,
  })
}

// ---- Sommenfamilie: you know 4 × 5 = 20, so you know 20 : 5 ----

function familyFact(rng: SeededRng, tables: readonly number[]): { a: number; b: number; N: number } {
  const b = divisor(rng, 2, 10, tables)
  // a ≠ b keeps the family's two divisions different sums.
  const a = rng.pick([2, 3, 4, 5, 6, 7, 8, 9, 10].filter((n) => n !== b))
  return { a, b, N: a * b }
}

function divideValidator(N: number, d: number, q: number, missing = false): (answer: unknown) => StepValidation {
  return (answer) => {
    const v = parseIntAnswer(answer as string | number)
    if (v === null) return { isCorrect: false, feedbackNl: 'Vul een heel getal in.', misconceptionId: null, invalidFormat: true }
    if (v === q) return { isCorrect: true, feedbackNl: missing ? `Ja: ${q} × ${d} = ${N}.` : `Ja: ${N} : ${d} = ${q}, want ${q} × ${d} = ${N}.`, misconceptionId: null }
    if (v === d && !missing) return { isCorrect: false, feedbackNl: `${d} is het getal waardoor je deelt. Welk getal keer ${d} is ${N}?`, misconceptionId: null }
    if (v === N) return { isCorrect: false, feedbackNl: `Zoek het getal dat keer ${d} precies ${N} wordt.`, misconceptionId: null }
    return { isCorrect: false, feedbackNl: `${v} × ${d} = ${v * d}, niet ${N}. Welk getal keer ${d} is ${N}?`, misconceptionId: null }
  }
}

function familyStep(id: string, prompt: string, N: number, d: number, q: number, widget: WidgetSpec | null, missing = false): GeneratedStep {
  return {
    id,
    promptNl: prompt,
    answerType: { kind: 'integer' },
    solutionNl: missing ? `${q} × ${d} = ${N}` : `${N} : ${d} = ${q}, want ${q} × ${d} = ${N}`,
    skillTarget: { skillId: FAMILY_SKILL, role: 'primary' },
    revealsAnswer: true,
    expected: q,
    widget,
    hintsNl: [
      `Welk getal keer ${d} is ${N}? □ × ${d} = ${N}`,
      `De tafel van ${d}: ${[q - 1, q, q + 1].filter((k) => k >= 1).map((k) => `${k} × ${d} = ${k * d}`).join(', ')}.`,
      `${q} × ${d} = ${N}.`,
    ],
    validate: divideValidator(N, d, q, missing),
  }
}

/** Widget: the family's four sums; `show` lists which are written out. */
function familyWidget(a: number, b: number, N: number, show: string[], mode: 'open' | 'hidden'): WidgetSpec {
  return { type: 'fact-family', props: { a, b, product: N, show, mode } }
}

function family(ctx: GeneratorContext, rng: SeededRng, tables: readonly number[]): GeneratedExercise {
  if (ctx.primarySkillId !== FAMILY_SKILL) throw new Error(`blokken: familie is ${FAMILY_SKILL}, not ${ctx.primarySkillId}`)
  const facts = [familyFact(rng, tables)]
  let steps: GeneratedStep[]
  let instruction: string
  const { a, b, N } = facts[0]!
  switch (ctx.tier) {
    case 'S0':
      // The known fact is given; both divisions follow from it.
      instruction = `Je kent ${a} × ${b} = ${N}. Dan ken je ook de deelsommen!`
      steps = [
        familyStep('div1', `${a} × ${b} = ${N}, dus ${N} : ${b} =`, N, b, a, familyWidget(a, b, N, ['ab', 'ba'], 'open')),
        familyStep('div2', `${b} × ${a} = ${N}, dus ${N} : ${a} =`, N, a, b, familyWidget(a, b, N, ['ab', 'ba', 'Nb'], 'open')),
      ]
      break
    case 'S1':
      // She finds the multiplication herself first, then turns it around.
      instruction = 'Zoek eerst de keersom. Draai hem dan om.'
      steps = [
        familyStep('mul', `□ × ${b} = ${N}`, N, b, a, familyWidget(a, b, N, [], 'open'), true),
        familyStep('div1', `${N} : ${b} =`, N, b, a, familyWidget(a, b, N, ['ab'], 'open')),
        familyStep('div2', `${N} : ${a} =`, N, a, b, familyWidget(a, b, N, ['ab', 'ba', 'Nb'], 'open')),
      ]
      break
    default: {
      // Divisions only; the family shows after a hint (S2) or not at all (S3).
      while (facts.length < 3) {
        const f = familyFact(rng, tables)
        if (!facts.some((o) => o.N === f.N && (o.b === f.b || o.a === f.b))) facts.push(f)
      }
      instruction = ctx.tier === 'S3' ? BOOK.rekenUit : 'Reken uit. Denk aan de keersom die erbij hoort.'
      steps = facts.map((f, i) => familyStep(`div${i + 1}`, `${f.N} : ${f.b} =`, f.N, f.b, f.a,
        ctx.tier === 'S2' ? familyWidget(f.a, f.b, f.N, [], 'hidden') : null))
    }
  }
  const sums = ctx.tier === 'S0' || ctx.tier === 'S1' ? [`${N}/${b}`, `${N}/${a}`] : facts.map((f) => `${f.N}/${f.b}`)
  return makeExercise(ctx, rng, {
    archetypeId: 'blokken-familie',
    instructionNl: instruction,
    steps,
    widget: null,
    supportingSkillIds: [],
    representation: ctx.tier === 'S3' ? 'symbolic' : 'pictorial',
    variationTags: ['inverse-verification'],
    explanationNl: [
      ...facts.map((f) => `${f.a} × ${f.b} = ${f.N}, dus ${f.N} : ${f.b} = ${f.a} en ${f.N} : ${f.a} = ${f.b}.`),
      'Bij delen zoek je de keersom die erbij hoort.',
    ],
    hintsNl: [],
    fingerprint: `blokken:familie:${sums.join(',')}`,
  })
}

// ---- Leg het uit aan Blokkie ----

interface ExplainOption { text: string; reply?: string }
interface ExplainQuestion {
  say: string
  answer: string
  ok: string
  wrong: ExplainOption[]
  picture?: DivisionProblem
}
type Template = (rng: SeededRng, tables: readonly number[]) => ExplainQuestion

const blokkie = (text: string) => `Blokkie: "${text}"`

function explainStep(rng: SeededRng, id: string, q: ExplainQuestion, material: string, tier: GeneratorContext['tier'], prompt = 'Tik op wat je tegen Blokkie zegt.'): GeneratedStep {
  const options = rng.shuffle([q.answer, ...q.wrong.map((w) => w.text)])
  return choiceStep({
    id,
    prompt,
    skill: EXPLAIN_SKILL,
    options,
    answer: q.answer,
    solution: q.answer,
    ok: blokkie(q.ok),
    wrong: (picked) => {
      const reply = q.wrong.find((w) => w.text === picked)?.reply
      return blokkie(reply ?? 'Hmm, dat snap ik niet. Kun je het anders uitleggen?')
    },
    widget: { type: 'blokkie', props: { say: q.say, thanks: q.ok, material, tier, ...(q.picture ? { picture: { total: q.picture.N, size: q.picture.d } } : {}) } },
  })
}

/** S0: two choices, one clearly right. */
const EASY: Template[] = [
  (rng, t) => {
    const d = divisor(rng, 2, 5, t); const q = rng.int(2, 5); const N = q * d
    return {
      say: `Ik weet dat ${q} × ${d} = ${N}. Helpt dat bij ${N} : ${d}?`,
      answer: `Ja! ${N} : ${d} = ${q}, want ${q} × ${d} = ${N}.`,
      ok: `Wauw, dus als ik de keersom ken, ken ik de deelsom ook!`,
      wrong: [{ text: `Nee, delen is iets heel anders dan keersommen.`, reply: `Maar ${q} groepjes van ${d} zijn toch ${N}? Dan passen er ${q} keer ${d} in ${N}.` }],
    }
  },
  (rng, t) => {
    const d = divisor(rng, 2, 5, t); const q = rng.int(2, 5); const N = q * d
    return {
      say: `Wat betekent ${N} : ${d}?`,
      answer: `Hoe vaak ${d} in ${N} past.`,
      ok: `O ja! ${q} keer, want ${q} × ${d} = ${N}.`,
      wrong: [{ text: `${N} en ${d} bij elkaar optellen.`, reply: `Maar optellen is plussen, geen delen!` }],
    }
  },
  (rng, t) => {
    const d = divisor(rng, 2, 5, t); const q = rng.int(2, 4); const r = rng.int(1, d - 1); const N = q * d + r
    return {
      say: `Ik heb torens van ${d} gebouwd. Er liggen nog ${r} ${r === 1 ? 'blok' : 'blokken'}. Wat ${r === 1 ? 'is dat' : 'zijn dat'}?`,
      answer: `De rest: te weinig voor nog een toren.`,
      ok: `Dus ${N} : ${d} = ${q} rest ${r}. Wat leuk!`,
      wrong: [{ text: `Nog een hele toren van ${d}.`, reply: `Maar een toren heeft ${d} blokken, en ik heb er maar ${r}.` }],
      picture: { N, d, q, r },
    }
  },
  (rng, t) => {
    const d = divisor(rng, 2, 5, t); const q = rng.int(2, 5); const N = q * d
    return {
      say: `Moet ik alle ${N} blokken tellen om ${N} : ${d} te weten?`,
      answer: `Nee, denk aan de tafel van ${d}: ${q} × ${d} = ${N}.`,
      ok: `Dat is veel sneller dan tellen!`,
      wrong: [{ text: `Ja, je moet ze één voor één tellen.`, reply: `Dat duurt zo lang… Kan het niet sneller met de tafel?` }],
    }
  },
  (rng, t) => {
    const d = divisor(rng, 2, 5, t); const q = rng.int(1, 3); const r = rng.int(1, d - 1)
    return {
      say: `Ik heb nog ${r} ${r === 1 ? 'blok' : 'blokken'} over. Kan ik nog een toren van ${d} bouwen?`,
      answer: `Nee, daarvoor heb je ${d} blokken nodig.`,
      ok: `Dan ${r === 1 ? 'is dat blok' : 'zijn die blokken'} de rest. Snap ik!`,
      wrong: [{ text: `Ja, dat lukt wel.`, reply: `Ik probeer het… maar mijn toren is maar ${r} hoog, geen ${d}!` }],
      picture: { N: q * d + r, d, q, r },
    }
  },
]

/** S1: three choices: the multiplication behind it, when to stop, what is left, how to check. */
const MEDIUM: Template[] = [
  (rng, t) => {
    const d = divisor(rng, 3, 9, t); const q = rng.pick([3, 4, 5, 6, 7, 8, 9].filter((n) => n !== d)); const N = q * d
    return {
      say: `Hoe weet ik ${N} : ${d} zonder te tellen?`,
      answer: `Kijk in de tafel van ${d}: ${q} × ${d} = ${N}.`,
      ok: `${q}! De tafel van ${d} helpt me bij delen door ${d}.`,
      wrong: [
        { text: `Steeds 1 eraf halen en tellen: ${N}, ${N - 1}, ${N - 2} …`, reply: `Dat duurt heel lang, en dan weet ik nog niet hoe vaak ${d} erin past.` },
        { text: `Doe ${N} × ${d} = ${N * d}.`, reply: `Keer maakt het groter. Ik wil weten hoe vaak ${d} in ${N} past.` },
      ],
    }
  },
  (rng, t) => {
    const d = divisor(rng, 3, 6, t); const q = rng.int(3, 6); const r = rng.int(1, d - 1)
    return {
      say: `Ik bouw torens van ${d}. Wanneer moet ik stoppen?`,
      answer: `Als er minder dan ${d} blokken over zijn.`,
      ok: `Want dan past er geen hele toren meer. Wat over is, is de rest!`,
      wrong: [
        { text: `Als er nog precies ${d} blokken over zijn.`, reply: `Maar met ${d} blokken kan ik nog een toren bouwen!` },
        { text: `Altijd na 2 torens.`, reply: `Waarom na 2? Ik heb nog blokken genoeg voor meer torens.` },
      ],
      picture: { N: q * d + r, d, q, r },
    }
  },
  (rng, t) => {
    const d = divisor(rng, 3, 6, t)
    // q ≠ d keeps "N − d" and "N − q" two different choices.
    const q = rng.pick([3, 4, 5, 6].filter((n) => n !== d)); const r = rng.int(1, d - 1); const N = q * d + r
    return {
      say: `Ik weet ${q} × ${d} = ${q * d}. Hoeveel blijft er over bij ${N} : ${d}?`,
      answer: `${N} − ${q * d} = ${r}.`,
      ok: `${r} over! Dus ${N} : ${d} = ${q} rest ${r}.`,
      wrong: [
        { text: `${N} − ${d} = ${N - d}.`, reply: `Dan haal ik maar één keer ${d} weg. Er passen er ${q} in!` },
        { text: `${N} − ${q} = ${N - q}.`, reply: `Maar ${q} is hoe vaak ${d} erin past, niet hoeveel blokken.` },
      ],
    }
  },
  (rng, t) => {
    const d = divisor(rng, 3, 6, t); const q = rng.int(3, 6); const r = rng.int(1, d - 1); const N = q * d + r
    return {
      say: `${N} : ${d} = ${q} rest ${r}. Hoe controleer ik dat?`,
      answer: `${q} × ${d} + ${r} = ${N}`,
      ok: `${q} keer ${d} en ${r} los: samen weer ${N}. Klopt!`,
      wrong: [
        { text: `${q} + ${d} + ${r} = ${q + d + r}`, reply: `Maar ${q + d + r} is niet ${N}. Groepjes tel je met keer!` },
        { text: `${q} × ${d} − ${r} = ${q * d - r}`, reply: `Maar de ${r} blokken die over zijn, horen er toch bij? Dan moet het plus.` },
      ],
    }
  },
  (rng, t) => {
    const d = divisor(rng, 3, 6, t)
    return {
      say: `Mag de rest ${d} of meer zijn als ik deel door ${d}?`,
      answer: `Nee, dan past er nog een keer ${d} in.`,
      ok: `De rest is dus altijd kleiner dan ${d}. Handig!`,
      wrong: [
        { text: `Ja, de rest mag zo groot zijn als je wilt.`, reply: `Maar van ${d} blokken kan ik toch nog een toren maken?` },
        { text: `Alleen bij grote getallen mag dat wel.`, reply: `Ook bij grote getallen past er dan nog een keer ${d} bij.` },
      ],
    }
  },
]

/** S2: four choices; mostly: Blokkie made a mistake, what do you say? */
const HARD: Template[] = [
  (rng, t) => {
    const d = divisor(rng, 3, 9, t); const q = rng.int(3, 9); const r = rng.int(1, d - 1); const N = q * d + r
    return {
      say: `Ik heb het uitgerekend: ${N} : ${d} = ${q - 1} rest ${r + d}. Klopt dat?`,
      answer: `Nee: rest ${r + d} is te veel, daar past nog een ${d} in. Het is ${q} rest ${r}.`,
      ok: `Oeps! Van ${r + d} kan nog een keer ${d} af, dan blijven er ${r} over.`,
      wrong: [
        { text: `Ja: ${q - 1} × ${d} + ${r + d} = ${N}, dus het klopt.`, reply: `Maar ik heb nog ${r + d} over. Daar past toch nog een keer ${d} in?` },
        { text: `Nee: de rest moet kleiner. Het is ${q - 1} rest ${r}.`, reply: `${q - 1} × ${d} + ${r} = ${(q - 1) * d + r}, en ik had er ${N}.` },
        { text: `Nee: er past nog een ${d} bij. Het is ${q + 1} rest ${r}.`, reply: `${q + 1} × ${d} = ${(q + 1) * d}. Zoveel heb ik niet!` },
      ],
    }
  },
  (rng, t) => {
    const d = divisor(rng, 3, 9, t); const q = rng.int(3, 9); const r = rng.int(1, d - 1); const N = q * d + r
    const wrongRest = r + 1 < d ? r + 1 : r - 1
    return {
      say: `${N} : ${d} = ${q} rest ${wrongRest}. Klopt dat?`,
      answer: `Nee: ${q} × ${d} = ${q * d}, dus er blijven ${r} over.`,
      ok: `Ik had verkeerd afgetrokken. ${N} − ${q * d} = ${r}. Dankjewel!`,
      wrong: [
        { text: `Ja: ${q} × ${d} = ${q * d}, dus er blijven ${wrongRest} over.`, reply: `Even controleren: ${q} × ${d} + ${wrongRest} = ${q * d + wrongRest}. Dat is niet ${N}!` },
        { text: `Nee: bij delen blijft er nooit iets over, dus rest 0.`, reply: `Maar soms blijven er toch blokken over?` },
        { text: `Nee: ${q + 1} × ${d} = ${(q + 1) * d}, dus ${q + 1} rest ${wrongRest}.`, reply: `${(q + 1) * d} is meer dan ${N}. Zoveel heb ik niet!` },
      ],
    }
  },
  (rng, t) => {
    const d = divisor(rng, 3, 9, t); const q = rng.int(3, 9); const r = rng.int(1, d - 1); const N = q * d + r
    return {
      say: `Welke keersom helpt mij bij ${N} : ${d}?`,
      answer: `${q} × ${d} = ${q * d}`,
      ok: `De grootste die niet boven ${N} komt! ${q} keer, en ${N} − ${q * d} = ${r} over.`,
      wrong: [
        { text: `${q + 1} × ${d} = ${(q + 1) * d}`, reply: `Dat is meer dan ${N}. Zoveel heb ik niet!` },
        { text: `${q - 1} × ${d} = ${(q - 1) * d}`, reply: `Dan blijven er ${r + d} over. Daar past nog een ${d} in!` },
        { text: `${N} × ${d} = ${N * d}`, reply: `Bij delen zoek ik hoe vaak ${d} in ${N} past, niet ${N} keer ${d}.` },
      ],
    }
  },
  (rng, t) => {
    const d = divisor(rng, 3, 9, t); const q = rng.pick([3, 4, 5, 6, 7, 8, 9].filter((n) => n !== d)); const N = q * d
    return {
      say: `Ik weet ${N} : ${d} = ${q}. Welke keersom hoort daarbij?`,
      answer: `${q} × ${d} = ${N}`,
      ok: `Ze horen bij elkaar: een sommenfamilie!`,
      wrong: [
        { text: `${N} × ${d} = ${N * d}`, reply: `${N * d}? Dat is veel meer dan ${N}.` },
        { text: `${q} + ${d} = ${q + d}`, reply: `Plussen hoort niet bij deze familie.` },
        { text: `${q} × ${N} = ${q * N}`, reply: `${q * N}? Dat is veel meer dan ${N}.` },
      ],
    }
  },
  (rng, t) => {
    const big = rungProblem(rng, 4, t)
    return {
      say: `Ik moet ${big.N} : ${big.d} doen. Dat zijn veel blokken! Waar begin ik?`,
      answer: `Eerst 10 keer: 10 × ${big.d} = ${10 * big.d}.`,
      ok: `Slim! Dan houd ik ${big.N - 10 * big.d} over. Daarvoor gebruik ik de tafel van ${big.d}.`,
      wrong: [
        { text: `Eerst 1 keer: ${big.N} − ${big.d} = ${big.N - big.d}.`, reply: `Steeds maar één ${big.d} eraf? Dat duurt zo lang!` },
        { text: `Eerst 100 keer: 100 × ${big.d} = ${100 * big.d}.`, reply: `${100 * big.d}? Zoveel heb ik niet!` },
        { text: `Eerst ${big.N} × ${big.d} = ${big.N * big.d}.`, reply: `Keer maakt het alleen maar meer. Ik wil weten hoe vaak ${big.d} erin past.` },
      ],
    }
  },
]

/** S3: Blokkie wants the whole explanation, step by step. */
function explainWhole(rng: SeededRng, material: string, ctx: GeneratorContext, tables: readonly number[]): GeneratedStep[] {
  const chunk = rng.next() < 0.5
  // Always a rest: the explanation is about what is left over.
  let p = rungProblem(rng, chunk ? 4 : 3, tables)
  while (p.r === 0) p = rungProblem(rng, chunk ? 4 : 3, tables)
  const { N, d, q, r } = p
  const k = q - 10
  const left = N - 10 * d
  const first: ExplainQuestion = chunk ? {
    say: `Leg me helemaal uit hoe ${N} : ${d} gaat. Wat doe ik eerst?`,
    answer: `Eerst 10 keer: 10 × ${d} = ${10 * d}.`,
    ok: `10 keer ${d} is ${10 * d}. Dan heb ik er nog ${left}.`,
    wrong: [
      { text: `Eerst 100 keer: 100 × ${d} = ${100 * d}.`, reply: `${100 * d}? Zoveel heb ik niet!` },
      { text: `Eerst 1 keer: ${N} − ${d} = ${N - d}.`, reply: `Steeds maar één ${d} eraf? Dat duurt zo lang!` },
      { text: `Eerst ${N} × ${d} = ${N * d}.`, reply: `Keer maakt het meer. Ik wil weten hoe vaak ${d} erin past.` },
    ],
  } : {
    say: `Leg me helemaal uit hoe ${N} : ${d} gaat. Wat doe ik eerst?`,
    answer: `De tafel van ${d}: ${q} × ${d} = ${q * d} past nog.`,
    ok: `${q} keer ${d} is ${q * d}. En ${q + 1} keer past niet meer.`,
    wrong: [
      { text: `De tafel van ${d}: ${q + 1} × ${d} = ${(q + 1) * d} past nog.`, reply: `${(q + 1) * d}? Zoveel heb ik niet!` },
      { text: `Eén keer ${d} eraf: ${N} − ${d} = ${N - d}.`, reply: `Dan heb ik maar één keer ${d} weggehaald.` },
      { text: `De ${d} erbij doen: ${N} + ${d} = ${N + d}.`, reply: `Plussen? Ik wil toch delen?` },
    ],
  }
  const second: ExplainQuestion = chunk ? {
    say: `En met de ${left} die nog over zijn?`,
    answer: `Nog ${k} × ${d} = ${k * d}, en ${r} over.`,
    ok: `Dus 10 + ${k} = ${q} keer ${d}, en ${r} over!`,
    wrong: [
      { text: `Nog 10 × ${d} = ${10 * d}, en niets over.`, reply: `${10 * d} is meer dan ${left}.` },
      { text: `Niets meer: de ${left} zijn de rest.`, reply: `Maar in ${left} past nog een paar keer ${d}!` },
      { text: `Nog ${k + 1} × ${d} = ${(k + 1) * d}, en 0 over.`, reply: `${(k + 1) * d} is meer dan ${left}.` },
    ],
  } : {
    say: `En wat doe ik dan?`,
    answer: `Kijken wat overblijft: ${N} − ${q * d} = ${r}.`,
    ok: `${r} over. Daar past geen ${d} meer in!`,
    wrong: [
      { text: `Nog een keer ${d} halen uit de ${r} die over ${r === 1 ? 'is' : 'zijn'}.`, reply: `Maar ik heb maar ${r} over, en dat is minder dan ${d}.` },
      { text: `Kijken wat overblijft: ${N} − ${q} = ${N - q}.`, reply: `${q} is hoe vaak ${d} erin past, niet hoeveel blokken.` },
      { text: `Kijken wat overblijft: ${q * d} + ${d} = ${q * d + d}.`, reply: `Waarom plussen? Ik wil weten wat er overblijft.` },
    ],
  }
  const third: ExplainQuestion = {
    say: `Wat is het antwoord, en hoe weet ik dat het klopt?`,
    answer: `${q} rest ${r}, want ${q} × ${d} + ${r} = ${N}.`,
    ok: `Ik snap het helemaal! Jij bent een goede juf.`,
    wrong: [
      { text: `${q} rest ${r}, want ${q} + ${d} + ${r} = ${q + d + r}.`, reply: `Maar ${q + d + r} is niet ${N}. Keer, niet plus!` },
      { text: `${q - 1} rest ${r + d}, want ${q - 1} × ${d} + ${r + d} = ${N}.`, reply: `Rest ${r + d}? Daar past nog een ${d} in!` },
      { text: `${q + 1} rest 0, want ${q + 1} × ${d} = ${(q + 1) * d}.`, reply: `${(q + 1) * d} is niet ${N}!` },
    ],
  }
  return [first, second, third].map((question, i) =>
    explainStep(rng, `explain${i + 1}`, question, material, ctx.tier, ['Tik: wat doet Blokkie eerst?', 'Tik: en dan?', 'Tik: wat is het antwoord?'][i]))
}

const EXPLAIN_HINTS = [
  'Denk aan de keersom: hoe vaak past de deler erin?',
  'De rest is altijd kleiner dan het getal waardoor je deelt. Anders past er nog een keer in.',
  'Controleer met een keersom: uitkomst × deler + rest = het getal waarmee je begon.',
]

function explain(ctx: GeneratorContext, rng: SeededRng, tables: readonly number[]): GeneratedExercise {
  if (ctx.primarySkillId !== EXPLAIN_SKILL) throw new Error(`blokken: explain is ${EXPLAIN_SKILL}, not ${ctx.primarySkillId}`)
  const material = rng.pick(MATERIALS).id
  let steps: GeneratedStep[]
  let question: string
  if (ctx.tier === 'S3') {
    steps = explainWhole(rng, material, ctx, tables)
    question = 'S3'
  } else {
    const bank = ctx.tier === 'S0' ? EASY : ctx.tier === 'S1' ? MEDIUM : HARD
    const t = rng.int(0, bank.length - 1)
    steps = [explainStep(rng, 'explain', bank[t]!(rng, tables), material, ctx.tier)]
    question = `${ctx.tier}-${t}`
  }
  return makeExercise(ctx, rng, {
    archetypeId: 'blokken-explain',
    instructionNl: ctx.tier === 'S3' ? 'Leg het uit aan Blokkie. Stap voor stap.' : 'Leg het uit aan Blokkie.',
    steps,
    widget: null,
    supportingSkillIds: [],
    representation: 'story',
    variationTags: [`explain:${ctx.tier}`],
    explanationNl: steps.map((s) => `Jij legde uit: ${s.solutionNl}`),
    hintsNl: EXPLAIN_HINTS,
    // The question asked is the unit not to repeat; its numbers vary anyway.
    fingerprint: `blokken:explain:q${question},${steps.map((s) => String(s.widget?.props.say ?? '')).join(' | ').replace(/,/g, ';')}`,
  })
}

// ---- Verhaaltjes: the book's 4-step plan ----

interface Story { kind: 'groups' | 'share'; unit: string; text: (N: number, d: number) => string }

const STORIES: Story[] = [
  { kind: 'groups', unit: 'torens', text: (N, d) => `Je hebt ${N} blokken. Elke toren is ${d} blokken hoog. Hoeveel torens kun je bouwen?` },
  { kind: 'groups', unit: 'lantaarns', text: (N, d) => `Een lantaarn kost ${d} munten. Blokkie heeft ${N} munten uitgegeven aan lantaarns. Hoeveel lantaarns heeft Blokkie gekocht?` },
  { kind: 'groups', unit: 'kisten', text: (N, d) => `In een kist passen ${d} ijsblokken. Je hebt ${N} ijsblokken. Hoeveel kisten maak je vol?` },
  { kind: 'share', unit: 'appels', text: (N, d) => `${d} vrienden verdelen ${N} appels eerlijk. Hoeveel appels krijgt elke vriend?` },
  { kind: 'share', unit: 'munten', text: (N, d) => `Blokkie koopt ${d} kisten en betaalt in totaal ${N} munten. Hoeveel munten kost één kist?` },
  { kind: 'share', unit: 'stenen', text: (N, d) => `Een mijnkarretje rijdt ${d} keer. In totaal vervoert het ${N} stenen. Hoeveel stenen waren dat per keer?` },
]

/** A division without rest at the rung's size, for a story. */
function exactProblem(rng: SeededRng, rung: Rung, tables: readonly number[]): DivisionProblem {
  const p = rungProblem(rng, rung, tables)
  return { N: p.q * p.d, d: p.d, q: p.q, r: 0 }
}

function story(ctx: GeneratorContext, rng: SeededRng, rung: Rung, tables: readonly number[]): GeneratedExercise {
  if (ctx.primarySkillId !== STORY_SKILL) throw new Error(`blokken: verhaal is ${STORY_SKILL}, not ${ctx.primarySkillId}`)
  const p = exactProblem(rng, rung, tables)
  const { N, d, q } = p
  const s = rng.pick(STORIES)
  const sum = `${N} : ${d}`
  const wrongSums: Record<string, string> = {
    [`${N} × ${d}`]: `Dan krijg je ${N * d}: veel meer dan ${N}. Je verdeelt ${N}, dus het is een deelsom.`,
    [`${N} − ${d}`]: s.kind === 'groups'
      ? `Dan haal je er maar één keer ${d} af. Je wilt weten hoe vaak ${d} in ${N} past.`
      : `Dan haal je er maar ${d} af. Je verdeelt ${N} over ${d}: dat is delen.`,
    [`${N} + ${d}`]: `Plussen maakt het meer. Je verdeelt ${N}: dat is delen.`,
  }
  const wrong = Object.keys(wrongSums).slice(0, ctx.tier === 'S0' ? 2 : 3)
  const supported = ctx.tier !== 'S3'
  const check = `${q} × ${d} = ${N}`
  const steps: GeneratedStep[] = [
    ...(supported ? [choiceStep({
      id: 'som', prompt: 'Stap 2: Wat moet je uitrekenen?', skill: 'META.EQUATION.Select', role: 'supporting',
      options: rng.shuffle([sum, ...wrong]), answer: sum, solution: sum, reveals: false,
      ok: `Ja: ${N} verdelen${s.kind === 'groups' ? ` in groepjes van ${d}` : ` over ${d}`} is ${sum}.`,
      wrong: (picked) => wrongSums[picked] ?? null,
    })] : []),
    ...(supported && q >= 10 ? [estimateDivision('schat', p, 'supporting', 'Stap 3: ')] : []),
    {
      id: 'antwoord',
      promptNl: supported ? `Stap 3: Wat is je antwoord? ${sum} = (in ${s.unit})` : `Wat is je antwoord? (in ${s.unit})`,
      answerType: { kind: 'integer', unit: s.unit },
      solutionNl: `${sum} = ${q} ${s.unit}`,
      skillTarget: { skillId: STORY_SKILL, role: 'primary' },
      revealsAnswer: true,
      expected: q,
      widget: ctx.tier === 'S3' ? null : stripWidget(p, ctx.tier === 'S2' ? 'hidden' : 'open'),
      hintsNl: supported ? (q >= 10 ? divisionHints(p) : [`Welk getal keer ${d} is ${N}? □ × ${d} = ${N}`, `Zoek in de tafel van ${d}.`, `${q} × ${d} = ${N}.`])
        : ['Stap 1: maak een tekening. Wat weet je, wat zoek je?', 'Stap 2: wat moet je uitrekenen? Je verdeelt: dat is een deelsom.', `${sum} = ?`],
      validate: divideValidator(N, d, q),
    },
    ...(supported ? [choiceStep({
      id: 'klopt', prompt: 'Stap 4: Klopt je antwoord? Welke som laat het zien?', skill: 'META.CHECK.EstimateInverse', role: 'supporting',
      options: rng.shuffle([check, `${q} + ${d} = ${q + d}`, `${N} − ${q} = ${N - q}`]), answer: check, solution: `${check}. Het klopt.`, reveals: false,
      ok: `Ja: ${q} keer ${d} is weer ${N}. Het klopt!`,
      wrong: () => `Bij delen controleer je met een keersom: ${q} × ${d} = ?`,
    })] : []),
  ]
  return makeExercise(ctx, rng, {
    archetypeId: 'blokken-verhaal',
    instructionNl: `${supported ? BOOK.stappenplan : BOOK.schrijfBerekening} ${s.text(N, d)}`,
    steps,
    widget: null,
    supportingSkillIds: [...new Set(steps.map((x) => x.skillTarget.skillId).filter((id) => id !== STORY_SKILL))],
    representation: 'story',
    variationTags: [s.kind],
    explanationNl: [
      `${sum} = ${q} ${s.unit}.`,
      ...(q >= 10 ? [`Schatting: ${divisionEstimate(p).P} : ${d} = ${divisionEstimate(p).canonical}. Het antwoord ligt in de buurt.`] : []),
      `Controle: ${check}.`,
    ],
    hintsNl: [
      'Stap 1: maak een tekening. Wat weet je, wat zoek je?',
      'Stap 2: verdeel je eerlijk, of maak je groepjes? Dan is het een deelsom.',
      'Stap 4: controleer met een keersom: antwoord × deler = het getal uit het verhaal.',
    ],
    fingerprint: `blokken:verhaal:${sumKey(p)}`,
  })
}

/**
 * Entry point for the route's variants, and the registered generator of its
 * own skills. Without a variant (a test page, the all-skills checks), the
 * chunk skill gets one large division and the explain skill an explanation.
 */
export function generateBlokken(ctx: GeneratorContext): GeneratedExercise {
  const rng = new SeededRng(ctx.seed)
  const v = parseBlokkenVariant(ctx.variant)
  const tables = v?.tables ?? []
  if (v?.kind === 'ladder') return ladder(ctx, rng, v.top!, tables)
  if (v?.kind === 'familie') return family(ctx, rng, tables)
  if (v?.kind === 'verhaal') return story(ctx, rng, v.top!, tables)
  if (ctx.primarySkillId === EXPLAIN_SKILL) return explain(ctx, rng, tables)
  if (ctx.primarySkillId === STORY_SKILL) return story(ctx, rng, ctx.band === 'easier' ? 4 : 7, tables)
  if (ctx.primarySkillId === CHUNK_SKILL || ctx.primarySkillId === COLUMN_SKILL || ctx.primarySkillId === ESTIMATE_SKILL) return single(ctx, rng)
  throw new Error(`blokken: unsupported ${ctx.primarySkillId} ${ctx.variant ?? ''}`)
}

/** One large division (a test-page line, or one of these skills outside a ladder). */
function single(ctx: GeneratorContext, rng: SeededRng): GeneratedExercise {
  const column = ctx.primarySkillId !== CHUNK_SKILL
  const rung: Rung = column ? (ctx.band === 'harder' ? 8 : 7) : ctx.band === 'harder' ? 5 : 4
  const p = rungProblem(rng, rung)
  const material = rng.pick(MATERIALS)
  const role = (skill: SkillId) => (skill === ctx.primarySkillId ? 'primary' : 'supporting')
  const steps = ctx.primarySkillId === ESTIMATE_SKILL
    ? [estimateDivision('schat', p, 'primary')]
    : [
        ...(column && ctx.tier !== 'S3' ? [estimateDivision('schat', p)] : []),
        rungStep({ id: 'answer', p, material, skill: ctx.primarySkillId, role: role(ctx.primarySkillId), tier: ctx.tier, rung }),
      ]
  return makeExercise(ctx, rng, {
    archetypeId: 'blokken-ladder',
    instructionNl: ctx.tier === 'S3' ? BOOK.rekenUit
      : column ? BOOK.rekenUitSchatEerst
        : 'Begin met 10 × de deler, dat gaat snel. Hoe vaak past hij erin, en wat blijft er over?',
    steps,
    widget: null,
    supportingSkillIds: [...new Set(steps.map((x) => x.skillTarget.skillId).filter((id) => id !== ctx.primarySkillId))],
    representation: ctx.tier === 'S3' ? 'symbolic' : ctx.tier === 'S0' && !column ? 'manipulative' : 'pictorial',
    variationTags: [p.r === 0 ? 'exact' : 'non-exact', ...(zeroInQuotient(p) ? ['zero-in-quotient'] : [])],
    explanationNl: [chunkExplanation(p)],
    hintsNl: [],
    fingerprint: `blokken:ladder:${sumKey(p)}`,
  })
}
