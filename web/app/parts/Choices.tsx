export interface Choice<Id extends string> {
  id: Id;
  label: string;
}

export function Choices<Id extends string>({ label, id, choices, chosen, onChoose }: { label: string; id: string; choices: Array<Choice<Id>>; chosen: Id; onChoose: (id: Id) => void }) {
  return (
    <div class="field map-products">
      <span class="field-label" id={id}>
        {label}
      </span>
      <div class="segmented" role="group" aria-labelledby={id} data-count={choices.length}>
        {choices.map((choice) => (
          <button key={choice.id} type="button" class="segment" aria-pressed={chosen === choice.id} onClick={() => onChoose(choice.id)}>
            {choice.label}
          </button>
        ))}
      </div>
    </div>
  );
}
