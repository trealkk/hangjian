'use strict';
const http = require('node:http');
// This bridge does not follow redirects, honor HTTP proxies, download models or accept URLs.
function request(port, path, body, signal, timeout = 40000) {
  if (![11434, 1234].includes(port)) throw Error('unsupported service');
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path,
        method: payload ? 'POST' : 'GET',
        agent: false,
        signal: AbortSignal.any([signal, AbortSignal.timeout(timeout)]),
        headers: payload
          ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }
          : {},
      },
      (res) => {
        let size = 0,
          data = '';
        res.setEncoding('utf8');
        res.on('data', (c) => {
          size += c.length;
          if (size > 1000000) req.destroy(Error('limit'));
          else data += c;
        });
        res.on('error', reject);
        res.on('end', () => {
          if (res.statusCode !== 200) return reject(Error('http'));
          try {
            resolve(JSON.parse(data));
          } catch {
            reject(Error('json'));
          }
        });
      },
    );
    req.on('error', reject);
    req.end(payload);
  });
}

module.exports = { request };
