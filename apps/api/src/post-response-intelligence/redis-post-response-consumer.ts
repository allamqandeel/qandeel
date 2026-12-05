import{Injectable}from'@nestjs/common';import{randomUUID}from'node:crypto';import{hostname}from'node:os';import{createClient,type RedisClientType}from'redis';import type{PostResponseRedisConsumer,RedisRuntimeEventEntry}from'./post-response-intelligence.types';
// CTKL-01 F-7 (Product Owner, 2026-12-05): an entry this consumer is still working on is never mistaken for abandoned work.
// Ownership in the consumer group is the fence. `touch` refreshes an entry's idle time and `ack` acknowledges it ONLY while
// the pending-entries list still names THIS consumer as its owner, each as one atomic script (the owner check and the
// XCLAIM / XACK cannot be split by another consumer's XAUTOCLAIM). A consumer whose entry was legitimately reclaimed (it
// stalled past the window) therefore neither steals it back nor acknowledges it from under its new owner; a dead consumer
// refreshes nothing, so its entries are reclaimed after the unchanged 30 s window.
export const TOUCH_IF_OWNER_SCRIPT=`local p=redis.call('XPENDING',KEYS[1],ARGV[1],ARGV[3],ARGV[3],1) if #p==1 and p[1][2]==ARGV[2] then redis.call('XCLAIM',KEYS[1],ARGV[1],ARGV[2],0,ARGV[3],'JUSTID') return 1 end return 0`;
export const ACK_IF_OWNER_SCRIPT=`local p=redis.call('XPENDING',KEYS[1],ARGV[1],ARGV[3],ARGV[3],1) if #p==1 and p[1][2]==ARGV[2] then return redis.call('XACK',KEYS[1],ARGV[1],ARGV[3]) end return 0`;
// CTKL-01 AEA (defect 1): the heartbeat's refresh of every held entry in ONE round trip - exactly TOUCH_IF_OWNER_SCRIPT for each id
// (ARGV[3..]), in order, inside one atomic script: one 1 / 0 per id, never a claim of an entry another consumer owns.
export const TOUCH_MANY_IF_OWNER_SCRIPT=`local r={} for i=3,#ARGV do local p=redis.call('XPENDING',KEYS[1],ARGV[1],ARGV[i],ARGV[i],1) if #p==1 and p[1][2]==ARGV[2] then redis.call('XCLAIM',KEYS[1],ARGV[1],ARGV[2],0,ARGV[i],'JUSTID') r[#r+1]=1 else r[#r+1]=0 end end return r`;
/**
 * CTKL-01 AEA (defect 2): after a successful owner ACK of a terminal dispatch the user's id (an opaque UUID, nothing else, never
 * logged) is published here; every instance subscribes on its own duplicated connection and re-checks that user's waiting
 * entries at once. Best effort: a lost message only means the readiness backoff (and, last, the valve) applies.
 */
export const POST_RESPONSE_LANE_DONE_CHANNEL='qandeel:post-response:lane-done:v1';
const LANE_USER=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
/** CTKL-01 F-7: unique per process instance (containers commonly all run as pid 1), so an ownership check means something. An explicit POST_RESPONSE_CONSUMER_NAME still wins. */
export function postResponseConsumerName(environment:NodeJS.ProcessEnv=process.env):string{return environment.POST_RESPONSE_CONSUMER_NAME??`api-${hostname()}-${process.pid}-${randomUUID().slice(0,8)}`;}
@Injectable()
export class RedisPostResponseConsumer implements PostResponseRedisConsumer{
 readonly enabled=Boolean(process.env.REDIS_URL);private client:RedisClientType|undefined;private readonly stream=process.env.RUNTIME_EVENT_STREAM??'qandeel:runtime-events:v1';private readonly group=process.env.POST_RESPONSE_CONSUMER_GROUP??'qandeel-post-response-intelligence-v1';private readonly consumer=postResponseConsumerName();private subscriber:RedisClientType|undefined;private laneDoneHandler:((userId:string)=>void)|undefined;
 async connect():Promise<void>{if(!process.env.REDIS_URL)throw new Error('REDIS_DISABLED');await this.close();const client=createClient({url:process.env.REDIS_URL});this.client=client;client.on('error',()=>undefined);try{await client.connect();try{await client.xGroupCreate(this.stream,this.group,'0',{MKSTREAM:true});}catch(error){if(!String(error).includes('BUSYGROUP'))throw error;}await this.subscribeLaneDone(client);}catch(error){if(client.isOpen)client.destroy();if(this.client===client)this.client=undefined;throw error;}}
 /** CTKL-01 F-7: the post-response consumer reads ONE entry at a time (`read(1)`), so nothing it has not started waits in a local batch; the default batch of 10 is kept for the verification scripts that call `read()` directly. */
 async read(count=10):Promise<readonly RedisRuntimeEventEntry[]>{if(!this.client?.isReady)throw new Error('REDIS_UNAVAILABLE');const streams=await this.client.xReadGroup(this.group,this.consumer,{key:this.stream,id:'>'},{COUNT:count,BLOCK:1000});return streams?.flatMap(stream=>stream.messages.flatMap((message:{id:string;message:Record<string,string>})=>typeof message.message.envelope==='string'?[{id:message.id,envelope:message.message.envelope}]:[]))??[];}
 // CTKL-01 F-7: abandoned work is reclaimed one entry at a time (was COUNT 10); the 30 000 ms stale-idle window is unchanged.
 async reclaim():Promise<readonly RedisRuntimeEventEntry[]>{if(!this.client?.isReady)throw new Error('REDIS_UNAVAILABLE');const claimed=await this.client.xAutoClaim(this.stream,this.group,this.consumer,30000,'0-0',{COUNT:1});return claimed.messages.flatMap(message=>message&&typeof message.message.envelope==='string'?[{id:message.id,envelope:message.message.envelope}]:[]);}
 /** CTKL-01 F-7: resets the entry's idle time only while this consumer still owns it; false means ownership was lost (or the entry is no longer pending). */
 async touch(id:string):Promise<boolean>{if(!this.client?.isReady)throw new Error('REDIS_UNAVAILABLE');return Number(await this.client.eval(TOUCH_IF_OWNER_SCRIPT,{keys:[this.stream],arguments:[this.group,this.consumer,id]}))===1;}
 /** CTKL-01 F-7: acknowledges only while this consumer still owns the entry; false means another consumer owns it (or it is no longer pending). */
 async ack(id:string):Promise<boolean>{if(!this.client?.isReady)throw new Error('REDIS_UNAVAILABLE');return Number(await this.client.eval(ACK_IF_OWNER_SCRIPT,{keys:[this.stream],arguments:[this.group,this.consumer,id]}))===1;}
 /** CTKL-01 AEA (defect 1): the fenced refresh of several entries in one round trip; true per id only while this consumer still owns it. */
 async touchMany(ids:readonly string[]):Promise<readonly boolean[]>{if(!this.client?.isReady)throw new Error('REDIS_UNAVAILABLE');if(ids.length===0)return[];const out=await this.client.eval(TOUCH_MANY_IF_OWNER_SCRIPT,{keys:[this.stream],arguments:[this.group,this.consumer,...ids]});if(!Array.isArray(out)||out.length!==ids.length)throw new Error('REDIS_UNEXPECTED_REPLY');return out.map(owned=>Number(owned)===1);}
 /** CTKL-01 AEA (defect 2): only a valid user UUID is ever published (anything else is silently not sent). */
 async publishLaneDone(userId:string):Promise<void>{if(!LANE_USER.test(userId))return;if(!this.client?.isReady)throw new Error('REDIS_UNAVAILABLE');await this.client.publish(POST_RESPONSE_LANE_DONE_CHANNEL,userId);}
 setLaneDoneHandler(handler:((userId:string)=>void)|undefined):void{this.laneDoneHandler=handler;}
 /** A dedicated duplicated connection (a subscribed connection can issue nothing else). Its failure costs only the fast hand-off: the stream connection stays up and the backoff applies. */
 private async subscribeLaneDone(client:RedisClientType):Promise<void>{if(!this.laneDoneHandler)return;const subscriber=client.duplicate();subscriber.on('error',()=>undefined);try{await subscriber.connect();await subscriber.subscribe(POST_RESPONSE_LANE_DONE_CHANNEL,(message:string,channel:string)=>this.onLaneDone(message,channel));this.subscriber=subscriber;}catch{if(subscriber.isOpen)subscriber.destroy();}}
 /** Malformed or foreign messages (another channel, not a UUID) are ignored; a throwing handler never reaches the client. */
 private onLaneDone(message:unknown,channel:unknown):void{if(channel!==POST_RESPONSE_LANE_DONE_CHANNEL||typeof message!=='string'||!LANE_USER.test(message))return;try{this.laneDoneHandler?.(message);}catch{/* the backoff applies */}}
 private async closeSubscriber():Promise<void>{const subscriber=this.subscriber;this.subscriber=undefined;if(!subscriber?.isOpen)return;try{await subscriber.unsubscribe(POST_RESPONSE_LANE_DONE_CHANNEL);}catch{/* closed below */}try{await subscriber.quit();}catch{if(subscriber.isOpen)subscriber.destroy();}}
 async close():Promise<void>{await this.closeSubscriber();const client=this.client;this.client=undefined;if(!client?.isOpen)return;try{await client.quit();}catch{if(client.isOpen)client.destroy();}}
}
