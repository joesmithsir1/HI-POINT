import { useState } from 'preact/hooks';
import { LIMITS, type ProjectShape } from '../../../src/shared/api';
import { partsFor, SHAPE_PURPOSES, SHAPE_REACHES, SHAPE_SCALES, SHAPE_TYPES, type ShapeOption } from '../../../src/shared/project-shape';

export type SetShape = (shape: ProjectShape) => void;

interface ShapeChoicesProps {
  id: string;
  label: string;
  own: string;
  options: ShapeOption[];
  chosen: string[];
  many?: boolean;
  onChange: (chosen: string[]) => void;
}

const SHOWN_FIRST = 6;

export function ShapeChoices({ id, label, own, options, chosen, many = false, onChange }: ShapeChoicesProps) {
  const [typed, setTyped] = useState('');
  const [typing, setTyping] = useState(false);
  const [all, setAll] = useState(false);
  const offered = [...options, ...chosen.filter((entry) => !options.some((option) => option.label === entry)).map((entry) => ({ label: entry, hint: '' }))];
  const shown = all ? offered : offered.filter((option, index) => index < SHOWN_FIRST || chosen.includes(option.label));

  function choose(entry: string): void {
    if (chosen.includes(entry)) onChange(chosen.filter((held) => held !== entry));
    else onChange(many ? [...chosen, entry] : [entry]);
  }

  function add(event: Event): void {
    event.preventDefault();
    const entry = typed.trim();
    if (entry === '') return;
    if (!chosen.includes(entry)) onChange(many ? [...chosen, entry] : [entry]);
    setTyped('');
    setTyping(false);
  }

  return (
    <fieldset class="shape-group">
      <legend>{label}</legend>
      <div class="shape-options">
        {shown.map((option) => (
          <button key={option.label} type="button" class="shape-option" aria-pressed={chosen.includes(option.label)} data-hint={chosen.includes(option.label) ? 'Takes this out' : 'Chooses this'} onClick={() => choose(option.label)}>
            <span class="shape-option-label">{option.label}</span>
            {option.hint !== '' && <span class="shape-option-hint">{option.hint}</span>}
          </button>
        ))}
        {shown.length < offered.length && (
          <button type="button" class="shape-option is-quiet" data-hint="Shows the rest of the choices" onClick={() => setAll(true)}>
            More choices
          </button>
        )}
        {!typing && (!many || chosen.length < LIMITS.shapeChoices) && (
          <button type="button" class="shape-option is-quiet" data-hint="Lets you type your own answer" onClick={() => setTyping(true)}>
            {own}
          </button>
        )}
      </div>
      {typing && (
        <form class="add-row shape-own" onSubmit={add}>
          <label class="visually-hidden" for={id}>
            {own}
          </label>
          <input id={id} type="text" maxLength={LIMITS.shapeLabel} placeholder={own} value={typed} ref={(field) => field?.focus()} onInput={(event) => setTyped(event.currentTarget.value)} />
          <button data-hint="Adds your own answer" class="button" type="submit">
            Add
          </button>
        </form>
      )}
    </fieldset>
  );
}

export function KindField({ shape, onChange }: { shape: ProjectShape; onChange: SetShape }) {
  return <ShapeChoices id="shape-type" label="What kind of project is it?" own="Something else" options={SHAPE_TYPES} chosen={shape.type === '' ? [] : [shape.type]} onChange={([type = '']) => onChange({ ...shape, type })} />;
}

export function LengthField({ shape, onChange }: { shape: ProjectShape; onChange: SetShape }) {
  return <ShapeChoices id="shape-scale" label="How long does it run?" own="Something else" options={SHAPE_SCALES} chosen={shape.scale === '' ? [] : [shape.scale]} onChange={([scale = '']) => onChange({ ...shape, scale })} />;
}

export function ReachField({ shape, onChange }: { shape: ProjectShape; onChange: SetShape }) {
  return <ShapeChoices id="shape-reach" label="How far does it reach?" own="Something else" options={SHAPE_REACHES} chosen={shape.reach === '' ? [] : [shape.reach]} onChange={([reach = '']) => onChange({ ...shape, reach })} />;
}

export function PurposeField({ shape, onChange }: { shape: ProjectShape; onChange: SetShape }) {
  return <ShapeChoices id="shape-purposes" label="What is it for?" own="Something else" many options={SHAPE_PURPOSES} chosen={shape.purposes} onChange={(purposes) => onChange({ ...shape, purposes })} />;
}

export function PartsField({ shape, onChange }: { shape: ProjectShape; onChange: SetShape }) {
  return <ShapeChoices id="shape-parts" label="What goes into it?" own="Something else" many options={partsFor(shape.type)} chosen={shape.parts} onChange={(parts) => onChange({ ...shape, parts })} />;
}

export function ShapeSummary({ shape }: { shape: ProjectShape }) {
  const rows: Array<[string, string[]]> = [
    ['Kind', shape.type === '' ? [] : [shape.type]],
    ['Length', shape.scale === '' ? [] : [shape.scale]],
    ['Reach', shape.reach === '' ? [] : [shape.reach]],
    ['For', shape.purposes],
    ['Goes into it', shape.parts],
  ];
  return (
    <dl class="shape-summary">
      {rows
        .filter(([, values]) => values.length > 0)
        .map(([label, values]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {values.map((value) => (
                <span key={value} class="shape-tag">
                  {value}
                </span>
              ))}
            </dd>
          </div>
        ))}
    </dl>
  );
}
