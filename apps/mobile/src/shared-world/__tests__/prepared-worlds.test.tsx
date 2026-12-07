/**
 * RECOVERY-01 Task 9 v1.1 (D-T9-1) — the Shared World preparation continues past the invitation: the reader's edited
 * suggestion is kept with the invitation their app SUBMITTED (never sent with it), is shown kept while the invitation
 * waits (and can be set aside), and once the World exists it is offered to the reader in Manage World as a PREFILLED
 * settings proposal they review and send themselves; proposing settles it as used. An invitation that was refused (an
 * invalid Shared ID, a closed capability) keeps nothing. The truth is the server's; these doubles stand in for it.
 */
import { act, fireEvent, render, within } from '@testing-library/react-native';

import { AppearanceProvider, createAppearanceAuthority, createEphemeralAppearancePreferenceStore } from '../../appearance';
import { replyActionCopy } from '../../reply-action/copy';
import type { PreparedWorld, SharedEntryResult, SharedManage, SharedManageResult, SharedRootResult } from '../../runtime-entry';
import { SharedWorldArea } from '../SharedWorldArea';
import { createPreparedWorldsController, type PreparedWorldsPort } from '../prepared-worlds-controller';
import { createSharedWorldController, type SharedWorldTransport } from '../shared-world-controller';

const INSETS = { top: 44, right: 0, bottom: 34, left: 0 };
const WORLD = '33333333-3333-4333-8333-333333333333';
const SOURCE = '44444444-4444-4444-8444-444444444444';
const OTHER_SOURCE = '55555555-5555-4555-8555-555555555555';
const flush = () => act(async () => { await new Promise((resolve) => setImmediate(resolve)); });

const ROOT: SharedRootResult = {
  kind: 'READ',
  root: { capabilities: { invitation: true, birth: true }, worlds: [{ worldId: WORLD, name: null, members: [{ name: 'Amal Fixture', self: true }, { name: 'Bassem Fixture', self: false }] }],
    invitations: [], closedWorlds: [], memberRequests: [] },
};
const ALLOW: SharedEntryResult = { kind: 'ALLOW', world: { worldId: WORLD, bornAt: '2026-12-07T00:00:00Z', name: null, members: [{ name: 'Amal Fixture', self: true }, { name: 'Bassem Fixture', self: false }] } };
const MANAGE: SharedManage = {
  capabilities: { governance: true, history: true },
  settings: { name: null, description: null, topic: 'Fixture topic' },
  members: [{ handle: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', name: 'Amal Fixture', self: true }, { handle: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', name: 'Bassem Fixture', self: false }],
  proposals: [], historyRequests: [],
};

function transport(invite: Awaited<ReturnType<SharedWorldTransport['invite']>> = { kind: 'SUBMITTED' }): SharedWorldTransport {
  const answer = <T,>(value: T) => jest.fn(async () => value);
  return {
    root: answer(ROOT), invite: jest.fn(async () => invite), accept: answer({ kind: 'NOT_ACCEPTABLE' as const }), decline: answer({ kind: 'DECLINED' as const }),
    entry: answer(ALLOW), materials: answer({ kind: 'READ' as const, conversation: true, materials: [], hasOlder: false }), send: answer({ kind: 'NOT_AVAILABLE' as const }),
    deleteMaterial: answer({ kind: 'NOT_DELETABLE' as const }), manage: answer<SharedManageResult>({ kind: 'READ', manage: MANAGE }), leave: answer({ kind: 'LEFT' as const }),
    proposeSettings: answer({ kind: 'PROPOSED' as const }), proposeRemoval: answer({ kind: 'PROPOSED' as const }), proposeEnd: answer({ kind: 'PROPOSED' as const }),
    approve: answer({ kind: 'APPROVED' as const }), historyCandidates: answer({ kind: 'READ' as const, hasOlder: false, candidates: [] }),
    proposeMember: answer({ kind: 'SUBMITTED' as const }), acceptMembershipRequest: answer({ kind: 'JOINED' as const }),
    proposeHistoryShare: answer({ kind: 'PROPOSED' as const }), approveHistoryShare: answer({ kind: 'GRANTED' as const }),
    closedWorld: answer({ kind: 'UNAVAILABLE' as const }),
  } as unknown as SharedWorldTransport;
}

/** The server's preparation, in memory: bound with the invitation command, READY once a World exists. */
function server(initial: PreparedWorld[] = []) {
  let items = [...initial];
  const port: PreparedWorldsPort & { [K in keyof PreparedWorldsPort]: jest.Mock } = {
    bindPreparedWorld: jest.fn(async (sourceTurnId: string, input: { commandId: string; name: string | null; purpose: string | null }) => {
      items = [{ sourceTurnId, name: input.name, purpose: input.purpose, worldId: null }, ...items.filter((i) => i.sourceTurnId !== sourceTurnId)];
      return true;
    }),
    preparedWorlds: jest.fn(async () => items),
    settlePreparedWorld: jest.fn(async (sourceTurnId: string) => { items = items.filter((i) => i.sourceTurnId !== sourceTurnId); return true; }),
  };
  return { port, born: (worldId: string) => { items = items.map((i) => ({ ...i, worldId })); } };
}

function provider() {
  return createAppearanceAuthority({
    store: createEphemeralAppearancePreferenceStore({ reader: 'DARK' }),
    system: { current: () => 'DARK', subscribe: () => () => undefined },
    native: { apply: () => undefined },
  });
}

describe('D-T9-1 — the Shared World preparation continues past the invitation', () => {
  it('keeps the EDITED suggestion with the invitation command the server SUBMITTED; the invitation carries the Shared ID alone', async () => {
    const t = transport();
    const s = server();
    const controller = createSharedWorldController({ transport: t, isCurrent: () => true, newCommandId: () => '99999999-9999-4999-8999-999999999999' });
    const prepared = createPreparedWorldsController({ port: s.port, isCurrent: () => true });
    const view = await render(<AppearanceProvider authority={provider()}>
      <SharedWorldArea controller={controller} language="ar" insets={INSETS} preparedWorlds={prepared}
        inviteSuggestion={{ n: 1, name: 'بيتنا', purpose: 'نخطط للسفر', sourceTurnId: SOURCE }} />
    </AppearanceProvider>);
    await flush();
    await act(async () => { fireEvent.changeText(view.getByTestId('qandeel-shared-invite-suggested-name'), 'بيتنا الصغير'); });
    await act(async () => { fireEvent.changeText(view.getByTestId('qandeel-shared-invite-input'), 'ABCDEFGHJK'); });
    await act(async () => { fireEvent.press(view.getByTestId('qandeel-shared-invite-send')); });
    await flush();
    // The invitation: the command and the Shared ID only.
    expect(t.invite).toHaveBeenCalledWith('99999999-9999-4999-8999-999999999999', 'ABCDEFGHJK');
    // The suggestion: kept with that command, as the reader edited it.
    expect(s.port.bindPreparedWorld).toHaveBeenCalledWith(SOURCE, { commandId: '99999999-9999-4999-8999-999999999999', name: 'بيتنا الصغير', purpose: 'نخطط للسفر' });
    // While the invitation waits, the root says it is kept — and the reader can set it aside.
    await act(async () => { fireEvent.press(view.getByTestId('qandeel-shared-invite-cancel')); });
    await flush();
    const row = view.getByTestId(`qandeel-shared-prepared-${SOURCE}`);
    expect(within(row).getByText('بيتنا الصغير')).toBeTruthy();
    expect(within(row).getByText(replyActionCopy('ar').preparedWaiting)).toBeTruthy();
    await act(async () => { fireEvent.press(within(row).getByTestId(`qandeel-shared-prepared-dismiss-${SOURCE}`)); });
    await flush();
    expect(s.port.settlePreparedWorld).toHaveBeenCalledWith(SOURCE, 'DISMISSED');
    expect(view.queryByTestId(`qandeel-shared-prepared-${SOURCE}`)).toBeNull();
  });

  it('keeps nothing when the invitation was not submitted (an invalid Shared ID, a closed capability)', async () => {
    for (const refused of [{ kind: 'INVALID_SHARED_ID' as const }, { kind: 'NOT_OPEN' as const }]) {
      const s = server();
      const controller = createSharedWorldController({ transport: transport(refused), isCurrent: () => true });
      const prepared = createPreparedWorldsController({ port: s.port, isCurrent: () => true });
      const view = await render(<AppearanceProvider authority={provider()}>
        <SharedWorldArea controller={controller} language="en" insets={INSETS} preparedWorlds={prepared} inviteSuggestion={{ n: 1, name: 'Home', purpose: null, sourceTurnId: SOURCE }} />
      </AppearanceProvider>);
      await flush();
      await act(async () => { fireEvent.changeText(view.getByTestId('qandeel-shared-invite-input'), 'ABCDEFGHJK'); });
      await act(async () => { fireEvent.press(view.getByTestId('qandeel-shared-invite-send')); });
      await flush();
      expect(s.port.bindPreparedWorld).not.toHaveBeenCalled();
    }
  });

  it('once the World exists: offered in Manage World, prefilled, sent only by the reader, and then settled as used', async () => {
    const s = server([{ sourceTurnId: SOURCE, name: 'بيتنا', purpose: 'نخطط للسفر', worldId: null }, { sourceTurnId: OTHER_SOURCE, name: 'Other', purpose: null, worldId: null }]);
    s.born(WORLD);
    const t = transport();
    const controller = createSharedWorldController({ transport: t, isCurrent: () => true, newCommandId: () => '12121212-1212-4121-8121-121212121212' });
    const prepared = createPreparedWorldsController({ port: s.port, isCurrent: () => true });
    controller.openWorld(WORLD);
    await flush();
    controller.openManage();
    await flush();
    const view = await render(<AppearanceProvider authority={provider()}>
      <SharedWorldArea controller={controller} language="ar" insets={INSETS} preparedWorlds={prepared} />
    </AppearanceProvider>);
    await flush();
    const ready = view.getByTestId('qandeel-shared-prepared-ready');
    expect(within(ready).getByText(replyActionCopy('ar').preparedReady)).toBeTruthy();
    // Nothing is proposed until the reader reviews and sends it.
    expect(t.proposeSettings).not.toHaveBeenCalled();
    await act(async () => { fireEvent.press(view.getByTestId('qandeel-shared-prepared-review')); });
    expect(view.getByTestId('qandeel-shared-settings-name').props.value).toBe('بيتنا');
    expect(view.getByTestId('qandeel-shared-settings-description').props.value).toBe('نخطط للسفر');
    // The World's own topic is kept; the suggestion fills only what it has.
    expect(view.getByTestId('qandeel-shared-settings-topic').props.value).toBe('Fixture topic');
    await act(async () => { fireEvent.changeText(view.getByTestId('qandeel-shared-settings-name'), 'بيتنا الكبير'); });
    await act(async () => { fireEvent.press(view.getByTestId('qandeel-shared-settings-send')); });
    await flush();
    expect(t.proposeSettings).toHaveBeenCalledWith(WORLD, '12121212-1212-4121-8121-121212121212', { name: 'بيتنا الكبير', description: 'نخطط للسفر', topic: 'Fixture topic' });
    expect(s.port.settlePreparedWorld).toHaveBeenCalledWith(SOURCE, 'USED');
    // Only the suggestion of THIS World's invitation was used.
    expect(s.port.settlePreparedWorld).not.toHaveBeenCalledWith(OTHER_SOURCE, expect.anything());
  });

  it('an unreadable list shows nothing rather than an empty or invented one', async () => {
    const port = { bindPreparedWorld: jest.fn(), preparedWorlds: jest.fn(async () => null), settlePreparedWorld: jest.fn() };
    const prepared = createPreparedWorldsController({ port, isCurrent: () => true });
    prepared.refresh();
    await flush();
    expect(prepared.getState().items).toBeNull();
    expect(prepared.readyFor(WORLD)).toBeNull();
  });
});
