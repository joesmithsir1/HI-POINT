import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { LIMITS, type ProjectShape } from '../../../src/shared/api';
import { EVENT_TYPE, isShaped, YEARS_SCALE } from '../../../src/shared/project-shape';
import { withTransition } from '../motion';
import { clearProjectStart, keepProjectStart, projectStart, startProject, usePlans, type ProjectStart } from '../plans-store';
import { KindField, LengthField, PartsField, PurposeField, ReachField, ShapeSummary } from '../parts/ShapeFields';
import { Link, navigate } from '../router';
import { keepBrought, pictureToProject, readBrought, wordsToProject, type Brought } from '../save-store';

const QUESTIONS = ['What it is', 'Kind', 'Length', 'Reach', 'Purpose', 'Why', 'What goes into it', 'Saved ideas'] as const;

async function putBrought(projectId: number, brought: Brought): Promise<void> {
  if (brought.pictureId !== null) await pictureToProject(projectId, brought.pictureId, brought.title);
  else if (brought.item !== null) await wordsToProject(projectId, brought.item);
  keepBrought(null);
}

export function StartProjectPage() {
  const { plans } = usePlans();
  const [draft, setDraft] = useState(projectStart);
  const [step, setStep] = useState(0);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [brought, setBrought] = useState(readBrought);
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
      return setStatus('Say what you want to do first. A few words is enough.');
    }
    setBusy(true);
    const id = await startProject({ title, goal: draft.goal, eventDate: draft.eventDate, ideaIds: chosen.map((idea) => idea.id), shape: draft.shape, longTerm: years && draft.longTerm });
    setBusy(false);
    if (id === null) return setStatus('The project was not started. Try again.');
    if (brought !== null) await putBrought(id, brought);
    clearProjectStart();
    navigate(`/workspace/projects/${id}`);
  }

  const pages: ComponentChildren[] = [
    <form
      class="start-first"
      onSubmit={(event) => {
        event.preventDefault();
        go(1);
      }}
    >
      <label for="start-title">What do you want to do?</label>
      <input id="start-title" type="text" autocomplete="off" maxLength={LIMITS.projectTitle} placeholder={chosen[0]?.title ?? 'A few words is enough'} value={draft.title} onInput={(event) => set({ title: event.currentTarget.value })} />
    </form>,
    <>
      <KindField shape={draft.shape} onChange={setShape} />
      {draft.shape.type === EVENT_TYPE && (
        <div class="field">
          <label for="start-date">Date, if there is one</label>
          <input id="start-date" type="date" value={draft.eventDate} onInput={(event) => set({ eventDate: event.currentTarget.value })} />
        </div>
      )}
    </>,
    <>
      <LengthField shape={draft.shape} onChange={setShape} />
      {years && (
        <label class="item-check shape-years">
          <input type="checkbox" checked={draft.longTerm} onChange={(event) => set({ longTerm: event.currentTarget.checked })} />
          <span>Also start a long-term plan, with this project as its first step</span>
        </label>
      )}
    </>,
    <ReachField shape={draft.shape} onChange={setShape} />,
    <PurposeField shape={draft.shape} onChange={setShape} />,
    <div class="start-first">
      <label for="start-goal">In your own words, why do this?</label>
      <textarea id="start-goal" rows={4} maxLength={LIMITS.projectGoal} value={draft.goal} onInput={(event) => set({ goal: event.currentTarget.value })} />
    </div>,
    <PartsField shape={draft.shape} onChange={setShape} />,
    <div class="start-first">
      <label for="start-idea">Does an idea you saved belong in it?</label>
      <select
        id="start-idea"
        class="plan-add"
        value=""
        onChange={(event) => {
          const id = Number(event.currentTarget.value);
          if (id > 0) set({ ideaIds: [...draft.ideaIds, id].slice(-LIMITS.ideasPerBuild) });
          event.currentTarget.value = '';
        }}
      >
        <option value="">Choose a saved idea</option>
        {ideas
          .filter((idea) => !draft.ideaIds.includes(idea.id))
          .map((idea) => (
            <option key={idea.id} value={idea.id}>
              {idea.title}
            </option>
          ))}
      </select>
      {chosen.length > 0 && (
        <ul class="start-ideas">
          {chosen.map((idea) => (
            <li key={idea.id}>
              {idea.title}
              <button type="button" data-hint="Takes this idea out" aria-label={`Take out: ${idea.title}`} onClick={() => set({ ideaIds: draft.ideaIds.filter((id) => id !== idea.id) })}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>,
  ].slice(0, ideas.length > 0 ? QUESTIONS.length : QUESTIONS.length - 1);

  const last = pages.length - 1;
  const begun = title !== '' || draft.goal.trim() !== '' || isShaped(draft.shape);
  const starter = (solid: boolean) => (
    <button data-hint="Starts the project with what is here and opens it" class={`button${solid ? ' button-solid' : ''}`} type="button" disabled={busy} onClick={() => void start()}>
      Start it
    </button>
  );

  return (
    <div class="workspace">
      <header class="workspace-head project-head">
        <Link class="button button-small project-back" href="/workspace">
          Back to the workspace
        </Link>
        <span class="arrows-mark" aria-hidden="true" />
        <h1 class="workspace-title">Start a project</h1>
        <p class="project-goal">One question at a time. Skip anything. It can all change later.</p>
      </header>
      <main class="workspace-grid start-grid" id="content">
        <section class="plate workspace-plate start-question" aria-label={QUESTIONS[step]}>
          <div class="start-steps" role="group" aria-label={`Question ${step + 1} of ${pages.length}`}>
            {pages.map((_page, index) => (
              <button key={QUESTIONS[index]} type="button" class="start-step" aria-label={QUESTIONS[index]} aria-current={index === step ? 'step' : undefined} data-hint={QUESTIONS[index]} data-passed={index < step ? '' : undefined} onClick={() => go(index)} />
            ))}
          </div>
          <div class="start-page" key={step}>
            {pages[step]}
          </div>
          <div class="item-actions start-turn">
            {step > 0 && (
              <button data-hint="Goes to the question before" class="button" type="button" onClick={() => go(step - 1)}>
                Back
              </button>
            )}
            {step < last ? (
              <button data-hint="Goes to the next question. An answer can be left out" class="button button-solid" type="button" onClick={() => go(step + 1)}>
                Next
              </button>
            ) : (
              starter(true)
            )}
          </div>
          <p class="form-status" role="status">
            {status}
          </p>
          {brought !== null && (
            <p class="shape-line start-brought">
              Goes in it: {brought.title}
              <button
                class="button button-small"
                type="button"
                data-hint="Starts the project without it"
                onClick={() => {
                  keepBrought(null);
                  setBrought(null);
                }}
              >
                Leave it out
              </button>
            </p>
          )}
        </section>
        {step > 0 && begun && (
          <aside class="plate workspace-plate start-so-far" aria-label="The project so far">
            <h2>{title === '' ? 'No name yet' : title}</h2>
            {draft.goal.trim() !== '' && <p class="project-goal">{draft.goal}</p>}
            <ShapeSummary shape={draft.shape} />
            {chosen.length > 0 && <p class="shape-line">Built from: {chosen.map((idea) => idea.title).join(', ')}</p>}
            {step < last && starter(false)}
          </aside>
        )}
      </main>
    </div>
  );
}
