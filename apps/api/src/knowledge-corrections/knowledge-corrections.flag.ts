/**
 * ISR-01 Stage 3 (contract §2.5, D-S3-5): the server flag of the person's corrections. OFF unless the environment says
 * exactly `on` or `true`: every route answers 404 (as if it did not exist), nothing is read or written, and the mobile
 * actions stay hidden (they are shown only when the notes route answers). Read on every request, so an operator turns it
 * on or off without a deploy of code. Independent of it, the database still decides by STEWARDSHIP's mode (LEGACY:
 * NOT_ACTIVE).
 */
export const KNOWLEDGE_CORRECTIONS_FLAG = 'ANDEEL_KNOWLEDGE_CORRECTIONS';

export function knowledgeCorrectionsEnabled(environment: NodeJS.ProcessEnv = process.env): boolean {
  const value = environment[KNOWLEDGE_CORRECTIONS_FLAG]?.trim().toLowerCase();
  return value === 'on' || value === 'true';
}
