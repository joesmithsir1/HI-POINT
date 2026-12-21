import { useProjects } from '../projects-store';

export function CopyNotices({ onOpen }: { onOpen: (path: string) => void }) {
  const projects = useProjects();
  const unseen = (projects ?? []).filter((project) => project.copyUnseen);
  if (unseen.length === 0) return null;
  return (
    <ul class="copy-notices" aria-label="Copies sent to you">
      {unseen.map((project) => (
        <li key={project.id}>
          <span class="copy-notice-text">
            {project.copiedFrom} sent you a copy of <strong>{project.title}</strong>. It is yours to change.
          </span>
          <button data-hint="Opens your copy. The notice goes away once you have opened it" class="button button-small" type="button" onClick={() => onOpen(`/workspace/projects/${project.id}`)}>
            Open it
          </button>
        </li>
      ))}
    </ul>
  );
}
