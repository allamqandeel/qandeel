import{Injectable}from'@nestjs/common';import{randomUUID}from'node:crypto';import{hostname}from'node:os';import{createClient,type RedisClientType}from'redis';import type{PostResponseRedisConsumer,RedisRuntimeEventEntry}from'./post-response-intelligence.types';
// CTKL-01 F-7 (Product Owner, 2026-12-05): an entry this consumer is still working on is never mistaken for abandoned work.
// Ownership in the consumer group is the fence. `touch` refreshes an entry's idle time and `ack` acknowledges it ONLY while
// the pending-entries list still names THIS consumer as its owner, each as one atomic script (the owner check and the
// XCLAIM / XACK cannot be split by another consumer's XAUTOCLAIM). A consumer whose entry was legitimately reclaimed (it
// stalled past the window) therefore neither steals it back nor acknowledges it from under its new owner; a dead consumer
// refreshes nothing, so its entries are reclaimed after the unchanged 30 s window.
export const TOUCH_IF_OWNER_SCRIPT=`local p=redis.call('XPENDING',KEYS[1],ARGV[1],ARGV[3],ARGV[3],1) if #p==1 and p[1][2]==ARGV[2] then redis.call('XCLAIM',KEYS[1],ARGV[1],ARGV[2],0,ARGV[3],'JUSTID') return 1 end return 0`;
export const ACK_IF_OWNER_SCRIPT=`local p=redis.call('XPENDING',KEYS[1],ARGV[1],ARGV[3],ARGV[3],1) if #p==1 and p[1][2]==ARGV[2] then return redis.call('XACK',KEYS[1],ARGV[1],ARGV[3]) end return 0`;
/** CTKL-01 F-7: unique per process instance (containers commonly all run as pid 1), so an ownership check means something. An explicit POST_RESPONSE_CONSUMER_NAME still wins. */
export function postResponseConsumerName(environment:NodeJS.ProcessEnv=process.env):string{return environment.POST_RESPONSE_CONSUMER_NAME??`api-${hostname()}-${process.pid}-${randomUUID().slice(0,8)}`;}
@Injectable()
export class RedisPostResponseConsumer implements PostResponseRedisConsumer{
 readonly enabled=Boolean(process.env.REDIS_URL);private client:RedisClientType|undefined;private readonly stream=process.env.RUNTIME_EVENT_STREAM??'qandeel:runtime-events:v1';private readonly group=process.env.POST_RESPONSE_CONSUMER_GROUP??'qandeel-post-response-intelligence-v1';private readonly consumer=postResponseConsumerName();
 async connect():Promise<void>{if(!process.env.REDIS_URL)throw new Error('REDIS_DISABLED');await this.close();const client=createClient({url:process.env.REDIS_URL});this.client=client;client.on('error',()=>undefined);try{await client.connect();try{await client.xGroupCreate(this.stream,this.group,'0',{MKSTREAM:true});}catch(error){if(!String(error).includes('BUSYGROUP'))throw error;}}catch(error){if(client.isOpen)client.destroy();if(this.client===client)this.client=undefined;throw error;}}
 /** CTKL-01 F-7: the post-response consumer reads ONE entry at a time (`read(1)`), so nothing it has not started waits in a local batch; the default batch of 10 is kept for the verification scripts that call `read()` directly. */
 async read(count=10):Promise<readonly RedisRuntimeEventEntry[]>{if(!this.client?.isReady)throw new Error('REDIS_UNAVAILABLE');const streams=await this.client.xReadGroup(this.group,this.consumer,{key:this.stream,id:'>'},{COUNT:count,BLOCK:1000});return streams?.flatMap(stream=>stream.messages.flatMap((message:{id:string;message:Record<string,string>})=>typeof message.message.envelope==='string'?[{id:message.id,envelope:message.message.envelope}]:[]))??[];}
 // CTKL-01 F-7: abandoned work is reclaimed one entry at a time (was COUNT 10); the 30 000 ms stale-idle window is unchanged.
 async reclaim():Promise<readonly RedisRuntimeEventEntry[]>{if(!this.client?.isReady)throw new Error('REDIS_UNAVAILABLE');const claimed=await this.client.xAutoClaim(this.stream,this.group,this.consumer,30000,'0-0',{COUNT:1});return claimed.messages.flatMap(message=>message&&typeof message.message.envelope==='string'?[{id:message.id,envelope:message.message.envelope}]:[]);}
 /** CTKL-01 F-7: resets the entry's idle time only while this consumer still owns it; false means ownership was lost (or the entry is no longer pending). */
 async touch(id:string):Promise<boolean>{if(!this.client?.isReady)throw new Error('REDIS_UNAVAILABLE');return Number(await this.client.eval(TOUCH_IF_OWNER_SCRIPT,{keys:[this.stream],arguments:[this.group,this.consumer,id]}))===1;}
 /** CTKL-01 F-7: acknowledges only while this consumer still owns the entry; false means another consumer owns it (or it is no longer pending). */
 async ack(id:string):Promise<boolean>{if(!this.client?.isReady)throw new Error('REDIS_UNAVAILABLE');return Number(await this.client.eval(ACK_IF_OWNER_SCRIPT,{keys:[this.stream],arguments:[this.group,this.consumer,id]}))===1;}
 async close():Promise<void>{const client=this.client;this.client=undefined;if(!client?.isOpen)return;try{await client.quit();}catch{if(client.isOpen)client.destroy();}}
}
