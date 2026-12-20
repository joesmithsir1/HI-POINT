export function nextIndex(index: number, count: number): number {
  return count === 0 ? 0 : (index + 1) % count;
}

export function previousIndex(index: number, count: number): number {
  return count === 0 ? 0 : (index - 1 + count) % count;
}

export function progress(done: number, total: number): { label: string; percent: number } {
  return { label: `${done} of ${total} done`, percent: total === 0 ? 0 : Math.round((done / total) * 100) };
}
