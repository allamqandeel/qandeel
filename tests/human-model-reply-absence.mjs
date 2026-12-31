// R3 WP4-A (A8, the Product Owner's decision of 2026-12-31): the Human Model takes no part in a reply.
//
// The one statement of that absence, shared by the contracts which used to pin the lane that is gone. It names what a
// returned lane would have to use: a Human Model import or service, a `him_*` engine span, the provider envelope or the
// compiler that makes one, or the retired wait. Comments are not code, so prose may still name it.
const executable = (source) => source.replace(/\/\*[\s\S]*?\*\//gu, '').replace(/(^|[^:'"`])\/\/.*$/gmu, '$1');

const REMNANTS = Object.freeze([
  ['a Human Model import', /from\s+['"][^'"]*human-model/u],
  ['a Human Model service', /\b[hH]im[A-Z]\w*/u],
  ['a Human Model engine span', /['"`]him_\w*/u],
  ['the provider envelope', /\bhumanIntelligence\b|HumanIntelligenceProviderSemantics/u],
  ['the retired wait', /HUMAN_INTELLIGENCE_\w+/u],
]);

/** What of the Human Model the two reply sources still use. Empty: it takes no part in a reply. */
export function humanModelInReply({ orchestrator, personalReply = '' }) {
  return Object.entries({ orchestrator, personalReply }).flatMap(([name, source]) => REMNANTS
    .filter(([, pattern]) => pattern.test(executable(source))).map(([what]) => `${name}: ${what}`));
}

/** The lane coming back, one part at a time: every guard that asserts the absence must reject each of these. */
export function humanModelReturns({ orchestrator, personalReply }) {
  const drifts = [
    ['the Human Model was injected into the orchestrator again', {
      orchestrator: orchestrator.replace('constructor(', 'constructor(private readonly himSnapshot: HimIntelligenceSnapshotService, '),
    }],
    ['the orchestrator imports from human-model again', {
      orchestrator: `import { reader } from '../human-model/reader';\n${orchestrator}`,
    }],
    ['a Human Model engine span runs on the turn again', {
      orchestrator: `${orchestrator}\nexport const span = (telemetry) => telemetry.engine('him_brain_context');\n`,
    }],
    ['a Human Intelligence wait came back', { orchestrator: `${orchestrator}\nconst HUMAN_INTELLIGENCE_FOREGROUND_WAIT_BUDGET_MS = 300;\n` }],
    ['the orchestrator hands the builder an envelope again', {
      orchestrator: orchestrator.replace('personalReply.assemble({', 'personalReply.assemble({ humanIntelligence,'),
    }],
  ];
  if (personalReply !== undefined) drifts.push(['the builder accepts an envelope again', {
    personalReply: `${personalReply}\nexport interface Again { readonly humanIntelligence?: unknown }\n`,
  }]);
  return drifts;
}
