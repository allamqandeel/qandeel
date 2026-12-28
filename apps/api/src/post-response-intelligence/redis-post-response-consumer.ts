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
 * CTKL-01 Task 6 OC (stream A, prompt take-over after instance failure): ONE pending entry of a consumer whose death is PROVEN
 * is moved to this consumer at once - the pending-entries list must still name that consumer (ARGV[3]) as the owner, checked
 * and claimed inside one atomic script, so two survivors never both take it and an entry already taken over is never taken
 * again. Returns the XCLAIM reply ([[id, fields]]) or an empty array when the dead consumer holds nothing more. The death
 * itself is proven OUTSIDE the script (CLIENT is not callable from a script): see RedisPostResponseConsumer.reclaim().
 */
export const CLAIM_FROM_DEAD_OWNER_SCRIPT=`local p=redis.call('XPENDING',KEYS[1],ARGV[1],'-','+',1,ARGV[3]) if #p==0 then return {} end return redis.call('XCLAIM',KEYS[1],ARGV[1],ARGV[2],0,p[1][1])`;
/**
 * CTKL-01 AEA (defect 2): after a successful owner ACK of a terminal dispatch the user's id (an opaque UUID, nothing else, never
 * logged) is published here; every instance subscribes on its own duplicated connection and re-checks that user's waiting
 * entries at once. Best effort: a lost message only means the readiness backoff (and, last, the valve) applies.
 */
export const POST_RESPONSE_LANE_DONE_CHANNEL='qandeel:post-response:lane-done:v1';
/**
 * 0323: a person's pause, withdrawal, deletion or forgetting, told to the other instances (`instance:user`, two opaque ids, never logged) so that a sentence already with
 * the voice stops there too. Best effort: nothing leaves on it - the database is asked before every request.
 */
export const PERSON_ENDED_CHANNEL='andeel:person-ended:v1';
const LANE_USER=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
/** CTKL-01 F-7: unique per process instance (containers commonly all run as pid 1), so an ownership check means something. An explicit POST_RESPONSE_CONSUMER_NAME still wins. */
export function postResponseConsumerName(environment:NodeJS.ProcessEnv=process.env):string{return environment.POST_RESPONSE_CONSUMER_NAME??`api-${hostname()}-${process.pid}-${randomUUID().slice(0,8)}`;}
@Injectable()
export class RedisPostResponseConsumer implements PostResponseRedisConsumer{
 readonly enabled=Boolean(process.env.REDIS_URL);private client:RedisClientType|undefined;private readonly stream=process.env.RUNTIME_EVENT_STREAM??'qandeel:runtime-events:v1';private readonly group=process.env.POST_RESPONSE_CONSUMER_GROUP??'qandeel-post-response-intelligence-v1';private readonly consumer=postResponseConsumerName();private subscriber:RedisClientType|undefined;private laneDoneHandler:((userId:string)=>void)|undefined;private personEndedHandler:((userId:string)=>void)|undefined;
 /**
  * CTKL-01 Task 6 OC (stream A): the consumer names seen holding a live connection (CLIENT LIST, the connection name every
  * consumer now carries - its consumer name) since THIS consumer's current connection opened. Cleared on every connect, so
  * a Redis restart or this consumer's own reconnect proves nothing about anyone.
  */
 private observedLive=new Set<string>();private livenessUnavailable=false;
 async connect():Promise<void>{if(!process.env.REDIS_URL)throw new Error('REDIS_DISABLED');await this.close();const client=createClient({url:process.env.REDIS_URL,name:this.consumer});this.client=client;this.observedLive=new Set();this.livenessUnavailable=false;client.on('error',()=>undefined);try{await client.connect();try{await client.xGroupCreate(this.stream,this.group,'0',{MKSTREAM:true});}catch(error){if(!String(error).includes('BUSYGROUP'))throw error;}await this.subscribeLaneDone(client);}catch(error){if(client.isOpen)client.destroy();if(this.client===client)this.client=undefined;throw error;}}
 /** CTKL-01 F-7: the post-response consumer reads ONE entry at a time (`read(1)`), so nothing it has not started waits in a local batch; the default batch of 10 is kept for the verification scripts that call `read()` directly. */
 async read(count=10):Promise<readonly RedisRuntimeEventEntry[]>{if(!this.client?.isReady)throw new Error('REDIS_UNAVAILABLE');const streams=await this.client.xReadGroup(this.group,this.consumer,{key:this.stream,id:'>'},{COUNT:count,BLOCK:1000});return streams?.flatMap(stream=>stream.messages.flatMap((message:{id:string;message:Record<string,string>})=>typeof message.message.envelope==='string'?[{id:message.id,envelope:message.message.envelope}]:[]))??[];}
 // CTKL-01 F-7: abandoned work is reclaimed one entry at a time (was COUNT 10); the 30 000 ms stale-idle window is unchanged.
 // CTKL-01 Task 6 OC (stream A): FIRST, one entry of a consumer whose death is proven is taken over at once (no idle timer);
 // otherwise the unchanged 30 s window applies - it stays the fallback for every death that cannot be proven.
 async reclaim():Promise<readonly RedisRuntimeEventEntry[]>{if(!this.client?.isReady)throw new Error('REDIS_UNAVAILABLE');const fromDead=await this.reclaimFromProvenDeadOwner();if(fromDead.length>0)return fromDead;const claimed=await this.client.xAutoClaim(this.stream,this.group,this.consumer,30000,'0-0',{COUNT:1});return claimed.messages.flatMap(message=>message&&typeof message.message.envelope==='string'?[{id:message.id,envelope:message.message.envelope}]:[]);}
 /**
  * CTKL-01 Task 6 OC (stream A): a consumer is PROVEN dead when this consumer SAW its named connection live (CLIENT LIST) during
  * its own current, unbroken connection, and now no connection carries that name: the dead process's sockets were closed
  * (a process that exits or is killed closes them; Redis drops the clients at once). Names carry a random per-process suffix,
  * so a dead consumer's name never comes back. Never proven: a consumer never seen live here (an old-code consumer that names
  * nothing, one that died before this connection opened, a Redis restart - every connection is new) - all keep the 30 s window.
  * A live process whose connection alone was cut is indistinguishable from a dead one: its entry is taken over exactly as after
  * a stall past the window today - the F-7 fenced touch / ACK and 0224's fenced attempt keep it to one winner, at most one
  * extra provider request inside 0224's bounds. Content-free; any failure here (CLIENT LIST refused by a managed Redis, an
  * unexpected reply) disables only this fast path for the connection and returns nothing.
  */
 private async reclaimFromProvenDeadOwner():Promise<readonly RedisRuntimeEventEntry[]>{
  const client=this.client;if(!client||this.livenessUnavailable)return[];
  try{
   const live=new Set((await client.clientList()).map(info=>info.name).filter((name):name is string=>typeof name==='string'&&name.length>0));
   for(const name of live)if(name!==this.consumer)this.observedLive.add(name);
   const summary=await client.xPending(this.stream,this.group);
   const holders=new Set((summary.consumers??[]).filter(entry=>Number(entry.deliveriesCounter)>0).map(entry=>String(entry.name)));
   for(const name of [...this.observedLive]){
    if(live.has(name))continue;
    if(!holders.has(name)){this.observedLive.delete(name);continue;}
    const reply=await client.eval(CLAIM_FROM_DEAD_OWNER_SCRIPT,{keys:[this.stream],arguments:[this.group,this.consumer,name]});
    const entries=parseClaimReply(reply);
    if(entries.length>0)return entries;
   }
   return[];
  }catch{this.livenessUnavailable=true;return[];}
 }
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
 private async subscribeLaneDone(client:RedisClientType):Promise<void>{if(!this.laneDoneHandler&&!this.personEndedHandler)return;const subscriber=client.duplicate();subscriber.on('error',()=>undefined);try{await subscriber.connect();await subscriber.subscribe(POST_RESPONSE_LANE_DONE_CHANNEL,(message:string,channel:string)=>this.onLaneDone(message,channel));await subscriber.subscribe(PERSON_ENDED_CHANNEL,(message:string)=>this.onPersonEnded(message));this.subscriber=subscriber;}catch{if(subscriber.isOpen)subscriber.destroy();}}
 /** Malformed or foreign messages (another channel, not a UUID) are ignored; a throwing handler never reaches the client. */
 private onLaneDone(message:unknown,channel:unknown):void{if(channel!==POST_RESPONSE_LANE_DONE_CHANNEL||typeof message!=='string'||!LANE_USER.test(message))return;try{this.laneDoneHandler?.(message);}catch{/* the backoff applies */}}
 async publishPersonEnded(userId:string):Promise<void>{if(!LANE_USER.test(userId))return;if(!this.client?.isReady)throw new Error('REDIS_UNAVAILABLE');await this.client.publish(PERSON_ENDED_CHANNEL,`${this.consumer}:${userId}`);}
 setPersonEndedHandler(handler:((userId:string)=>void)|undefined):void{this.personEndedHandler=handler;}
 /** This instance's own message is not news to it; a malformed one is ignored. */
 private onPersonEnded(message:unknown):void{if(typeof message!=='string')return;const at=message.lastIndexOf(':'),user=message.slice(at+1);if(message.slice(0,at)===this.consumer||!LANE_USER.test(user))return;try{this.personEndedHandler?.(user);}catch{/* the database is asked before anything leaves */}}
 private async closeSubscriber():Promise<void>{const subscriber=this.subscriber;this.subscriber=undefined;if(!subscriber?.isOpen)return;try{await subscriber.unsubscribe(POST_RESPONSE_LANE_DONE_CHANNEL);await subscriber.unsubscribe(PERSON_ENDED_CHANNEL);}catch{/* closed below */}try{await subscriber.quit();}catch{if(subscriber.isOpen)subscriber.destroy();}}
 async close():Promise<void>{await this.closeSubscriber();const client=this.client;this.client=undefined;if(!client?.isOpen)return;try{await client.quit();}catch{if(client.isOpen)client.destroy();}}
}
/** CTKL-01 Task 6 OC (stream A): the XCLAIM reply of CLAIM_FROM_DEAD_OWNER_SCRIPT ([[id, [field, value, ...]]]) as entries; anything else is none. */
export function parseClaimReply(reply:unknown):readonly RedisRuntimeEventEntry[]{
 if(!Array.isArray(reply))return[];
 return reply.flatMap(item=>{if(!Array.isArray(item)||typeof item[0]!=='string'||!Array.isArray(item[1]))return[];const fields=item[1] as unknown[];for(let i=0;i+1<fields.length;i+=2)if(fields[i]==='envelope'&&typeof fields[i+1]==='string')return[{id:item[0],envelope:fields[i+1] as string}];return[];});
}
