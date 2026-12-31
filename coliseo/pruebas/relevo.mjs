// Relevo MQTT de mentira para probar el online sin salir de la compu: node pruebas/relevo.mjs [puerto]
import http from 'node:http';
import { createHash } from 'node:crypto';
const puerto = +(process.argv[2] || 8766), clientes = new Set();
const marco = (d) => { const n = d.length, h = n < 126 ? Buffer.from([0x82, n]) : n < 65536 ? Buffer.from([0x82, 126, n >> 8, n & 255]) : (() => { const b = Buffer.alloc(10); b[0] = 0x82; b[1] = 127; b.writeUInt32BE(n, 6); return b; })(); return Buffer.concat([h, d]); };
const srv = http.createServer((_, r) => r.end('relevo'));
srv.on('upgrade', (q, s) => {
  s.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Protocol: mqtt\r\nSec-WebSocket-Accept: ${createHash('sha1').update(q.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`);
  const c = { s, temas: new Set() }; clientes.add(c); let b = Buffer.alloc(0), m = Buffer.alloc(0); const chau = () => clientes.delete(c); s.on('close', chau); s.on('error', chau);
  s.on('data', (d) => {
    b = Buffer.concat([b, d]);
    for (;;) { if (b.length < 6) return; let n = b[1] & 127, o = 2; if (n === 126) { n = b.readUInt16BE(2); o = 4; } else if (n === 127) { n = b.readUInt32BE(6); o = 10; } if (b.length < o + 4 + n) return; const k = b.subarray(o, o + 4), x = Buffer.from(b.subarray(o + 4, o + 4 + n)); for (let i = 0; i < n; i++) x[i] ^= k[i & 3]; const op = b[0] & 15; b = b.subarray(o + 4 + n); if (op === 8) { s.end(); return; } m = Buffer.concat([m, x]); lee(); }
  });
  const lee = () => { for (;;) { if (m.length < 2) return; let n = 0, k = 0, o = 1, y; do { if (o >= m.length) return; y = m[o++]; n += (y & 127) << (7 * k++); } while (y & 128); if (m.length < o + n) return; const t = m[0] >> 4, cu = m.subarray(o, o + n), todo = Buffer.from(m.subarray(0, o + n)); m = m.subarray(o + n); if (t === 1) s.write(marco(Buffer.from([0x20, 2, 0, 0]))); else if (t === 8) { const l = cu.readUInt16BE(2); c.temas.add(cu.subarray(4, 4 + l).toString()); s.write(marco(Buffer.from([0x90, 3, cu[0], cu[1], 0]))); } else if (t === 12) s.write(marco(Buffer.from([0xd0, 0]))); else if (t === 3) { const tema = cu.subarray(2, 2 + cu.readUInt16BE(0)).toString(); for (const z of clientes) if (z.temas.has(tema)) z.s.write(marco(todo)); } } };
});
srv.listen(puerto, '127.0.0.1', () => console.log('relevo en ' + puerto));
