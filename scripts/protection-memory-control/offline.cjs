'use strict';
// Every free test runs behind this: no connection leaves this computer, whatever the code under test does with its fetch, its agent or its key.
// Loaded by the API's Jest configuration (setupFiles) and, for any other free run, by NODE_OPTIONS=--require. It stands below every client: fetch (undici), http, https,
// http2, tls and raw sockets all open through net.Socket.connect; names are not looked up either. This computer itself stays reachable (PostgreSQL, Redis, test servers).
// The paid check never loads it: its own guard lets the one approved address through, within the approved ceilings.
const net = require('node:net');
const dns = require('node:dns');
const dgram = require('node:dgram');
const HERE = /^(?:localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[?::1?\]?|::ffff:127(?:\.\d{1,3}){3})$/iu;
const DONE = Symbol.for('andeel.offline');
if (!net.Socket.prototype[DONE]) {
  const refusal = (host) => { process.stderr.write(`OFFLINE: a free test tried to reach ${host}; refused\n`); return Object.assign(new Error(`OFFLINE_REFUSED ${host}`), { code: 'OFFLINE_REFUSED' }); };
  const hostOf = (args) => { const [first, second] = Array.isArray(args[0]) ? args[0] : args;
    if (first !== null && typeof first === 'object') return first.path ? 'localhost' : first.host || 'localhost';
    return typeof second === 'string' ? second : 'localhost'; };
  const connect = net.Socket.prototype.connect;
  net.Socket.prototype.connect = function offlineConnect(...args) {
    const host = hostOf(args);
    if (HERE.test(host)) return connect.apply(this, args);
    const error = refusal(host); process.nextTick(() => this.destroy(error)); return this;
  };
  Object.defineProperty(net.Socket.prototype, DONE, { value: true });
  for (const name of ['lookup', 'resolve', 'resolve4', 'resolve6', 'resolveAny']) {
    const [plain, promised] = [dns[name], dns.promises[name]];
    dns[name] = function offlineLookup(host, ...rest) { if (HERE.test(host)) return plain.call(this, host, ...rest); const error = refusal(host); process.nextTick(() => rest.at(-1)(error)); return undefined; };
    dns.promises[name] = async function offlineLookup(host, ...rest) { if (HERE.test(host)) return promised.call(this, host, ...rest); throw refusal(host); };
  }
  const send = dgram.Socket.prototype.send;
  dgram.Socket.prototype.send = function offlineSend(...args) { const host = args.find((x, i) => i > 0 && typeof x === 'string') ?? 'localhost'; if (HERE.test(host)) return send.apply(this, args); throw refusal(host); };
}
