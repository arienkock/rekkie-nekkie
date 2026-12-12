# Delen met blokken

A separate, child-selected route on Vandaag, next to Rekenen and Tafels. It is
never mixed into Rekenen or a lesson. Theme: building towers from pixel blocks
(an original look and character, no game's names or art).

## What a session is

Eight items in a fixed rhythm (not the selector):
ladder · explain · ladder · ladder · explain · ladder · explain · ladder.

**Ladder** — one item, three or four divisions that only climb: "N blocks,
towers of d: how many towers, how many left over?". The first rung is always a
small exact share, so every ladder goes back down before it climbs.

| Rung | Size | Graph skill |
|---|---|---|
| 1 | 4–25, no rest | `DIV.FACT.Inverse` |
| 2 | up to 29, rest | `DIV.REMAINDER.Compute` |
| 3 | 12–90, mostly rest | `DIV.REMAINDER.Compute` |
| 4 | 11–19 towers of 2–6 | `DIV.REMAINDER.Chunk` |
| 5 | 21–39 towers of 3–9 | `DIV.REMAINDER.Chunk` |

Ladders by top: 1 `[1,1,1]`, 2 `[1,2,2]`, 3 `[1,2,3]`, 4 `[1,3,4]`,
5 `[1,3,4,5]`. A lower rung on another skill appears once, so one item gives one
observation per skill. A session's ladder tops go up and down around her
*reach*: reach −1, reach, reach −1, reach +1 (a stretch), reach. Reach comes
from the graph: 2 for a new profile; 3 once `DIV.REMAINDER.Compute` is seen;
4 once it is solid (Level 1 or p ≥ .6) or chunking is seen; 5 once chunking is
solid.

**Explain to Blokkie** — Blokkie is learning the same thing and asks; she picks
the explanation. Difficulty follows the existing scaffold fade of
`DIV.REMAINDER.Explain` (two first-try successes fade one tier):

- S0: two choices, one clearly right (what does 15 : 5 mean, what is the rest).
- S1: three choices (when to stop building, what is left, how to check).
- S2: four choices, mostly Blokkie's own mistake (rest too large, wrong
  subtraction, which multiplication helps, where to start with big numbers).
- S3: the whole explanation in three steps (first, then, answer + check).

Every option has Blokkie's reaction: a reason why a wrong one does not work,
and thanks for the right one. From S1 on the options have the same shape, so
the right one is not given away by being the longest (tested).

## Support per tier (ladders)

S0 the blocks are built together (live count of towers and blocks left, then
"wat over is, is de rest"); S1 she builds them herself (＋1 toren, ＋10 torens as
a chest); S2 a loose pile, building after a hint; S3 bare "N : d =". A solved
rung shows its towers and rest. Building is a manipulative only: nothing tapped
there is evidence. Ladders are never turned into a test page.

## Fit with the architecture

- `PracticeMode` `'blokken'`; plan in `src/store/blokken-plan.ts`; generator
  `src/generators/blokken.ts`, chosen by the recipe's `variant`
  (`ladder:<top>` / `explain`), so a saved exercise regenerates exactly.
- Evidence, BKT, fading, hints, skip, summary and persistence are the shared
  ones. Rung 1–3 evidence lands on the same division skills Rekenen uses.
- `DIV.REMAINDER.Chunk` and `DIV.REMAINDER.Explain` are graph nodes only this
  route serves: excluded from `CURRICULUM_SKILLS` and the learning path.
- A running session is saved as mode `'lesson'` without a lesson, plus
  `track: 'blokken'`: the previous app version rejects unknown modes and reads
  this as a plain Rekenen session (its open exercise is then not restored).

## Limits

No effectiveness claim. Choice items can be guessed (½ at S0), which BKT's
default guess rate understates; the explain skill is isolated in its own node so
that does not inflate the curriculum skills. Worth watching in the next usage
export: whether she uses ＋10 torens on big numbers, and which Blokkie mistakes
she accepts.
