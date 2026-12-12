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
import { BLOKKEN_PATTERN, blokkenReach, planBlokkenItem } from '../blokken-plan'
import { BLOKKEN_ONLY_SKILLS, CHUNK_SKILL, EXPLAIN_SKILL } from '../../generators/blokken'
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
  it('alternates ladders and explaining, eight items, never a test page', () => {
    const clock = new TestClock()
    const store = new LearnerStore('blokken-rhythm', new MemoryDriver(), clock)
    store.startSession('blokken')
    const kinds: string[] = []
    while (store.currentSession) {
      const ex = solveCurrent(store, clock)
      expect(ex.format ?? 'item').toBe('item')
      kinds.push(ex.archetypeId === 'blokken-explain' ? 'explain' : 'ladder')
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
    const tops = (reach: 2 | 3 | 4 | 5) => BLOKKEN_PATTERN.map((_, i) => planBlokkenItem(i, reach)).filter((p) => p.kind === 'ladder').map((p) => Number(p.variant.split(':')[1]))
    expect(tops(3)).toEqual([2, 3, 2, 4, 3])
    expect(tops(5)).toEqual([4, 5, 4, 5, 5])
    const states: LearnerSnapshot['skills'] = {}
    expect(blokkenReach(states)).toBe(2)
    states['DIV.REMAINDER.Compute'] = { ...newSkillState('DIV.REMAINDER.Compute'), exposureCount: 3, masteryProbability: 0.8 }
    expect(blokkenReach(states)).toBe(4)
    states[CHUNK_SKILL] = { ...newSkillState(CHUNK_SKILL), exposureCount: 3, masteryProbability: 0.8 }
    expect(blokkenReach(states)).toBe(5)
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
