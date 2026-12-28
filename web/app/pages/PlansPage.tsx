import { useState } from 'preact/hooks';
import { LIMITS, type LongPlan, type OwnIdea, type PlanItem, type Plans, type PlanStep, type ProjectSummary } from '../../../src/shared/api';
import { progress } from '../cycle';
import { ConfirmButton } from '../parts/ConfirmButton';
import { addable, ideaPlaces, linksIn, sortedIdeas, START_PATH } from '../plans';
import { addToProject, beginProjectWith, changePlans, usePlans } from '../plans-store';
import { useProjects } from '../projects-store';
import { Link, navigate } from '../router';
import { AddRow } from './ProjectPage';

interface Held {
  plans: Plans;
  projects: ProjectSummary[];
}

function startWith(ideaIds: number[]): void {
  beginProjectWith(ideaIds);
  navigate(START_PATH);
}

function StepItem({ item, plans, projects }: Held & { item: PlanItem }) {
  const project = item.projectId === null ? undefined : projects.find((entry) => entry.id === item.projectId);
  const idea = item.ideaId === null ? undefined : plans.ideas.find((entry) => entry.id === item.ideaId);
  const title = project?.title ?? idea?.title;
  if (title === undefined) return null;
  const tally = project === undefined ? null : progress(project.tasksDone, project.tasksTotal);
  return (
    <li class={project === undefined ? 'plan-idea' : 'plan-project'}>
      {project === undefined ? (
        <p>{title}</p>
      ) : (
        <Link class="plan-project-link" href={`/workspace/projects/${project.id}`} hint="Opens this project">
          <span class="project-kind">{project.kind === 'event' ? 'Event' : 'Project'}</span>
          <span class="plan-project-title">{title}</span>
        </Link>
      )}
      {tally !== null && project!.tasksTotal > 0 && (
        <div class="progress-row">
          <progress max={100} value={tally.percent} aria-label={`Tasks done in ${title}`} />
          <span>{tally.label}</span>
        </div>
      )}
      <button class="plan-take-off" type="button" data-hint="Takes this off the step. It is not deleted" aria-label={`Take off this step: ${title}`} onClick={() => void changePlans('DELETE', `/items/${item.id}`)}>
        ×
      </button>
    </li>
  );
}

function StepSettings({ step, first, last, onDone }: { step: PlanStep; first: boolean; last: boolean; onDone: () => void }) {
  const [title, setTitle] = useState(step.title);
  const [period, setPeriod] = useState(step.period);
  const [status, setStatus] = useState('');

  async function save(event: Event): Promise<void> {
    event.preventDefault();
    if (title.trim() === '') return setStatus('Enter a name for this step.');
    if (await changePlans('PATCH', `/steps/${step.id}`, { title, period })) onDone();
    else setStatus('This was not saved. Try again.');
  }

  return (
    <form class="plan-step-form" onSubmit={(event) => void save(event)}>
      <div class="field">
        <label for={`step-title-${step.id}`}>Step</label>
        <input id={`step-title-${step.id}`} type="text" maxLength={LIMITS.projectTitle} value={title} onInput={(event) => setTitle(event.currentTarget.value)} />
      </div>
      <div class="field">
        <label for={`step-period-${step.id}`}>When</label>
        <input id={`step-period-${step.id}`} type="text" maxLength={LIMITS.planPeriod} value={period} onInput={(event) => setPeriod(event.currentTarget.value)} />
      </div>
      <p class="form-status" role="status">
        {status}
      </p>
      <div class="item-actions">
        <button data-hint="Saves this step" class="button button-small button-solid" type="submit">
          Save
        </button>
        <button data-hint="Moves this step one earlier" class="button button-small" type="button" disabled={first} onClick={() => void changePlans('PATCH', `/steps/${step.id}`, { move: 'earlier' })}>
          Earlier
        </button>
        <button data-hint="Moves this step one later" class="button button-small" type="button" disabled={last} onClick={() => void changePlans('PATCH', `/steps/${step.id}`, { move: 'later' })}>
          Later
        </button>
        <ConfirmButton label="Remove step" confirmLabel="Confirm remove" describes={step.title} onConfirm={() => void changePlans('DELETE', `/steps/${step.id}`)} />
      </div>
    </form>
  );
}

function Step({ plan, step, index, plans, projects }: Held & { plan: LongPlan; step: PlanStep; index: number }) {
  const [open, setOpen] = useState(false);
  const choices = addable(plans, projects, step);

  function put(value: string): void {
    const [kind, id] = value.split(':');
    if (id === undefined) return;
    void changePlans('POST', `/steps/${step.id}/items`, kind === 'idea' ? { ideaId: Number(id) } : { projectId: Number(id) });
  }

  return (
    <li class="plan-step" style={{ '--rise': String(plan.steps.length - 1 - index) }}>
      <div class="plan-step-head">
        {step.period !== '' && <p class="plan-period">{step.period}</p>}
        <h3>{step.title}</h3>
      </div>
      <ul class="plan-items">
        {step.items.map((item) => (
          <StepItem key={item.id} item={item} plans={plans} projects={projects} />
        ))}
      </ul>
      <label class="visually-hidden" for={`step-add-${step.id}`}>
        Add to {step.title}
      </label>
      <select
        id={`step-add-${step.id}`}
        class="plan-add"
        value=""
        onChange={(event) => {
          put(event.currentTarget.value);
          event.currentTarget.value = '';
        }}
      >
        <option value="">Add to this step</option>
        <optgroup label="Ideas">
          {choices.ideas.map((idea) => (
            <option key={idea.id} value={`idea:${idea.id}`}>
              {idea.title}
            </option>
          ))}
        </optgroup>
        <optgroup label="Projects">
          {choices.projects.map((project) => (
            <option key={project.id} value={`project:${project.id}`}>
              {project.title}
            </option>
          ))}
        </optgroup>
      </select>
      <button data-hint="Renames, moves or removes this step" class="plan-change" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Close' : 'Change step'}
      </button>
      {open && <StepSettings key={`${step.title}:${step.period}`} step={step} first={index === 0} last={index === plan.steps.length - 1} onDone={() => setOpen(false)} />}
    </li>
  );
}

function PlanSettings({ plan, onDone }: { plan: LongPlan; onDone: () => void }) {
  const [title, setTitle] = useState(plan.title);
  const [goal, setGoal] = useState(plan.goal);
  const [status, setStatus] = useState('');

  async function save(event: Event): Promise<void> {
    event.preventDefault();
    if (title.trim() === '') return setStatus('Enter a name for this plan.');
    if (await changePlans('PATCH', `/${plan.id}`, { title, goal })) onDone();
    else setStatus('This was not saved. Try again.');
  }

  return (
    <form class="plan-form" onSubmit={(event) => void save(event)}>
      <div class="field">
        <label for={`plan-title-${plan.id}`}>Plan</label>
        <input id={`plan-title-${plan.id}`} type="text" maxLength={LIMITS.projectTitle} value={title} onInput={(event) => setTitle(event.currentTarget.value)} />
      </div>
      <div class="field">
        <label for={`plan-goal-${plan.id}`}>Where it is going</label>
        <textarea id={`plan-goal-${plan.id}`} rows={3} maxLength={LIMITS.projectGoal} value={goal} onInput={(event) => setGoal(event.currentTarget.value)} />
      </div>
      <p class="form-status" role="status">
        {status}
      </p>
      <div class="item-actions">
        <button data-hint="Saves the name and where it is going" class="button button-small button-solid" type="submit">
          Save
        </button>
        <ConfirmButton label="Remove plan" confirmLabel="Confirm remove. Ideas and projects stay" describes={plan.title} onConfirm={() => void changePlans('DELETE', `/${plan.id}`)} />
      </div>
    </form>
  );
}

function PlanPlate({ plan, plans, projects }: Held & { plan: LongPlan }) {
  const [open, setOpen] = useState(false);
  return (
    <section class="plate workspace-plate long-plan" aria-labelledby={`plan-${plan.id}`}>
      <div class="plan-top">
        <div>
          <h2 id={`plan-${plan.id}`}>{plan.title}</h2>
          {plan.goal !== '' && !open && <p class="plan-goal">{plan.goal}</p>}
        </div>
        <button data-hint="Changes the name, or removes this plan" class="button button-small" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Close' : 'Change plan'}
        </button>
      </div>
      {open && <PlanSettings plan={plan} onDone={() => setOpen(false)} />}
      {plan.steps.length > 0 && (
        <ol class="plan-steps">
          {plan.steps.map((step, index) => (
            <Step key={step.id} plan={plan} step={step} index={index} plans={plans} projects={projects} />
          ))}
        </ol>
      )}
      {plan.steps.length < LIMITS.stepsPerPlan && (
        <AddRow id={`plan-step-${plan.id}`} label={plan.steps.length === 0 ? 'The first step' : 'The next step'} max={LIMITS.projectTitle} button="Add step" onAdd={(title) => changePlans('POST', `/${plan.id}/steps`, { title })} />
      )}
    </section>
  );
}

function IdeaCard({ idea, chosen, onChoose, plans, projects }: Held & { idea: OwnIdea; chosen: boolean; onChoose: () => void }) {
  const [title, setTitle] = useState(idea.title);
  const [note, setNote] = useState(idea.note);
  const [status, setStatus] = useState('');
  const uses = [
    ...projects.filter((project) => idea.projectIds.includes(project.id)).map((project) => project.title),
    ...ideaPlaces(plans.plans, idea.id).map(({ plan, step }) => `${plan.title}: ${step.title}`),
  ];

  async function save(): Promise<void> {
    if (title.trim() === '') return setStatus('Enter the idea.');
    setStatus((await changePlans('PATCH', `/ideas/${idea.id}`, { title, note })) ? 'Saved.' : 'This was not saved. Try again.');
  }

  return (
    <li class={`own-idea${chosen ? ' is-chosen' : ''}`}>
      <input type="checkbox" checked={chosen} aria-label={`Choose: ${idea.title}`} data-hint="Choose one or more ideas to build a project from" onChange={onChoose} />
      <details class="company-more">
        <summary>
          <span class="own-idea-title">{idea.title}</span>
          <span class="company-more-mark" aria-hidden="true" />
        </summary>
        <div class="field">
          <label for={`idea-title-${idea.id}`}>Idea</label>
          <input id={`idea-title-${idea.id}`} type="text" maxLength={LIMITS.ownIdeaTitle} value={title} onInput={(event) => setTitle(event.currentTarget.value)} />
        </div>
        <div class="field">
          <label for={`idea-note-${idea.id}`}>Notes</label>
          <textarea id={`idea-note-${idea.id}`} rows={note.length > 400 ? 14 : 5} maxLength={LIMITS.sectionBody} value={note} onInput={(event) => setNote(event.currentTarget.value)} />
        </div>
        {linksIn(idea.note).length > 0 && (
          <ul class="own-idea-links">
            {linksIn(idea.note).map((link) => (
              <li key={link}>
                <a href={link} target="_blank" rel="noreferrer">
                  {new URL(link).hostname.replace(/^www\./, '')}
                </a>
              </li>
            ))}
          </ul>
        )}
        <p class="form-status" role="status">
          {status}
        </p>
        <div class="item-actions">
          <button data-hint="Saves this idea and its notes" class="button button-small button-solid" type="button" disabled={title === idea.title && note === idea.note} onClick={() => void save()}>
            Save
          </button>
          <button data-hint="Starts a project with this idea and its notes in it" class="button button-small" type="button" onClick={() => startWith([idea.id])}>
            Start a project
          </button>
          <ConfirmButton label="Remove" confirmLabel="Confirm remove" describes={idea.title} onConfirm={() => void changePlans('DELETE', `/ideas/${idea.id}`)} />
        </div>
      </details>
      {uses.length > 0 && <p class="own-idea-uses">In {uses.join(', ')}</p>}
    </li>
  );
}

function Ideas({ plans, projects }: Held) {
  const [picked, setPicked] = useState<number[]>([]);
  const [status, setStatus] = useState('');
  const { loose, used } = sortedIdeas(plans);
  const chosen = picked.filter((id) => plans.ideas.some((idea) => idea.id === id));
  const toggle = (id: number): void => setPicked(chosen.includes(id) ? chosen.filter((held) => held !== id) : [...chosen, id].slice(-LIMITS.ideasPerBuild));

  async function join(value: string): Promise<void> {
    if (value === '') return;
    const project = projects.find((entry) => entry.id === Number(value));
    if ((await addToProject(chosen, Number(value))) === null) return setStatus('The ideas were not added. Try again.');
    setPicked([]);
    setStatus(`Added to ${project?.title ?? 'the project'}.`);
  }

  const cards = (ideas: OwnIdea[]) => (
    <ul class="own-ideas">
      {ideas.map((idea) => (
        <IdeaCard key={idea.id} idea={idea} chosen={chosen.includes(idea.id)} onChoose={() => toggle(idea.id)} plans={plans} projects={projects} />
      ))}
    </ul>
  );

  return (
    <section class="plate workspace-plate" aria-labelledby="own-ideas">
      <h2 id="own-ideas">Ideas</h2>
      <p class="basis">Each one stands on its own. Tick one or more to build a project from them.</p>
      <AddRow id="own-idea-new" label="A new idea" max={LIMITS.ownIdeaTitle} button="Add idea" onAdd={(title) => changePlans('POST', '/ideas', { title })} />
      {chosen.length > 0 && (
        <div class="idea-bar">
          <p>{chosen.length === 1 ? '1 idea chosen' : `${chosen.length} ideas chosen`}</p>
          <button data-hint="Helps you decide what kind of project it is, how big, why, and what goes into it" class="button button-small button-solid" type="button" onClick={() => startWith(chosen)}>
            Start a project
          </button>
          <label class="visually-hidden" for="idea-join">
            Add to a project you have
          </label>
          <select
            id="idea-join"
            class="plan-add"
            value=""
            onChange={(event) => {
              void join(event.currentTarget.value);
              event.currentTarget.value = '';
            }}
          >
            <option value="">Add to a project</option>
            {projects
              .filter((project) => !project.archived)
              .map((project) => (
                <option key={project.id} value={project.id}>
                  {project.title}
                </option>
              ))}
          </select>
        </div>
      )}
      <p class="form-status" role="status">
        {status}
      </p>
      {cards(loose)}
      {used.length > 0 && (
        <details class="company-more used-ideas" open={loose.length === 0}>
          <summary>
            <span class="company-more-mark" aria-hidden="true" />
            Ideas in a project or a plan: {used.length}
          </summary>
          {cards(used)}
        </details>
      )}
    </section>
  );
}

export function PlansPage() {
  const { plans, failed } = usePlans();
  const projects = useProjects() ?? [];

  return (
    <div class="workspace">
      <header class="workspace-head project-head">
        <Link class="button button-small project-back" href="/workspace">
          Back to the workspace
        </Link>
        <span class="arrows-mark" aria-hidden="true" />
        <h1 class="workspace-title">Plans</h1>
        <p class="project-goal">Ideas become projects. Projects become steps in something bigger.</p>
        <Link class="button button-solid plans-start" href={START_PATH} hint="Helps you decide what kind of project it is, how big, why, and what goes into it">
          Start a project
        </Link>
      </header>
      <main class="workspace-grid plans-grid" id="content">
        {plans === null ? (
          <p class="basis project-loading" role="status">
            {failed ? 'Your plans did not load. Check the connection and open this page again.' : 'Loading your plans'}
          </p>
        ) : (
          <>
            {plans.plans.map((plan) => (
              <PlanPlate key={plan.id} plan={plan} plans={plans} projects={projects} />
            ))}
            <Ideas plans={plans} projects={projects} />
            <section class="plate workspace-plate" aria-labelledby="new-plan">
              <h2 id="new-plan">Start a long-term plan</h2>
              <p class="basis">A plan is a set of steps, each one bigger than the last. A step holds ideas and whole projects, and it can take years.</p>
              <AddRow id="plan-new" label="What the plan is about" max={LIMITS.projectTitle} button="Start plan" onAdd={(title) => changePlans('POST', '', { title })} />
            </section>
          </>
        )}
      </main>
    </div>
  );
}
