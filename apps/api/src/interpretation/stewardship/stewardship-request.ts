// ISR-01 (Stage 3, WP3.1; one path since Stage 6A) - what a join or a separation a reflection proposed is checked on: the topics it names
// with every unit they hold in the person's world as the database released it, in refs. Pure; nothing is asked of a model here.
import { STEWARDSHIP_SCHEMA_VERSION, type StewardshipRequest, type StewardshipRequestUnit, type StewardshipSignal, type StewardshipTopic, type StewardshipWorld } from './stewardship.types';

export function buildStewardshipRequest(world: StewardshipWorld, signal: StewardshipSignal): StewardshipRequest {
  const shown = signal.threadIds.flatMap((threadId): StewardshipTopic[] => world.topics.filter((topic) => topic.threadId === threadId));
  const topics = shown.map((topic, index) => ({ ref: `T${index + 1}`, threadId: topic.threadId, name: topic.name, gist: topic.gist }));
  const refOf = new Map(topics.map((topic) => [topic.threadId, topic.ref]));
  const units: StewardshipRequestUnit[] = [];
  for (const topic of shown) {
    for (const unit of [...topic.units].sort((a, b) => a.committedAt.localeCompare(b.committedAt) || a.ordinal - b.ordinal)) {
      units.push({ ref: `U${units.length + 1}`, cuId: unit.cuId, speaker: unit.speaker, text: unit.text, sessionId: unit.sessionId, committedAt: unit.committedAt,
        topicRef: refOf.get(topic.threadId) as string, hearingDoubtful: unit.speaker === 'USER' && unit.hearingDoubtful });
    }
  }
  return { schemaVersion: STEWARDSHIP_SCHEMA_VERSION, signal: signal.kind, topics, units };
}
