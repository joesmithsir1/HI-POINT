import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { readGrid } from '../export/read-table';
import { copyPicture, copyTable, savePicture, saveTable, type Picture } from '../export/share';
import type { Grid } from '../export/table';

interface ExportableProps {
  title: string;
  note?: string;
  rows?: (report: (progress: string) => void) => Promise<Grid | null>;
  picture?: () => Picture;
  table?: boolean;
  children: ComponentChildren;
}

export function Exportable({ title, note = '', rows, picture, table = true, children }: ExportableProps) {
  const frame = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function withTable(act: 'copy' | 'save'): Promise<void> {
    setBusy(true);
    setStatus('');
    const grid = rows === undefined ? (frame.current === null ? null : readGrid(frame.current)) : await rows(setStatus);
    if (grid === null || grid.rows.length === 0) {
      setStatus('There is nothing here to export.');
    } else if (act === 'save') {
      setStatus(`Downloaded: ${saveTable({ title, note, ...grid })}`);
    } else {
      const copied = await copyTable({ title, note, ...grid });
      setStatus(copied ? `Copied ${grid.rows.length} ${grid.rows.length === 1 ? 'row' : 'rows'}. Paste into an email, document or slide.` : 'This browser did not allow the copy. Use Download for Excel.');
    }
    setBusy(false);
  }

  async function withPicture(act: 'copy' | 'save'): Promise<void> {
    if (picture === undefined) return;
    setBusy(true);
    setStatus('');
    if (act === 'save') {
      const name = await savePicture(picture());
      setStatus(name === null ? 'The picture was not made. Try again.' : `Downloaded: ${name}`);
    } else {
      setStatus((await copyPicture(picture())) ? 'Copied the chart as a picture. Paste into an email, document or slide.' : 'This browser did not allow the copy. Use Download picture.');
    }
    setBusy(false);
  }

  return (
    <div class="exportable" ref={frame}>
      <div class="export-tools" role="group" aria-label={`Export: ${title}`}>
        {picture !== undefined && (
          <>
            <button data-hint="Copies this chart as a picture to paste into an email, document or slide" class="export-button" type="button" disabled={busy} onClick={() => void withPicture('copy')}>
              Copy chart
            </button>
            <button data-hint="Saves this chart as a picture file" class="export-button" type="button" disabled={busy} onClick={() => void withPicture('save')}>
              Download picture
            </button>
          </>
        )}
        {table && (
          <>
            <button data-hint="Copies this table to paste into an email, document or slide" class="export-button" type="button" disabled={busy} onClick={() => void withTable('copy')}>
              Copy table
            </button>
            <button data-hint="Saves this table as an Excel file" class="export-button" type="button" disabled={busy} onClick={() => void withTable('save')}>
              Download for Excel
            </button>
          </>
        )}
      </div>
      <p class="export-status" role="status">
        {status}
      </p>
      {children}
    </div>
  );
}
