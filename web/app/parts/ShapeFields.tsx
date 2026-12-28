import { useState } from 'preact/hooks';
import { LIMITS, type ProjectShape } from '../../../src/shared/api';
import { SHAPE_PARTS, SHAPE_PURPOSES, SHAPE_REACHES, SHAPE_SCALES, SHAPE_TYPES, type ShapeOption } from '../../../src/shared/project-shape';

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

export function ShapeChoices({ id, label, own, options, chosen, many = false, onChange }: ShapeChoicesProps) {
  const [typed, setTyped] = useState('');
  const shown = [...options, ...chosen.filter((entry) => !options.some((option) => option.label === entry)).map((entry) => ({ label: entry, hint: '' }))];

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
      </div>
      {(!many || chosen.length < LIMITS.shapeChoices) && (
        <form class="add-row shape-own" onSubmit={add}>
          <label class="visually-hidden" for={id}>
            {own}
          </label>
          <input id={id} type="text" maxLength={LIMITS.shapeLabel} placeholder={own} value={typed} onInput={(event) => setTyped(event.currentTarget.value)} />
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

export function SizeFields({ shape, onChange }: { shape: ProjectShape; onChange: SetShape }) {
  return (
    <>
      <ShapeChoices id="shape-scale" label="How long does it run?" own="Another length" options={SHAPE_SCALES} chosen={shape.scale === '' ? [] : [shape.scale]} onChange={([scale = '']) => onChange({ ...shape, scale })} />
      <ShapeChoices id="shape-reach" label="How far does it reach?" own="Somewhere else" options={SHAPE_REACHES} chosen={shape.reach === '' ? [] : [shape.reach]} onChange={([reach = '']) => onChange({ ...shape, reach })} />
    </>
  );
}

export function PurposeField({ shape, onChange }: { shape: ProjectShape; onChange: SetShape }) {
  return <ShapeChoices id="shape-purposes" label="What is it for? Choose any." own="Another reason" many options={SHAPE_PURPOSES} chosen={shape.purposes} onChange={(purposes) => onChange({ ...shape, purposes })} />;
}

export function PartsField({ shape, onChange }: { shape: ProjectShape; onChange: SetShape }) {
  return <ShapeChoices id="shape-parts" label="What goes into it? Choose any." own="Another piece" many options={SHAPE_PARTS} chosen={shape.parts} onChange={(parts) => onChange({ ...shape, parts })} />;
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
