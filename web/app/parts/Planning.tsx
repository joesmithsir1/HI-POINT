import { useState } from 'preact/hooks';
import { LIMITS, type Project, type ProjectCost, type ProjectMilestone, type ProjectTask } from '../../../src/shared/api';
import { centralDate } from '../../shared/central-time';
import { longDate } from '../dates';
import { priceText } from '../outside';
import type { Change } from '../pages/ProjectPage';
import {
  BLANK_COST,
  budgetInput,
  budgetMark,
  budgetNotes,
  budgetParts,
  budgetSummary,
  budgetTotals,
  costDraft,
  costInput,
  KIND_LABEL,
  markLabel,
  milestoneInput,
  monthTicks,
  placeOf,
  statusParts,
  statusSummary,
  timelineEntries,
  timelineMarks,
  timelineSpan,
  timelineSummary,
  type CostDraft,
} from '../planning';
import { ConfirmButton } from './ConfirmButton';

export function StatusBar({ tasks }: { tasks: ProjectTask[] }) {
  if (tasks.length === 0) return null;
  const parts = statusParts(tasks);
  return (
    <div class="status-chart">
      <div class="status-bar" role="img" aria-label={statusSummary(tasks)}>
        {parts
          .filter((part) => part.count > 0)
          .map((part) => (
            <span key={part.status} class={`status-part is-${part.status}`} style={{ flexGrow: part.count }} title={`${part.label}: ${part.count}`} />
          ))}
      </div>
      <ul class="status-key">
        {parts.map((part) => (
          <li key={part.status}>
            <span class={`status-swatch is-${part.status}`} aria-hidden="true" />
            {part.label} <span class="status-count">{part.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MilestoneRow({ milestone, today, change }: { milestone: ProjectMilestone; today: string; change: Change }) {
  const done = milestone.doneAt !== null;
  const late = !done && milestone.onDate < today;
  return (
    <li class={`item milestone-item${done ? ' is-done' : ''}`}>
      <label class="item-check">
        <input type="checkbox" checked={done} onChange={(event) => void change('PATCH', `/milestones/${milestone.id}`, { done: event.currentTarget.checked })} />
        <span class="item-title">{milestone.title}</span>
      </label>
      <div class="field milestone-when">
        <label class="visually-hidden" for={`milestone-date-${milestone.id}`}>
          Date of {milestone.title}
        </label>
        <input
          id={`milestone-date-${milestone.id}`}
          type="date"
          value={milestone.onDate}
          onChange={(event) => {
            if (event.currentTarget.value !== '') void change('PATCH', `/milestones/${milestone.id}`, { onDate: event.currentTarget.value });
          }}
        />
      </div>
      <div class="item-actions">
        {done && <span class="item-meta item-meta-flush">Reached {centralDate(milestone.doneAt!)}</span>}
        {late && <span class="item-meta item-meta-flush is-late">Late</span>}
        <ConfirmButton label="Remove" confirmLabel="Confirm remove" describes={milestone.title} onConfirm={() => void change('DELETE', `/milestones/${milestone.id}`)} />
      </div>
    </li>
  );
}

const LAST_TICK = 92;

export function Timeline({ id, project, today, change }: { id: string; project: Project; today: string; change: Change }) {
  const [title, setTitle] = useState('');
  const [onDate, setOnDate] = useState('');
  const [status, setStatus] = useState('');
  const entries = timelineEntries(project, today);
  const span = timelineSpan(entries, today);
  const marks = span === null ? [] : timelineMarks(entries, span);

  async function add(event: Event): Promise<void> {
    event.preventDefault();
    const read = milestoneInput(title, onDate);
    if ('problem' in read) return setStatus(read.problem);
    if (!(await change('POST', '/milestones', read.input))) return setStatus('This was not added. Try again.');
    setTitle('');
    setOnDate('');
    setStatus('Added.');
  }

  return (
    <div class="timeline">
      {span === null ? (
        <p class="empty">Nothing is dated yet. Add a milestone here, or give a task a due date, and it is drawn on a line from today to the last date.</p>
      ) : (
        <>
          <div class="timeline-track" role="img" aria-label={`Timeline from ${longDate(span.start)} to ${longDate(span.end)}. ${timelineSummary(entries, today)}`}>
            <span class="timeline-line" />
            {monthTicks(span).map((tick) => (
              <span key={tick.iso} class="timeline-tick" style={{ left: `${tick.percent}%` }}>
                {tick.percent < LAST_TICK ? tick.label : ''}
              </span>
            ))}
            <span class="timeline-today" style={{ left: `${placeOf(today, span)}%` }}>
              Today
            </span>
            {marks
              .filter((mark) => mark.label !== '')
              .map((mark) => (
                <span key={mark.onDate} class={`timeline-label is-row-${mark.row} is-${mark.side}${mark.late ? ' is-late' : ''}`} style={{ left: `${mark.percent}%` }}>
                  {mark.label}
                </span>
              ))}
            {marks.map((mark) => (
              <span key={mark.onDate} class={`timeline-mark is-${mark.kind}${mark.done ? ' is-done' : ''}${mark.late ? ' is-late' : ''}`} style={{ left: `${mark.percent}%` }} title={markLabel(mark)}>
                {mark.entries.length > 1 && <span class="timeline-count">{mark.entries.length}</span>}
              </span>
            ))}
          </div>
          <p class="timeline-ends">
            <span>{longDate(span.start)}</span>
            <span>{longDate(span.end)}</span>
          </p>
          <ul class="timeline-key">
            <li>
              <span class="timeline-mark is-milestone" aria-hidden="true" /> Milestone
            </li>
            <li>
              <span class="timeline-mark is-task" aria-hidden="true" /> Task due
            </li>
            {project.kind === 'event' && project.eventDate !== '' && (
              <li>
                <span class="timeline-mark is-event" aria-hidden="true" /> Event day
              </li>
            )}
            <li>
              <span class="timeline-mark is-milestone is-done" aria-hidden="true" /> Done
            </li>
            <li>
              <span class="timeline-mark is-milestone is-late" aria-hidden="true" /> Late
            </li>
          </ul>
          <p class="basis">{timelineSummary(entries, today)}</p>
          <details class="company-more timeline-dates">
            <summary>
              <span class="company-more-mark" aria-hidden="true" />
              Every date in order: {entries.length}
            </summary>
            <div class="company-more-body">
              <table class="data-table">
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">What</th>
                    <th scope="col">Kind</th>
                    <th scope="col">Who</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => (
                    <tr key={entry.key}>
                      <td>{longDate(entry.onDate)}</td>
                      <th scope="row">{entry.kind === 'event' ? project.title : entry.title}</th>
                      <td>{KIND_LABEL[entry.kind]}</td>
                      <td>{entry.who}</td>
                      <td>{entry.kind === 'event' ? '' : entry.done ? 'Done' : entry.late ? 'Late' : 'Open'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
      <h3 class="workspace-add">Milestones</h3>
      {project.milestones.length === 0 ? (
        <p class="empty">No milestones yet.</p>
      ) : (
        <ul class="items">
          {project.milestones.map((milestone) => (
            <MilestoneRow key={milestone.id} milestone={milestone} today={today} change={change} />
          ))}
        </ul>
      )}
      <form class="milestone-add" onSubmit={(event) => void add(event)}>
        <div class="field">
          <label for={`${id}-title`}>New milestone. What has to be reached</label>
          <input id={`${id}-title`} type="text" maxLength={LIMITS.taskText} value={title} onInput={(event) => setTitle(event.currentTarget.value)} />
        </div>
        <div class="field">
          <label for={`${id}-date`}>Date</label>
          <input id={`${id}-date`} type="date" value={onDate} onInput={(event) => setOnDate(event.currentTarget.value)} />
        </div>
        <button data-hint="Adds this milestone to the timeline" class="button button-small button-solid" type="submit">
          Add milestone
        </button>
      </form>
      <p class="form-status" role="status">
        {status}
      </p>
    </div>
  );
}

function CostFields({ id, draft, onChange }: { id: string; draft: CostDraft; onChange: (draft: CostDraft) => void }) {
  const set = (key: keyof CostDraft, value: string): void => onChange({ ...draft, [key]: value });
  return (
    <>
      <div class="field-row cost-fields">
        <div class="field">
          <label for={`${id}-name`}>What it is for</label>
          <input id={`${id}-name`} type="text" maxLength={LIMITS.partnerField} value={draft.name} onInput={(event) => set('name', event.currentTarget.value)} />
        </div>
        <div class="field">
          <label for={`${id}-amount`}>Amount</label>
          <input id={`${id}-amount`} type="text" inputMode="decimal" placeholder="400.00" value={draft.amount} onInput={(event) => set('amount', event.currentTarget.value)} />
        </div>
      </div>
      <div class="field">
        <label for={`${id}-note`}>Note (optional)</label>
        <input id={`${id}-note`} type="text" maxLength={LIMITS.note} value={draft.note} onInput={(event) => set('note', event.currentTarget.value)} />
      </div>
    </>
  );
}

function CostRow({ cost, change }: { cost: ProjectCost; change: Change }) {
  const [draft, setDraft] = useState<CostDraft | null>(null);
  const [status, setStatus] = useState('');
  const paid = cost.paidAt !== null;

  async function save(): Promise<void> {
    const read = costInput(draft!);
    if ('problem' in read) return setStatus(read.problem);
    if (await change('PATCH', `/costs/${cost.id}`, read.input)) {
      setDraft(null);
      setStatus('');
    } else setStatus('This was not saved. Try again.');
  }

  return (
    <li class={`item shopping-item${paid ? ' is-done' : ''}`}>
      <div class="shopping-line">
        <label class="item-check">
          <input type="checkbox" checked={paid} onChange={(event) => void change('PATCH', `/costs/${cost.id}`, { paid: event.currentTarget.checked })} />
          <span class="item-title">{cost.name}</span>
        </label>
        <span class="shopping-price">{priceText(cost.amountCents)}</span>
      </div>
      {cost.note !== '' && <p class="item-detail">{cost.note}</p>}
      <div class="item-actions">
        {paid && <span class="item-meta item-meta-flush">Paid {centralDate(cost.paidAt!)}</span>}
        <button data-hint="Opens this cost to change its name, amount or note" class="button button-small" type="button" aria-expanded={draft !== null} onClick={() => setDraft(draft === null ? costDraft(cost) : null)}>
          {draft === null ? 'Edit' : 'Close'}
        </button>
        <ConfirmButton label="Remove" confirmLabel="Confirm remove" describes={cost.name} onConfirm={() => void change('DELETE', `/costs/${cost.id}`)} />
      </div>
      {draft !== null && (
        <div class="shopping-edit">
          <CostFields id={`cost-${cost.id}`} draft={draft} onChange={setDraft} />
          <button data-hint="Saves the changes to this cost" class="button button-small button-solid" type="button" onClick={() => void save()}>
            Save
          </button>
        </div>
      )}
      <p class="form-status" role="status">
        {status}
      </p>
    </li>
  );
}

export function Budget({ id, project, change }: { id: string; project: Project; change: Change }) {
  const [amount, setAmount] = useState(project.budgetCents === null ? '' : (project.budgetCents / 100).toFixed(2));
  const [draft, setDraft] = useState<CostDraft>(BLANK_COST);
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState('');
  const totals = budgetTotals(project);
  const parts = budgetParts(totals);
  const mark = budgetMark(totals);

  async function saveAmount(event: Event): Promise<void> {
    event.preventDefault();
    const read = budgetInput(amount);
    if ('problem' in read) return setStatus(read.problem);
    setStatus((await change('PATCH', '', read)) ? (read.budgetCents === null ? 'The budget amount is removed.' : 'The budget amount is saved.') : 'This was not saved. Try again.');
  }

  async function add(event: Event): Promise<void> {
    event.preventDefault();
    const read = costInput(draft);
    if ('problem' in read) return setStatus(read.problem);
    if (!(await change('POST', '/costs', read.input))) return setStatus('This was not added. Try again.');
    setDraft(BLANK_COST);
    setStatus('Added.');
  }

  return (
    <div class="budget">
      {parts.length > 0 && (
        <div class="budget-chart">
          <div class={`budget-bar${mark === null ? '' : ' is-over'}`} role="img" aria-label={budgetSummary(totals)}>
            {parts.map((part) => (
              <span key={part.key} class={`budget-part is-${part.key}`} style={{ flexGrow: part.cents }} title={`${part.label}: ${priceText(part.cents)}`} />
            ))}
            {mark !== null && <span class="budget-limit" style={{ left: `${mark}%` }} title={`Budget: ${priceText(totals.budgetCents ?? 0)}`} />}
          </div>
          <ul class="status-key">
            <li>
              <span class="status-swatch is-done" aria-hidden="true" />
              Paid <span class="status-count">{priceText(totals.paidCents)}</span>
            </li>
            <li>
              <span class="status-swatch is-owed" aria-hidden="true" />
              Still to pay <span class="status-count">{priceText(totals.owedCents)}</span>
            </li>
            {totals.budgetCents !== null && totals.overCents === 0 && (
              <li>
                <span class="status-swatch is-not_started" aria-hidden="true" />
                Left in the budget <span class="status-count">{priceText(totals.leftCents ?? 0)}</span>
              </li>
            )}
            {totals.overCents > 0 && (
              <li class="is-over">
                <span class="status-swatch is-over" aria-hidden="true" />
                Over the budget <span class="status-count">{priceText(totals.overCents)}</span>
              </li>
            )}
          </ul>
          {totals.budgetCents !== null && (
            <p class={`shopping-left${totals.overCents > 0 ? ' is-over' : ''}`}>
              <span class="shopping-left-figure">{priceText(totals.overCents > 0 ? totals.overCents : (totals.leftCents ?? 0))}</span> {totals.overCents > 0 ? 'over the budget' : 'left in the budget'}
            </p>
          )}
          {budgetNotes(totals) !== '' && <p class="basis">{budgetNotes(totals)}</p>}
        </div>
      )}
      <form class="budget-amount" onSubmit={(event) => void saveAmount(event)}>
        <div class="field">
          <label for={`${id}-budget`}>Budget amount. Leave it empty for no budget</label>
          <input id={`${id}-budget`} type="text" inputMode="decimal" placeholder="2000.00" value={amount} onInput={(event) => setAmount(event.currentTarget.value)} />
        </div>
        <button data-hint="Saves the budget amount for this project" class="button button-small" type="submit">
          Save the amount
        </button>
      </form>
      <h3 class="workspace-add">Costs</h3>
      {project.costs.length === 0 && totals.shoppingCents === 0 ? (
        <p class="empty">No costs yet. Add what each thing will cost. The shopping list is counted here by itself.</p>
      ) : (
        <ul class="items">
          {totals.shoppingCents > 0 && (
            <li class="item shopping-item">
              <div class="shopping-line">
                <span class="item-title">Shopping list</span>
                <span class="shopping-price">{priceText(totals.shoppingCents)}</span>
              </div>
              <p class="item-detail">Counted from the shopping list. An item is paid when it is ticked as bought.</p>
            </li>
          )}
          {project.costs.map((cost) => (
            <CostRow key={cost.id} cost={cost} change={change} />
          ))}
        </ul>
      )}
      <button data-hint="Opens a form to add a cost" class="button button-small" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Close the form' : 'Add a cost'}
      </button>
      {open && (
        <form class="shopping-edit" onSubmit={(event) => void add(event)}>
          <CostFields id={id} draft={draft} onChange={setDraft} />
          <button data-hint="Adds this cost to the budget" class="button button-small button-solid" type="submit">
            Add the cost
          </button>
        </form>
      )}
      <p class="form-status" role="status">
        {status}
      </p>
    </div>
  );
}
