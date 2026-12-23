// ISR-01 ARC 2 / Stage 5: the cognitive-freedom census. It enumerates, structurally (the TypeScript syntax tree, not a text
// search), every place on the affected paths where code could decide something about meaning: a pattern over natural
// language, a list of words, a numeric limit, one meaning code turned into another. Each is in the register with its
// disposition; one that is not, fails the contract test. It cannot say whether a restriction is justified - a person does,
// in the register. Free: it reads source files only.
//
//   node scripts/intel-semantic-review-01/stage5/isr-stage5-census.mjs               lists what is not registered (exit 1 if any)
//   ... --register    adds what is not registered as UNREVIEWED (the test fails until a person gives a disposition), and
//                     moves what no longer exists to `gone`
//   ... --summary     counts by disposition
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const REPO = resolve(HERE, '..', '..', '..');
export const REGISTER_FILE = join(HERE, 'cognitive-freedom-register.json');
const SRC = 'apps/api/src';
/** The affected paths: every non-test source of a directory, or the named files of one that is mostly something else. */
export const SCOPE = Object.freeze([
  'personal-understanding', 'knowledge-formation', 'memory', 'capabilities', 'reply-intents',
  'conversation/conversation-orchestrator.service.ts', 'conversation/live-call-reply.service.ts', 'conversation/live-call-model-router.ts', 'conversation/live-call-capability-read.ts',
  'conversation/context-builder.service.ts', 'conversation/context-builder.types.ts', 'conversation/behavioral-response-policy.service.ts', 'conversation/behavioral-response-policy.types.ts',
  'model-router/model-router.types.ts', 'model-router/human-intelligence-provider-semantics.ts', 'model-router/PERSONAL*',
  'interaction-preferences/interaction-preference-command.interpreter.ts', 'interaction-preferences/interaction-preference-guidance.ts',
  'intelligence-runtime', 'hypothesis/hypothesis-reasoning-context.service.ts', 'hypothesis/reading-context-budget.ts', 'hypothesis/unified-retrieval.service.ts',
]);
/** Dispositions. REMOVE names a restriction the approved record removes, OPEN one it does not name: either may stand only
 *  while Stage 5 is being built. */
export const DISPOSITIONS = Object.freeze(['REMOVE', 'OPEN', 'PROTECTION', 'RESOURCE_BUDGET', 'TECHNICAL', 'OUTSIDE_STAGE_5']);
const STAGES = ['IMPLEMENTATION', 'FINAL'];
const isSource = (name) => name.endsWith('.ts') && !/\.(?:spec|test|d)\.ts$/u.test(name) && !/^fake-/u.test(name);

export function scopeFiles(repo = REPO) {
  const files = new Set(); const src = join(repo, SRC);
  const walk = (dir) => { for (const n of readdirSync(dir)) { const p = join(dir, n); if (statSync(p).isDirectory()) walk(p); else if (isSource(n)) files.add(p); } };
  for (const entry of SCOPE) {
    if (entry.endsWith('PERSONAL*')) { const dir = join(src, dirname(entry)); for (const n of readdirSync(dir)) if (/^personal-/u.test(n) && isSource(n)) files.add(join(dir, n)); continue; }
    const p = join(src, entry); if (!existsSync(p)) continue; // a slice may retire a file; its findings then go to `gone`
    if (statSync(p).isDirectory()) walk(p); else files.add(p);
  }
  return [...files].sort();
}

let ts = null;
function typescript() {
  if (ts) return ts;
  for (const base of [join(REPO, 'package.json'), join(REPO, 'apps', 'api', 'package.json')]) { try { ts = createRequire(base)('typescript'); return ts; } catch { /* the next one */ } }
  throw new Error('the TypeScript compiler is not installed');
}
const ARABIC = /[\u0600-\u06FF]|\\u06[0-9a-f]{2}/iu;
const WORDS_IN_A_PATTERN = /(?:^|[(|:])\s*[a-z][a-z' ]{2,}(?:\\[bsw][+*?]?)?\s*\|\s*[a-z][a-z' ]{2,}/iu;
const LIMIT_NAME = /(?:^|_|(?<=[a-z]))(?:MAX|MIN|LIMIT|CAP|THRESHOLD|WINDOW|COUNT|SHARE|SHARES|DAYS|RECENT|KNOWN|ITEMS|CHARS|CHARACTERS|TOKENS|BYTES|IMPORTANCE|SCORE|TURNS|EXCHANGES?|TOP|BUDGET|HITS|KEYS|FACTS|TARGETS|SPAN|SESSIONS)(?:$|_|(?=[A-Z0-9]))/u;
const snake = (name) => name.replace(/([a-z0-9])([A-Z])/gu, '$1_$2').toUpperCase();
const CODE = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/u;
const oneLine = (text) => text.replace(/\s+/gu, ' ').trim();

/** Every finding of one source text: { file, kind, where, text }. */
export function findingsOf(file, source) {
  const t = typescript(); const root = t.createSourceFile(file, source, t.ScriptTarget.Latest, true); const out = [];
  const nameOf = (node) => {
    for (let n = node; n; n = n.parent) {
      if ((t.isVariableDeclaration(n) || t.isFunctionDeclaration(n) || t.isMethodDeclaration(n) || t.isPropertyDeclaration(n) || t.isClassDeclaration(n)) && n.name) return n.name.getText(root);
    }
    return '(file)';
  };
  const add = (kind, node, text = node.getText(root)) => out.push({ file, kind, where: nameOf(node), text: oneLine(text).slice(0, 240) });
  const numeric = (n) => n && (t.isNumericLiteral(n) || (t.isBinaryExpression(n) && numeric(n.left) && numeric(n.right)) || (t.isParenthesizedExpression(n) && numeric(n.expression)) || (t.isPrefixUnaryExpression(n) && numeric(n.operand)) || (t.isAsExpression(n) && numeric(n.expression)));
  const value = (n) => Number(n.getText(root).replace(/_/gu, ''));
  const strings = (nodes) => nodes.filter((e) => t.isStringLiteralLike(e)).map((e) => e.text);
  const isCode = (n) => { while (t.isAsExpression(n) || t.isParenthesizedExpression(n)) n = n.expression; return t.isStringLiteralLike(n) && CODE.test(n.text); };
  const visit = (node) => {
    if (node.kind === t.SyntaxKind.RegularExpressionLiteral) { const text = node.getText(root); if (ARABIC.test(text) || WORDS_IN_A_PATTERN.test(text)) add('LANGUAGE_PATTERN', node); }
    if (t.isNewExpression(node) && node.expression.getText(root) === 'RegExp' && node.arguments?.length) { const text = node.arguments[0].getText(root); add('LANGUAGE_PATTERN', node, `new RegExp(${text})`); }
    // A provider schema's `required` list names fields, not words.
    if (t.isArrayLiteralExpression(node) && !(t.isPropertyAssignment(node.parent) && node.parent.name.getText(root) === 'required')) {
      const words = strings(node.elements).filter((s) => ARABIC.test(s) || /^[a-z][a-z' ]+$/u.test(s));
      if (words.length >= 3) add('WORD_LIST', node);
    }
    if (t.isObjectLiteralExpression(node)) {
      const props = node.properties.filter((p) => t.isPropertyAssignment(p));
      const meanings = props.filter((p) => CODE.test(p.name.getText(root).replace(/['"]/gu, '')) && (numeric(p.initializer) || isCode(p.initializer)));
      if (meanings.length >= 3 && !/POLICY|BUDGET|LIMIT|WEIGHTS/u.test(snake(nameOf(node)))) add('MEANING_TABLE', node);
      if (props.filter((p) => ARABIC.test(p.name.getText(root))).length >= 3) add('WORD_LIST', node);
    }
    const named = (t.isVariableDeclaration(node) || t.isPropertyAssignment(node) || t.isPropertyDeclaration(node) || t.isEnumMember(node)) && node.initializer ? node.name.getText(root) : null;
    // A counter's zero and "not empty" limit nothing.
    if (named !== null && numeric(node.initializer) && !/^0$/u.test(node.initializer.getText(root)) && !/^min(?:Length|Items|imum)$/u.test(named) && LIMIT_NAME.test(snake(named))) add('NUMERIC_LIMIT', node, `${named} = ${node.initializer.getText(root)}`);
    if (t.isPropertyAssignment(node) && ['maxItems', 'maxLength', 'minItems', 'minLength'].includes(node.name.getText(root)) && !numeric(node.initializer)) add('NUMERIC_LIMIT', node);
    if (t.isCallExpression(node) && t.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'slice' && node.arguments.length > 0) {
      const last = node.arguments.at(-1); const literal = numeric(last) && Math.abs(value(last)) >= 2; const constant = /^[A-Z][A-Z0-9_]+$/u.test(last.getText(root).replace(/^-/u, ''));
      if (literal || constant) add('CUT', node);
    }
    if (t.isBinaryExpression(node) && [t.SyntaxKind.GreaterThanToken, t.SyntaxKind.GreaterThanEqualsToken, t.SyntaxKind.LessThanToken, t.SyntaxKind.LessThanEqualsToken].includes(node.operatorToken.kind)
      && /(?:\.length|\.size|[cC]ount|[lL]ength)$/u.test(node.left.getText(root)) && ((numeric(node.right) && value(node.right) >= 2) || /^[A-Z][A-Z0-9_.]+$/u.test(node.right.getText(root)))) add('CUT', node);
    if (t.isConditionalExpression(node) && (isCode(node.whenTrue) || isCode(node.whenFalse)) && /'[A-Z][A-Z0-9_]+'/u.test(node.condition.getText(root))) add('MEANING_CHANGE', node);
    if (t.isIfStatement(node) && /[!=]==\s*'(?:WISH|TEMPORARY|TEMPORARY_STATE|PLAN|PAST|CURRENT|STATED|PERSONAL_FACT|GOAL|PREFERENCE|DECISION|HISTORICAL|SOMEONE_ELSE|OTHER|USER|SELF)'/u.test(node.expression.getText(root))) add('MEANING_GATE', node, node.expression.getText(root));
    t.forEachChild(node, visit);
  };
  visit(root);
  return out;
}
/** An identity that survives moved lines and reformatting, and does not survive a changed value or a changed word. */
export const idOf = (f) => createHash('sha256').update([f.file, f.kind, f.where, f.text, f.occurrence].join('\u0000')).digest('hex').slice(0, 12);

export function census(repo = REPO) {
  const found = [];
  for (const path of scopeFiles(repo)) {
    const file = relative(repo, path).split('\\').join('/'); const seen = new Map();
    for (const f of findingsOf(file, readFileSync(path, 'utf8'))) {
      const k = [f.kind, f.where, f.text].join('\u0000'); const occurrence = (seen.get(k) ?? 0) + 1; seen.set(k, occurrence);
      found.push({ ...f, occurrence, id: idOf({ ...f, occurrence }) });
    }
  }
  return found;
}

/** An acceptance measure is for judging a run. The product never names one, and never reads the evaluation's files. */
const METRIC = /\bA2-C[1-5]\b|\bS5-(?:P[12]|V[123]|R1|L1|E[1-4]|F1|H1)\b|\bK4-N\b|ISR01_STAGE[45]_|intel-semantic-review-01\/stage[45]/gu;
const METRIC_LITERAL = /^K[1-6]$/u;
export function metricReferences(repo = REPO) {
  const t = typescript(); const out = [];
  const walk = (dir) => { for (const n of readdirSync(dir)) { const p = join(dir, n); if (statSync(p).isDirectory()) walk(p); else if (isSource(n)) read(p); } };
  const read = (path) => {
    const source = readFileSync(path, 'utf8'); const file = relative(repo, path).split('\\').join('/');
    for (const m of source.matchAll(METRIC)) out.push({ file, reference: m[0] });
    if (!/['"`]K[1-6]['"`]/u.test(source)) return;
    const visit = (node) => { if (t.isStringLiteralLike(node) && METRIC_LITERAL.test(node.text)) out.push({ file, reference: node.text }); t.forEachChild(node, visit); };
    visit(t.createSourceFile(file, source, t.ScriptTarget.Latest, true));
  };
  walk(join(repo, SRC)); return out;
}

/** What the register and the code do not agree on. */
export function reconcile(found, register) {
  const problems = []; const byId = new Map(register.findings.map((r) => [r.id, r])); const live = new Set(found.map((f) => f.id));
  if (!STAGES.includes(register.stage)) problems.push(`register.stage is ${STAGES.join(' | ')}`);
  const unregistered = found.filter((f) => !byId.has(f.id));
  for (const r of register.findings) {
    if (!live.has(r.id)) continue;
    const at = `${r.file} [${r.where}] ${r.kind}`;
    if (!DISPOSITIONS.includes(r.disposition)) problems.push(`${at}: no disposition (${r.disposition})`);
    else if (!r.basis || r.basis.trim() === '') problems.push(`${at}: ${r.disposition} names no basis`);
    else if (r.disposition === 'REMOVE' && !/\bR-(?:1[0-8]|[1-9])\b/u.test(r.basis)) problems.push(`${at}: REMOVE names the record's R-n`);
    else if (r.disposition === 'PROTECTION' && !/\bK-(?:1[0-2]|[1-9])\b/u.test(r.basis)) problems.push(`${at}: PROTECTION names the record's K-n`);
    else if (r.disposition === 'OPEN' && register.stage === 'FINAL') problems.push(`${at}: OPEN: no decision recorded: ${r.basis}`);
    else if (r.disposition === 'REMOVE' && register.stage === 'FINAL') problems.push(`${at}: ${r.basis}: still present in the final candidate: ${r.text}`);
  }
  return { unregistered, problems, gone: register.findings.filter((r) => !live.has(r.id)) };
}
export const readRegister = () => (existsSync(REGISTER_FILE) ? JSON.parse(readFileSync(REGISTER_FILE, 'utf8')) : { schema: 'ISR01_STAGE5_COGNITIVE_FREEDOM_REGISTER_V1', stage: 'IMPLEMENTATION', findings: [], gone: [] });

function main(argv) {
  if (argv.some((a) => !['--register', '--summary'].includes(a))) { console.error('NOT RUN: [--register] [--summary]'); return 2; }
  const found = census(); const register = readRegister(); const { unregistered, problems, gone } = reconcile(found, register);
  if (argv.includes('--summary')) {
    const live = new Set(found.map((f) => f.id)); const count = {};
    for (const r of register.findings.filter((x) => live.has(x.id))) count[r.disposition] = (count[r.disposition] ?? 0) + 1;
    console.log(JSON.stringify({ stage: register.stage, files: scopeFiles().length, found: found.length, registered: count, unregistered: unregistered.length, gone: gone.length }, null, 1));
  }
  if (argv.includes('--register')) {
    const line = ({ id, file, kind, where, text, occurrence }) => ({ id, file, kind, where, text, occurrence, disposition: 'UNREVIEWED', basis: '' });
    const findings = [...register.findings.filter((r) => !gone.includes(r)), ...unregistered.map(line)].sort((a, b) => (a.file + a.kind + a.where + a.text < b.file + b.kind + b.where + b.text ? -1 : 1));
    writeFileSync(REGISTER_FILE, `${JSON.stringify({ ...register, findings, gone: [...(register.gone ?? []), ...gone] }, null, 1)}\n`);
    console.log(`registered ${unregistered.length} as UNREVIEWED; ${gone.length} moved to gone`); return 0;
  }
  for (const f of unregistered) console.log(`NOT REGISTERED ${f.id} ${f.file} [${f.where}] ${f.kind}: ${f.text}`);
  for (const p of problems) console.log(p);
  const metrics = metricReferences(); for (const m of metrics) console.log(`ACCEPTANCE MEASURE IN THE PRODUCT ${m.file}: ${m.reference}`);
  if (gone.length > 0) console.log(`${gone.length} registered finding(s) no longer exist (moved to "gone" by --register)`);
  return unregistered.length + problems.length + metrics.length > 0 ? 1 : 0;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exitCode = main(process.argv.slice(2));
