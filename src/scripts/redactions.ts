export function setRedaction(button: HTMLElement, open: boolean) {
  button.setAttribute('aria-expanded', String(open));
  // While covered, the label says what the bar is. Once open, the text speaks for itself.
  if (open) button.removeAttribute('aria-label');
  else button.setAttribute('aria-label', button.dataset.label!);
}

export function setAllRedactions(open: boolean) {
  const bars = document.querySelectorAll<HTMLElement>('.redaction');
  bars.forEach((bar) => setRedaction(bar, open));
  return bars.length;
}

document.querySelectorAll<HTMLElement>('.redaction').forEach((bar) => {
  bar.addEventListener('click', () => setRedaction(bar, bar.getAttribute('aria-expanded') !== 'true'));
});
