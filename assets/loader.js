// Loads the app's libraries and template, then the app itself, which replaces the static text in #root.
(function () {
  var data = document.currentScript.dataset;
  var status = document.getElementById('eqms-status');
  function failed() { status.textContent = 'The app could not be loaded. Check your connection and reload the page.'; }
  function get(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    });
  }
  status.textContent = 'Loading the app…';
  window.EQMS_API = data.api; // the app keeps its records on this server
  var preload = document.createElement('link');
  preload.rel = 'preload'; preload.as = 'script'; preload.href = data.app;
  document.head.appendChild(preload);
  Promise.all([get(data.libs), get(data.template)]).then(function (parts) {
    // Scripts inserted as HTML do not run, so each one is copied into a new element.
    new DOMParser().parseFromString(parts[0], 'text/html').querySelectorAll('script').forEach(function (lib) {
      var copy = document.createElement('script');
      Array.from(lib.attributes).forEach(function (a) { copy.setAttribute(a.name, a.value); });
      copy.textContent = lib.textContent;
      document.body.appendChild(copy);
    });
    document.getElementById('tpl').innerHTML = parts[1];
    var script = document.createElement('script');
    script.src = data.app;
    script.onerror = failed;
    document.body.appendChild(script);
  }).catch(failed);
})();
