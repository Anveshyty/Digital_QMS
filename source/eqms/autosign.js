// TEST HARNESS ONLY (not part of the app): signs the "every change is signed" panel with the password of the person signed in,
// so the older regression suites keep testing their modules. Steps whose meaning is fixed by the module are left to the tests.
(() => {
  const typed = {};
  document.addEventListener('change', (e) => { const t = e.target; if (t && (t.id === 'lg-pw' || t.id === 'lg-np')) typed[t.id] = t.value; }, true);
  document.addEventListener('click', (e) => {
    const b = e.target && e.target.closest ? e.target.closest('button') : null; if (!b) return;
    const t = String(b.textContent || '').trim();
    if (t === 'Sign in' && typed['lg-pw']) window.__autosignPw = typed['lg-pw'];
    if (/new password/i.test(t) && typed['lg-np']) window.__autosignPw = typed['lg-np'];
  }, true);
  let busy = false;
  const go = () => {
    const p = document.querySelector('#es-panel[data-all="1"]');
    if (!p) { busy = false; return; }
    if (busy || window.__noAutosign || !window.__autosignPw) return;
    busy = true;
    const i = p.querySelector('#es-p'); if (!i) return;
    i.value = window.__autosignPw; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true }));
    setTimeout(() => { const s = document.getElementById('es-sign'); if (s) s.click(); }, 0);
  };
  new MutationObserver(go).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-all'] });
})();
