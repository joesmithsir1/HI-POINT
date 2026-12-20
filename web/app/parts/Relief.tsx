import { useEffect, useRef, useState } from 'preact/hooks';
import crestColor from '../../shared/models/crest-color.webp';
import crestNormal from '../../shared/models/crest-normal.webp';
import crestSurface from '../../shared/models/crest-surface.webp';
import crestMesh from '../../shared/models/crest.bin?url';
import heartColor from '../../shared/models/heart-color.webp';
import heartNormal from '../../shared/models/heart-normal.webp';
import heartMesh from '../../shared/models/heart.bin?url';
import { startRelief, type ReliefModel } from '../relief/viewer';

const MODELS: Record<'heart' | 'crest', ReliefModel> = {
  heart: { mesh: heartMesh, color: heartColor, normal: heartNormal, mapping: 'cube', finish: 'matte', spins: true },
  crest: { mesh: crestMesh, color: crestColor, normal: crestNormal, surface: crestSurface, mapping: 'planar', finish: 'metal', spins: false },
};

export function Relief({ name }: { name: keyof typeof MODELS }) {
  const holder = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    let stop: (() => void) | null = null;
    let left = false;
    const watcher = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting) || canvas.current === null) return;
        watcher.disconnect();
        void startRelief(canvas.current, MODELS[name]).then((stopper) => {
          if (left) stopper?.();
          else {
            stop = stopper;
            setLive(stopper !== null);
          }
        });
      },
      { rootMargin: '300px' },
    );
    if (holder.current !== null) watcher.observe(holder.current);
    return () => {
      left = true;
      watcher.disconnect();
      stop?.();
    };
  }, [name]);

  return (
    <span class={`relief relief-${name}${live ? ' is-live' : ''}`} ref={holder} aria-hidden="true">
      <canvas ref={canvas} />
    </span>
  );
}
