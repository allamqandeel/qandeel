// ANDEEL - THE STANDARD CONFIGURATION of development and evaluation (the Product Owner's Integrated Intelligence Activation,
// 2026-12-24): one unified Reply, Read and Reflect. Stated once, here. The launcher uses it whenever no other architecture is
// asked for by name, and the runner refuses to send the first message unless every line of it holds (activationChecks).
// SYNTHETIC people on a disposable local database only: OPENAI_QUALIFICATION_MODE stays SYNTHETIC_ONLY (QAN-BL-AI-01).
'use strict';

/** The launcher's own terms. The quiet period is the PRODUCT's five minutes, never a shorter one. */
const LAUNCH = Object.freeze({ arch: 'stage5', base: 'arc1', unified: 'active', 'quiet-ms': '300000', call: 'live', budget: 'stage6a', template: 'isr_s6_u303' });

/** The server's switches. LIVE_CALL_PROVISIONAL_ATTENTION is what lets a live call open a reconciliation at all (0271);
 * ANDEEL_KNOWLEDGE_CORRECTIONS is what lets a reply ask the person to confirm a join or a separation they spoke of (Stage 3 2.6). */
const SWITCHES = Object.freeze({ ISR_UNIFIED_WORKER: 'on', ISR_CONSOLIDATION_WORKER: 'on', ISR_STEWARDSHIP_WORKER: 'on', ISR_FORMATION_EPISODE_WORKER: 'on',
  LIVE_CALL_PROVISIONAL_ATTENTION: 'ON', ANDEEL_KNOWLEDGE_CORRECTIONS: 'on', MODEL_PROVIDER: 'openai', OPENAI_QUALIFICATION_MODE: 'SYNTHETIC_ONLY', READING_EMBEDDINGS: 'openai', READING_MEANING_DOOR: 'open' });

const RESPONSIBILITIES = Object.freeze(['CONSOLIDATION', 'INTERPRETATION', 'PICTURE', 'READING_FORMATION', 'RECONCILIATION', 'RETRIEVAL', 'STEWARDSHIP']);
const CONSENT = 'COGNITIVE_ANALYSIS_V1';
const VERSIONS = Object.freeze({ reply: 'andeel-personal-reply-v5', read: 'isr-01-interpretation-v11', reflect: 'andeel-reflection-v4' });

/** Every line of the configuration, with what was found. Content-free. */
async function activationChecks({ owner, user, environment, versions, hosted, quietMs }) {
  const [{ since: _since, ...person }] = await owner(`SELECT
      (SELECT count(*)::int FROM cognition_private.unified_people p WHERE p.enabled) AS enabled,
      EXISTS (SELECT 1 FROM cognition_private.unified_people p WHERE p.user_id = $1 AND p.enabled) AS mine,
      cognition_private.unified_v1($1) AS unified, NULL AS since,
      ARRAY(SELECT m.responsibility::text FROM cognition_private.activation_modes m WHERE m.user_id = $1 AND m.mode = 'ACTIVE' ORDER BY 1) AS active,
      (SELECT t.version FROM cognition_private.consent_texts t WHERE t.purpose = 'COGNITIVE_ANALYSIS' AND t.is_current) AS text,
      (SELECT t.analysis_providers FROM cognition_private.consent_texts t WHERE t.purpose = 'COGNITIVE_ANALYSIS' AND t.is_current) AS providers,
      cognition_private.knowledge_usable_for_v1($1) AS usable,
      (SELECT p.silence_ms FROM cognition_private.episode_policy p WHERE p.singleton) AS silence`, [user]);
  const line = (check, found, wanted) => ({ check, found, wanted, ok: JSON.stringify(found) === JSON.stringify(wanted) });
  return [
    ...Object.entries(SWITCHES).map(([name, wanted]) => line(name, environment[name] ?? null, wanted)),
    line('NODE_ENV is neither test nor production', ['test', 'production'].includes(environment.NODE_ENV), false),
    line('the unified worker is hosted by this process', hosted === true, true),
    line('silence before Reflect (ms)', quietMs, Number(LAUNCH['quiet-ms'])),
    line('silence that ends a conversation (ms)', Number(person.silence), 300000),
    line('consent text in force', person.text, CONSENT),
    line('provider the text names', person.providers, ['OPENAI']),
    line('knowledge usable under the person\'s consent', person.usable, true),
    line('responsibilities ACTIVE', person.active, [...RESPONSIBILITIES]),
    line('unified path enabled for this person', person.mine && person.unified, true),
    line('people on the unified path', person.enabled, 1),
    ...Object.entries(VERSIONS).map(([role, wanted]) => line(`${role} instructions`, versions[role] ?? null, wanted)),
  ];
}

module.exports = { LAUNCH, SWITCHES, RESPONSIBILITIES, CONSENT, VERSIONS, activationChecks };
