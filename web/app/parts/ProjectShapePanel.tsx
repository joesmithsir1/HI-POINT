import { useState } from 'preact/hooks';
import type { Project, ProjectShape } from '../../../src/shared/api';
import { EMPTY_SHAPE, isShaped } from '../../../src/shared/project-shape';
import { centralDate } from '../../shared/central-time';
import type { Change } from '../pages/ProjectPage';
import { projectPlaces, PLANS_PATH, builtFrom } from '../plans';
import { usePlans } from '../plans-store';
import { Link } from '../router';
import { KindField, LengthField, PartsField, PurposeField, ReachField, ShapeSummary } from './ShapeFields';

export function ProjectShapePanel({ project, change }: { project: Project; change: Change }) {
  const { plans } = usePlans();
  const [draft, setDraft] = useState<ProjectShape | null>(null);
  const [status, setStatus] = useState('');
  const shape = project.shape ?? EMPTY_SHAPE;
  const places = plans === null ? [] : projectPlaces(plans.plans, project.id);
  const from = plans === null ? [] : builtFrom(plans.ideas, project.id);

  async function save(): Promise<void> {
    if (draft === null) return;
    if (await change('POST', '/shape', draft)) {
      setDraft(null);
      setStatus('');
    } else setStatus('This was not saved. Try again.');
  }

  return (
    <section class="plate workspace-plate project-shape">
      <h2>What this project is</h2>
      {draft === null ? (
        <>
          {isShaped(shape) ? <ShapeSummary shape={shape} /> : <p class="basis">Not decided yet: its kind, its size, what it is for and what goes into it.</p>}
          {from.length > 0 && <p class="shape-line">Built from: {from.join(', ')}</p>}
          {places.map(({ plan, step }) => (
            <p class="shape-line" key={plan.id}>
              Part of{' '}
              <Link href={PLANS_PATH}>
                {plan.title}: {step.title}
              </Link>
            </p>
          ))}
          <button data-hint="Changes the kind, the size, the purpose and the pieces of this project" class="button button-small" type="button" onClick={() => setDraft(shape)}>
            {isShaped(shape) ? 'Change it' : 'Decide'}
          </button>
          {project.shapeChanges.length > 1 && (
            <details class="company-more shape-history">
              <summary>
                <span class="company-more-mark" aria-hidden="true" />
                How it has grown
              </summary>
              <ol>
                {project.shapeChanges.map((entry) => (
                  <li key={entry.id}>
                    <span class="item-meta item-meta-flush">
                      {centralDate(entry.changedAt)}, {entry.changedBy}
                    </span>
                    {entry.text.split('\n').map((line) => (
                      <p key={line}>{line}</p>
                    ))}
                  </li>
                ))}
              </ol>
            </details>
          )}
        </>
      ) : (
        <>
          <p class="basis">A new piece adds a page to the plan. Taking one out removes its page only if nothing was written on it.</p>
          <KindField shape={draft} onChange={setDraft} />
          <LengthField shape={draft} onChange={setDraft} />
          <ReachField shape={draft} onChange={setDraft} />
          <PurposeField shape={draft} onChange={setDraft} />
          <PartsField shape={draft} onChange={setDraft} />
          <p class="form-status" role="status">
            {status}
          </p>
          <div class="item-actions">
            <button data-hint="Saves these answers and records what changed" class="button button-solid" type="button" onClick={() => void save()}>
              Save
            </button>
            <button data-hint="Closes without saving" class="button" type="button" onClick={() => setDraft(null)}>
              Cancel
            </button>
          </div>
        </>
      )}
    </section>
  );
}
