#!/usr/bin/env node
// stand-in for LibreOffice in npm test: answers --version and writes a two-page PDF for --convert-to pdf
const fs = require('fs'); const path = require('path'); const a = process.argv.slice(2);
if (a[0] === '--version') { console.log('LibreOffice 7.6.4.1 (test)'); process.exit(0); }
const out = a[a.indexOf('--outdir') + 1]; const src = a[a.length - 1];
if (/BROKEN/.test(fs.readFileSync(src, 'latin1'))) process.exit(1);
const base = path.basename(src).replace(/\.[^.]+$/, '');
fs.writeFileSync(path.join(out, base + '.pdf'), '%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R >> endobj\n4 0 obj << /Type /Page /Parent 2 0 R >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n');
