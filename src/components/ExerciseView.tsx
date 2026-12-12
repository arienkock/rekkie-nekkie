/**
 * ExerciseView: renders one generated exercise and drives the didactic loop
 * (docs/adaptive-learning-design.md §4.1): present → work → feedback →
 * retry → complete. First-response evidence is captured by the store on the
 * first submit; retries never create new evidence. Blank/unparseable input
 * stays in `working` and never becomes wrong-math evidence.
 *
 * Feedback must be *perceptible*, not merely present (docs §4.3). Every
 * check therefore changes something the learner can see:
 *  - the banner is keyed on a check counter, so it re-mounts and replays its
 *    entrance even when the message text is byte-identical to the last one;
 *  - the answer field itself carries the outcome until the answer is edited;
 *  - a repeated attempt is numbered, so the change also survives reduced
 *    motion and screen readers, which ignore an unchanged live region;
 *  - a solved step says which step is next, because the form underneath it
 *    silently swapped to that step.
 */
import { useEffect, useRef, useState } from 'react'
import type { AnswerType, WidgetSpec, ExerciseAnswer, ExerciseFeedback, ExerciseSessionState, ExerciseWorkState, GeneratedExercise, GeneratedStep, StepValidation } from '../domain/types'
import type { LearnerStore } from '../store/learner-store'
import type { SkipReason } from '../analytics/types'
import { getSkill } from '../domain/knowledge-graph'
import { ExerciseWidget } from './widgets'
import { TestBlockView } from './TestBlockView'
import { SkipAsk } from './SkipAsk'

type Answer = ExerciseAnswer
type FeedbackState = ExerciseFeedback

/** How the last check landed; drives the answer field's own styling. */
type Outcome = 'correct' | 'incorrect' | 'invalid'

const TIER_LABELS: Record<string, string> = {
  S0: 'Samen oefenen',
  S1: 'Met een beetje hulp',
  S2: 'Zelf oefenen',
  S3: 'Toetsvorm',
}

/** Hints 1–3 come from the ladder; the 4th press reveals the solution. */
const HINT_LADDER_LENGTH = 3

function outcomeOf(validation: StepValidation): Outcome {
  if (validation.isCorrect) return 'correct'
  return validation.invalidFormat ? 'invalid' : 'incorrect'
}

export function ExerciseView({ store }: { store: LearnerStore }) {
  const session = store.currentSession!
  if (session.exercise.format === 'block') return <TestBlockView store={store} />
  return <ItemView store={store} />
}

function ItemView({ store }: { store: LearnerStore }) {
  const session = store.currentSession!
  const exercise = session.exercise
  const { stepIndex, feedback, hint, noteOpen, answers, solved } = session.work
  // Session state outlives this component when the child visits another tab.
  const updateWork = <K extends keyof ExerciseWorkState>(key: K, update: ExerciseWorkState[K] | ((previous: ExerciseWorkState[K]) => ExerciseWorkState[K])) => {
    const value = typeof update === 'function' ? update(session.work[key]) : update
    store.setExerciseWork(key, value)
  }
  const setStepIndex = (value: number) => updateWork('stepIndex', value)
  const setFeedback = (update: (previous: FeedbackState | null) => FeedbackState | null) => updateWork('feedback', update)
  const setHint = (value: string | null) => updateWork('hint', value)
  const setSolved = (value: boolean[]) => updateWork('solved', value)

  const answerAreaRef = useRef<HTMLDivElement>(null)
  const [askingSkip, setAskingSkip] = useState(false)
  // Re-render when the pause before the next hint is over.
  const [, setHintTick] = useState(0)
  const hintWait = store.hintWaitMs()
  // A step with its own hints counts its own presses (a ladder's next rung starts at hint 1).
  const hintLevel = store.visibleHintLevel()
  useEffect(() => {
    if (hintWait <= 0) return
    const timer = setTimeout(() => setHintTick((n) => n + 1), hintWait + 50)
    return () => clearTimeout(timer)
  }, [hintWait, hintLevel])
  const step = exercise.steps[stepIndex]!
  const allSolved = solved.every(Boolean)
  const answer = answers[stepIndex]!

  // The answer field only carries an outcome while the message still
  // describes what is currently typed in *this* step.
  const liveOutcome: Outcome | null =
    feedback && !feedback.stale && feedback.stepId === step.id ? outcomeOf(feedback.validation) : null

  const focusAnswer = () => {
    const input = answerAreaRef.current?.querySelector('input')
    if (input instanceof HTMLInputElement) input.focus()
  }

  // Focus the answer input of the active step (keyboard + child flow), and
  // keep it in view without jumping the page around.
  useEffect(() => {
    const input = answerAreaRef.current?.querySelector('input')
    if (input instanceof HTMLInputElement) {
      input.focus()
      input.scrollIntoView({ block: 'nearest' })
    }
  }, [stepIndex])

  const setAnswer = (value: Answer) => {
    store.editAnswer(stepIndex, value)
    // A message always describes an answer that was *checked*. The moment the
    // learner edits, retire it: a message about this step fades to history, a
    // message about another step disappears rather than sit there looking live.
    setFeedback((prev) => {
      if (!prev) return prev
      if (prev.stepId !== step.id) return null
      return prev.stale ? prev : { ...prev, stale: true }
    })
  }

  const submit = () => {
    // A blank answer is checked too: the store answers "Vul eerst je antwoord
    // in" (and records nothing), which beats a dead button that explains
    // nothing. Unreadable input likewise never becomes wrong-math evidence.
    const validation = store.submitStepAnswer(step.id, answer, { checkpoint: false })
    const attempt = session.steps.find((r) => r.stepId === step.id)?.attemptCount ?? 0

    let advancedTo: number | null = null
    if (validation.isCorrect) {
      const nextSolved = solved.map((was, i) => (i === stepIndex ? true : was))
      const next = nextSolved.findIndex((s) => !s)
      advancedTo = next === -1 ? null : next
      setSolved(nextSolved)
      // A stale hint from the previous step would be confusing.
      setHint(null)
      if (advancedTo !== null) setStepIndex(advancedTo)
    }

    setFeedback((prev) => ({
      validation,
      stepId: step.id,
      seq: (prev?.seq ?? 0) + 1,
      attempt,
      advancedTo,
      stale: false,
    }))

    // Checking from the button moves focus off the input; put it back so a
    // retry is one keystroke away. A correct answer re-focuses via stepIndex.
    if (!validation.isCorrect) focusAnswer()
    // Include feedback/advancement in the same user action's checkpoint.
    store.persist()
  }

  const goToStep = (i: number) => {
    store.selectStep(i)
    setStepIndex(i)
    // Carrying another step's message across would read as feedback on this one.
    setFeedback((prev) => (prev && prev.stepId === exercise.steps[i]!.id ? prev : null))
    store.persist()
  }

  const requestHint = () => {
    setHint(store.requestHint({ checkpoint: false }))
    store.persist()
  }

  // Complete the item and present the next one; when the session target is
  // reached the store returns null and the app shell shows the summary.
  const finish = () => {
    store.completeExercise()
    store.nextExercise()
  }

  const skip = (reason: SkipReason) => {
    setAskingSkip(false)
    store.deferExercise(reason)
    store.nextExercise()
  }

  const skill = getSkill(exercise.primarySkillId)
  const target = store.sessionTargetItems
  const itemNumber = Math.min(store.sessionItemsDone + 1, target)
  const solutionVisible = hint !== null && hintLevel >= HINT_LADDER_LENGTH + 1
  const firstTryCount = session.steps.filter((r) => r.outcome === 'correct').length

  return (
    <div className={`exercise-view${store.practiceMode === 'blokken' ? ' theme-blokken' : ''}`}>
      <header className="exercise-header">
        <div className="session-progress">
          {store.practiceMode === 'tables' ? 'Tafels · ' : store.practiceMode === 'blokken' ? '🧱 Blokken · ' : ''}Opgave {itemNumber} van {target}
          <span className="progress-dots" aria-hidden>
            {Array.from({ length: target }, (_, i) => (
              <span
                key={i}
                className={`dot ${
                  i < store.sessionItemsDone ? 'full' : i === store.sessionItemsDone ? 'current' : ''
                }`}
              />
            ))}
          </span>
        </div>
        <span className="tier-badge">{TIER_LABELS[session.currentScaffold] ?? session.currentScaffold}</span>
        {store.lastSelectionExplanation && (
          <button
            type="button"
            className="selection-note"
            aria-expanded={noteOpen}
            onClick={() => updateWork('noteOpen', (v) => !v)}
          >
            {store.lastSelectionExplanation}
          </button>
        )}
        <button type="button" className="btn ghost small stop-button" onClick={() => store.endSession()}>
          Stoppen
        </button>
        {noteOpen && store.lastSelectionExplanation && (
          <p className="selection-note-full">{store.lastSelectionExplanation}</p>
        )}
      </header>

      <section className="exercise-card">
        <div className="exercise-visual">
          <h2 className="exercise-title">{skill.titleNl}</h2>
          <p className="exercise-instruction">{exercise.instructionNl}</p>

          {/* Keyed by step: a rung's own blocks start unbuilt. */}
          <ExerciseWidget key={step.widget ? step.id : 'exercise'} widget={visibleExerciseWidget(session, allSolved, stepIndex)} />
        </div>

        <div className="exercise-work">
          {!allSolved && (
            <div className="step-area">
              <ol className="step-list">
                {exercise.steps.map((s, i) => {
                  const navigable = solved[i] || i === stepIndex
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        className={`step ${i === stepIndex ? 'active' : ''} ${solved[i] ? 'solved' : ''}`}
                        disabled={!navigable}
                        aria-current={i === stepIndex ? 'step' : undefined}
                        onClick={() => {
                          if (navigable) goToStep(i)
                        }}
                      >
                        <span className="step-num" aria-hidden>
                          {solved[i] ? '✓' : i + 1}
                        </span>
                        <span className="step-prompt">{s.promptNl}</span>
                      </button>
                    </li>
                  )
                })}
              </ol>

              <div className="answer-area" ref={answerAreaRef}>
                <StepInput
                  step={step}
                  exercise={exercise}
                  value={answer}
                  outcome={liveOutcome}
                  onChange={setAnswer}
                  onSubmit={submit}
                />
                <button type="button" className="btn primary check-button" onClick={submit}>
                  Controleer
                </button>
              </div>

              {/* A live region that always exists: inserting the banner into a
                  standing region announces reliably, creating one may not. */}
              <div className="feedback-slot" role="status" aria-live="polite">
                {feedback && (
                  <FeedbackBanner key={feedback.seq} feedback={feedback} stepCount={exercise.steps.length} />
                )}
              </div>

              <div className="help-row">
                <button
                  type="button"
                  className="btn ghost hint-button"
                  onClick={requestHint}
                  disabled={solutionVisible || hintWait > 0}
                >
                  {hintWait > 0 && !solutionVisible ? '📖 Lees eerst de hint…' : hintButtonLabel(hintLevel, solutionVisible)}
                </button>
                <div className="hint-slot" aria-live="polite">
                  {hint && (
                    <div className="hint-box" key={hintLevel}>
                      <span className="hint-level">
                        {hintLevel > HINT_LADDER_LENGTH
                          ? 'Oplossing'
                          : `Hint ${hintLevel} van ${HINT_LADDER_LENGTH}`}
                      </span>
                      {hint}
                      {hintLevel > HINT_LADDER_LENGTH && (
                        <div className="hint-solution">Oplossing: {step.solutionNl}</div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {allSolved && (
            <div className="explanation">
              <p className="solved-banner" role="status">
                <span aria-hidden>✅</span> Opgelost!
                {firstTryCount === session.steps.length && ' Alles in één keer goed. 🌟'}
              </p>
              <h3>Uitleg</h3>
              <ul>
                {exercise.explanationNl.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
              <button type="button" className="btn primary big" onClick={finish}>
                {store.sessionItemsDone + 1 >= target ? 'Klaar! ✨' : 'Volgende opgave →'}
              </button>
            </div>
          )}

          {!allSolved && !askingSkip && (
            <footer className="exercise-footer">
              <button type="button" className="btn ghost" onClick={() => setAskingSkip(true)}>
                Deze overslaan
              </button>
              <span className="answer-kind">Antwoord: {describeAnswerType(step)}</span>
            </footer>
          )}

          {!allSolved && askingSkip && <SkipAsk onSkip={skip} onCancel={() => setAskingSkip(false)} />}
        </div>
      </section>
    </div>
  )
}

/** One check's result. Re-mounted per check, so its entrance always replays. */
function FeedbackBanner({ feedback, stepCount }: { feedback: FeedbackState; stepCount: number }) {
  const outcome = outcomeOf(feedback.validation)
  const icon = outcome === 'correct' ? '✅' : outcome === 'invalid' ? '✍️' : '💡'
  // Identical wording on a repeat check is indistinguishable without this:
  // the number changes even when the animation is switched off.
  const showAttempt = outcome === 'incorrect' && feedback.attempt >= 2

  return (
    <div className={`feedback ${outcome} ${feedback.stale ? 'stale' : ''}`}>
      <span className="feedback-icon" aria-hidden>
        {icon}
      </span>
      <span className="feedback-text">
        {feedback.validation.feedbackNl}
        {showAttempt && <span className="feedback-attempt"> · poging {feedback.attempt}</span>}
        {feedback.advancedTo !== null && (
          <span className="feedback-next">
            Nu stap {feedback.advancedTo + 1} van {stepCount}.
          </span>
        )}
      </span>
    </div>
  )
}

function hintButtonLabel(hintLevel: number, solutionVisible: boolean): string {
  if (solutionVisible) return '🔑 Antwoord staat hieronder'
  if (hintLevel >= HINT_LADDER_LENGTH) return '🔑 Laat het antwoord zien'
  if (hintLevel === 0) return '💡 Hint'
  return `💡 Nog een hint (${hintLevel} van ${HINT_LADDER_LENGTH})`
}

function describeAnswerType(step: GeneratedStep): string {
  switch (step.answerType.kind) {
    case 'integer':
      return step.answerType.unit ? `heel getal in ${step.answerType.unit}` : 'heel getal'
    case 'time':
      return 'digitale tijd (bijv. 08:20)'
    case 'money':
      return 'bedrag met komma (bijv. 4,50)'
    case 'quotient-remainder':
      return 'uitkomst en rest'
    case 'digits':
      return 'cijfers per plek'
    case 'choice':
      return 'kies een knop'
    case 'counts':
      return 'aantal per munt of briefje'
    default:
      return 'korte tekst'
  }
}

// ---- Typed answer inputs ----

export function StepInput({
  step,
  exercise,
  value,
  outcome,
  onChange,
  onSubmit,
}: {
  step: GeneratedStep
  exercise: GeneratedExercise
  value: Answer
  outcome: Outcome | null
  onChange: (v: Answer) => void
  onSubmit: () => void
}) {
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      onSubmit()
    }
  }
  // Carried by the field itself so the last check stays visible right where
  // the learner is looking, not only in the banner below.
  const mark = outcome ? ` checked-${outcome}` : ''

  switch (step.answerType.kind) {
    case 'choice': {
      // Buttons: the choice counts once she presses "Controleer" (or Enter),
      // like every other answer, so a mis-tap is never evidence.
      return (
        <div className="choice-inputs" role="radiogroup" aria-label="Kies je antwoord">
          {step.answerType.options.map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={value === option}
              className={`choice-option ${value === option ? `selected${mark}` : ''}`}
              onClick={() => onChange(option)}
              onKeyDown={onKeyDown}
            >
              {option}
            </button>
          ))}
        </div>
      )
    }
    case 'counts': {
      const map = (value && typeof value === 'object' ? value : {}) as Record<string, string | number>
      return (
        <div className="count-inputs">
          {step.answerType.labels.map((label) => (
            <label key={label} className="count-input">
              <span>{label}</span>
              <input
                className={mark.trim()}
                inputMode="numeric"
                value={String(map[label] ?? '')}
                onChange={(e) => onChange({ ...map, [label]: e.target.value })}
                onKeyDown={onKeyDown}
                aria-label={`Hoeveel van ${label}`}
              />
            </label>
          ))}
        </div>
      )
    }
    case 'digits': {
      const columns = (exercise.widget?.props.columns as string[]) ?? ['D', 'H', 'T', 'E']
      const map = (value as Record<string, string | number>) ?? {}
      return (
        <div className="digit-inputs">
          {columns.map((c) => (
            <label key={c} className="digit-input">
              <span>{c}</span>
              <input
                className={mark.trim()}
                inputMode="numeric"
                maxLength={1}
                value={String(map[c] ?? '')}
                onChange={(e) => onChange({ ...map, [c]: e.target.value })}
                onKeyDown={onKeyDown}
                aria-label={`Cijfer op plek ${c}`}
              />
            </label>
          ))}
        </div>
      )
    }
    case 'quotient-remainder': {
      const map = (value as Record<string, string | number>) ?? {}
      return (
        <div className="qr-inputs">
          <label>
            {step.answerType.quotientUnit ?? 'Uitkomst'}{' '}
            <input
              className={mark.trim()}
              inputMode="numeric"
              value={String(map.quotient ?? '')}
              onChange={(e) => onChange({ ...map, quotient: e.target.value })}
              onKeyDown={onKeyDown}
              aria-label={step.answerType.quotientUnit ?? 'Uitkomst'}
            />
          </label>
          <label>
            rest{' '}
            <input
              className={mark.trim()}
              inputMode="numeric"
              value={String(map.remainder ?? '')}
              onChange={(e) => onChange({ ...map, remainder: e.target.value })}
              onKeyDown={onKeyDown}
              aria-label="Rest"
            />
          </label>
        </div>
      )
    }
    default: {
      const kind: AnswerType['kind'] = step.answerType.kind
      return (
        <input
          className={`answer-input${mark}`}
          type="text"
          inputMode={kind === 'integer' ? 'numeric' : 'text'}
          placeholder={placeholderFor(step)}
          value={String(value)}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          aria-label="Jouw antwoord"
        />
      )
    }
  }
}

function placeholderFor(step: GeneratedStep): string {
  switch (step.answerType.kind) {
    case 'time':
      return '08:20'
    case 'money':
      return '4,50'
    case 'quotient-remainder':
      return ''
    default:
      return 'Jouw antwoord…'
  }
}


/** Independent facts hide the model; help and feedback restore the full array.
 *  A step with its own picture (a blokken rung, Blokkie's question) shows it. */
export function visibleExerciseWidget(session: ExerciseSessionState, solved: boolean, stepIndex = session.work.stepIndex) {
  const step = session.exercise.steps[stepIndex]
  if (step?.widget) {
    const stepSolved = solved || session.work.solved[stepIndex] === true
    const helped = step.hintsNl?.length ? (session.stepHintLevels?.[step.id] ?? 0) > 0 : session.hintLevel > 0
    return stepWidget(step.widget, stepSolved, helped)
  }
  const widget = session.exercise.widget
  if (widget?.type !== 'multiplication-array') return widget
  const helpVisible = session.hintLevel > 0 || solved
  if (helpVisible) return { ...widget, props: { ...widget.props, mode: 'array' } }
  if (session.currentScaffold === 'S2' || session.currentScaffold === 'S3') return null
  return widget
}

/** Blocks: a loose pile can be built after a hint, and a solved rung shows its towers and rest.
 *  Blokkie smiles once it has been explained. */
function stepWidget(widget: WidgetSpec, solved: boolean, helped: boolean): WidgetSpec {
  if (widget.type === 'block-towers' && solved) return { ...widget, props: { ...widget.props, mode: 'built' } }
  // Table strip and fact family: hidden until help, then open; a solved step shows its answer.
  if (widget.type === 'times-strip' || widget.type === 'fact-family') {
    if (solved) return { ...widget, props: { ...widget.props, mode: 'solved' } }
    if (helped && widget.props.mode === 'hidden') return { ...widget, props: { ...widget.props, mode: 'open' } }
  }
  // Cijferend delen: a solved chunk is written down; the solved total shows the answer.
  if (widget.type === 'column-division' && solved) {
    const total = widget.props.total as number
    const size = widget.props.size as number
    const shown = (widget.props.shown as number) + 1
    const q = Math.floor(total / size)
    const parts = [100, 10, 1].filter((p) => q >= p && Math.floor(q / p) % 10 > 0).length
    return { ...widget, props: { ...widget.props, shown: Math.min(shown, parts), done: shown > parts } }
  }
  if (widget.type === 'blokkie' && solved) {
    return { ...widget, props: { ...widget.props, happy: true, say: widget.props.thanks ?? widget.props.say } }
  }
  return widget
}
