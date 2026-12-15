/* Keep keyboard navigation predictable inside consultation screens on hardware keyboards. */
function bindConsultationTab(scope) {
  const controls = 'input:not([type="hidden"]), select, textarea, button, a[href], summary, [tabindex]';

  function isAvailable(control) {
    if (control.matches(':disabled') || control.closest('[hidden], [inert]') ||
        (control.hasAttribute('tabindex') && control.tabIndex < 0) ||
        !control.getClientRects().length || getComputedStyle(control).visibility !== 'visible') return false;

    if (control.localName === 'summary' &&
        (control.parentElement.localName !== 'details' ||
         control.parentElement.querySelector(':scope > summary') !== control)) return false;

    // Some browsers report layout rectangles for content inside collapsed details.
    for (let details = control.closest('details:not([open])'); details;
         details = details.parentElement.closest('details:not([open])')) {
      if (!details.querySelector(':scope > summary')?.contains(control)) return false;
    }
    return true;
  }

  document.addEventListener('keydown', event => {
    if (event.key !== 'Tab' || event.defaultPrevented || event.isComposing ||
        event.altKey || event.ctrlKey || event.metaKey) return;

    const current = document.activeElement;
    const screen = current?.closest(scope);
    if (!screen || !current.matches(controls)) return;

    const ordered = [...screen.querySelectorAll(controls)];
    const step = event.shiftKey ? -1 : 1;
    for (let index = ordered.indexOf(current) + step; index >= 0 && index < ordered.length; index += step) {
      const next = ordered[index];
      if (!isAvailable(next)) continue;
      next.focus();
      if (document.activeElement !== next) continue;
      event.preventDefault();
      break;
    }
    // At either end, leave focus movement to the browser.
  });
}
