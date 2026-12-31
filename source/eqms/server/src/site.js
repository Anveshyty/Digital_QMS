'use strict';
// b81: the public website around the app (sqlcloudly.com), served by this server instead of Apache and PHP.
// EQMS_SITE_DIR names the folder (default: ../site when it exists). It has index.html (the app's loader), index.md,
// the pages, assets/, llms.txt, robots.txt, sitemap.xml, modules.json and .well-known/. The rules of the
// website's .htaccess and its read-only MCP endpoint (mcp.php) are kept here.
const fs = require('fs');
const path = require('path');
const express = require('express');

const VERSIONS = ['2025-06-18', '2025-03-26'];

function siteDir() {
  const d = process.env.EQMS_SITE_DIR || path.join(__dirname, '..', 'site');
  return fs.existsSync(path.join(d, 'index.html')) ? d : null;
}

function mcp(dir) {
  const modules = () => JSON.parse(fs.readFileSync(path.join(dir, 'modules.json'), 'utf8'));
  const search = (query) => {
    const words = String(query).toLowerCase().split(/\s+/).filter(Boolean);
    return modules().filter((m) => { const t = (m.name + ' ' + m.summary).toLowerCase(); return words.every((w) => t.indexOf(w) >= 0); });
  };
  return (req, res) => {
    res.set({ 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id', 'Cache-Control': 'no-store' });
    const fail = (status, id, code, message) => res.status(status).json({ jsonrpc: '2.0', id, error: { code, message } });
    if (req.method === 'OPTIONS') { res.status(204).end(); return; }
    if (req.method !== 'POST') { res.set('Allow', 'POST, OPTIONS'); fail(405, null, -32600, 'Send MCP messages with POST.'); return; }
    const version = req.headers['mcp-protocol-version'];
    if (version !== undefined && VERSIONS.indexOf(version) < 0) { fail(400, null, -32600, 'Unsupported protocol version.'); return; }
    const m = req.body;
    if (!m || typeof m !== 'object' || Array.isArray(m) || m.jsonrpc !== '2.0' || typeof m.method !== 'string') { fail(400, null, -32600, 'Send one JSON-RPC 2.0 request.'); return; }
    if (!Object.prototype.hasOwnProperty.call(m, 'id')) { res.status(202).end(); return; }
    const id = m.id;
    if (typeof id !== 'string' && !Number.isInteger(id)) { fail(400, null, -32600, 'The request id must be a string or an integer.'); return; }
    const p = m.params && typeof m.params === 'object' && !Array.isArray(m.params) ? m.params : {};
    let result;
    switch (m.method) {
      case 'initialize':
        result = { protocolVersion: VERSIONS.indexOf(p.protocolVersion) >= 0 ? p.protocolVersion : VERSIONS[0], capabilities: { tools: {} }, serverInfo: { name: 'eqms-modules', title: 'eQMS module search', version: '1.0.0' } };
        break;
      case 'ping': result = {}; break;
      case 'tools/list':
        result = { tools: [{ name: 'search_modules', title: 'Search eQMS modules', description: 'Search the eQMS modules by keyword and return their names and summaries. An empty query returns all of them.',
          inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'Words to look for, such as "batch record"' } } }, annotations: { readOnlyHint: true, openWorldHint: false } }] };
        break;
      case 'tools/call': {
        if (p.name !== 'search_modules') { fail(200, id, -32602, 'Unknown tool.'); return; }
        const q = p.arguments && p.arguments.query !== undefined ? p.arguments.query : '';
        if (typeof q !== 'string') { fail(200, id, -32602, 'query must be a string.'); return; }
        result = { content: [{ type: 'text', text: JSON.stringify(search(q)) }] };
        break;
      }
      default: fail(200, id, -32601, 'Method not found.'); return;
    }
    res.status(200).json({ jsonrpc: '2.0', id, result });
  };
}

function routes(a, dir, ssoOn) {
  // the single-file copies of the app keep records only in the visitor's browser: their addresses open the real sign-in page
  a.get(/^\/eQMS( \(1\)|%20\(1\))?\.html$/i, (req, res) => res.redirect(302, '/'));
  a.all(/^\/mcp\/?$/, mcp(dir));
  a.all(/^\/(server|source)(\/|$)/, (req, res) => res.status(403).type('text').send('Forbidden'));
  const home = (req, res) => {
    res.set({ Link: '</llms.txt>; rel=alternate, </index.md>; rel=alternate', Vary: 'Accept', 'Cache-Control': 'no-cache' });
    if (/text\/markdown/i.test(String(req.headers.accept || ''))) { res.type('text/markdown; charset=utf-8').send(fs.readFileSync(path.join(dir, 'index.md'), 'utf8')); return; }
    const s = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    res.type('html').send(s.replace('<script src="/assets/loader.js', '<script>window.EQMS_SSO=' + (ssoOn() ? 'true' : 'false') + ';</script><script src="/assets/loader.js'));
  };
  a.get(['/', '/index.html'], home);
  a.get('/index.md', (req, res) => { res.set({ Link: '</llms.txt>; rel=alternate', Vary: 'Accept', 'Cache-Control': 'no-cache' }); res.type('text/markdown; charset=utf-8').send(fs.readFileSync(path.join(dir, 'index.md'), 'utf8')); });
  const headers = (res, file) => {
    if (file.endsWith('.md')) res.set('Content-Type', 'text/markdown; charset=utf-8');
    // files named with ?v=<hash> by index.html never change under that name
    res.set('Cache-Control', res.req && res.req.query && res.req.query.v ? 'public, max-age=31536000, immutable' : 'no-cache');
  };
  a.use('/.well-known', express.static(path.join(dir, '.well-known'), { dotfiles: 'allow', index: false, setHeaders: headers }));
  a.use(express.static(dir, { dotfiles: 'ignore', index: false, redirect: false, setHeaders: headers }));
}

module.exports = { siteDir, routes, mcp };
