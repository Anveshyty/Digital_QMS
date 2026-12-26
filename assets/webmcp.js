// Offers in-browser agents a read-only search of the public module list. It cannot reach records in the app.
(function () {
  var context = navigator.modelContext;
  if (!context || !context.registerTool) return;
  context.registerTool({
    name: 'search_modules',
    description: 'Search the eQMS modules by keyword and return their names and summaries. An empty query returns all of them.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'Words to look for, such as "batch record"' } }
    },
    annotations: { readOnlyHint: true },
    execute: async function (input) {
      var response = await fetch('/modules.json');
      if (!response.ok) throw new Error('The module list could not be loaded (HTTP ' + response.status + ').');
      var words = String((input && input.query) || '').toLowerCase().split(/\s+/).filter(Boolean);
      var found = (await response.json()).filter(function (m) {
        var text = (m.name + ' ' + m.summary).toLowerCase();
        return words.every(function (w) { return text.includes(w); });
      });
      return { content: [{ type: 'text', text: JSON.stringify(found) }] };
    }
  });
})();
