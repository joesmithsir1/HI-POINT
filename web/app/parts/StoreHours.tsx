import { useEffect, useRef, useState } from 'preact/hooks';
import { LIMITS, SERVICE_ANSWERS, type AreaDispensary, type CompanyDetail, type CompanyDirectory, type ServiceAnswer } from '../../../src/shared/api';
import { WEEK } from '../../../src/shared/store-hours';
import { api } from '../api';
import { useCompanyDirectory } from '../competitors-store';
import { longDate } from '../dates';
import {
  ANSWER_LABEL,
  DETAIL_TITLES,
  NEARBY_MILES,
  AXIS_START,
  barOn,
  detailsInput,
  groupedDetails,
  hoursKnown,
  isHiPointe,
  nearby,
  percentOfAxis,
  serviceCounts,
  weekRows,
  type ServiceFilter,
} from '../store-services';
import { centralDate } from '../../shared/central-time';

const TICKS: Array<[number, string]> = [
  [6 * 60, '6 AM'],
  [9 * 60, ''],
  [12 * 60, 'Noon'],
  [15 * 60, ''],
  [18 * 60, '6 PM'],
  [21 * 60, ''],
  [24 * 60, 'Midnight'],
];

export function ServiceTiles({
  dispensaries,
  weekday,
  minute,
  chosen,
  onChoose,
}: {
  dispensaries: AreaDispensary[];
  weekday: string;
  minute: number;
  chosen: ServiceFilter | null;
  onChoose: (filter: ServiceFilter | null) => void;
}) {
  const known = hoursKnown(dispensaries);
  return (
    <>
      <div class="service-tiles" role="group" aria-label="Show only dispensaries that">
        {serviceCounts(dispensaries, weekday, minute).map((tile) => (
          <button
            key={tile.filter}
            type="button"
            class={`service-tile${tile.filter === 'open' ? ' service-tile-live' : ''}`}
            aria-pressed={chosen === tile.filter}
            data-hint={chosen === tile.filter ? 'Shows every dispensary again' : `Shows only the dispensaries counted here`}
            onClick={() => onChoose(chosen === tile.filter ? null : tile.filter)}
          >
            <span class="service-tile-count">{tile.count}</span>
            <span class="service-tile-label">{tile.label}</span>
          </button>
        ))}
      </div>
      <p class="basis">
        Hours are known for {known} of {dispensaries.length} dispensaries. Open now uses Central time. Drive-through, delivery and online ordering count only where the store says it offers them.
      </p>
    </>
  );
}

export function HoursChart({ dispensaries, today, minute }: { dispensaries: AreaDispensary[]; today: string; minute: number }) {
  const [day, setDay] = useState(today);
  const rows = nearby(dispensaries);
  if (rows.length === 0) return null;
  return (
    <section class="hours-chart plate" aria-labelledby="hours-chart-title">
      <h5 id="hours-chart-title">Hours on {day === today ? `${day}, today` : day}: every dispensary within {NEARBY_MILES} miles of Hi-Pointe</h5>
      <div class="views hours-days" role="group" aria-label="Day to show">
        {WEEK.map((name) => (
          <button key={name} type="button" class="view-link" aria-pressed={day === name} onClick={() => setDay(name)}>
            {name.slice(0, 3)}
          </button>
        ))}
      </div>
      <div class="hours-rows">
        <div class="hours-row hours-scale" aria-hidden="true">
          <span />
          <span class="hours-track">
            {TICKS.filter(([, label]) => label !== '').map(([at, label]) => (
              <span key={label} class="hours-tick" style={{ left: `${percentOfAxis(at)}%` }}>
                {label}
              </span>
            ))}
          </span>
        </div>
        {rows.map((dispensary) => {
          const hours = dispensary.details?.hours ?? null;
          const bar = hours === null ? null : barOn(hours, day);
          const home = isHiPointe(dispensary);
          const text = hours === null ? 'Hours not found' : hours[WEEK.indexOf(day as (typeof WEEK)[number])]!;
          return (
            <div class={`hours-row${home ? ' hours-row-home' : ''}`} key={dispensary.id}>
              <span class="hours-name">
                {dispensary.tradesAs}
                <span class="hours-miles">{home ? dispensary.address : `${dispensary.milesFromHiPointe?.toFixed(2)} miles, ${dispensary.address}`}</span>
                <span class="hours-text">{text}</span>
              </span>
              <span class="hours-track" role="img" aria-label={`${dispensary.tradesAs}: ${text}`}>
                {TICKS.map(([at]) => (
                  <span key={at} class="hours-gridline" style={{ left: `${percentOfAxis(at)}%` }} />
                ))}
                {bar !== null && bar !== 'closed' && <span class="hours-bar" style={{ left: `${percentOfAxis(bar.from)}%`, width: `${percentOfAxis(bar.to) - percentOfAxis(bar.from)}%` }} />}
                {day === today && minute >= AXIS_START && <span class="hours-now" style={{ left: `${percentOfAxis(minute)}%` }} />}
              </span>
            </div>
          );
        })}
      </div>
      <p class="basis">The chart runs from 6 AM to 3 AM. Distance is a straight line from Hi-Pointe on the state map. The thin line marks the time now.</p>
    </section>
  );
}

function Editor({ dispensary, onClose }: { dispensary: AreaDispensary; onClose: () => void }) {
  const details = dispensary.details;
  const [known, setKnown] = useState(details?.hours != null);
  const [days, setDays] = useState<string[]>(details?.hours ?? WEEK.map(() => ''));
  const [answers, setAnswers] = useState({
    driveThrough: details?.driveThrough ?? ('not stated' as ServiceAnswer),
    delivery: details?.delivery ?? ('not stated' as ServiceAnswer),
    deliveryArea: details?.deliveryArea ?? '',
    onlinePickup: details?.onlinePickup ?? ('not stated' as ServiceAnswer),
  });
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const replace = useCompanyDirectory.replace;

  async function submit(submitted: Event): Promise<void> {
    submitted.preventDefault();
    const checked = detailsInput(known, days, answers);
    if ('problem' in checked) return setStatus(checked.problem);
    setBusy(true);
    const result = await api<CompanyDirectory>('PATCH', `/api/companies/dispensaries/${dispensary.id}`, checked.input);
    setBusy(false);
    if (!result.ok || result.data === null) return setStatus('This was not saved. Try again.');
    replace(result.data);
    onClose();
  }

  const select = (key: 'driveThrough' | 'delivery' | 'onlinePickup', label: string) => (
    <div class="field">
      <label for={`store-${key}`}>{label}</label>
      <select id={`store-${key}`} value={answers[key]} onChange={(chosen) => setAnswers((current) => ({ ...current, [key]: chosen.currentTarget.value as ServiceAnswer }))}>
        {SERVICE_ANSWERS.map((answer) => (
          <option key={answer} value={answer}>
            {answer === 'not stated' ? 'Not stated' : ANSWER_LABEL[answer]}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <form onSubmit={(submitted) => void submit(submitted)}>
      <label class="item-check store-known">
        <input type="checkbox" checked={known} onChange={(changed) => setKnown(changed.currentTarget.checked)} />
        The hours are known
      </label>
      {known && (
        <div class="store-days">
          {WEEK.map((day, index) => (
            <div class="field" key={day}>
              <label for={`store-day-${day}`}>{day}</label>
              <input
                id={`store-day-${day}`}
                type="text"
                maxLength={40}
                placeholder="8:00 AM to 10:00 PM"
                value={days[index]}
                onInput={(typed) => {
                  const value = typed.currentTarget.value;
                  setDays((current) => current.map((old, at) => (at === index ? value : old)));
                }}
              />
            </div>
          ))}
        </div>
      )}
      <p class="basis">Write each day like 8:00 AM to 10:00 PM, or Closed, or Open 24 hours.</p>
      <div class="field-row">
        {select('driveThrough', 'Drive-through')}
        {select('delivery', 'Delivery')}
        {select('onlinePickup', 'Online order for pickup')}
      </div>
      {answers.delivery === 'yes' && (
        <div class="field">
          <label for="store-delivery-area">Where it delivers (optional)</label>
          <input id="store-delivery-area" type="text" maxLength={LIMITS.listText} value={answers.deliveryArea} onInput={(typed) => setAnswers((current) => ({ ...current, deliveryArea: typed.currentTarget.value }))} />
        </div>
      )}
      <p class="form-status" role="status">
        {status}
      </p>
      <div class="sheet-actions">
        <button data-hint="Saves the hours and services with your name and the date" class="button button-solid" type="submit" disabled={busy}>
          Save
        </button>
        <button data-hint="Closes without saving" class="button" type="button" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export function StoreEditor({ dispensary, onClose }: { dispensary: AreaDispensary | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    if (dispensary !== null && !element.open) element.showModal();
    if (dispensary === null && element.open) element.close();
  }, [dispensary]);
  return (
    <dialog class="sheet company-editor" ref={dialog} aria-labelledby="store-editor-title" onClose={onClose}>
      {dispensary !== null && (
        <div class="sheet-body">
          <h2 id="store-editor-title">Hours and services: {dispensary.tradesAs}, {dispensary.address === '' ? 'no address on the state record' : dispensary.address}</h2>
          <p class="basis">What you replace is kept on record, with your name and the date.</p>
          <Editor key={dispensary.id} dispensary={dispensary} onClose={onClose} />
        </div>
      )}
    </dialog>
  );
}

export function StoreHours({ dispensary, weekday, onEdit }: { dispensary: AreaDispensary; weekday: string; onEdit: () => void }) {
  const details = dispensary.details;
  const hours = details?.hours ?? null;
  return (
    <div class="store-hours">
      {hours === null ? (
        <p class="empty">The hours were not found.</p>
      ) : (
        <table class="data-table store-week">
          <caption class="visually-hidden">Hours</caption>
          <tbody>
            {weekRows(hours).map(([day, text]) => (
              <tr key={day} class={day === weekday ? 'store-today' : undefined}>
                <th scope="row">{day}</th>
                <td>{text}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {details !== null && (
        <dl class="panel-facts directory-facts">
          <dt>Drive-through</dt>
          <dd>{ANSWER_LABEL[details.driveThrough]}</dd>
          <dt>Delivery</dt>
          <dd>{details.delivery === 'yes' && details.deliveryArea !== '' ? `Yes: ${details.deliveryArea}` : ANSWER_LABEL[details.delivery]}</dd>
          <dt>Online order for pickup</dt>
          <dd>{ANSWER_LABEL[details.onlinePickup]}</dd>
        </dl>
      )}
      <p class="basis">
        {details === null
          ? 'No hours or services on record.'
          : details.updatedAt !== null
            ? `Updated by ${details.updatedBy} on ${centralDate(details.updatedAt)}.`
            : `As of ${longDate(details.asOf)}.${hours !== null && !details.hoursConfirmed ? ' Hours not confirmed by the store.' : ''}`}
      </p>
      <button data-hint="Changes the hours, drive-through, delivery and online ordering. The change is recorded with your name and the date" class="button button-small" type="button" aria-label={`Edit hours and services: ${dispensary.tradesAs}`} onClick={onEdit}>
        Edit hours and services
      </button>
    </div>
  );
}

export function CompanyDetails({ details, companyId }: { details: CompanyDetail[]; companyId: number }) {
  const groups = groupedDetails(details, companyId);
  if (groups.length === 0) return null;
  return (
    <div class="company-details">
      {groups.map(([kind, items]) => (
        <section key={kind} class="company-detail-group">
          <h6>
            {DETAIL_TITLES[kind]} <span class="company-detail-count">{items.length}</span>
          </h6>
          <ul class="company-detail-list">
            {items.map((item) => (
              <li key={item.id}>
                <span class="company-detail-what">{item.what}</span>
                {item.detail !== '' && <span class="company-detail-when">{item.detail}</span>}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p class="basis">As of {longDate(groups[0]![1][0]!.asOf)}. Roles and partnerships are as last reported; the date shown with a role is when it was reported.</p>
    </div>
  );
}

