import { BadRequestException } from '@nestjs/common';
import { HYPOTHESIS_DOMAINS,HYPOTHESIS_TYPES,MAX_ASSUMPTIONS,MAX_DISCONFIRMING_CONDITIONS,MAX_SCOPE_LENGTH,MAX_STATEMENT_LENGTH,MAX_STRUCTURED_TEXT_LENGTH } from './hypothesis.types';
import { MAX_GENERATION_EVIDENCE_ITEMS,type HypothesisCandidateProposal,type HypothesisCandidateRejectionReason,type HypothesisGenerationInput,type HypothesisGenerationRequest } from './hypothesis-generation.types';
import { authorizeSubjectGroundingHandles } from './hypothesis-subject-grounding.authority';
import { authorizeReadingRelationships } from './hypothesis-reading-relationship.authority';
import { sensitiveInferenceNotStated } from '../cognition/sensitive-inference';

export function normalizeGenerationInput(input:HypothesisGenerationInput):Pick<HypothesisGenerationRequest,'problem'|'domain'|'scope'>{
  if(!HYPOTHESIS_DOMAINS.includes(input.domain))throw new BadRequestException('Invalid hypothesis domain.');
  return{problem:boundedText(input.problem,MAX_STATEMENT_LENGTH),domain:input.domain,scope:boundedText(input.scope,MAX_SCOPE_LENGTH)};
}
export function validateGenerationEvidenceIds(ids:string[]):void{if(!Array.isArray(ids)||ids.length>MAX_GENERATION_EVIDENCE_ITEMS||new Set(ids).size!==ids.length)throw new BadRequestException('Invalid generation evidence set.');}
export function hypothesisCollisionKey(statement:string,scope:string):string{return`${normalize(statement)}\u0000${normalize(scope)}`;}
export function validateHypothesisCandidate(value:HypothesisCandidateProposal,request:HypothesisGenerationRequest,seen:Set<string>,active:Set<string>):HypothesisCandidateRejectionReason|undefined{
 const allowedFields=new Set(['statement','type','domain','scope','supportingEvidenceIds','contradictingEvidenceIds','assumptions','disconfirmingConditions','subjectGroundingHandles','relatedReadingIds','retrievalKeys']);
 if(!value||typeof value!=='object'||Object.keys(value).some(key=>!allowedFields.has(key))||!HYPOTHESIS_TYPES.includes(value.type)||value.domain!==request.domain||value.scope!==request.scope||!validText(value.statement,MAX_STATEMENT_LENGTH)||!validList(value.assumptions,MAX_ASSUMPTIONS)||!validList(value.disconfirmingConditions,MAX_DISCONFIRMING_CONDITIONS)||!validIds(value.supportingEvidenceIds)||!validIds(value.contradictingEvidenceIds))return'INVALID_CANDIDATE';
 const allowed=new Set(request.eligibleEvidence.map(item=>item.evidenceId));if([...value.supportingEvidenceIds,...value.contradictingEvidenceIds].some(id=>!allowed.has(id)))return'EVIDENCE_OUTSIDE_REQUEST';if(value.supportingEvidenceIds.some(id=>value.contradictingEvidenceIds.includes(id)))return'EVIDENCE_ROLE_CONFLICT';
 // MEM-AR-01C CC-H1 (RD-1 Option B): a generated Hypothesis needs at least one eligible supporting Evidence id - the
 // controlled amendment of controlled-hypothesis-generation-v1 ("zero supporting evidence is valid"). The database refuses
 // the same payload (22023 CANDIDATE_WITHOUT_SUPPORT); the provider schema and the candidate validator are unchanged.
 if(value.supportingEvidenceIds.length===0)return'NO_SUPPORTING_EVIDENCE';
 // ISR-01 B-4 (sensitive inference; contract §4.x "Sensitive matters", CA-03, A2-R4): a Reading that names a sensitive matter
 // is kept only when the person's own words it cites as SUPPORTING Evidence state that matter (cognition/sensitive-inference.ts).
 // The model is never trusted: every stored text of the Reading is checked; ordinary Readings name none and always pass.
 if(sensitiveInferenceNotStated(readingTexts(value),supportingStatements(value,request)))return'SENSITIVE_INFERENCE_NOT_STATED';
 // T-03C R2: subject grounding is a subset of the server-issued handles of THIS request's universe - never Evidence, never text. A request without a universe admits no grounding at all.
 const grounding=authorizeSubjectGroundingHandles(value.subjectGroundingHandles,request.eligibleSubjectGroundings);if(grounding.status==='REJECTED')return grounding.reason;
 // CTKL-01 Step B (D-CTKL-10): a relation names only Readings of THIS request's relatable list - never text, never Evidence. A request that offered none admits no relation at all.
 const related=authorizeReadingRelationships(value.relatedReadingIds,request.relatableReadingIds);if(related.status==='REJECTED')return related.reason;
 const key=hypothesisCollisionKey(value.statement,value.scope);if(seen.has(key))return'DUPLICATE_IN_BATCH';seen.add(key);if(active.has(key))return'DUPLICATE_ACTIVE_HYPOTHESIS';return undefined;
}
/** ISR-01 B-4: every text of a proposed Reading that would be stored, shown to a later model or retrieved. */
export function readingTexts(value:Pick<HypothesisCandidateProposal,'statement'|'assumptions'|'disconfirmingConditions'>):string[]{return[value.statement,...value.assumptions,...value.disconfirmingConditions];}
/** ISR-01 B-4: the person's own words a proposal rests on - the statements of its SUPPORTING Evidence of this request. */
export function supportingStatements(value:Pick<HypothesisCandidateProposal,'supportingEvidenceIds'>,request:Pick<HypothesisGenerationRequest,'eligibleEvidence'>):string[]{const byId=new Map(request.eligibleEvidence.map(item=>[item.evidenceId,item.statement]));return value.supportingEvidenceIds.flatMap(id=>{const statement=byId.get(id);return statement===undefined?[]:[statement];});}
function validIds(values:string[]):boolean{return Array.isArray(values)&&values.length<=MAX_GENERATION_EVIDENCE_ITEMS&&new Set(values).size===values.length&&values.every(value=>typeof value==='string'&&value.length>0);}
function validList(values:string[],max:number):boolean{return Array.isArray(values)&&values.length<=max&&new Set(values).size===values.length&&values.every(value=>validText(value,MAX_STRUCTURED_TEXT_LENGTH));}
function validText(value:string,max:number):boolean{return typeof value==='string'&&value.trim().length>0&&value.trim().length<=max;}
function boundedText(value:string,max:number):string{if(!validText(value,max))throw new BadRequestException('Invalid hypothesis generation request.');return value.trim();}
function normalize(value:string):string{return value.normalize('NFKC').trim().replace(/\s+/gu,' ');}
