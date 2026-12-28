import * as dns from 'node:dns';
import * as https from 'node:https';
import * as net from 'node:net';
import { createServer, type Server } from 'node:http';
import * as tls from 'node:tls';
import { providerFetch } from './ai-usage/provider-departure';

/** Protection & Memory Control: every test here runs behind scripts/protection-memory-control/offline.cjs, whatever the code does with its transport. */
describe('no test reaches another computer', () => {
  const refused = async (work: () => Promise<unknown>) => {
    const error = await work().then(() => null, (e: unknown) => e as { code?: string; message?: string; cause?: { code?: string; message?: string } });
    expect(JSON.stringify([error?.code, error?.message, error?.cause?.code, error?.cause?.message])).toContain('OFFLINE_REFUSED');
  };
  const opened = (make: () => NodeJS.EventEmitter) => () => new Promise((resolve, reject) => { const s = make(); s.on('error', reject); s.on('connect', resolve); s.on('secureConnect', resolve); s.on('response', resolve); });
  beforeAll(() => { jest.spyOn(process.stderr, 'write').mockReturnValue(true); });
  afterAll(() => { jest.restoreAllMocks(); });

  it.each(['https://api.openai.com/v1/responses', 'https://api.deepseek.com/chat/completions', 'http://203.0.113.7/'])('%s, by fetch and by the providers\' own fetch', async (url) => {
    await refused(() => fetch(url, { method: 'POST', body: '{}' }));
    await refused(() => providerFetch(url, { method: 'POST', body: '{}' }));
  });
  it('by an agent of its own, a socket, tls or a name', async () => {
    await refused(opened(() => https.request({ host: 'api.openai.com', agent: new https.Agent({ keepAlive: true }) }).on('socket', () => undefined)));
    await refused(opened(() => net.connect(443, 'api.openai.com')));
    await refused(opened(() => net.connect({ host: '203.0.113.7', port: 443 })));
    await refused(opened(() => tls.connect({ host: 'api.openai.com', port: 443 })));
    await refused(() => dns.promises.lookup('api.openai.com'));
  });
  it('this computer stays reachable', async () => {
    const server: Server = createServer((_q, r) => r.end('here')); await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const { port } = server.address() as net.AddressInfo;
    try { expect(await (await fetch(`http://127.0.0.1:${port}/`)).text()).toBe('here'); } finally { server.closeAllConnections(); server.close(); }
  });
});
