import { useState } from 'preact/hooks';
import { PutOnDesk } from './PutOnDesk';
import { LIMITS, PICTURE_PATH, PICTURE_REF, type Picture } from '../../../src/shared/api';
import { pictureTitle, sizeText } from '../outside';
import { shrinkPicture } from '../picture-shrink';
import { addPicture, removePicture, savePicture, usePictures } from '../pictures-store';
import { changeProject } from '../projects-store';
import { ConfirmButton } from './ConfirmButton';
import { UseInProject } from './UseInProject';

export function PictureCard({ picture }: { picture: Picture }) {
  const [title, setTitle] = useState(picture.title);
  const [status, setStatus] = useState('');

  async function rename(): Promise<void> {
    if (title.trim() === '' || title.trim() === picture.title) return setTitle(picture.title);
    setStatus((await savePicture(picture.id, { title: title.trim() })) ? 'Name saved.' : 'The name was not saved. Try again.');
  }

  return (
    <li class="picture-card">
      <a class="picture-frame" href={PICTURE_PATH(picture.id)} target="_blank" rel="noopener noreferrer" aria-label={`Open the picture: ${picture.title}`}>
        <img src={PICTURE_PATH(picture.id)} alt={picture.title} width={picture.width} height={picture.height} loading="lazy" />
      </a>
      <label class="visually-hidden" for={`picture-title-${picture.id}`}>
        Name of this picture
      </label>
      <input id={`picture-title-${picture.id}`} class="picture-title" type="text" maxLength={LIMITS.title} value={title} onInput={(event) => setTitle(event.currentTarget.value)} onBlur={() => void rename()} />
      <p class="item-meta item-meta-flush">
        {picture.width.toLocaleString('en-US')} × {picture.height.toLocaleString('en-US')}, {sizeText(picture.size)}
      </p>
      <UseInProject
        id={`picture-project-${picture.id}`}
        uses={[
          {
            label: 'Lay out on its desk',
            hint: 'Puts this picture on the desk of the project chosen',
            board: true,
            done: (project) => `On the desk of ${project}.`,
            run: (projectId) => changeProject(projectId, 'POST', '/panels', { kind: 'picture', refKey: PICTURE_REF(picture.id), title: picture.title.slice(0, LIMITS.panelTitle) }),
          },
        ]}
      />
      <PutOnDesk offer={{ kind: 'picture', refKey: String(picture.id), title: picture.title }} />
      <ConfirmButton label="Remove" confirmLabel="Confirm remove" describes={picture.title} onConfirm={() => void removePicture(picture.id)} />
      <p class="form-status" role="status">
        {status}
      </p>
    </li>
  );
}

export function Pictures() {
  const { pictures, failed } = usePictures();
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const all = pictures ?? [];
  const room = LIMITS.picturesPerAccount - all.length;

  async function add(input: HTMLInputElement): Promise<void> {
    const files = [...(input.files ?? [])];
    input.value = '';
    if (files.length === 0) return;
    setBusy(true);
    const notes: string[] = [];
    for (const file of files.slice(0, Math.max(room, 0))) {
      setStatus(`Making ${file.name} smaller.`);
      const shrunk = await shrinkPicture(file);
      if (shrunk === null) {
        notes.push(`${file.name} could not be read as a picture here. Save it as a JPEG or PNG first.`);
        continue;
      }
      const result = await addPicture({ title: pictureTitle(file.name), width: shrunk.width, height: shrunk.height, data: shrunk.data });
      notes.push(
        result === 201
          ? `${file.name} saved at ${shrunk.width.toLocaleString('en-US')} × ${shrunk.height.toLocaleString('en-US')}, ${sizeText(shrunk.size)}, from ${sizeText(shrunk.from.size)}.`
          : result === 409
            ? `${file.name} was not saved. The limit is ${LIMITS.picturesPerAccount} pictures.`
            : `${file.name} was not saved. Try again.`,
      );
    }
    if (files.length > Math.max(room, 0)) notes.push(`Only ${Math.max(room, 0)} more can be kept. The limit is ${LIMITS.picturesPerAccount} pictures.`);
    setBusy(false);
    setStatus(notes.join(' '));
  }

  return (
    <section id="workspace-pictures" class="plate workspace-plate pictures" aria-labelledby="pictures-title">
      <header class="contacts-head">
        <h2 id="pictures-title">
          Pictures <span class="area-event-total">{all.length}</span>
        </h2>
        <label class={`button button-small picture-add${busy || room <= 0 ? ' is-off' : ''}`} data-hint="Chooses pictures from this device. Each is made smaller before it is saved">
          Add pictures
          <input class="visually-hidden" type="file" accept="image/*" multiple disabled={busy || room <= 0} onChange={(event) => void add(event.currentTarget)} />
        </label>
      </header>
      <p class="basis">
        Each picture is made smaller on this device, to at most {LIMITS.pictureSide.toLocaleString('en-US')} pixels on its long side and {sizeText(LIMITS.pictureBytes)}, then saved. Up to {LIMITS.picturesPerAccount} are kept. They are yours;
        a picture put on a board is seen by the people on that project.
      </p>
      <p class="form-status" role="status">
        {status}
      </p>
      {failed && pictures === null && <p class="notice">The pictures did not load. Reload this page.</p>}
      {pictures !== null && all.length === 0 && <p class="empty">No pictures yet.</p>}
      {all.length > 0 && (
        <ul class="picture-cards">
          {all.map((picture) => (
            <PictureCard key={picture.id} picture={picture} />
          ))}
        </ul>
      )}
    </section>
  );
}
