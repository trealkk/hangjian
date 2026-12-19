'use strict';
const data = require('node:fs').readFileSync(__dirname + '/../tests/player.html');
const server = require('node:http').createServer((req, res) => {
  if (req.url !== '/' || req.method !== 'GET') {
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(data);
});
server.listen(0, '127.0.0.1', () => console.log('http://127.0.0.1:' + server.address().port + '/'));
setTimeout(() => server.close(), 600000).unref();
