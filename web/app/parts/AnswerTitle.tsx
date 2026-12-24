import { Fragment } from 'preact';

const NAME = 'Hi-Pointe';

export function AnswerTitle({ id, text }: { id?: string; text: string }) {
  return (
    <h2 id={id}>
      {text.split(NAME).map((part, index) => (
        <Fragment key={index}>
          {index > 0 && <span class="unbroken">{NAME}</span>}
          {part}
        </Fragment>
      ))}
    </h2>
  );
}
