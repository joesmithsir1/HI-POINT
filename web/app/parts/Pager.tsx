import { count } from '../format';

interface PagerProps {
  page: number;
  pageSize: number;
  total: number;
  noun: string;
  onPage: (page: number) => void;
}

export function Pager({ page, pageSize, total, noun, onPage }: PagerProps) {
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  return (
    <div class="pager">
      <p class="pager-count" role="status">
        {total === 0 ? `No ${noun}` : `Showing ${count(first)} to ${count(last)} of ${count(total)} ${noun}`}
      </p>
      <div class="pager-buttons">
        <button data-hint="Shows the page before" class="button button-small" type="button" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous page
        </button>
        <button data-hint="Shows the page after" class="button button-small" type="button" disabled={last >= total} onClick={() => onPage(page + 1)}>
          Next page
        </button>
      </div>
    </div>
  );
}
