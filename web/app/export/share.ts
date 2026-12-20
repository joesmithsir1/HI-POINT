import { workbook } from './excel';
import { plainFileName } from './outline';
import { tableHtml, tableText, type TableData } from './table';

const EXCEL = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const AUTHOR = 'Hi-Pointe Cannabis';
const PICTURE_SCALE = 2;

export function saveBlob(blob: Blob, name: string): void {
  const address = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = address;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(address), 60000);
}

export async function copyTable(data: TableData): Promise<boolean> {
  const text = tableText(data);
  try {
    if (typeof ClipboardItem !== 'undefined') {
      await navigator.clipboard.write([
        new ClipboardItem({ 'text/html': new Blob([tableHtml(data)], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) }),
      ]);
      return true;
    }
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function saveTable(data: TableData): string {
  const name = plainFileName(data.title, 'xlsx');
  saveBlob(new Blob([workbook(data, AUTHOR, `${new Date().toISOString().slice(0, 19)}Z`) as BlobPart], { type: EXCEL }), name);
  return name;
}

export interface Picture {
  title: string;
  svg: string;
  width: number;
  height: number;
}

function pictureBlob(picture: Picture): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = picture.width * PICTURE_SCALE;
      canvas.height = picture.height * PICTURE_SCALE;
      const context = canvas.getContext('2d');
      if (context === null) return reject(new Error('no canvas'));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => (blob === null ? reject(new Error('no picture')) : resolve(blob)), 'image/png');
    };
    image.onerror = () => reject(new Error('picture not drawn'));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(picture.svg)}`;
  });
}

export async function copyPicture(picture: Picture): Promise<boolean> {
  try {
    if (typeof ClipboardItem === 'undefined') return false;
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pictureBlob(picture) })]);
    return true;
  } catch {
    return false;
  }
}

export async function savePicture(picture: Picture): Promise<string | null> {
  try {
    const name = plainFileName(picture.title, 'png');
    saveBlob(await pictureBlob(picture), name);
    return name;
  } catch {
    return null;
  }
}
