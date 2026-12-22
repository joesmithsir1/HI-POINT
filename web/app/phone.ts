import { useEffect, useState } from 'preact/hooks';

export const PHONE = '(max-width: 699px)';

export function isPhone(): boolean {
  return matchMedia(PHONE).matches;
}

export function usePhone(): boolean {
  const [phone, setPhone] = useState(isPhone);
  useEffect(() => {
    const query = matchMedia(PHONE);
    const update = (): void => setPhone(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return phone;
}
