import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { LIMITS, type ProjectShape } from '../../../src/shared/api';
import { EVENT_TYPE, YEARS_SCALE } from '../../../src/shared/project-shape';
import { BOARD_PATH } from '../board';
import { withTransition } from '../motion';
import { PLANS_PATH } from '../plans';
import { clearProjectStart, keepProjectStart, projectStart, startProject, usePlans, type ProjectStart } from '../plans-store';
import { KindField, PartsField, PurposeField, ShapeSummary, SizeFields } from '../parts/ShapeFields';
import { Link, navigate } from '../router';

const STEPS = ['Idea', 'Kind', 'Size', 'Purpose', 'Pieces'] as const;

export function StartProjectPage() {
  const { plans } = usePlans();
  const [draft, setDraft] = useState(projectStart);
  const [step, setStep] = useState(0);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const ideas = plans?.ideas ?? [];
  const chosen = ideas.filter((idea) => draft.ideaIds.includes(idea.id));
  const title = draft.title.trim() !== '' ? draft.title : (chosen[0]?.title ?? '').slice(0, LIMITS.projectTitle);
  const years = draft.shape.scale === YEARS_SCALE;

  function set(change: Partial<ProjectStart>): void {
    const changed = { ...draft, ...change };
    keepProjectStart(changed);
    setDraft(changed);
    setStatus('');
  }

  const setShape = (shape: ProjectShape): void => set({ shape });
  const go = (to: number): void => void withTransition(() => setStep(to));

  async function start(): Promise<void> {
    if (title === '') {
      setStep(0);
      return setStatus('Give it a name or choose an idea first.');
    }
    setBusy(true);
    const id = await startProject({ title, goal: draft.goal, eventDate: draft.eventDate, ideaIds: chosen.map((idea) => idea.id), shape: draft.shape, longTerm: years && draft.longTerm });
    setBusy(false);
    if (id === null) return setStatus('The project was not started. Try again.');
    clearProjectStart();
    navigate(BOARD_PATH(id));
  }

  const pages: ComponentChildren[] = [
    <>
      <div class="field">
        <label for="start-title">What do you want to call it? A working name is fine.</label>
        <input id="start-title" type="text" maxLength={LIMITS.projectTitle} placeholder={chosen[0]?.title ?? ''} value={draft.title} onInput={(event) => set({ title: event.currentTarget.value })} />
      </div>
      {ideas.length > 0 && (
        <fieldset class="shape-group">
          <legend>Which of your ideas go into it? Choose any.</legend>
          <div class="shape-options">
            {ideas.map((idea) => (
              <button
                key={idea.id}
                type="button"
                class="shape-option"
                aria-pressed={draft.ideaIds.includes(idea.id)}
                data-hint={draft.ideaIds.includes(idea.id) ? 'Takes this idea out' : 'Brings this idea in, with its notes'}
                onClick={() => set({ ideaIds: draft.ideaIds.includes(idea.id) ? draft.ideaIds.filter((id) => id !== idea.id) : [...draft.ideaIds, idea.id].slice(-LIMITS.ideasPerBuild) })}
              >
                <span class="shape-option-label">{idea.title}</span>
              </button>
            ))}
          </div>
        </fieldset>
      )}
    </>,
    <>
      <KindField shape={draft.shape} onChange={setShape} />
      {draft.shape.type === EVENT_TYPE && (
        <div class="field">
          <label for="start-date">Date (optional)</label>
          <input id="start-date" type="date" value={draft.eventDate} onInput={(event) => set({ eventDate: event.currentTarget.value })} />
        </div>
      )}
    </>,
    <>
      <SizeFields shape={draft.shape} onChange={setShape} />
      {years && (
        <label class="item-check shape-years">
          <input type="checkbox" checked={draft.longTerm} onChange={(event) => set({ longTerm: event.currentTarget.checked })} />
          <span>Also start a long-term plan, with this project as its first step</span>
        </label>
      )}
    </>,
    <>
      <PurposeField shape={draft.shape} onChange={setShape} />
      <div class="field">
        <label for="start-goal">In your own words, why do this?</label>
        <textarea id="start-goal" rows={4} maxLength={LIMITS.projectGoal} value={draft.goal} onInput={(event) => set({ goal: event.currentTarget.value })} />
      </div>
    </>,
    <PartsField shape={draft.shape} onChange={setShape} />,
  ];

  return (
    <div class="workspace">
      <header class="workspace-head project-head">
        <Link class="button button-small project-back" href="/workspace">
          Back to the workspace
        </Link>
        <span class="arrows-mark" aria-hidden="true" />
        <h1 class="workspace-title">Start a project</h1>
        <p class="project-goal">Answer what you know and skip the rest. Everything here can change later.</p>
      </header>
      <main class="workspace-grid start-grid" id="content">
        <div class="start-steps" role="group" aria-label="Questions">
          {STEPS.map((label, index) => (
            <button key={label} type="button" class="start-step" aria-current={index === step ? 'step' : undefined} data-hint="Opens this question" onClick={() => go(index)}>
              {label}
            </button>
          ))}
        </div>
        <section class="plate workspace-plate start-question" aria-label={STEPS[step]}>
          {pages[step]}
          <div class="item-actions start-turn">
            {step > 0 && (
              <button data-hint="Goes to the question before" class="button" type="button" onClick={() => go(step - 1)}>
                Back
              </button>
            )}
            {step < STEPS.length - 1 && (
              <button data-hint="Goes to the next question. An answer can be left out" class="button button-solid" type="button" onClick={() => go(step + 1)}>
                Next
              </button>
            )}
          </div>
        </section>
        <aside class="plate workspace-plate start-so-far" aria-label="The project so far">
          <h2>{title === '' ? 'No name yet' : title}</h2>
          {draft.goal.trim() !== '' && <p class="project-goal">{draft.goal}</p>}
          {chosen.length > 0 && <p class="shape-line">Built from: {chosen.map((idea) => idea.title).join(', ')}</p>}
          <ShapeSummary shape={draft.shape} />
          <p class="form-status" role="status">
            {status}
          </p>
          <button data-hint="Starts the project with what is here and opens it on the desk" class="button button-solid" type="button" disabled={busy} onClick={() => void start()}>
            Start it
          </button>
          <Link class="button button-small" href={PLANS_PATH}>
            Ideas and long-term plans
          </Link>
        </aside>
      </main>
    </div>
  );
}
