// ISR-01 AI-01 (0265): the person's provider-disclosure routes - the state read serves a text only when it is whole and
// matches its digests; an act is idempotent per command and names exactly one version of one service. The database is
// scripted (verify-migration-0265.mjs proves its answers on PostgreSQL).
import { createHash } from 'node:crypto';
import { PROVIDER_DISCLOSURE_TEXTS, providerDisclosureTextOf } from '../model-router/provider-disclosure-text';
import { ProviderDisclosureService } from './provider-disclosure.service';

const USER = '11111111-1111-4111-8111-111111111111';
const COMMAND = '22222222-2222-4222-8222-222222222222';
const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
const notInstalled = (service: string) => ({ service, state: 'NOT_INSTALLED', decided_version: null, current_version: null, providers: null,
  text_ar: null, text_en: null, text_ar_sha256: null, text_en_sha256: null, ask_now: false });
const installedReply = (overrides: Record<string, unknown> = {}) => {
  const text = PROVIDER_DISCLOSURE_TEXTS.REPLY;
  const ar = providerDisclosureTextOf(text, 'ar'); const en = providerDisclosureTextOf(text, 'en');
  return { service: 'REPLY', state: 'NOT_ASKED', decided_version: null, current_version: text.version, providers: [...text.providers],
    text_ar: ar, text_en: en, text_ar_sha256: sha(ar), text_en_sha256: sha(en), ask_now: true, ...overrides };
};

function subject(answer: unknown) {
  const rpc = jest.fn(async (_name: string, _body: Record<string, unknown>) => answer);
  return { rpc, service: new ProviderDisclosureService({ rpc } as never) };
}

describe('ISR-01 AI-01: the provider-disclosure routes', () => {
  it('nothing installed (0265 installs nothing): every service NOT_INSTALLED, no text, nothing asked', async () => {
    const { service } = subject(['REPLY', 'SHARED_WORLD', 'PUBLIC_WORLD'].map(notInstalled));
    await expect(service.state(USER)).resolves.toEqual({ disclosures: [
      { service: 'REPLY', state: 'NOT_INSTALLED', askNow: false, text: null },
      { service: 'SHARED_WORLD', state: 'NOT_INSTALLED', askNow: false, text: null },
      { service: 'PUBLIC_WORLD', state: 'NOT_INSTALLED', askNow: false, text: null }] });
  });

  it('an installed text is served exactly as held, and only when each language matches its digest', async () => {
    const rows = [installedReply(), notInstalled('SHARED_WORLD'), notInstalled('PUBLIC_WORLD')];
    const view = await subject(rows).service.state(USER);
    // RE-ANCHORED by ANDEEL FULL IDENTITY MIGRATION-01 (0280, D-1; declared): the code's current REPLY text is V2, V1 under the brand rule alone.
    expect(view.disclosures[0]).toMatchObject({ state: 'NOT_ASKED', askNow: true, text: { version: 'PROVIDER_DISCLOSURE_REPLY_V2', providers: ['DEEPSEEK', 'OPENAI'] } });
    const tampered = [installedReply({ text_en: 'altered' }), notInstalled('SHARED_WORLD'), notInstalled('PUBLIC_WORLD')];
    await expect(subject(tampered).service.state(USER)).rejects.toMatchObject({ status: 503 });
    await expect(subject([installedReply()]).service.state(USER)).rejects.toMatchObject({ status: 503 });
  });

  it('agree / decline: one version of one service, idempotent per command; anything else is refused before the database', async () => {
    const { rpc, service } = subject([{ outcome: 'AGREED' }]);
    await expect(service.decide(USER, 'AGREED', { commandId: COMMAND, service: 'REPLY', version: 'PROVIDER_DISCLOSURE_REPLY_V1' })).resolves.toEqual({ outcome: 'AGREED' });
    expect(rpc).toHaveBeenCalledWith('server_decide_provider_disclosure_v1', { p_user_id: USER, p_command_id: COMMAND, p_service: 'REPLY', p_version: 'PROVIDER_DISCLOSURE_REPLY_V1', p_decision: 'AGREED' });
    for (const body of [null, {}, { commandId: 'x', service: 'REPLY', version: 'PROVIDER_DISCLOSURE_REPLY_V1' },
      { commandId: COMMAND, service: 'REPLY', version: 'PROVIDER_DISCLOSURE_PUBLIC_WORLD_V1' }, { commandId: COMMAND, service: 'ANALYSIS', version: 'PROVIDER_DISCLOSURE_REPLY_V1' },
      { commandId: COMMAND, service: 'REPLY', version: 'PROVIDER_DISCLOSURE_REPLY_V1', userId: USER }]) {
      await expect(service.decide(USER, 'AGREED', body)).rejects.toMatchObject({ status: 400 });
    }
    expect(rpc).toHaveBeenCalledTimes(1);
    await expect(subject([{ outcome: 'COMMAND_CONFLICT' }]).service.decide(USER, 'DECLINED', { commandId: COMMAND, service: 'REPLY', version: 'PROVIDER_DISCLOSURE_REPLY_V1' }))
      .rejects.toMatchObject({ status: 400 });
    await expect(subject([{ outcome: 'VERSION_NOT_CURRENT' }]).service.decide(USER, 'DECLINED', { commandId: COMMAND, service: 'REPLY', version: 'PROVIDER_DISCLOSURE_REPLY_V1' }))
      .resolves.toEqual({ outcome: 'VERSION_NOT_CURRENT' });
  });
});
