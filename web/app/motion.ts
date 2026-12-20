export function withTransition(update: () => void): Promise<void> {
  if (!('startViewTransition' in document) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    update();
    return Promise.resolve();
  }
  const transition = document.startViewTransition(
    () =>
      new Promise<void>((resolve) => {
        update();
        setTimeout(resolve, 0);
      }),
  );
  const settled = (): void => undefined;
  transition.ready.catch(settled);
  transition.updateCallbackDone.catch(settled);
  return transition.finished.catch(settled);
}
