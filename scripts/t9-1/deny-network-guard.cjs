'use strict';
// RECOVERY-01 Task 9.1 - a DENY-ALL network guard PRELOAD for the free local runs (operator-only; never a CI step; never
// imported by production code). Loaded with `NODE_OPTIONS=--require <this file>`, so every Jest worker inherits it.
//
// Nothing may leave the machine: a socket to any host but loopback, a DNS lookup of any name but localhost, and every
// http / https / http2 request to a non-loopback host throw before a byte is sent. Provider, database and proxy variables
// are deleted from the environment (names only are counted, values never read). Each refusal is appended, as a host class
// and a count only, to the file named by T91_GUARD_LOG, so a run can prove that nothing was attempted.
const fs = require('node:fs');
const net = require('node:net');
const dns = require('node:dns');
const http = require('node:http');
const https = require('node:https');
const http2 = require('node:http2');

const SCRUB = /^(?:PG[A-Z0-9_]*|DATABASE_URL|SUPABASE_[A-Z0-9_]*|REDIS[A-Z0-9_]*|OPENAI_[A-Z0-9_]*|ANTHROPIC_[A-Z0-9_]*|GEMINI_[A-Z0-9_]*|GOOGLE_[A-Z0-9_]*|VERTEX_[A-Z0-9_]*|DEEPSEEK_[A-Z0-9_]*|SPEECHMATICS_[A-Z0-9_]*|ELEVENLABS_[A-Z0-9_]*|MODEL_PROVIDER|[A-Za-z0-9_]*[Pp][Rr][Oo][Xx][Yy])$/u;
for (const name of Object.keys(process.env)) if (SCRUB.test(name)) delete process.env[name];

const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1', '[::1]', '::ffff:127.0.0.1']);
const isLoopback = (host) => host === undefined || host === null || host === '' || LOOPBACK.has(String(host).toLowerCase());

function refuse(kind) {
  const log = process.env.T91_GUARD_LOG;
  if (log) {
    // The refusal class and the running script's file name only (never a host, URL, header or body).
    const script = (process.argv[1] ?? '').split(/[\\/]/u).pop();
    try { fs.appendFileSync(log, `${kind} ${script}\n`); } catch { /* the refusal stands */ }
  }
  const error = new Error(`T91_NETWORK_GUARD_REFUSED_${kind}`);
  error.code = 'T91_NETWORK_GUARD_REFUSED';
  return error;
}

const hostOf = (args) => {
  const first = args[0];
  if (Array.isArray(first)) return hostOf(first);
  if (first && typeof first === 'object') return first.host ?? first.hostname ?? (first.path ? 'localhost' : undefined);
  if (typeof first === 'number') return typeof args[1] === 'string' ? args[1] : 'localhost';
  if (typeof first === 'string') return 'localhost'; // a pipe or a Unix socket path
  return undefined;
};

const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function guardedConnect(...args) {
  if (!isLoopback(hostOf(args))) throw refuse('SOCKET');
  return connect.apply(this, args);
};

const lookup = dns.lookup;
dns.lookup = function guardedLookup(hostname, ...rest) {
  if (!isLoopback(hostname)) {
    const callback = rest.find((r) => typeof r === 'function');
    const error = refuse('DNS');
    if (callback) return process.nextTick(() => callback(error));
    throw error;
  }
  return lookup.call(this, hostname, ...rest);
};
if (dns.promises) {
  const promisesLookup = dns.promises.lookup;
  dns.promises.lookup = async (hostname, ...rest) => {
    if (!isLoopback(hostname)) throw refuse('DNS');
    return promisesLookup.call(dns.promises, hostname, ...rest);
  };
}

const urlHost = (input) => {
  try {
    if (typeof input === 'string') return new URL(input).hostname;
    if (input instanceof URL) return input.hostname;
    if (input && typeof input === 'object') return input.hostname ?? input.host ?? 'localhost';
  } catch { return 'unparseable'; }
  return undefined;
};
for (const [mod, kind] of [[http, 'HTTP'], [https, 'HTTPS']]) {
  for (const fn of ['request', 'get']) {
    const original = mod[fn];
    mod[fn] = function guardedRequest(input, ...rest) {
      if (!isLoopback(urlHost(input))) throw refuse(kind);
      return original.call(this, input, ...rest);
    };
  }
}
const http2Connect = http2.connect;
http2.connect = function guardedHttp2(authority, ...rest) {
  if (!isLoopback(urlHost(authority))) throw refuse('HTTP2');
  return http2Connect.call(this, authority, ...rest);
};

if (typeof globalThis.fetch === 'function') {
  const fetch = globalThis.fetch;
  globalThis.fetch = function guardedFetch(input, init) {
    const host = urlHost(typeof input === 'object' && input && 'url' in input ? input.url : input);
    if (!isLoopback(host)) return Promise.reject(refuse('FETCH'));
    return fetch.call(this, input, init);
  };
}
