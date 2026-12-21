import { LIMITS } from '../../src/shared/api';
import { shrinkPlan } from './outside';

export interface Shrunk {
  data: string;
  width: number;
  height: number;
  size: number;
  from: { width: number; height: number; size: number };
}

async function decode(file: Blob): Promise<ImageBitmap | null> {
  try {
    return await createImageBitmap(file);
  } catch {
    return null;
  }
}

function encode(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
}

async function base64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let start = 0; start < bytes.length; start += 0x8000) binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  return btoa(binary);
}

export async function shrinkPicture(file: Blob): Promise<Shrunk | null> {
  const source = await decode(file);
  if (source === null) return null;
  const from = { width: source.width, height: source.height, size: file.size };
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (context === null || from.width < 1 || from.height < 1) return null;
  for (const step of shrinkPlan(from, LIMITS.pictureSide)) {
    if (canvas.width !== step.width || canvas.height !== step.height) {
      canvas.width = step.width;
      canvas.height = step.height;
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, step.width, step.height);
      context.imageSmoothingQuality = 'high';
      context.drawImage(source, 0, 0, step.width, step.height);
    }
    const blob = await encode(canvas, step.quality);
    if (blob !== null && blob.size <= LIMITS.pictureBytes) return { data: await base64(blob), width: step.width, height: step.height, size: blob.size, from };
  }
  return null;
}
