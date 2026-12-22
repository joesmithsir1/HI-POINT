import { useState } from 'preact/hooks';
import { PutOnDesk } from './PutOnDesk';
import type { HousePromotion } from '../../../src/shared/api';
import { centralDate, centralIsoDate } from '../../shared/central-time';
import { longDate } from '../dates';
import { calendarInput, DEALS_PATH, everyDay, grouped, hours, nextRun, pinInput, scheduleText, shortDate, weekFrom } from '../house-promotions';
import { useHousePromotions } from '../house-promotions-store';
import { usePhone } from '../phone';
import { Link } from '../router';
import { slugOf } from '../trail';
import { addCalendarItem } from '../workspace-store';
import { HousePromotionEditor, type PromotionEdit } from './HousePromotionEditor';
import { PinButton } from './PinButton';
import { Screen, Screens, WhenClosed } from './Screens';

function CalendarButton({ promotion, today }: { promotion: HousePromotion; today: string }) {
  const [open, setOpen] = useState(false);
  const [onDate, setOnDate] = useState(() => nextRun(promotion, today));
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function save(event: Event): Promise<void> {
    event.preventDefault();
    if (onDate === '') return setStatus('Choose a date.');
    setBusy(true);
    const saved = await addCalendarItem(calendarInput(promotion, onDate));
    setBusy(false);
    setStatus(saved ? `On your calendar for ${longDate(onDate)}.` : 'This was not saved. Try again.');
    if (saved) setOpen(false);
  }

  return (
    <>
      <button
        data-hint="Puts this promotion on your calendar on a date you choose"
        class="button button-small"
        type="button"
        aria-expanded={open}
        aria-label={`Put on the calendar: ${promotion.name}`}
        onClick={() => setOpen(!open)}
      >
        Calendar
      </button>
      {open && (
        <form class="offer-date" onSubmit={(event) => void save(event)}>
          <div class="field">
            <label for={`offer-date-${promotion.id}`}>Date on the calendar</label>
            <input id={`offer-date-${promotion.id}`} type="date" value={onDate} onInput={(event) => setOnDate(event.currentTarget.value)} />
          </div>
          <button data-hint="Adds it to your calendar as an event" class="button button-small button-solid" type="submit" disabled={busy}>
            Add to calendar
          </button>
        </form>
      )}
      <p class="offer-status" role="status">
        {status}
      </p>
    </>
  );
}

function Offer({ promotion, today, onEdit }: { promotion: HousePromotion; today: string; onEdit?: (promotion: HousePromotion) => void }) {
  const schedule = scheduleText(promotion);
  return (
    <li class="offer" data-kind={promotion.kind}>
      <p class="offer-gives">{promotion.gives}</p>
      <h4 class="offer-name">{promotion.name}</h4>
      {schedule !== '' && <p class="offer-when">{schedule}</p>}
      {promotion.who !== '' && <p class="offer-who">For: {promotion.who}</p>}
      <PutOnDesk offer={{ kind: 'promotion', refKey: String(promotion.id), title: promotion.name }} />
      {(promotion.rules !== '' || promotion.source !== '' || promotion.updatedAt !== null) && (
        <details class="company-more">
          <summary>
            <span class="company-more-mark" aria-hidden="true" />
            Rules and source
          </summary>
          <div class="company-more-body">
            {promotion.rules !== '' && <p>{promotion.rules}</p>}
            {promotion.source !== '' && <p class="company-source">Source: {promotion.source}</p>}
            {promotion.updatedAt !== null && (
              <p class="company-changed">
                Last changed by {promotion.updatedBy} on {centralDate(promotion.updatedAt)}.
              </p>
            )}
          </div>
        </details>
      )}
      <div class="offer-actions">
        <PinButton item={pinInput(promotion)} />
        <CalendarButton promotion={promotion} today={today} />
        {onEdit !== undefined && (
          <button
            data-hint="Changes this promotion. The change is recorded with your name and the date"
            class="button button-small"
            type="button"
            aria-label={`Edit: ${promotion.name}`}
            onClick={() => onEdit(promotion)}
          >
            Edit
          </button>
        )}
      </div>
    </li>
  );
}

function Week({ promotions, today }: { promotions: HousePromotion[]; today: string }) {
  const week = weekFrom(promotions, today);
  const always = everyDay(promotions).length;
  return (
    <section class="plate plate-marked offer-week" aria-labelledby="offer-week-title">
      <h2 id="offer-week-title">The next seven days</h2>
      <ol class="offer-days-strip">
        {week.map((day) => (
          <li key={day.iso} class={`offer-day${day.isToday ? ' is-today' : ''}`}>
            <p class="offer-day-name">{day.isToday ? 'Today' : day.weekday}</p>
            <p class="offer-day-date">{shortDate(day.iso)}</p>
            {day.promotions.length === 0 && <p class="offer-day-none">Nothing on a schedule</p>}
            <ul>
              {day.promotions.map((promotion) => (
                <li key={promotion.id} class="offer-chip">
                  <span class="offer-chip-name">{promotion.name}</span>
                  <span class="offer-chip-gives">{promotion.gives}</span>
                  <span class="offer-chip-hours">{hours(promotion) === '' ? 'All day' : hours(promotion)}</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      <p class="basis">
        {always} more {always === 1 ? 'promotion is' : 'promotions are'} not tied to a day and {always === 1 ? 'applies' : 'apply'} every day. They are listed in the groups on this page.
      </p>
    </section>
  );
}

export function HousePromotions({ compact }: { compact?: boolean }) {
  const { report, failed } = useHousePromotions();
  const [edit, setEdit] = useState<PromotionEdit | null>(null);
  const phone = usePhone();
  const today = centralIsoDate(Math.floor(Date.now() / 1000));

  if (report === null) {
    return <section class="plate offer-groups">{failed ? <p class="notice">The promotions did not load. Reload this page.</p> : <p class="empty">Loading the promotions.</p>}</section>;
  }

  const groups = grouped(report.promotions);
  const onEdit = compact ? undefined : (promotion: HousePromotion): void => setEdit({ kind: 'edit', promotion });

  const rules = (
    <section class="plate offer-rules" aria-labelledby="offer-rules-title">
      <h2 id="offer-rules-title">Rules that apply to every promotion</h2>
      <ul>
        {report.rules.map((rule) => (
          <li key={rule.id}>{rule.rule}</li>
        ))}
      </ul>
      <p class="basis">Source: {report.rules[0]?.source}.</p>
    </section>
  );

  if (phone && !compact) {
    const always = everyDay(report.promotions).length;
    return (
      <div class="offers">
        <Screens label="Deals and rewards">
          <Screen id="week" title="The next seven days" figure={String(report.promotions.length - always)} detail="Promotions tied to a day">
            <Week promotions={report.promotions} today={today} />
          </Screen>
          {groups.map((group) => (
            <Screen key={group.kind} id={slugOf(group.kind)} title={group.title} figure={String(group.promotions.length)} detail={group.promotions.map((promotion) => promotion.name).join(', ')}>
              <section class="plate offer-groups">
                <ul class="offer-list">
                  {group.promotions.map((promotion) => (
                    <Offer key={promotion.id} promotion={promotion} today={today} onEdit={onEdit} />
                  ))}
                </ul>
              </section>
            </Screen>
          ))}
          {report.rules.length > 0 && (
            <Screen id="rules" title="Rules that apply to every promotion" figure={String(report.rules.length)}>
              {rules}
            </Screen>
          )}
        </Screens>
        <WhenClosed>
          <button class="button phone-add" type="button" data-hint="Adds a promotion to this list" onClick={() => setEdit({ kind: 'new' })}>
            Add a promotion
          </button>
        </WhenClosed>
        <HousePromotionEditor edit={edit} onClose={() => setEdit(null)} />
      </div>
    );
  }

  return (
    <div class={`offers${compact ? ' is-compact' : ''}`}>
      {!compact && <Week promotions={report.promotions} today={today} />}
      <section class={`plate offer-groups${compact ? ' workspace-plate' : ''}`} aria-labelledby="offer-groups-title">
        <header class="section-plate-head">
          <div>
            <h2 id="offer-groups-title">{compact ? 'Hi-Pointe promotions' : 'Every standing promotion'}</h2>
            <p class="basis">
              {report.promotions.length} promotions in {groups.length} groups. Pin one to use it in a project, or put it on the calendar.
            </p>
          </div>
          {compact ? (
            <Link class="button button-small" href={DEALS_PATH} hint="Opens Deals and rewards on the Hi-Pointe tab, where promotions are added and edited">
              Open Deals and rewards
            </Link>
          ) : (
            <button data-hint="Adds a promotion to this list" class="button button-small" type="button" onClick={() => setEdit({ kind: 'new' })}>
              Add a promotion
            </button>
          )}
        </header>
        {report.promotions.length === 0 && <p class="empty">No promotions are listed yet.</p>}
        {groups.map((group) =>
          compact ? (
            <details key={group.kind} class="company-more offer-fold">
              <summary>
                <span class="company-more-mark" aria-hidden="true" />
                {group.title}
                <span class="offer-group-count">{group.promotions.length}</span>
              </summary>
              <ul class="offer-list">
                {group.promotions.map((promotion) => (
                  <Offer key={promotion.id} promotion={promotion} today={today} />
                ))}
              </ul>
            </details>
          ) : (
            <section key={group.kind} class="offer-group" aria-labelledby={`offer-group-${group.kind}`}>
              <h3 id={`offer-group-${group.kind}`}>
                {group.title}
                <span class="offer-group-count">{group.promotions.length}</span>
              </h3>
              <ul class="offer-list">
                {group.promotions.map((promotion) => (
                  <Offer key={promotion.id} promotion={promotion} today={today} onEdit={onEdit} />
                ))}
              </ul>
            </section>
          ),
        )}
      </section>
      {!compact && report.rules.length > 0 && rules}
      {!compact && <HousePromotionEditor edit={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}
