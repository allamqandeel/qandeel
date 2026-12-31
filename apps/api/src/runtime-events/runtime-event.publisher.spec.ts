import { RuntimeEventPublisher } from './runtime-event.publisher';
import type { RuntimeEventAdminRepository } from './runtime-event-admin.repository';
import type { RuntimeEventTransport } from './runtime-event-transport';
import type { ClaimedRuntimeEvent } from './runtime-event.types';
import type { TelemetryService } from '../observability/telemetry.service';

const IDS={event:'10000000-0000-4000-8000-000000000001',user:'10000000-0000-4000-8000-000000000002',session:'10000000-0000-4000-8000-000000000003',turn:'10000000-0000-4000-8000-000000000004',claim:'10000000-0000-4000-8000-000000000005'};
const event=(overrides:Partial<ClaimedRuntimeEvent>={}):ClaimedRuntimeEvent=>({event_id:IDS.event,event_type:'ConversationTurnCompleted',event_version:'1.0',occurred_at:'2026-01-01T00:00:00Z',producer:'conversation-service',subject_user_id:IDS.user,subject_session_id:IDS.session,subject_turn_id:IDS.turn,correlation_id:null,causation_id:null,classification:'SENSITIVE',schema_ref:'qandeel.runtime.conversation-turn-completed.v1',payload:{user_id:IDS.user,session_id:IDS.session,source_turn_id:IDS.turn,terminal_status:'COMPLETED',processing_path:'FAST',routing_reason:'FAST_DEFAULT',orchestration_id:null},contains_content:false,retention_class:'OPERATIONAL_EVENT_V1',status:'IN_FLIGHT',attempt_count:1,claim_token:IDS.claim,claimed_at:'2026-01-01T00:00:01Z',lease_expires_at:'2026-01-01T00:00:31Z',...overrides});

describe('RuntimeEventPublisher',()=>{
 const savedRedis=process.env.REDIS_URL;afterEach(()=>{if(savedRedis===undefined)delete process.env.REDIS_URL;else process.env.REDIS_URL=savedRedis;});
 const setup=(claimed:ClaimedRuntimeEvent[],publish:jest.Mock=jest.fn().mockResolvedValue('1-0'),telemetry:Partial<TelemetryService>={recordPublisherOperation:jest.fn()})=>{const repository={enabled:true,claim:jest.fn().mockResolvedValue(claimed),ack:jest.fn().mockResolvedValue(true),retry:jest.fn().mockResolvedValue(true),quarantine:jest.fn().mockResolvedValue(true),rearmTransportQuarantined:jest.fn().mockResolvedValue(0)}as unknown as jest.Mocked<RuntimeEventAdminRepository>,transport={connect:jest.fn(),publish,close:jest.fn()}as unknown as jest.Mocked<RuntimeEventTransport>,publisher=new RuntimeEventPublisher(repository,transport,telemetry as TelemetryService);return{repository,transport,publisher,telemetry};};
 it('is disabled without both configurations and never starts test polling',async()=>{const oldRedis=process.env.REDIS_URL;delete process.env.REDIS_URL;const{publisher,transport}=setup([]);expect(publisher.enabled).toBe(false);await publisher.onModuleInit();expect(transport.connect).not.toHaveBeenCalled();if(oldRedis)process.env.REDIS_URL=oldRedis;});
 it.each([
  ['missing service-role database configuration',false,'redis://configured','available','not_configured'],
  ['missing Redis URL',true,undefined,'available','not_configured'],
  ['configured but disconnected transport',true,'redis://configured','degraded','degraded'],
  ['configured and connected transport',true,'redis://configured','available','available'],
 ]as const)('reports capability for %s without connecting or publishing',(_name,databaseEnabled,redisUrl,transportState,expected)=>{if(redisUrl)process.env.REDIS_URL=redisUrl;else delete process.env.REDIS_URL;const repository={enabled:databaseEnabled}as RuntimeEventAdminRepository,transport={readinessStatus:transportState,connect:jest.fn(),publish:jest.fn(),close:jest.fn()}as unknown as RuntimeEventTransport,publisher=new RuntimeEventPublisher(repository,transport,{recordPublisherOperation:jest.fn()}as unknown as TelemetryService);expect(publisher.readinessStatus).toBe(expected);expect(transport.connect).not.toHaveBeenCalled();expect(transport.publish).not.toHaveBeenCalled();});
 it('publishes only the canonical privacy-minimized envelope then acknowledges',async()=>{const s=setup([event()]);await s.publisher.processOnce();expect(s.transport.publish).toHaveBeenCalledWith(expect.not.objectContaining({status:expect.anything(),claim_token:expect.anything(),attempt_count:expect.anything()}));const published=s.transport.publish.mock.calls[0][0]as unknown as Record<string,unknown>,keys=[...Object.keys(published),...Object.keys(published.payload as object)].map(x=>x.toLowerCase());for(const forbidden of ['content','prompt','idempotency_key','authorization','cookie'])expect(keys).not.toContain(forbidden);expect(published.contains_content).toBe(false);expect(s.repository.ack).toHaveBeenCalledWith(IDS.event,IDS.claim,'1-0');});
 it.each([
  ['schema ref',event({schema_ref:'wrong'})],
  ['type/status',event({event_type:'ConversationTurnFailed',schema_ref:'qandeel.runtime.conversation-turn-failed.v1'})],
  ['missing key',event({payload:{user_id:IDS.user,session_id:IDS.session,source_turn_id:IDS.turn,terminal_status:'COMPLETED',processing_path:'FAST',routing_reason:'FAST_DEFAULT'}})],
  ['invalid UUID',event({subject_turn_id:'not-a-uuid'})],
  ['subject mismatch',event({subject_turn_id:'20000000-0000-4000-8000-000000000004'})],
  ['extra key',event({payload:{...event().payload,extra:'forbidden'}})],
 ])('quarantines malformed %s before transport',async(_name,invalid)=>{const s=setup([invalid]);await s.publisher.processOnce();expect(s.repository.quarantine).toHaveBeenCalledWith(IDS.event,IDS.claim,'INVALID_EVENT');expect(s.transport.publish).not.toHaveBeenCalled();});
 it('retries transient failures with the same event ID and bounded telemetry only',async()=>{const s=setup([event()],jest.fn().mockRejectedValue(new Error('raw secret')));await s.publisher.processOnce();expect(s.repository.retry).toHaveBeenCalledWith(IDS.event,IDS.claim,'TRANSPORT_UNAVAILABLE',expect.any(Date));expect(s.repository.quarantine).not.toHaveBeenCalled();expect((s.telemetry.recordPublisherOperation as jest.Mock).mock.calls.flat()).not.toEqual(expect.arrayContaining([IDS.event,IDS.user,IDS.session,IDS.turn]));});
 it('quarantines max-attempt events without publishing',async()=>{const max=event({attempt_count:6});const s=setup([max]);await s.publisher.processOnce();expect(s.repository.quarantine).toHaveBeenCalledWith(IDS.event,IDS.claim,'MAX_ATTEMPTS_EXCEEDED');expect(s.transport.publish).not.toHaveBeenCalled();});
 it('keeps delivery behavior authoritative when operational telemetry throws',async()=>{const telemetry={recordPublisherOperation:jest.fn(()=>{throw new Error('telemetry unavailable');})},s=setup([event()],undefined,telemetry);await s.publisher.processOnce();expect(s.transport.publish).toHaveBeenCalledTimes(1);expect(s.repository.ack).toHaveBeenCalledWith(IDS.event,IDS.claim,'1-0');expect(s.repository.retry).not.toHaveBeenCalled();});
 it('does not double-run overlapping polling iterations',async()=>{let release!:()=>void;const pending=new Promise<ClaimedRuntimeEvent[]>(resolve=>{release=()=>resolve([]);}),s=setup([]);s.repository.claim.mockReturnValue(pending);const first=s.publisher.processOnce(),second=s.publisher.processOnce();release();await Promise.all([first,second]);expect(s.repository.claim).toHaveBeenCalledTimes(1);});

 describe('startup recovery supervision (fail-soft liveness)',()=>{
  const savedNodeEnv=process.env.NODE_ENV;
  beforeEach(()=>{jest.useFakeTimers();process.env.NODE_ENV='verification';process.env.REDIS_URL='redis://configured';});
  afterEach(()=>{jest.useRealTimers();if(savedNodeEnv===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=savedNodeEnv;});
  type Readiness='not_configured'|'available'|'degraded';
  const supervised=(claimed:ClaimedRuntimeEvent[]=[])=>{
   const transport={readinessStatus:'degraded' as Readiness,connect:jest.fn(),publish:jest.fn().mockResolvedValue('1-0'),close:jest.fn().mockResolvedValue(undefined)};
   transport.connect.mockImplementation(async()=>{transport.readinessStatus='available';});
   const repository={enabled:true,claim:jest.fn().mockResolvedValue(claimed),ack:jest.fn().mockResolvedValue(true),retry:jest.fn().mockResolvedValue(true),quarantine:jest.fn().mockResolvedValue(true),rearmTransportQuarantined:jest.fn().mockResolvedValue(0),rearmLost:jest.fn().mockResolvedValue(0)}as unknown as jest.Mocked<RuntimeEventAdminRepository>;
   const telemetry={recordPublisherOperation:jest.fn()};
   const publisher=new RuntimeEventPublisher(repository,transport as unknown as RuntimeEventTransport,telemetry as unknown as TelemetryService);
   return{transport,repository,telemetry,publisher};
  };

  it('keeps supervision alive after a failed startup connection and retries on the next cycle',async()=>{
   const s=supervised();s.transport.connect.mockRejectedValueOnce(new Error('redis down'));
   await expect(s.publisher.onModuleInit()).resolves.toBeUndefined();
   expect(s.telemetry.recordPublisherOperation).toHaveBeenCalledWith('connect','failure');
   expect(s.repository.claim).toHaveBeenCalledTimes(0);
   expect(s.publisher.readinessStatus).toBe('degraded');
   await jest.advanceTimersByTimeAsync(1000);
   expect(s.transport.connect).toHaveBeenCalledTimes(2);
   await s.publisher.onModuleDestroy();
  });

  it('recovers and publishes on the SAME publisher instance without a restart',async()=>{
   const s=supervised([event()]);s.transport.connect.mockRejectedValueOnce(new Error('redis down'));
   await s.publisher.onModuleInit();
   expect(s.repository.claim).toHaveBeenCalledTimes(0);
   expect(s.publisher.readinessStatus).toBe('degraded');
   await jest.advanceTimersByTimeAsync(1000);
   // The same scheduled cycle that reconnected resumes normal claim/publish/ack.
   expect(s.transport.connect).toHaveBeenCalledTimes(2);
   expect(s.publisher.readinessStatus).toBe('available');
   expect(s.repository.claim).toHaveBeenCalledTimes(1);
   expect(s.transport.publish).toHaveBeenCalledTimes(1);
   expect(s.repository.ack).toHaveBeenCalledWith(IDS.event,IDS.claim,'1-0');
   expect(s.repository.retry).not.toHaveBeenCalled();
   expect(s.repository.quarantine).not.toHaveBeenCalled();
   await s.publisher.onModuleDestroy();
  });

  it('never claims outbox rows while the transport stays unavailable — outage burns zero attempts',async()=>{
   const s=supervised([event()]);s.transport.connect.mockImplementation(async()=>{throw new Error('still down');});
   await s.publisher.onModuleInit();
   await jest.advanceTimersByTimeAsync(3000);
   expect(s.transport.connect).toHaveBeenCalledTimes(4);
   expect(s.repository.claim).toHaveBeenCalledTimes(0);
   expect(s.repository.retry).toHaveBeenCalledTimes(0);
   expect(s.repository.quarantine).toHaveBeenCalledTimes(0);
   expect(s.transport.publish).not.toHaveBeenCalled();
   await s.publisher.onModuleDestroy();
  });

  it('keeps recovery single-flight: overlapping ticks launch no second connect and no claim cycle',async()=>{
   const s=supervised();s.transport.connect.mockRejectedValueOnce(new Error('redis down'));
   let release!:()=>void;
   await s.publisher.onModuleInit();
   s.transport.connect.mockImplementation(()=>new Promise<void>(resolve=>{release=()=>{s.transport.readinessStatus='available';resolve();};}));
   await jest.advanceTimersByTimeAsync(1000);
   await jest.advanceTimersByTimeAsync(2000);
   expect(s.transport.connect).toHaveBeenCalledTimes(2);
   expect(s.repository.claim).toHaveBeenCalledTimes(0);
   release();
   await jest.advanceTimersByTimeAsync(0);
   expect(s.repository.claim).toHaveBeenCalledTimes(1);
   await s.publisher.onModuleDestroy();
  });

  it('does not reconnect when the transport is already available and keeps normal delivery unchanged',async()=>{
   const s=supervised([event()]);
   await s.publisher.onModuleInit();
   expect(s.transport.connect).toHaveBeenCalledTimes(1);
   await jest.advanceTimersByTimeAsync(1000);
   expect(s.transport.connect).toHaveBeenCalledTimes(1);
   expect(s.repository.claim).toHaveBeenCalledTimes(1);
   expect(s.repository.ack).toHaveBeenCalledWith(IDS.event,IDS.claim,'1-0');
   await s.publisher.onModuleDestroy();
  });

  it('reconnects before any new claim after later degradation and resumes only on success',async()=>{
   const s=supervised([event()]);
   await s.publisher.onModuleInit();
   await jest.advanceTimersByTimeAsync(1000);
   expect(s.repository.claim).toHaveBeenCalledTimes(1);
   s.transport.readinessStatus='degraded';
   s.transport.connect.mockRejectedValueOnce(new Error('redis dropped'));
   await jest.advanceTimersByTimeAsync(1000);
   expect(s.transport.connect).toHaveBeenCalledTimes(2);
   expect(s.repository.claim).toHaveBeenCalledTimes(1);
   expect(s.publisher.readinessStatus).toBe('degraded');
   await jest.advanceTimersByTimeAsync(1000);
   expect(s.transport.connect).toHaveBeenCalledTimes(3);
   expect(s.repository.claim).toHaveBeenCalledTimes(2);
   expect(s.publisher.readinessStatus).toBe('available');
   await s.publisher.onModuleDestroy();
  });

  it('shutdown clears the timer, closes the transport safely, and prevents any later reconnect or claim',async()=>{
   const s=supervised();s.transport.connect.mockRejectedValueOnce(new Error('redis down'));
   await s.publisher.onModuleInit();
   await s.publisher.onModuleDestroy();
   expect(s.transport.close).toHaveBeenCalledTimes(1);
   await jest.advanceTimersByTimeAsync(5000);
   expect(s.transport.connect).toHaveBeenCalledTimes(1);
   expect(s.repository.claim).toHaveBeenCalledTimes(0);
  });
 
  // CTKL-01 Task 6 OC stream A (P1, 0230 section 2): the automatic re-arm of TRANSPORT-quarantined events runs only inside
  // the supervision cycle and only when publishing works again - the transport is ready and the cycle published cleanly.
  it('Task 6 P1 - re-arms transport-quarantined events after a clean batch, with its own claim batch size',async()=>{
   const s=supervised([event()]);s.repository.rearmTransportQuarantined.mockResolvedValue(2);
   await s.publisher.onModuleInit();await jest.advanceTimersByTimeAsync(1000);
   expect(s.transport.publish).toHaveBeenCalledTimes(1);
   expect(s.repository.rearmTransportQuarantined).toHaveBeenCalledWith(20);
   expect(s.repository.rearmTransportQuarantined.mock.invocationCallOrder[0]).toBeGreaterThan(s.repository.ack.mock.invocationCallOrder[0]);
   expect(s.telemetry.recordPublisherOperation).toHaveBeenCalledWith('rearm','success');
   await s.publisher.onModuleDestroy();
  });
  it('Task 6 P1 - never re-arms in a cycle whose publish failed (publishing does not work yet)',async()=>{
   const s=supervised([event()]);s.transport.publish.mockRejectedValue(new Error('redis gone'));
   await s.publisher.onModuleInit();await jest.advanceTimersByTimeAsync(1000);
   expect(s.repository.retry).toHaveBeenCalled();
   expect(s.repository.rearmTransportQuarantined).not.toHaveBeenCalled();
   await s.publisher.onModuleDestroy();
  });
  it('Task 6 P1 - never re-arms while the transport is unavailable, nor when the claim failed',async()=>{
   const down=supervised();down.transport.connect.mockRejectedValue(new Error('redis down'));
   await down.publisher.onModuleInit();await jest.advanceTimersByTimeAsync(3000);
   expect(down.repository.rearmTransportQuarantined).not.toHaveBeenCalled();
   await down.publisher.onModuleDestroy();
   const claimFailed=supervised();claimFailed.repository.claim.mockRejectedValue(new Error('db down'));
   await claimFailed.publisher.onModuleInit();await jest.advanceTimersByTimeAsync(1000);
   expect(claimFailed.repository.rearmTransportQuarantined).not.toHaveBeenCalled();
   await claimFailed.publisher.onModuleDestroy();
  });
  it('R3 WP4-A - asks for lost events at most once a minute, only after a clean batch, and fails soft',async()=>{
   const s=supervised();s.repository.rearmLost.mockResolvedValueOnce(1).mockRejectedValueOnce(new Error('raw db detail'));
   await s.publisher.onModuleInit();await jest.advanceTimersByTimeAsync(30_000);
   expect(s.repository.rearmLost).toHaveBeenCalledTimes(1);expect(s.repository.rearmLost).toHaveBeenCalledWith(20);
   expect(s.telemetry.recordPublisherOperation).toHaveBeenCalledWith('rearm','success');
   await jest.advanceTimersByTimeAsync(31_000);expect(s.repository.rearmLost).toHaveBeenCalledTimes(2);
   expect(s.telemetry.recordPublisherOperation).toHaveBeenCalledWith('rearm','failure');
   s.repository.claim.mockRejectedValue(new Error('db down'));await jest.advanceTimersByTimeAsync(120_000);
   expect(s.repository.rearmLost).toHaveBeenCalledTimes(2);
   await s.publisher.onModuleDestroy();
  });
  it('Task 6 P1 - a failed re-arm is fail-soft: one content-free failure, supervision continues',async()=>{
   const s=supervised();s.repository.rearmTransportQuarantined.mockRejectedValue(new Error('raw db detail'));
   await s.publisher.onModuleInit();await jest.advanceTimersByTimeAsync(2000);
   expect(s.repository.rearmTransportQuarantined).toHaveBeenCalledTimes(2);
   expect(s.telemetry.recordPublisherOperation).toHaveBeenCalledWith('rearm','failure');
   expect(JSON.stringify(s.telemetry.recordPublisherOperation.mock.calls)).not.toContain('raw db detail');
   await s.publisher.onModuleDestroy();
  });
 });
 it('Task 6 P1 - processOnce (the verifiers direct path) never re-arms',async()=>{const s=setup([event()]);await s.publisher.processOnce();expect(s.repository.rearmTransportQuarantined).not.toHaveBeenCalled();});
 it('Task 6 P1 - an envelope that cannot be serialized is poison: INVALID_EVENT at once, never published, never a transport retry',async()=>{
  const poison=event({payload:{user_id:IDS.user,session_id:IDS.session,source_turn_id:IDS.turn,terminal_status:'COMPLETED',processing_path:'FAST',routing_reason:'FAST_DEFAULT',orchestration_id:null}});
  (poison.payload as Record<string,unknown>).toJSON=()=>{throw new Error('cannot serialize');};
  const s=setup([poison]);await s.publisher.processOnce();
  expect(s.transport.publish).not.toHaveBeenCalled();expect(s.repository.retry).not.toHaveBeenCalled();
  expect(s.repository.quarantine).toHaveBeenCalledWith(IDS.event,IDS.claim,'INVALID_EVENT');});
});
