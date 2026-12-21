import { PICTURE_PATH, pictureIdOf, type Project } from '../../../src/shared/api';
import logoAddress from './hi-pointe-logo.png';
import { fileName, jpegSize, projectOutline, type Outline, type OutlinePicture } from './outline';
import { presentation } from './powerpoint';
import { saveBlob } from './share';
import { wordDocument } from './word';

type Maker = (outline: Outline, logo: Uint8Array, createdIso: string) => Uint8Array;

const KINDS = {
  word: { make: wordDocument as Maker, label: 'Plan', extension: 'docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  powerpoint: { make: presentation as Maker, label: 'Presentation', extension: 'pptx', type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' },
} as const;

export type ExportKind = keyof typeof KINDS;

async function boardPictures(project: Project): Promise<OutlinePicture[]> {
  const shown: OutlinePicture[] = [];
  for (const panel of project.panels) {
    const id = panel.kind === 'picture' ? pictureIdOf(panel.refKey) : null;
    if (id === null) continue;
    const response = await fetch(PICTURE_PATH(id));
    if (!response.ok) continue;
    const data = new Uint8Array(await response.arrayBuffer());
    const size = jpegSize(data);
    if (size !== null) shown.push({ title: panel.title === '' ? 'Picture' : panel.title, ...size, data });
  }
  return shown;
}

export async function downloadProject(project: Project, kind: ExportKind): Promise<string | null> {
  const { make, label, extension, type } = KINDS[kind];
  try {
    const response = await fetch(logoAddress);
    if (!response.ok) return null;
    const logo = new Uint8Array(await response.arrayBuffer());
    const now = new Date();
    const bytes = make(projectOutline(project, Math.floor(now.getTime() / 1000), await boardPictures(project)), logo, `${now.toISOString().slice(0, 19)}Z`);
    const name = fileName(project.title, label, extension);
    saveBlob(new Blob([bytes as BlobPart], { type }), name);
    return name;
  } catch {
    return null;
  }
}

export async function downloadScenario(outline: Outline): Promise<string | null> {
  try {
    const response = await fetch(logoAddress);
    if (!response.ok) return null;
    const logo = new Uint8Array(await response.arrayBuffer());
    const now = new Date();
    const bytes = wordDocument(outline, logo, `${now.toISOString().slice(0, 19)}Z`);
    const name = fileName(outline.title, 'Scenario', 'docx');
    saveBlob(new Blob([bytes as BlobPart], { type: KINDS.word.type }), name);
    return name;
  } catch {
    return null;
  }
}
