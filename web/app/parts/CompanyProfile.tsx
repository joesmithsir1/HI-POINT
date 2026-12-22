import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { CompanyChapter, CompanyItem } from '../../../src/shared/api';
import { centralDate } from '../../shared/central-time';
import { chapterGrid, companyGrid } from '../company-export';
import { useCompany } from '../company-store';
import { longDate } from '../dates';
import { withTransition } from '../motion';
import { usePhone } from '../phone';
import { slugOf } from '../trail';
import { CompanyEditor, type CompanyEdit } from './CompanyEditor';
import { Exportable } from './Exportable';
import { PinButton } from './PinButton';
import { Screen, Screens } from './Screens';

const ANCHOR = 'is-anchor';

function entryCount(chapter: CompanyChapter): string {
  const noun = chapter.kind === 'timeline' ? 'dated event' : 'fact';
  return `${chapter.items.length} ${noun}${chapter.items.length === 1 ? '' : 's'}`;
}

interface ItemsProps {
  chapter: CompanyChapter;
  path: string;
  onShowRows: (item: CompanyItem) => void;
  onEdit: (item: CompanyItem) => void;
}

function Changed({ by, at }: { by: string; at: number | null }) {
  if (at === null) return null;
  return (
    <p class="company-changed">
      Last changed by {by} on {centralDate(at)}.
    </p>
  );
}

function ItemActions({ item, title, path, onEdit }: { item: CompanyItem; title: string; path: string; onEdit: (item: CompanyItem) => void }) {
  return (
    <div class="company-actions">
      <button data-hint="Changes this fact. The change is recorded with your name and the date" class="button button-small" type="button" aria-label={`Edit: ${item.label}`} onClick={() => onEdit(item)}>
        Edit
      </button>
      <PinButton item={{ itemKey: `company:${item.id}`, title: title.slice(0, 200), detail: item.value.slice(0, 1000), path }} />
    </div>
  );
}

function ItemDetail({ item, onShowRows }: { item: CompanyItem; onShowRows: (item: CompanyItem) => void }) {
  if (item.detail === '' && item.source === '' && item.rows.length === 0) return null;
  return (
    <details class="company-more">
      <summary>
        <span class="company-more-mark" aria-hidden="true" />
        More detail
      </summary>
      <div class="company-more-body">
        {item.detail !== '' && <p>{item.detail}</p>}
        {item.rows.length > 0 && (
          <button data-hint="Opens the full list" class="button button-small" type="button" onClick={() => onShowRows(item)}>
            Show the list of {item.rows.length}
          </button>
        )}
        {item.source !== '' && <p class="company-source">Source: {item.source}</p>}
      </div>
    </details>
  );
}

function Facts({ chapter, path, onShowRows, onEdit }: ItemsProps) {
  return (
    <dl class="company-facts">
      {chapter.items.map((item) => (
        <div class="company-fact" key={item.id}>
          <dt>{item.label}</dt>
          <dd>
            <p class="company-value">{item.value}</p>
            <Changed by={item.updatedBy} at={item.updatedAt} />
            <ItemDetail item={item} onShowRows={onShowRows} />
          </dd>
          <ItemActions item={item} title={`Hi-Pointe Cannabis: ${item.label}`} path={path} onEdit={onEdit} />
        </div>
      ))}
    </dl>
  );
}

function Timeline({ chapter, path, onShowRows, onEdit }: ItemsProps) {
  const years: Array<{ year: string; items: CompanyItem[] }> = [];
  for (const item of chapter.items) {
    const year = item.happenedOn.slice(0, 4);
    if (years.at(-1)?.year === year) years.at(-1)!.items.push(item);
    else years.push({ year, items: [item] });
  }
  return (
    <div class="timeline">
      {years.map(({ year, items }) => (
        <section class="timeline-year" key={year} aria-label={year}>
          <p class="timeline-year-mark" aria-hidden="true">
            {year}
          </p>
          <ol class="timeline-events">
            {items.map((item) => (
              <li class="timeline-event" key={item.id}>
                <span class="timeline-node" aria-hidden="true" />
                <div class="timeline-text">
                  <p class="timeline-date">{item.label}</p>
                  <p class="company-value">{item.value}</p>
                  <Changed by={item.updatedBy} at={item.updatedAt} />
                  <ItemDetail item={item} onShowRows={onShowRows} />
                </div>
                <ItemActions item={item} title={`Hi-Pointe Cannabis, ${item.label}`} path={path} onEdit={onEdit} />
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

export function CompanyProfile({ path }: { path: string }) {
  const chapters = useCompany();
  const phone = usePhone();
  const [open, setOpen] = useState<string | null>(null);
  const [list, setList] = useState<CompanyItem | null>(null);
  const [edit, setEdit] = useState<CompanyEdit | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const last = useRef<string | null>(null);

  useLayoutEffect(() => {
    const element = root.current;
    if (element === null) return;
    if (open === null && last.current !== null) element.querySelector(`[data-chapter="${last.current}"]`)?.classList.add(ANCHOR);
    if (element.getBoundingClientRect().top < 0) element.scrollIntoView({ block: 'start' });
  }, [open]);

  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    if (list !== null && !element.open) element.showModal();
    if (list === null && element.open) element.close();
  }, [list]);

  function clearAnchors(): void {
    for (const card of root.current?.querySelectorAll(`.${ANCHOR}`) ?? []) card.classList.remove(ANCHOR);
  }

  function openChapter(slug: string, card: HTMLElement): void {
    clearAnchors();
    card.classList.add(ANCHOR);
    last.current = slug;
    void withTransition(() => setOpen(slug));
  }

  function closeChapter(): void {
    void withTransition(() => setOpen(null)).then(clearAnchors);
  }

  if (chapters === null) return <p class="empty">Loading the company profile.</p>;
  if (chapters.length === 0) return <p class="empty">No company profile has been loaded yet.</p>;

  const chapter = chapters.find((candidate) => candidate.slug === open);
  const headlines = chapters.flatMap((candidate) => candidate.items.filter((item) => item.headline));

  const lead = (
    <section class="plate plate-marked company-lead">
      <span class="company-art" aria-hidden="true" />
      <h2 class="visually-hidden">Hi-Pointe Cannabis</h2>
      <p class="company-statement">{chapters[0]!.point}</p>
      <Exportable title="Hi-Pointe Cannabis: every fact in every chapter" rows={() => Promise.resolve(companyGrid(chapters))}>
        <dl class="fact-tiles company-headlines">
          {headlines.map((item) => (
            <div key={item.id}>
              <dt>{item.label}</dt>
              <dd>{item.value}</dd>
            </div>
          ))}
        </dl>
      </Exportable>
    </section>
  );
  const panel = (chapter: CompanyChapter): ComponentChildren => (
    <section class="plate chapter-panel" aria-labelledby="chapter-title">
      {!phone && (
        <nav class="chapter-trail" aria-label="Company profile levels">
          <button data-hint="Returns to the list of chapters" class="button button-small" type="button" onClick={closeChapter}>
            Back to all chapters
          </button>
          <div class="chapter-steps">
            {chapters.map((candidate) => (
              <button
                key={candidate.slug}
                type="button"
                class="chapter-step"
                aria-current={candidate.slug === chapter.slug ? 'true' : undefined}
                aria-label={candidate.title}
                title={candidate.title}
                onClick={() => void withTransition(() => setOpen(candidate.slug))}
              />
            ))}
          </div>
        </nav>
      )}
      <header class="chapter-head">
        {chapter.slug === 'brands' && <span class="chapter-art-glass" aria-hidden="true" />}
        <p class="chapter-count">{entryCount(chapter)}</p>
        <h2 id="chapter-title">{chapter.title}</h2>
        <p class="company-statement">{chapter.point}</p>
        <Changed by={chapter.updatedBy} at={chapter.updatedAt} />
        <p class="basis">Loaded as of {longDate(chapter.asOf)}. Anything changed since then shows who changed it and when.</p>
        <button data-hint="Changes the summary of this chapter" class="button button-small chapter-edit" type="button" onClick={() => setEdit({ kind: 'point', chapter })}>
          Edit summary
        </button>
      </header>
      <Exportable title={`Hi-Pointe Cannabis: ${chapter.title}, as of ${longDate(chapter.asOf)}`} rows={() => Promise.resolve(chapterGrid(chapter))}>
        {chapter.kind === 'timeline' ? (
          <Timeline chapter={chapter} path={path} onShowRows={setList} onEdit={(item) => setEdit({ kind: 'item', chapter, item })} />
        ) : (
          <Facts chapter={chapter} path={path} onShowRows={setList} onEdit={(item) => setEdit({ kind: 'item', chapter, item })} />
        )}
      </Exportable>
      <div class="chapter-add">
        <button data-hint={chapter.kind === 'timeline' ? 'Adds a dated event to this chapter' : 'Adds a fact to this chapter'} class="button" type="button" onClick={() => setEdit({ kind: 'new', chapter })}>
          {chapter.kind === 'timeline' ? 'Add an event' : 'Add a fact'}
        </button>
      </div>
    </section>
  );
  const dialogs = (
    <>
      <dialog class="sheet company-list" ref={dialog} aria-labelledby="company-list-title" onClose={() => setList(null)}>
        {list !== null && (
          <div class="sheet-body">
            <header class="company-list-head">
              <h2 id="company-list-title">{list.rowsTitle}</h2>
              <button data-hint="Closes this list" class="button button-small" type="button" onClick={() => setList(null)}>
                Close
              </button>
            </header>
            <Exportable title={list.rowsTitle} note={list.source === '' ? '' : `Source: ${list.source}`}>
              <table class="company-list-table">
                <thead>
                  <tr>
                    <th scope="col">Dispensary</th>
                    <th scope="col">City</th>
                    <th scope="col">Lush Labs categories carried</th>
                  </tr>
                </thead>
                <tbody>
                  {list.rows.map((row) => (
                    <tr key={row.name}>
                      <th scope="row">{row.name}</th>
                      <td>{row.place}</td>
                      <td>{row.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Exportable>
            {list.source !== '' && <p class="company-source">Source: {list.source}</p>}
          </div>
        )}
      </dialog>
      <CompanyEditor edit={edit} onClose={() => setEdit(null)} />
    </>
  );

  if (phone) {
    return (
      <div class="company" ref={root}>
        <Screens label="Hi-Pointe Cannabis">
          <Screen id="at-a-glance" title="At a glance" figure={String(headlines.length)} detail="Brands, hours, stores and the headline facts">
            {lead}
          </Screen>
          {chapters.map((candidate) => (
            <Screen key={candidate.slug} id={slugOf(candidate.slug)} title={candidate.title} figure={String(candidate.items.length)} detail={candidate.point}>
              {panel(candidate)}
            </Screen>
          ))}
        </Screens>
        {dialogs}
      </div>
    );
  }

  return (
    <div class="company" ref={root}>
      {chapter === undefined ? (
        <>
          {lead}
          <section class="company-chapters" aria-labelledby="company-chapters-title">
            <h2 id="company-chapters-title">Go deeper</h2>
            <p class="basis">Each chapter opens to its facts. Each fact opens to its detail and its source.</p>
            <ul class="chapter-grid">
              {chapters.map((candidate) => (
                <li key={candidate.slug}>
                  <button class="plate chapter-card" type="button" data-chapter={candidate.slug} onClick={(event) => openChapter(candidate.slug, event.currentTarget)}>
                    <span class="chapter-count">{entryCount(candidate)}</span>
                    <span class="chapter-title">{candidate.title}</span>
                    <span class="chapter-point">{candidate.point}</span>
                    <span class="chapter-open">
                      <span class="chapter-open-mark" aria-hidden="true" />
                      Open
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : (
        panel(chapter)
      )}
      {dialogs}
    </div>
  );
}
