const http = require('http');
const fs = require('fs');
const path = require('path');

// Local preview only. The live site is served by Netlify.
const PORT = 8000;
const ROOT = __dirname;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

// Use the same security headers as the live site (the "/*" block in _headers)
const securityHeaders = {};
let inBlock = false;
for (const line of fs.readFileSync(path.join(ROOT, '_headers'), 'utf8').split(/\r?\n/)) {
  if (/^\S/.test(line)) inBlock = line.trim() === '/*';
  else if (inBlock && line.includes(':')) {
    const i = line.indexOf(':');
    securityHeaders[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
}
delete securityHeaders['Strict-Transport-Security']; // localhost has no HTTPS

const server = http.createServer((req, res) => {
  const send = (code, type, body) => {
    res.writeHead(code, { ...securityHeaders, 'Content-Type': type });
    res.end(body);
  };

  let relative;
  try {
    relative = decodeURIComponent(req.url.split('?')[0]);
  } catch {
    return send(400, 'text/plain', 'Bad Request');
  }
  if (relative === '/admin') {
    res.writeHead(301, { Location: '/admin/' });
    return res.end();
  }
  // On the live site netlify/edge-functions/pages.js answers these
  if (/^\/(gift|shop)(\/|$)/.test(relative)) relative = '/';
  const filePath = path.join(ROOT, relative.endsWith('/') ? `${relative}index.html` : relative);
  const type = MIME_TYPES[path.extname(filePath).toLowerCase()];
  const parts = path.relative(ROOT, filePath).split(path.sep);

  // Stay inside the project, and never serve hidden folders or unknown file types
  if (!type || parts.some(p => p.startsWith('.'))) return send(404, 'text/plain', 'File Not Found');

  fs.readFile(filePath, (error, content) => {
    if (error) return send(404, 'text/plain', 'File Not Found');
    send(200, type, content);
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Server running at http://localhost:${PORT}/`);
});
