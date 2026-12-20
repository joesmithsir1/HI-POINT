import type { Project } from '../../../src/shared/api';
import logoAddress from './hi-pointe-logo.png';
import { fileName, projectOutline, type Outline } from './outline';
import { presentation } from './powerpoint';
import { wordDocument } from './word';

type Maker = (outline: Outline, logo: Uint8Array, createdIso: string) => Uint8Array;

const KINDS = {
  word: { make: wordDocument as Maker, label: 'Plan', extension: 'docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  powerpoint: { make: presentation as Maker, label: 'Presentation', extension: 'pptx', type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' },
} as const;

export type ExportKind = keyof typeof KINDS;

export async function downloadProject(project: Project, kind: ExportKind): Promise<string | null> {
  const { make, label, extension, type } = KINDS[kind];
  try {
    const response = await fetch(logoAddress);
    if (!response.ok) return null;
    const logo = new Uint8Array(await response.arrayBuffer());
    const now = new Date();
    const bytes = make(projectOutline(project, Math.floor(now.getTime() / 1000)), logo, `${now.toISOString().slice(0, 19)}Z`);
    const name = fileName(project.title, label, extension);
    const address = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
    const link = document.createElement('a');
    link.href = address;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(address), 60000);
    return name;
  } catch {
    return null;
  }
}
