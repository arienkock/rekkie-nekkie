# Delen met blokken

A separate, child-selected route on Vandaag, next to Rekenen and Tafels. It is
never mixed into Rekenen or a lesson. Theme: building towers from pixel blocks
(an original look and character, no game's names or art).

## The aim: division is multiplication turned around

She knows 4 × 5 = 20 well, yet 20 : 5 looked unrelated and she counted
blocks. So the route builds on the tables she already knows (read from the
graph's `MUL.FACT.T*` states: Level 1+, or practised with p ≥ .7; used when
two or more are known) and moves from blocks to numbers.

## What a session is

Eight items in a fixed rhythm (not the selector):
familie · ladder · explain · ladder · verhaal · familie · ladder · explain.

**Sommenfamilie** (`DIV.FACT.Inverse`) — a fact family in a house: the
product on the roof, the two factors below, and the four sums.

- S0: the multiplication is given: "3 × 7 = 21, dus 21 : 7 =" and "21 : 3 =".
- S1: she finds it first: "□ × 7 = 21", then "21 : 7 =", "21 : 3 =".
- S2: three divisions; the house (with the answer as ?) after a hint.
- S3: three bare divisions.

**Ladder** — one item, three or four divisions that only climb. The first rung
is always a small exact share, so every ladder goes back down before it climbs.

| Rung | Size | Graph skill |
|---|---|---|
| 1 | 4–25, no rest | `DIV.FACT.Inverse` |
| 2 | up to 29, rest | `DIV.REMAINDER.Compute` |
| 3 | 12–90, mostly rest | `DIV.REMAINDER.Compute` |
| 4 | 11–19 × 2–6 | `DIV.REMAINDER.Chunk` |
| 5 | 21–39 × 3–9 | `DIV.REMAINDER.Chunk` |
| 6 | delen met nullen: 720 : 9, 490 : 70 | `DIV.SCALE.CancelFactor` |
| 7 | 100–999, answer 21–99: 352 : 4 | `DIV.COLUMN.Partial` |
| 8 | up to 999, answer 101+ (often a 0: 848 : 8 = 106) | `DIV.COLUMN.Partial` |

Rungs 6–8 are her school's level (groep 6 workbook, Cijferend delen): answered
with one number, no rest, as the workbook does. The top sum of a 7/8 ladder is
estimated first ("Schat eerst het antwoord", `DIV.ESTIMATE.Friendly`), except
on the test page. An estimate counts when it uses passende getallen: the number
made a multiple of d·10 or d·100 (352 : 4 ≈ 360 : 4 = 90), or a round number
close to the answer, which also covers the book's "both numbers" rule
(352 : 4 ≈ 400 : 5 = 80). At S0 the top sum goes in chunks, laid out as in the
workbook (number, chunk taken off with how often on the right, what is left):
"Begin met honderdtallen: hoe vaak past 4 in 848?", then the rest, then
"Tel op wat rechts staat".

Ladders by top: 1 `[1,1,1]`, 2 `[1,2,2]`, 3 `[1,2,3]`, 4 `[1,3,4]`,
5 `[1,3,4,5]`, 6 `[1,3,6]`, 7 `[1,6,7]`, 8 `[1,6,7,8]`. Tops per session:
reach −1, reach +1 (a stretch), reach. Reach comes from the graph: 2 for a new
profile; 3 once `DIV.REMAINDER.Compute` is seen; 4 once it is solid or chunking
is seen; 6 once chunking is solid; 7 once delen met nullen is solid too, or
cijferend delen is seen; 8 once cijferend delen is solid. A stretch ladder done
right the first time without hints raises the reach for the rest of the
session. Divisors are one of her known tables three times in four.

**Verhaal** (`DIV.CONTEXT.FourStep`) — a division in a story, with the
workbook's stappenplan: "Stap 2: Wat moet je uitrekenen?" (the division among
× − +), "Stap 3: Schat eerst het antwoord" and "Wat is je antwoord?", "Stap 4:
Klopt je antwoord?" (the multiplication that checks it). Groups ("Elke toren is
4 blokken hoog. Hoeveel torens?") and sharing ("6 vrienden verdelen…").
Numbers follow her reach (a table fact early, 735 : 7 at the top). S3: the
bare story.

**From blocks to numbers** (per rung, by tier):

- S0: blocks, but every tower is labelled with its multiplication (1 × 5 = 5,
  2 × 5 = 10 …) and the status reads "3 × 5 = 15 · nog 8 over", so she reads
  towers with the table instead of counting blocks. Ten towers are a chest
  (10 × d).
- S1: no blocks. The table strip of d (1 × 5 = 5 … 10 × 5 = 50; for big
  numbers also 10 ×, 20 ×, 30 ×): she taps the product she thinks fits, it
  says "past" or "te veel". The rest she works out herself.
- S2: numbers only; the strip after a hint. S3: the bare sum.

**Hints per step**: every rung and family sum has its own three hints, which
walk through its multiplication: "Hoe vaak past 5 in 23? Zoek in de tafel van 5 het
grootste getal dat niet boven 23 komt." → "De tafel van 5: 3 × 5 = 15, 4 × 5 = 20, 5 × 5 = 25" →
"4 × 5 = 20. Hoeveel blijft er dan over van 23?". Presses count per step, so
the next rung starts at its own first hint; the item's hint level (evidence,
reveal) is the highest of its steps. Wrong answers are answered with the
multiplication they would mean: "6 × 5 = 30, niet 35".

**No repeats**: fingerprints list each sum ("blokken:ladder:20/5,23/5"). A new
item avoids every sum and Blokkie question of the last 20 items, in any kind
(up to 16 tries, then the candidate that repeats least).

**Explain to Blokkie** — Blokkie is learning the same thing and asks; she picks
the explanation. Difficulty follows the scaffold fade of
`DIV.REMAINDER.Explain` (two first-try successes fade one tier):

- S0: two choices (does 4 × 5 = 20 help with 20 : 5? must you count all
  blocks? what is the rest?).
- S1: three choices (how to find 35 : 5 without counting, what is left, how to
  check).
- S2: four choices, mostly Blokkie's own mistake, and which multiplication
  belongs to a division.
- S3: the whole explanation in three steps (first, then, answer + check).

Every option has Blokkie's reaction. From S1 on the options have the same
shape, so the right one is not given away by being the longest (tested).

## Fit with the architecture

- `PracticeMode` `'blokken'`; plan in `src/store/blokken-plan.ts`; generator
  `src/generators/blokken.ts`, chosen by the recipe's `variant`
  (`ladder:<top>`, `familie`, `explain`, `verhaal:<rung>`, optionally `;t=2.5.10` for her known
  tables), so a saved exercise regenerates exactly. Nothing tapped in a
  picture is evidence; ladders are never turned into a test page.
- Evidence, BKT, fading, hints, skip, summary and persistence are the shared
  ones. Rung 1–3 evidence lands on the same division skills Rekenen uses.
- `DIV.REMAINDER.Chunk`, `DIV.REMAINDER.Explain`, `DIV.ESTIMATE.Friendly`,
  `DIV.COLUMN.Partial` and `DIV.CONTEXT.FourStep` are graph nodes only this
  route serves: excluded from `CURRICULUM_SKILLS` and the learning path.
- A running session is saved as mode `'lesson'` without a lesson, plus
  `track: 'blokken'`: the previous app version rejects unknown modes and reads
  this as a plain Rekenen session (its open exercise is then not restored).

## Limits

No effectiveness claim. Choice items can be guessed (½ at S0), which BKT's
default guess rate understates; the explain skill is isolated in its own node so
that does not inflate the curriculum skills. Worth watching in the next usage
export: whether hint 1 (the multiplication question) is enough, how fast she
leaves the table strip, and which Blokkie mistakes she accepts.
