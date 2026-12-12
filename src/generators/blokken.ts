/**
 * Delen met blokken: a focused division route themed on building with
 * blocks (docs/division-blocks-practice.md).
 *
 * Two item kinds, both regenerable from their recipe:
 *  - a ladder ('ladder:<top>'): three or four divisions from small to large
 *    in one item. Each rung is "N blocks, towers of d: how many towers, how
 *    many left over?". The first rung is always small, so every ladder goes
 *    back down before it climbs.
 *  - an explanation ('explain'): Blokkie, a block character who is learning
 *    the same thing, asks a question and she picks the explanation. The
 *    number of choices and the depth grow with the tier: S0 two choices,
 *    S1 three, S2 four (spot Blokkie's mistake), S3 a whole explanation in
 *    three steps.
 */
import type { GeneratedExercise, GeneratedStep, SkillId, WidgetSpec } from '../domain/types'
import { BOOK } from '../domain/book-wording'
import { SeededRng } from '../engine/rng'
import type { GeneratorContext } from './types'
import { parseIntAnswer } from './types'
import { choiceStep, makeExercise } from './kit'

export const CHUNK_SKILL = 'DIV.REMAINDER.Chunk'
export const EXPLAIN_SKILL = 'DIV.REMAINDER.Explain'
/** Skills only this route serves: never part of Rekenen or a lesson. */
export const BLOKKEN_ONLY_SKILLS: SkillId[] = [CHUNK_SKILL, EXPLAIN_SKILL]
export const isBlokkenOnlySkill = (id: string) => BLOKKEN_ONLY_SKILLS.includes(id)

export type Rung = 1 | 2 | 3 | 4 | 5
export const MAX_RUNG: Rung = 5

/** The skill each rung gives evidence on. */
export const RUNG_SKILL: Record<Rung, SkillId> = {
  1: 'DIV.FACT.Inverse',
  2: 'DIV.REMAINDER.Compute',
  3: 'DIV.REMAINDER.Compute',
  4: CHUNK_SKILL,
  5: CHUNK_SKILL,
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
}

export const ladderVariant = (top: Rung) => `ladder:${top}`
export const EXPLAIN_VARIANT = 'explain'

export function parseLadderTop(variant: string | undefined): Rung | null {
  const m = variant?.match(/^ladder:([1-5])$/)
  return m ? (Number(m[1]) as Rung) : null
}

export const isBlokkenVariant = (variant: string | undefined) =>
  variant === EXPLAIN_VARIANT || parseLadderTop(variant) !== null

export interface DivisionProblem { N: number; d: number; q: number; r: number }

const MATERIALS = [
  { id: 'gras', nl: 'grasblokken' },
  { id: 'steen', nl: 'steenblokken' },
  { id: 'hout', nl: 'houtblokken' },
  { id: 'zand', nl: 'zandblokken' },
  { id: 'ijs', nl: 'ijsblokken' },
] as const
type Material = (typeof MATERIALS)[number]

/** A division of the rung's size. Rung 1 is exact; higher rungs mostly leave a rest. */
export function rungProblem(rng: SeededRng, rung: Rung): DivisionProblem {
  const make = (d: number, q: number, r: number) => ({ N: q * d + r, d, q, r })
  const rest = (d: number, zeroChance: number) => (rng.next() < zeroChance ? 0 : rng.int(1, d - 1))
  switch (rung) {
    case 1: return make(rng.int(2, 5), rng.int(2, 5), 0)
    case 2: { const d = rng.int(2, 5); return make(d, rng.int(2, 5), rng.int(1, d - 1)) }
    case 3: { const d = rng.int(3, 9); return make(d, rng.int(3, 9), rest(d, 0.15)) }
    case 4: { const d = rng.int(2, 6); return make(d, rng.int(11, 19), rest(d, 0.15)) }
    case 5: { const d = rng.int(3, 9); return make(d, rng.int(21, 39), rest(d, 0.15)) }
  }
}

/** How the block picture behaves; the view turns 'pile' into 'build' on a hint. */
export type TowerMode = 'guided' | 'build' | 'pile' | 'built'

export function towerWidget(p: DivisionProblem, material: string, mode: TowerMode): WidgetSpec {
  return { type: 'block-towers', props: { total: p.N, size: p.d, material, mode } }
}

/** "157 : 6 → eerst 20 torens (120 blokken), dan nog 6 torens (36), rest 1." */
export function chunkExplanation({ N, d, q, r }: DivisionProblem): string {
  const tens = Math.floor(q / 10) * 10
  const ones = q - tens
  if (tens === 0) return `${N} : ${d} = ${q} rest ${r}, want ${q} × ${d} = ${q * d} en er blijven ${r} over.`
  return `${N} : ${d}: eerst ${tens} torens (${tens * d} blokken), dan nog ${ones} ${ones === 1 ? 'toren' : 'torens'} (${ones * d}), en ${r} over. Samen ${q} rest ${r}.`
}

function rungStep({ id, p, material, skill, role, bare, widget }: {
  id: string; p: DivisionProblem; material: Material; skill: SkillId; role: 'primary' | 'supporting'; bare: boolean; widget: WidgetSpec | null
}): GeneratedStep {
  const { N, d, q, r } = p
  return {
    id,
    promptNl: bare ? `${N} : ${d} =` : `${N} ${material.nl}, torens van ${d}. ${N} : ${d} =`,
    answerType: bare ? { kind: 'quotient-remainder' } : { kind: 'quotient-remainder', quotientUnit: 'torens' },
    solutionNl: `${N} : ${d} = ${q} rest ${r}`,
    skillTarget: { skillId: skill, role },
    revealsAnswer: true,
    expected: { quotient: String(q), remainder: String(r) },
    widget,
    validate(answer) {
      const a = (answer && typeof answer === 'object' ? answer : {}) as Record<string, string | number>
      const qa = parseIntAnswer(String(a.quotient ?? ''))
      const ra = parseIntAnswer(String(a.remainder ?? ''))
      if (qa === null || ra === null) {
        return { isCorrect: false, feedbackNl: 'Vul beide hokjes in: de torens en de rest (0 als er niets over is).', misconceptionId: null, invalidFormat: true }
      }
      if (qa === q && ra === r) {
        return { isCorrect: true, feedbackNl: `${q} ${q === 1 ? 'toren' : 'torens'}, ${r} over. Controle: ${q} × ${d} + ${r} = ${N}.`, misconceptionId: null }
      }
      if (qa * d > N) {
        return { isCorrect: false, feedbackNl: `${qa} torens van ${d} is ${qa * d} blokken. Zoveel heb je niet: je hebt er ${N}.`, misconceptionId: null }
      }
      if (ra >= d) {
        return { isCorrect: false, feedbackNl: `Rest ${ra} is te veel: daar kun je nog een toren van ${d} van bouwen!`, misconceptionId: 'MC.DIV.RemainderTooLarge' }
      }
      if (qa === q) {
        return { isCorrect: false, feedbackNl: `De torens kloppen. ${q} torens zijn ${q * d} blokken. Hoeveel blijven er over van ${N}?`, misconceptionId: null }
      }
      return { isCorrect: false, feedbackNl: `${qa} torens zijn ${qa * d} blokken. Kun je met wat over is nog torens bouwen?`, misconceptionId: null }
    },
  }
}

function rungMode(tier: GeneratorContext['tier']): TowerMode | null {
  switch (tier) {
    case 'S0': return 'guided'
    case 'S1': return 'build'
    case 'S2': return 'pile'
    case 'S3': return null
  }
}

const LADDER_HINTS = [
  'Bouw zoveel mogelijk hele torens. Hoeveel torens heb je?',
  'Stop als er minder blokken over zijn dan er in één toren gaan: dat is de rest. De rest is altijd kleiner dan de toren.',
  'Veel blokken? Bouw eerst 10 torens tegelijk. Controleer: torens × hoogte + rest = alle blokken.',
]

function ladder(ctx: GeneratorContext, rng: SeededRng, top: Rung): GeneratedExercise {
  if (RUNG_SKILL[top] !== ctx.primarySkillId) throw new Error(`blokken: ladder ${top} is not ${ctx.primarySkillId}`)
  const rungs = LADDERS[top]
  const material = rng.pick(MATERIALS)
  // Every rung has more blocks than the one before: the ladder only climbs.
  // Rungs of the same size are drawn together and put in order.
  const problems: DivisionProblem[] = []
  for (let k = 0; k < rungs.length;) {
    const rung = rungs[k]!
    const run = rungs.slice(k).findIndex((r) => r !== rung)
    const size = run === -1 ? rungs.length - k : run
    const below = problems[problems.length - 1]?.N ?? 0
    const drawn: DivisionProblem[] = []
    for (let i = 0; i < 200 && drawn.length < size; i++) {
      const p = rungProblem(rng, rung)
      if (p.N > below && !drawn.some((o) => o.N === p.N)) drawn.push(p)
    }
    if (drawn.length < size) throw new Error('blokken: ladder does not climb')
    problems.push(...drawn.sort((a, b) => a.N - b.N))
    k += size
  }
  const bare = ctx.tier === 'S3'
  const mode = rungMode(ctx.tier)
  const steps = problems.map((p, i) => {
    const skill = RUNG_SKILL[rungs[i]!]
    return rungStep({
      id: `rung${i + 1}`, p, material, skill,
      role: skill === ctx.primarySkillId ? 'primary' : 'supporting',
      bare, widget: mode ? towerWidget(p, material.id, mode) : null,
    })
  })
  const last = problems[problems.length - 1]!
  return makeExercise(ctx, rng, {
    archetypeId: 'blokken-ladder',
    instructionNl: bare ? BOOK.rekenUit : `Bouw torens. Hoeveel hele torens kun je maken, en hoeveel blokken blijven er over? Van klein naar groot!`,
    steps,
    widget: null,
    supportingSkillIds: [...new Set(steps.map((s) => s.skillTarget.skillId).filter((id) => id !== ctx.primarySkillId))],
    representation: mode === 'guided' || mode === 'build' ? 'manipulative' : mode === 'pile' ? 'pictorial' : 'symbolic',
    variationTags: [`ladder:${top}`, last.r === 0 ? 'exact' : 'non-exact'],
    explanationNl: problems.map(chunkExplanation).concat('De rest is altijd kleiner dan de toren. Anders past er nog een toren bij.'),
    hintsNl: LADDER_HINTS,
    fingerprint: `blokken:${problems.map((p) => `${p.N}/${p.d}`).join(',')}`,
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
function explainEasy(rng: SeededRng): ExplainQuestion {
  const d = rng.int(2, 5)
  const q = rng.int(2, 4)
  const r = rng.int(1, d - 1)
  const N = q * d
  const Nr = N + r
  switch (rng.int(0, 3)) {
    case 0: return {
      say: `Ik heb ${N} blokken. Ik wil torens van ${d} bouwen. Hoe doe ik dat?`,
      answer: `Steeds ${d} blokken op een toren zetten, tot ze op zijn.`,
      ok: `Aha! Dan krijg ik ${q} torens van ${d}. Dankjewel!`,
      wrong: [{ text: `Alle ${N} blokken op één hoge toren zetten.`, reply: `Maar dan heb ik één toren van ${N}, geen torens van ${d}!` }],
    }
    case 1: return {
      say: `Wat betekent ${N} : ${d}?`,
      answer: `Hoeveel torens van ${d} je kunt bouwen met ${N} blokken.`,
      ok: `O ja! ${N} : ${d} = ${q}, want ${q} torens van ${d} zijn ${N} blokken.`,
      wrong: [{ text: `${N} en ${d} bij elkaar optellen.`, reply: `Maar optellen is plussen, geen delen!` }],
    }
    case 2: return {
      say: `Ik heb torens van ${d} gebouwd. Er liggen nog ${r} ${r === 1 ? 'blok' : 'blokken'}. Wat ${r === 1 ? 'is dat' : 'zijn dat'}?`,
      answer: `De rest: te weinig voor nog een toren.`,
      ok: `Dus ${Nr} : ${d} = ${q} rest ${r}. Wat leuk!`,
      wrong: [{ text: `Nog een hele toren van ${d}.`, reply: `Maar een toren heeft ${d} blokken, en ik heb er maar ${r}.` }],
      picture: { N: Nr, d, q, r },
    }
    default: return {
      say: `Ik heb nog ${r} ${r === 1 ? 'blok' : 'blokken'} over. Kan ik nog een toren van ${d} bouwen?`,
      answer: `Nee, daarvoor heb je ${d} blokken nodig.`,
      ok: `Dan ${r === 1 ? 'is dat blok' : 'zijn die blokken'} de rest. Snap ik!`,
      wrong: [{ text: `Ja, dat lukt wel.`, reply: `Ik probeer het… maar mijn toren is maar ${r} hoog, geen ${d}!` }],
      picture: { N: Nr, d, q, r },
    }
  }
}

/** S1: three choices about when to stop, what is left and how to check. */
function explainMedium(rng: SeededRng): ExplainQuestion {
  const d = rng.int(3, 6)
  // q ≠ d keeps "N − d" and "N − q" two different choices.
  const q = rng.pick([3, 4, 5, 6].filter((n) => n !== d))
  const r = rng.int(1, d - 1)
  const N = q * d + r
  switch (rng.int(0, 3)) {
    case 0: return {
      say: `Ik bouw torens van ${d}. Wanneer moet ik stoppen?`,
      answer: `Als er minder dan ${d} blokken over zijn.`,
      ok: `Want dan past er geen hele toren meer. Wat over is, is de rest!`,
      wrong: [
        { text: `Als er nog precies ${d} blokken over zijn.`, reply: `Maar met ${d} blokken kan ik nog een toren bouwen!` },
        { text: `Altijd na 2 torens.`, reply: `Waarom na 2? Ik heb nog blokken genoeg voor meer torens.` },
      ],
      picture: { N, d, q, r },
    }
    case 1: return {
      say: `Ik heb ${N} blokken en bouw ${q} torens van ${d}. Hoeveel blijven er over?`,
      answer: `${q} torens zijn ${q * d} blokken. ${N} − ${q * d} = ${r}.`,
      ok: `${r} over! Dus ${N} : ${d} = ${q} rest ${r}.`,
      wrong: [
        { text: `Eén toren is ${d} blokken. ${N} − ${d} = ${N - d}.`, reply: `Dan haal ik maar één toren weg. Ik heb er ${q} gebouwd!` },
        { text: `Er zijn ${q} torens. ${N} − ${q} = ${N - q}.`, reply: `Maar ${q} is het aantal torens, niet het aantal blokken.` },
      ],
    }
    case 2: return {
      say: `${N} : ${d} = ${q} rest ${r}. Hoe controleer ik dat?`,
      answer: `${q} × ${d} + ${r} = ${N}`,
      ok: `${q} torens van ${d} en ${r} los: samen weer ${N}. Klopt!`,
      wrong: [
        { text: `${q} + ${d} + ${r} = ${q + d + r}`, reply: `Maar ${q + d + r} is niet ${N}. En torens tel je met keer!` },
        { text: `${q} × ${d} − ${r} = ${q * d - r}`, reply: `Maar de ${r} blokken die over zijn, horen er toch bij? Dan moet het plus.` },
      ],
    }
    default: return {
      say: `Mag de rest ${d} of meer zijn als ik torens van ${d} bouw?`,
      answer: `Nee, dan kun je nog een toren bouwen.`,
      ok: `De rest is dus altijd kleiner dan ${d}. Handig!`,
      wrong: [
        { text: `Ja, de rest mag zo groot zijn als je wilt.`, reply: `Maar van ${d} blokken kan ik toch nog een toren maken?` },
        { text: `Alleen bij grote getallen mag dat wel.`, reply: `Ook bij grote getallen past er dan nog een toren bij.` },
      ],
    }
  }
}

/** S2: four choices; mostly: Blokkie made a mistake, what do you say? */
function explainHard(rng: SeededRng): ExplainQuestion {
  const d = rng.int(3, 9)
  const q = rng.int(3, 9)
  const r = rng.int(1, d - 1)
  const N = q * d + r
  switch (rng.int(0, 3)) {
    case 0: return {
      say: `Ik heb het uitgerekend: ${N} : ${d} = ${q - 1} rest ${r + d}. Klopt dat?`,
      answer: `Nee: rest ${r + d} is te veel, daar past nog een toren van. Het is ${q} rest ${r}.`,
      ok: `Oeps! Van ${r + d} blokken bouw ik nog een toren, dan blijven er ${r} over.`,
      wrong: [
        { text: `Ja: ${q - 1} × ${d} + ${r + d} = ${N}, dus het klopt.`, reply: `Maar ik heb nog ${r + d} blokken. Daar past toch nog een toren van ${d} van?` },
        { text: `Nee: de rest moet kleiner. Het is ${q - 1} rest ${r}.`, reply: `Dan tel ik samen maar ${(q - 1) * d + r} blokken, en ik had er ${N}.` },
        { text: `Nee: er past nog een toren bij. Het is ${q + 1} rest ${r}.`, reply: `${q + 1} torens zijn ${(q + 1) * d} blokken. Zoveel heb ik niet!` },
      ],
    }
    case 1: {
      const wrongRest = r + 1 < d ? r + 1 : r - 1
      return {
        say: `${N} : ${d} = ${q} rest ${wrongRest}. Klopt dat?`,
        answer: `Nee: ${q} × ${d} = ${q * d}, dus er blijven ${r} over.`,
        ok: `Ik had verkeerd afgetrokken. ${N} − ${q * d} = ${r}. Dankjewel!`,
        wrong: [
          { text: `Ja: ${q} × ${d} = ${q * d}, dus er blijven ${wrongRest} over.`, reply: `Even controleren: ${q} × ${d} + ${wrongRest} = ${q * d + wrongRest}. Dat is niet ${N}!` },
          { text: `Nee: bij delen blijft er nooit iets over, dus rest 0.`, reply: `Maar soms blijven er toch blokken over?` },
          { text: `Nee: ${q + 1} × ${d} = ${(q + 1) * d}, dus ${q + 1} rest ${wrongRest}.`, reply: `${q + 1} torens van ${d} zijn ${(q + 1) * d} blokken. Zoveel heb ik niet!` },
        ],
      }
    }
    case 2: return {
      say: `Welke keersom helpt mij bij ${N} : ${d}?`,
      answer: `${q} × ${d} = ${q * d}`,
      ok: `De grootste die niet boven ${N} komt! ${q} torens, en ${N} − ${q * d} = ${r} over.`,
      wrong: [
        { text: `${q + 1} × ${d} = ${(q + 1) * d}`, reply: `Dat zijn meer dan ${N} blokken. Zoveel heb ik niet!` },
        { text: `${q - 1} × ${d} = ${(q - 1) * d}`, reply: `Dan blijven er ${r + d} over. Daar past nog een toren van!` },
        { text: `${N} × ${d} = ${N * d}`, reply: `Bij delen zoek ik hoeveel torens erin passen, niet ${N} keer ${d}.` },
      ],
    }
    default: {
      const big = rungProblem(rng, 4)
      return {
        say: `Ik moet ${big.N} : ${big.d} doen. Dat zijn veel blokken! Waar begin ik?`,
        answer: `Eerst 10 torens tegelijk: 10 × ${big.d} = ${10 * big.d} blokken.`,
        ok: `Slim! Dan houd ik ${big.N - 10 * big.d} over, en daar bouw ik de rest van de torens mee.`,
        wrong: [
          { text: `Eerst 1 toren: ${big.N} − ${big.d} = ${big.N - big.d} blokken.`, reply: `Eén toren per keer? Dat duurt zo lang!` },
          { text: `Eerst 100 torens tegelijk: 100 × ${big.d} = ${100 * big.d} blokken.`, reply: `${100 * big.d} blokken? Zoveel heb ik niet!` },
          { text: `Eerst keer: ${big.N} × ${big.d} = ${big.N * big.d} blokken.`, reply: `Keer maakt het alleen maar meer. Ik wil weten hoeveel torens erin passen.` },
        ],
      }
    }
  }
}

/** S3: Blokkie wants the whole explanation, step by step. */
function explainWhole(rng: SeededRng, material: string, ctx: GeneratorContext): GeneratedStep[] {
  const chunk = rng.next() < 0.5
  // Always a rest: the explanation is about what is left over.
  let p = chunk ? rungProblem(rng, 4) : rungProblem(rng, 3)
  while (p.r === 0) p = chunk ? rungProblem(rng, 4) : rungProblem(rng, 3)
  const { N, d, q } = p
  const r = p.r
  const k = q - 10
  const first: ExplainQuestion = chunk ? {
    say: `Leg me helemaal uit hoe ${N} : ${d} gaat. Wat doe ik eerst?`,
    answer: `Eerst 10 torens: 10 × ${d} = ${10 * d} blokken.`,
    ok: `10 torens, ${10 * d} blokken. Dan heb ik er nog ${N - 10 * d}.`,
    wrong: [
      { text: `Eerst 100 torens: 100 × ${d} = ${100 * d} blokken.`, reply: `${100 * d} blokken? Zoveel heb ik niet!` },
      { text: `Eerst 1 toren: ${N} − ${d} = ${N - d} blokken.`, reply: `Dan heb ik maar één toren. Dat duurt zo lang!` },
      { text: `Eerst keer: ${N} × ${d} = ${N * d} blokken.`, reply: `Keer maakt het meer. Ik wil weten hoeveel torens erin passen.` },
    ],
  } : {
    say: `Leg me helemaal uit hoe ${N} : ${d} gaat. Wat doe ik eerst?`,
    answer: `Zoeken hoeveel torens erin passen: ${q} × ${d} = ${q * d}.`,
    ok: `${q} torens, ${q * d} blokken. En nog een toren past niet.`,
    wrong: [
      { text: `Zoeken hoeveel torens erin passen: ${q + 1} × ${d} = ${(q + 1) * d}.`, reply: `${(q + 1) * d} blokken? Zoveel heb ik niet!` },
      { text: `Eén toren eraf halen: ${N} − ${d} = ${N - d}.`, reply: `Dan heb ik maar één toren gebouwd.` },
      { text: `De blokken erbij doen: ${N} + ${d} = ${N + d}.`, reply: `Plussen? Ik wil toch delen?` },
    ],
  }
  const left = N - 10 * d
  const second: ExplainQuestion = chunk ? {
    say: `En met de ${left} blokken die nog over zijn?`,
    answer: `Nog ${k} ${k === 1 ? 'toren' : 'torens'} (${k * d} blokken), en ${r} over.`,
    ok: `Dus 10 + ${k} = ${q} torens, en ${r} over!`,
    wrong: [
      { text: `Nog 10 torens (${10 * d} blokken), en niets over.`, reply: `Dat zijn ${10 * d} blokken, en ik heb er maar ${left}.` },
      { text: `Geen torens meer: de ${left} blokken zijn de rest.`, reply: `Maar van ${left} blokken kan ik nog torens van ${d} bouwen!` },
      { text: `Nog ${k + 1} torens (${(k + 1) * d} blokken), en 0 over.`, reply: `${k + 1} torens zijn ${(k + 1) * d} blokken. Dat is meer dan ${left}.` },
    ],
  } : {
    say: `En wat doe ik dan?`,
    answer: `Kijken wat overblijft: ${N} − ${q * d} = ${r}.`,
    ok: `${r} over. Te weinig voor nog een toren!`,
    wrong: [
      { text: `Nog een toren bouwen van de ${r} blokken die over zijn.`, reply: `Maar ik heb maar ${r} over, en een toren is ${d} hoog.` },
      { text: `Kijken wat overblijft: ${N} − ${q} = ${N - q}.`, reply: `${q} is het aantal torens, niet het aantal blokken.` },
      { text: `Kijken wat overblijft: ${q * d} + ${d} = ${q * d + d}.`, reply: `Waarom plussen? Ik wil weten wat er overblijft.` },
    ],
  }
  const third: ExplainQuestion = {
    say: `Wat is het antwoord, en hoe weet ik dat het klopt?`,
    answer: `${q} rest ${r}, want ${q} × ${d} + ${r} = ${N}.`,
    ok: `Ik snap het helemaal! Jij bent een goede juf.`,
    wrong: [
      { text: `${q} rest ${r}, want ${q} + ${d} + ${r} = ${q + d + r}.`, reply: `Maar ${q + d + r} is niet ${N}. Torens tel je met keer!` },
      { text: `${q - 1} rest ${r + d}, want ${q - 1} × ${d} + ${r + d} = ${N}.`, reply: `Rest ${r + d}? Daar past nog een toren van ${d} van!` },
      { text: `${q + 1} rest 0, want ${q + 1} × ${d} = ${(q + 1) * d}.`, reply: `${(q + 1) * d} is niet ${N}!` },
    ],
  }
  return [first, second, third].map((question, i) =>
    explainStep(rng, `explain${i + 1}`, question, material, ctx.tier, ['Tik: wat doet Blokkie eerst?', 'Tik: en dan?', 'Tik: wat is het antwoord?'][i]))
}

const EXPLAIN_HINTS = [
  'Denk aan de torens: hoeveel blokken gaan er in één toren?',
  'De rest is altijd kleiner dan de toren. Anders past er nog een toren bij.',
  'Controleer met een keersom: torens × hoogte + rest = alle blokken.',
]

function explain(ctx: GeneratorContext, rng: SeededRng): GeneratedExercise {
  if (ctx.primarySkillId !== EXPLAIN_SKILL) throw new Error(`blokken: explain is ${EXPLAIN_SKILL}, not ${ctx.primarySkillId}`)
  const material = rng.pick(MATERIALS).id
  const steps = ctx.tier === 'S3'
    ? explainWhole(rng, material, ctx)
    : [explainStep(rng, 'explain', (ctx.tier === 'S0' ? explainEasy : ctx.tier === 'S1' ? explainMedium : explainHard)(rng), material, ctx.tier)]
  const say = steps.map((s) => String(s.widget?.props.say ?? '')).join(' | ')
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
    fingerprint: `explain:${ctx.tier}:${say}`,
  })
}

/**
 * Entry point for the route's variants, and the registered generator of its
 * own skills. Without a variant (a test page, the all-skills checks), the
 * chunk skill gets one large division and the explain skill an explanation.
 */
export function generateBlokken(ctx: GeneratorContext): GeneratedExercise {
  const rng = new SeededRng(ctx.seed)
  const top = parseLadderTop(ctx.variant)
  if (top) return ladder(ctx, rng, top)
  if (ctx.primarySkillId === EXPLAIN_SKILL) return explain(ctx, rng)
  if (ctx.primarySkillId === CHUNK_SKILL) return single(ctx, rng)
  throw new Error(`blokken: unsupported ${ctx.primarySkillId} ${ctx.variant ?? ''}`)
}

/** One large division (a test-page line, or the chunk skill outside a ladder). */
function single(ctx: GeneratorContext, rng: SeededRng): GeneratedExercise {
  const p = rungProblem(rng, ctx.band === 'harder' ? 5 : 4)
  const material = rng.pick(MATERIALS)
  const mode = rungMode(ctx.tier)
  const bare = ctx.tier === 'S3'
  return makeExercise(ctx, rng, {
    archetypeId: 'blokken-ladder',
    instructionNl: bare ? BOOK.rekenUit : 'Bouw eerst 10 torens tegelijk. Hoeveel torens worden het, en hoeveel blokken blijven er over?',
    steps: [rungStep({ id: 'answer', p, material, skill: CHUNK_SKILL, role: 'primary', bare, widget: mode ? towerWidget(p, material.id, mode) : null })],
    widget: null,
    supportingSkillIds: [],
    representation: bare ? 'symbolic' : 'manipulative',
    variationTags: [p.r === 0 ? 'exact' : 'non-exact'],
    explanationNl: [chunkExplanation(p)],
    hintsNl: LADDER_HINTS,
    fingerprint: `blokken:${p.N}/${p.d}`,
  })
}
