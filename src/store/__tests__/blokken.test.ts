/**
 * Delen met blokken as its own route: a fixed rhythm of ladders and
 * explaining, evidence on the shared graph, never part of Rekenen, and a
 * saved session the previous app version can still read.
 */
import { describe, expect, it } from 'vitest'
import { LearnerStore } from '../learner-store'
import { MemoryDriver } from '../../storage/persistence'
import type { UsageClock } from '../../analytics/usage'
import type { LearnerSnapshot } from '../../domain/types'
import { BLOKKEN_PATTERN, blokkenReach, knownTables, planBlokkenItem } from '../blokken-plan'
import { BLOKKEN_ONLY_SKILLS, CHUNK_SKILL, EXPLAIN_SKILL, blokkenUnits, type Rung } from '../../generators/blokken'
import { newSkillState } from '../../engine/evidence'
import { validateSnapshot } from '../../storage/validate-snapshot'

class TestClock implements UsageClock {
  wall = Date.UTC(2026, 11, 12, 14)
  elapsed = 0
  now = () => this.wall
  monotonic = () => this.elapsed
  advance(ms: number) { this.wall += ms; this.elapsed += ms }
}

/** Answer every step right, finish and move on. */
function solveCurrent(store: LearnerStore, clock: TestClock) {
  const ex = store.currentSession!.exercise
  for (const step of ex.steps) {
    clock.advance(4000)
    expect(store.submitStepAnswer(step.id, step.expected).isCorrect).toBe(true)
  }
  store.completeExercise()
  return ex
}

describe('Delen met blokken route', () => {
  it('alternates fact families, ladders and explaining, eight items, never a test page', () => {
    const clock = new TestClock()
    const store = new LearnerStore('blokken-rhythm', new MemoryDriver(), clock)
    store.startSession('blokken')
    const kinds: string[] = []
    while (store.currentSession) {
      const ex = solveCurrent(store, clock)
      expect(ex.format ?? 'item').toBe('item')
      kinds.push(ex.archetypeId.replace('blokken-', ''))
      store.nextExercise()
    }
    expect(kinds).toEqual([...BLOKKEN_PATTERN])
    expect(store.sessionResults).toHaveLength(8)
  })

  it('records evidence on the shared graph: the division skills Rekenen also uses', () => {
    const clock = new TestClock()
    const store = new LearnerStore('blokken-evidence', new MemoryDriver(), clock)
    store.startSession('blokken')
    solveCurrent(store, clock)
    expect(store.skillState('DIV.FACT.Inverse').exposureCount).toBeGreaterThan(0)
  })

  it('explaining gets harder as she explains well: two choices, then three', () => {
    const clock = new TestClock()
    const store = new LearnerStore('blokken-explain', new MemoryDriver(), clock)
    store.startSession('blokken')
    const optionCounts: number[] = []
    while (store.currentSession) {
      const ex = solveCurrent(store, clock)
      if (ex.primarySkillId === EXPLAIN_SKILL) {
        const step = ex.steps[0]!
        optionCounts.push(step.answerType.kind === 'choice' ? step.answerType.options.length : 0)
      }
      store.nextExercise()
    }
    expect(optionCounts[0]).toBe(2)
    expect(optionCounts[optionCounts.length - 1]).toBeGreaterThan(2)
  })

  it('plans ladders up and down around her reach, and the reach grows with the graph', () => {
    const tops = (reach: Rung) => BLOKKEN_PATTERN.map((_, i) => planBlokkenItem(i, reach)).filter((p) => p.kind === 'ladder').map((p) => Number(p.variant.split(':')[1]))
    expect(tops(3)).toEqual([2, 4, 3])
    expect(tops(5)).toEqual([4, 6, 5])
    expect(tops(8)).toEqual([7, 8, 8])
    const states: LearnerSnapshot['skills'] = {}
    expect(blokkenReach(states)).toBe(2)
    states['DIV.REMAINDER.Compute'] = { ...newSkillState('DIV.REMAINDER.Compute'), exposureCount: 3, masteryProbability: 0.8 }
    expect(blokkenReach(states)).toBe(4)
    states[CHUNK_SKILL] = { ...newSkillState(CHUNK_SKILL), exposureCount: 3, masteryProbability: 0.8 }
    expect(blokkenReach(states)).toBe(6)
    states['DIV.SCALE.CancelFactor'] = { ...newSkillState('DIV.SCALE.CancelFactor'), exposureCount: 3, masteryProbability: 0.8 }
    expect(blokkenReach(states)).toBe(7)
    states['DIV.COLUMN.Partial'] = { ...newSkillState('DIV.COLUMN.Partial'), exposureCount: 3, masteryProbability: 0.8 }
    expect(blokkenReach(states)).toBe(8)
  })

  it('is never served by Rekenen, even once she has practised it', () => {
    const store = new LearnerStore('blokken-separate', new MemoryDriver(), new TestClock())
    for (const id of BLOKKEN_ONLY_SKILLS) {
      store.snapshot.skills[id] = { ...newSkillState(id), currentVerifiedLevel: 2, exposureCount: 5 }
    }
    for (const id of BLOKKEN_ONLY_SKILLS) expect(store.pathSkillsForSession()).not.toContain(id)
  })

  it('saves a running session the previous version can read, and resumes it here', () => {
    const clock = new TestClock()
    const driver = new MemoryDriver()
    const store = new LearnerStore('blokken-save', driver, clock)
    store.startSession('blokken')
    solveCurrent(store, clock)
    store.nextExercise()
    const open = store.currentSession!.exercise
    store.persist()
    const saved = store.snapshot.practice!
    // The previous validator only knows these four modes.
    expect(['curriculum', 'tables', 'lesson', 'proeftoets']).toContain(saved.mode)
    expect(saved.track).toBe('blokken')
    expect(() => validateSnapshot(JSON.parse(JSON.stringify(store.snapshot)))).not.toThrow()

    const again = new LearnerStore('blokken-save', driver, clock)
    expect(again.practiceMode).toBe('blokken')
    expect(again.currentSession?.exercise.fingerprint).toBe(open.fingerprint)
    expect(again.sessionItemsDone).toBe(1)
  })
})

describe('Delen met blokken: no repeats, hints per step, built on her tables', () => {
  it('never repeats a sum within a session, across item kinds', () => {
    for (let run = 0; run < 5; run++) {
      const clock = new TestClock()
      const store = new LearnerStore(`blokken-repeat-${run}`, new MemoryDriver(), clock)
      store.startSession('blokken')
      const sums: string[] = []
      while (store.currentSession) {
        const ex = solveCurrent(store, clock)
        if (ex.archetypeId !== 'blokken-explain') sums.push(...blokkenUnits(ex.fingerprint))
        store.nextExercise()
      }
      expect(new Set(sums).size, sums.join(' ')).toBe(sums.length)
    }
  })

  it('counts hints per rung: the next rung starts at its own first hint', () => {
    const clock = new TestClock()
    const store = new LearnerStore('blokken-hints', new MemoryDriver(), clock)
    store.startSession('blokken')
    while (store.currentSession && store.currentSession.exercise.archetypeId !== 'blokken-ladder') {
      solveCurrent(store, clock)
      store.nextExercise()
    }
    const ex = store.currentSession!.exercise
    const first = store.requestHint()
    expect(first).toBe(ex.steps[0]!.hintsNl![0])
    clock.advance(60_000)
    store.submitStepAnswer(ex.steps[0]!.id, ex.steps[0]!.expected)
    store.setExerciseWork('stepIndex', 1)
    expect(store.visibleHintLevel()).toBe(0)
    clock.advance(60_000)
    expect(store.requestHint()).toBe(ex.steps[1]!.hintsNl![0])
    expect(store.currentSession!.hintLevel).toBe(1)
  })

  it('climbs within a session: a stretch ladder done right raises the next one', () => {
    const clock = new TestClock()
    const store = new LearnerStore('blokken-climb', new MemoryDriver(), clock)
    store.snapshot.skills['DIV.REMAINDER.Compute'] = { ...newSkillState('DIV.REMAINDER.Compute'), exposureCount: 3, masteryProbability: 0.8 }
    store.startSession('blokken')
    expect(store.blokkenReach).toBe(4)
    const tops: number[] = []
    while (store.currentSession) {
      const ex = solveCurrent(store, clock)
      if (ex.archetypeId === 'blokken-ladder') tops.push(Number(ex.recipe!.variant!.split(/[:;]/)[1]))
      store.nextExercise()
    }
    expect(tops).toEqual([3, 5, 5])
  })

  it('runs a whole session at her school level: 3-digit sums, estimates and a story', () => {
    const clock = new TestClock()
    const store = new LearnerStore('blokken-school', new MemoryDriver(), clock)
    for (const id of ['DIV.REMAINDER.Chunk', 'DIV.SCALE.CancelFactor', 'DIV.COLUMN.Partial']) {
      store.snapshot.skills[id] = { ...newSkillState(id), exposureCount: 3, masteryProbability: 0.8 }
    }
    store.startSession('blokken')
    expect(store.blokkenReach).toBe(8)
    const kinds: string[] = []
    let biggest = 0
    while (store.currentSession) {
      const ex = solveCurrent(store, clock)
      kinds.push(ex.archetypeId)
      for (const u of blokkenUnits(ex.fingerprint)) biggest = Math.max(biggest, Number(u.split('/')[0]) || 0)
      store.nextExercise()
    }
    expect(kinds).toContain('blokken-verhaal')
    expect(biggest).toBeGreaterThanOrEqual(200)
    expect(store.snapshot.skills['DIV.ESTIMATE.Friendly']?.exposureCount ?? 0).toBeGreaterThan(0)
  })

  it('starts at her school level when asked, and never lower than she already is', () => {
    const store = new LearnerStore('blokken-school-start', new MemoryDriver(), new TestClock())
    store.startSession('blokken', [], { school: true })
    expect(store.blokkenReach).toBe(7)
    expect(store.currentSession!.exercise.archetypeId).toBe('blokken-familie')
    store.snapshot.skills['DIV.COLUMN.Partial'] = { ...newSkillState('DIV.COLUMN.Partial'), exposureCount: 3, masteryProbability: 0.8 }
    store.startSession('blokken', [], { school: true })
    expect(store.blokkenReach).toBe(8)
    store.startSession('blokken')
    expect(store.blokkenReach).toBe(8)
  })

  it('builds on the tables she knows', () => {
    const states: LearnerSnapshot['skills'] = {}
    expect(knownTables(states)).toEqual([])
    for (const n of [2, 5, 10]) states[`MUL.FACT.T${n}`] = { ...newSkillState(`MUL.FACT.T${n}`), currentVerifiedLevel: 2, exposureCount: 9 }
    expect(knownTables(states)).toEqual([2, 5, 10])
    expect(planBlokkenItem(0, 3, [2, 5, 10]).variant).toBe('familie;t=2.5.10')
  })
})
