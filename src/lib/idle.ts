/**
 * Marks the page as idle while its window isn't the one in use (hidden, minimised or behind
 * another), so decorations can stop moving and cost nothing.
 */
export function watchIdle(): void {
  const update = () =>
    document.documentElement.classList.toggle('cp-idle', document.hidden || !document.hasFocus());
  window.addEventListener('focus', update);
  window.addEventListener('blur', update);
  document.addEventListener('visibilitychange', update);
  update();
}
