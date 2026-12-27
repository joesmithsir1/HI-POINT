import { useEffect, useRef, useState } from 'preact/hooks';
import { LIMITS, type Project } from '../../../src/shared/api';
import { changeProject } from '../projects-store';
import { navigate } from '../router';
import { ConfirmButton } from './ConfirmButton';

export function WorkspaceName({ project }: { project: Project }) {
  const [title, setTitle] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const editing = title !== null;

  useEffect(() => {
    if (editing) field.current?.focus();
  }, [editing]);

  async function save(event: Event): Promise<void> {
    event.preventDefault();
    if (title === null || title.trim() === '') return setStatus('Enter a name.');
    if (!(await changeProject(project.id, 'PATCH', '', { title }))) return setStatus('The name was not saved. Try again.');
    setTitle(null);
    setStatus('');
  }

  async function remove(): Promise<void> {
    if (await changeProject(project.id, 'DELETE', '')) navigate('/workspace');
    else setStatus('This was not deleted. Try again.');
  }

  return (
    <div class="workspace-name">
      {title === null ? (
        <>
          <button class="button button-small" type="button" data-hint="Changes the name of this workspace" aria-label={`Rename: ${project.title}`} onClick={() => setTitle(project.title)}>
            Rename
          </button>
          {project.isOwner && <ConfirmButton label="Delete" confirmLabel="Delete for good" describes={project.title} onConfirm={() => void remove()} />}
        </>
      ) : (
        <form onSubmit={(event) => void save(event)}>
          <label class="visually-hidden" for="workspace-name">
            Name of this workspace
          </label>
          <input id="workspace-name" type="text" maxLength={LIMITS.projectTitle} value={title} ref={field} onInput={(event) => setTitle(event.currentTarget.value)} />
          <button class="button button-small button-solid" type="submit" data-hint="Saves the new name">
            Save
          </button>
          <button
            class="button button-small"
            type="button"
            data-hint="Keeps the old name"
            onClick={() => {
              setTitle(null);
              setStatus('');
            }}
          >
            Cancel
          </button>
        </form>
      )}
      {status !== '' && (
        <p class="form-status" role="status">
          {status}
        </p>
      )}
    </div>
  );
}
