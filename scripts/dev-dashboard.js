'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const port = Number(process.env.PORT || 4173);
const build = spawn(process.execPath, [path.join(__dirname, 'build-dashboard.js')], {
  cwd: root,
  stdio: 'inherit'
});

build.on('exit', (code) => {
  if (code !== 0) process.exit(code);

  const server = http.createServer((request, response) => {
    const requested = request.url === '/' ? '/bot-dashboard.html' : request.url.split('?')[0];
    const filePath = path.resolve(root, 'dashboard-dist', `.${requested}`);
    if (!filePath.startsWith(path.join(root, 'dashboard-dist'))) {
      response.writeHead(403).end('Forbidden');
      return;
    }
    fs.readFile(filePath, (error, content) => {
      if (error) {
        response.writeHead(404).end('Not found');
        return;
      }
      const extension = path.extname(filePath);
      const contentType = extension === '.html' ? 'text/html'
        : extension === '.css' ? 'text/css'
          : extension === '.js' ? 'text/javascript'
            : extension === '.map' ? 'application/json'
              : 'application/octet-stream';
      response.writeHead(200, { 'Content-Type': contentType }).end(content);
    });
  });

  server.listen(port, () => {
    console.log(`Bot dashboard available at http://localhost:${port}/bot-dashboard.html`);
  });
});
