// Loads the app's template, then the app itself, which replaces the static text in #root.
(function () {
  var data = document.currentScript.dataset;
  var status = document.getElementById('eqms-status');
  function failed() { status.textContent = 'The app could not be loaded. Check your connection and reload the page.'; }
  status.textContent = 'Loading the app…';
  var preload = document.createElement('link');
  preload.rel = 'preload'; preload.as = 'script'; preload.href = data.app;
  document.head.appendChild(preload);
  fetch(data.template).then(function (r) {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.text();
  }).then(function (html) {
    document.getElementById('tpl').innerHTML = html;
    var script = document.createElement('script');
    script.src = data.app;
    script.onerror = failed;
    document.body.appendChild(script);
  }).catch(failed);
})();
