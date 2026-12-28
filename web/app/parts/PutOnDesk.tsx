import { useState } from 'preact/hooks';
import { useDeskHands, type DeskOffer } from '../desk-context';

export function PutOnDesk({ offer }: { offer: DeskOffer }) {
  const hands = useDeskHands();
  const [failed, setFailed] = useState(false);
  if (hands === null || !hands.can(offer)) return null;
  if (hands.placed(offer)) return <span class="desk-placed">{hands.inProject ? 'In this project' : 'On the desk'}</span>;
  return (
    <button
      data-hint={hands.inProject ? 'Adds this to the project you are in and puts it on its desk' : 'Puts this on the desk, where it can be moved and sized'}
      class={`button button-small desk-put${failed ? ' is-armed' : ''}`}
      type="button"
      aria-label={`${hands.inProject ? 'Add to this project' : 'Put on the desk'}: ${offer.title}`}
      onClick={() => void hands.place(offer).then((ok) => setFailed(!ok))}
    >
      {failed ? 'Not placed. Try again' : hands.inProject ? 'Add to this project' : 'Put on the desk'}
    </button>
  );
}
