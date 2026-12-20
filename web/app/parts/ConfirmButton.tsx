import { useEffect, useState } from 'preact/hooks';

interface ConfirmButtonProps {
  label: string;
  confirmLabel: string;
  describes: string;
  onConfirm: () => void;
}

export function ConfirmButton({ label, confirmLabel, describes, onConfirm }: ConfirmButtonProps) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), 5000);
    return () => clearTimeout(timer);
  }, [armed]);

  return (
    <button
      class={`button button-small${armed ? ' is-armed' : ''}`}
      type="button"
      aria-label={`${armed ? confirmLabel : label}: ${describes}`}
      onBlur={() => setArmed(false)}
      onClick={() => {
        if (armed) onConfirm();
        setArmed(!armed);
      }}
    >
      {armed ? confirmLabel : label}
    </button>
  );
}
