// Deterrents against casual copying (production only). A browser can never hide what it is shown, so this only
// stops the easy routes: right-click / long-press "save image", drag-out, text copy, view-source and save shortcuts.
const editable = (t: EventTarget | null) => t instanceof Element && !!t.closest('input, textarea, [contenteditable="true"]');

export const protect = () => {
  if (!import.meta.env.PROD) return;
  const on = (type: string, fn: (e: any) => void) => document.addEventListener(type, fn, {capture: true});
  on('contextmenu', e => { if (!editable(e.target)) e.preventDefault(); });
  on('dragstart', e => e.preventDefault());
  on('selectstart', e => { if (!editable(e.target)) e.preventDefault(); });
  on('copy', e => { if (!editable(e.target)) e.preventDefault(); });
  on('cut', e => { if (!editable(e.target)) e.preventDefault(); });
  on('keydown', (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    const mod = e.ctrlKey || e.metaKey;
    const devtools = k === 'f12' || (mod && e.shiftKey && ['i', 'j', 'c', 'k'].includes(k)) || (e.metaKey && e.altKey && ['i', 'j', 'c', 'u'].includes(k));
    const source = mod && ['u', 's', 'p'].includes(k) && !editable(e.target);
    if (devtools || source) { e.preventDefault(); e.stopPropagation(); }
  });
};
