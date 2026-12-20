import { useEffect, useRef, useState } from 'preact/hooks';
import type { Fact } from '../../../src/shared/api';
import { api } from '../api';
import { nextIndex, previousIndex } from '../cycle';
import { Link } from '../router';
import { PinButton } from './PinButton';

const SECONDS_PER_FACT = 10;

interface FactCardProps {
  fact: Fact;
  position: string;
  paused: boolean;
  running: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onPause: () => void;
  onNavigate?: () => void;
}

function FactCard({ fact, position, paused, running, onPrevious, onNext, onPause, onNavigate }: FactCardProps) {
  return (
    <>
      <div class="margin-head">
        <Link class="margin-category" href={fact.path} onNavigate={onNavigate}>
          {fact.category}
        </Link>
        <span class="margin-count">{position}</span>
      </div>
      <div class="margin-fact">
        <p class="margin-value">{fact.value}</p>
        <p class="margin-label">{fact.label}</p>
        <p class="margin-basis">{fact.basis}</p>
      </div>
      <div class={`margin-timer${running ? ' is-running' : ''}`} key={`${fact.slug}-${running}`} aria-hidden="true" />
      <div class="margin-actions">
        <div class="margin-controls">
          <button data-hint="Shows the fact before" class="button button-small" type="button" onClick={onPrevious}>
            Previous
          </button>
          <button data-hint={paused ? 'Lets the facts change again' : 'Stops the facts from changing'} class="button button-small" type="button" aria-pressed={paused} onClick={onPause}>
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button data-hint="Shows the fact after" class="button button-small" type="button" onClick={onNext}>
            Next
          </button>
        </div>
        <PinButton item={{ itemKey: `fact:${fact.slug}`, title: `${fact.label}: ${fact.value}`, detail: fact.basis, path: fact.path }} />
      </div>
    </>
  );
}

export function Margin() {
  const [facts, setFacts] = useState<Fact[]>([]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheet = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    void api<Fact[]>('GET', '/api/facts').then((result) => setFacts(result.data ?? []));
  }, []);

  const running = !paused && !held && !sheetOpen && facts.length > 1;

  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => setIndex((current) => nextIndex(current, facts.length)), SECONDS_PER_FACT * 1000);
    return () => clearTimeout(timer);
  }, [running, index, facts.length]);

  const fact = facts[index];
  if (fact === undefined) return null;

  const card = {
    fact,
    position: `${index + 1} of ${facts.length}`,
    paused,
    onPrevious: () => setIndex(previousIndex(index, facts.length)),
    onNext: () => setIndex(nextIndex(index, facts.length)),
    onPause: () => setPaused(!paused),
  };

  function openSheet(): void {
    setSheetOpen(true);
    sheet.current?.showModal();
  }

  return (
    <div class="margin">
      <aside
        class="plate plate-marked margin-rail"
        aria-label="Facts"
        onMouseEnter={() => setHeld(true)}
        onMouseLeave={() => setHeld(false)}
        onFocusIn={() => setHeld(true)}
        onFocusOut={() => setHeld(false)}
      >
        <FactCard {...card} running={running} />
      </aside>
      <div class="plate margin-strip">
        <button class="margin-strip-fact" type="button" aria-label={`${fact.label}: ${fact.value}. Open this fact.`} onClick={openSheet}>
          <span class="margin-strip-value">{fact.value}</span>
          <span class="margin-strip-text">
            <span class="margin-strip-label">{fact.label}</span>
            <span class="margin-strip-basis">{fact.basis}</span>
          </span>
          <span class="margin-strip-open" aria-hidden="true" />
        </button>
        <div class={`margin-timer${running ? ' is-running' : ''}`} key={`${fact.slug}-${running}`} aria-hidden="true" />
      </div>
      <dialog class="sheet margin-sheet" ref={sheet} aria-label="Fact" onClose={() => setSheetOpen(false)}>
        <div class="sheet-body">
          <FactCard {...card} running={false} onNavigate={() => sheet.current?.close()} />
          <div class="sheet-actions">
            <button data-hint="Closes this fact" class="button" type="button" onClick={() => sheet.current?.close()}>
              Close
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
