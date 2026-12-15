// ISR-01 (DEC-01) — the governed installer of the APPROVED cognitive-analysis consent text COGNITIVE_ANALYSIS_V1.
// OPERATOR TOOLING.
//
//   node database/install-cognitive-consent-text.mjs --database-url <url> --confirm COGNITIVE_ANALYSIS_V1
//
// What it does, in ONE transaction, and nothing else:
//   * reads the approved text as BYTES from docs/e2e/intel-semantic-review-01/consent/ (COGNITIVE_ANALYSIS_V1.ar.txt /
//     .en.txt) and checks each file's SHA-256 against that folder's SHA256SUMS BEFORE anything else; any departure (a
//     changed character, a BOM, a CRLF, a missing line) is refused before connecting;
//   * installs it through the operator function cognition_private.install_consent_text_v2 (0256; 0235's act with the
//     providers named) - the only way a text enters the catalogue - WITH THE PROVIDERS IT DISCLOSES (ISR-01 0256, DEC-18 /
//     B-3: COGNITIVE_ANALYSIS_V1 names OpenAI, so its version records {OPENAI}; the API refuses, before any data is sent,
//     every cognitive-analysis call to a provider the consent in force does not name). It refuses unless the approved text
//     itself names each provider in both languages, and proves, before it commits, that the catalogue now holds exactly
//     those bytes with exactly those digests and exactly those providers as the one current text;
//   * is idempotent: the version already installed with exactly the approved text and still current is left as it is;
//     the same version with any other text, a version no longer current, or ANOTHER current text is refused and nothing
//     is written (a version is never edited, and an unknown text is never superseded silently).
//
// INSTALLING MAKES CONSENT BINDING FOR EVERY PERSON (0235's transition ends: analysis runs only under GRANTED_CURRENT).
// The Product Owner's DEC-01 forbids it until every capability and right the text promises is complete and proven. This
// tool therefore refuses any database but a loopback ISR proof clone (^isr_[a-z0-9_]+$ on localhost / 127.0.0.1 / ::1).
// Lifting that bound is a reviewed code change made only on the Product Owner's activation order. The verifier
// (verify-migration-0250.mjs) calls installCognitiveConsentTextV1 directly on its own throw-away database and removes the
// text again before it ends.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import pg from 'pg';

export const CONFIRMATION = 'COGNITIVE_ANALYSIS_V1';
export const VERSION = 'COGNITIVE_ANALYSIS_V1';
/**
 * ISR-01 (0256, DEC-18): the providers COGNITIVE_ANALYSIS_V1 discloses («تُعالج النصوص والمعرفة المستخلصة منها بواسطة OpenAI»),
 * each with the name the approved text must carry in both languages. A version naming another provider is a new text,
 * through the Copy Gate.
 */
export const ANALYSIS_PROVIDERS = Object.freeze({ OPENAI: 'OpenAI' });
const HERE = dirname(fileURLToPath(import.meta.url));
export const CONSENT_DIR = resolve(HERE, '../docs/e2e/intel-semantic-review-01/consent');
const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const PROOF_DATABASE = /^isr_[a-z0-9_]+$/u;

export class ConsentInstallRefused extends Error {}

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** The SHA256SUMS of the consent folder: file name -> hex digest. */
export function approvedDigests(dir = CONSENT_DIR) {
  const out = new Map();
  for (const line of readFileSync(join(dir, 'SHA256SUMS'), 'utf8').split('\n')) {
    if (line.trim() === '') continue;
    const m = /^([0-9a-f]{64}) [ *](\S+)$/u.exec(line.trimEnd());
    if (!m) throw new ConsentInstallRefused(`refused: SHA256SUMS has an unreadable line`);
    out.set(m[2], m[1]);
  }
  return out;
}

/**
 * One approved file, as bytes checked against SHA256SUMS, then as the exact string those bytes are in UTF-8 (refused if
 * the bytes are not a clean UTF-8 text: a BOM, a CR, or anything that does not round-trip byte for byte).
 */
export function approvedFile(name, dir = CONSENT_DIR) {
  const expected = approvedDigests(dir).get(name);
  if (expected === undefined) throw new ConsentInstallRefused(`refused: ${name} is not listed in SHA256SUMS`);
  const bytes = readFileSync(join(dir, name));
  const actual = sha256(bytes);
  if (actual !== expected) throw new ConsentInstallRefused(`refused: ${name} does not match SHA256SUMS (the approved text was changed)`);
  const text = bytes.toString('utf8');
  if (!Buffer.from(text, 'utf8').equals(bytes) || text.startsWith('﻿') || text.includes('\r')) {
    throw new ConsentInstallRefused(`refused: ${name} is not a clean UTF-8 text (no BOM, LF only)`);
  }
  return { text, sha256: actual };
}

/** The approved V1 text: both languages, each checked against SHA256SUMS. */
export function approvedConsentTextV1(dir = CONSENT_DIR) {
  const ar = approvedFile(`${VERSION}.ar.txt`, dir);
  const en = approvedFile(`${VERSION}.en.txt`, dir);
  return Object.freeze({ version: VERSION, textAr: ar.text, textEn: en.text, sha256Ar: ar.sha256, sha256En: en.sha256 });
}

/** Refused unless the target is a loopback ISR proof clone (DEC-01: installing anywhere real is forbidden). */
export function assertProofDatabase(databaseUrl) {
  let url;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new ConsentInstallRefused('refused: the database URL cannot be parsed');
  }
  if (!LOOPBACK.has(url.hostname)) {
    throw new ConsentInstallRefused(`refused: ${url.hostname || '(no host)'} is not a loopback database. Installing the consent text anywhere real is forbidden (DEC-01).`);
  }
  const database = decodeURIComponent(url.pathname.replace(/^\//u, ''));
  if (!PROOF_DATABASE.test(database)) {
    throw new ConsentInstallRefused(`refused: ${database || '(no database)'} is not an ISR proof clone (^isr_[a-z0-9_]+$). Installing makes consent binding; it is forbidden until every promise of the text is proven (DEC-01).`);
  }
}

/**
 * Install (or confirm) the approved text on an already-connected client, as the database owner. Returns INSTALLED or
 * ALREADY_INSTALLED. Throws ConsentInstallRefused (nothing written) on any departure from the approved text.
 *
 * `inTransaction`: run inside the caller's open transaction (a savepoint undoes this call alone on a refusal).
 * `text`: for the verifier's negative controls only; the default is the approved files.
 */
export async function installCognitiveConsentTextV1(client, { inTransaction = false, text = approvedConsentTextV1() } = {}) {
  const approved = approvedConsentTextV1();
  if (text.version !== approved.version || sha256(Buffer.from(text.textAr, 'utf8')) !== approved.sha256Ar
      || sha256(Buffer.from(text.textEn, 'utf8')) !== approved.sha256En) {
    throw new ConsentInstallRefused('refused: the text to install is not the approved text (SHA256SUMS)');
  }
  const providers = Object.keys(ANALYSIS_PROVIDERS).sort();
  for (const [code, name] of Object.entries(ANALYSIS_PROVIDERS)) {
    if (!text.textAr.includes(name) || !text.textEn.includes(name)) {
      throw new ConsentInstallRefused(`refused: the text does not name ${code} (${name}) in both languages; a version records only providers its text discloses`);
    }
  }
  if (inTransaction) {
    // `inTransaction` requires the caller's OPEN transaction block: a SAVEPOINT in autocommit is refused by PostgreSQL with
    // 25P01. A caller in autocommit passes inTransaction: false (this call then opens and ends its own transaction).
    try {
      await client.query('SAVEPOINT install_cognitive_consent_text');
    } catch (error) {
      if (error?.code === '25P01') {
        throw new Error('installCognitiveConsentTextV1 with inTransaction: true needs an open transaction block (BEGIN first); in autocommit, pass inTransaction: false');
      }
      throw error;
    }
  } else {
    await client.query('BEGIN');
  }
  try {
    const select = `SELECT version, text_ar, text_en, text_ar_sha256, text_en_sha256, is_current, analysis_providers FROM cognition_private.consent_texts
                     WHERE purpose = 'COGNITIVE_ANALYSIS'`;
    const [existing] = (await client.query(`${select} AND version = $1`, [text.version])).rows;
    let result;
    if (existing !== undefined) {
      if (existing.text_ar !== text.textAr || existing.text_en !== text.textEn
          || existing.text_ar_sha256 !== approved.sha256Ar || existing.text_en_sha256 !== approved.sha256En
          || !sameProviders(existing.analysis_providers, providers)) {
        throw new ConsentInstallRefused(`refused: ${text.version} is installed with another text; an installed version is never rewritten`);
      }
      if (!existing.is_current) throw new ConsentInstallRefused(`refused: ${text.version} is installed but no longer current`);
      result = 'ALREADY_INSTALLED';
    } else {
      const current = (await client.query(`${select} AND is_current FOR UPDATE`)).rows;
      if (current.length > 0) {
        throw new ConsentInstallRefused(`refused: COGNITIVE_ANALYSIS already has a current text (${current[0].version}) that is not the approved one`);
      }
      const [row] = (await client.query('SELECT outcome FROM cognition_private.install_consent_text_v2($1, $2, $3, $4::text[])',
        [text.version, text.textAr, text.textEn, providers])).rows;
      if (row?.outcome !== 'INSTALLED') throw new ConsentInstallRefused(`refused: ${text.version} was not installed`);
      result = 'INSTALLED';
    }
    const now = (await client.query(`${select} AND is_current`)).rows;
    if (now.length !== 1 || now[0].version !== text.version || now[0].text_ar !== text.textAr || now[0].text_en !== text.textEn
        || now[0].text_ar_sha256 !== approved.sha256Ar || now[0].text_en_sha256 !== approved.sha256En
        || !sameProviders(now[0].analysis_providers, providers)) {
      throw new ConsentInstallRefused(`refused: ${text.version} is not, byte for byte and provider for provider, the one current text`);
    }
    await client.query(inTransaction ? 'RELEASE SAVEPOINT install_cognitive_consent_text' : 'COMMIT');
    return { version: text.version, result, sha256Ar: approved.sha256Ar, sha256En: approved.sha256En, providers };
  } catch (error) {
    await client.query(inTransaction ? 'ROLLBACK TO SAVEPOINT install_cognitive_consent_text' : 'ROLLBACK');
    throw error;
  }
}

function sameProviders(stored, expected) {
  return Array.isArray(stored) && stored.length === expected.length && [...stored].sort().every((p, i) => p === expected[i]);
}

async function main(argv) {
  const at = (flag) => { const i = argv.indexOf(flag); return i === -1 ? undefined : argv[i + 1]; };
  const databaseUrl = at('--database-url');
  if (!databaseUrl || at('--confirm') !== CONFIRMATION) {
    throw new ConsentInstallRefused(`usage: node database/install-cognitive-consent-text.mjs --database-url <loopback isr_ proof clone> --confirm ${CONFIRMATION}`);
  }
  approvedConsentTextV1();
  assertProofDatabase(databaseUrl);
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const r = await installCognitiveConsentTextV1(client);
    console.log(`${r.version}: ${r.result} (ar ${r.sha256Ar}, en ${r.sha256En}; providers ${r.providers.join(",")})`);
  } finally {
    await client.end();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error instanceof ConsentInstallRefused ? error.message : error);
    process.exitCode = 1;
  });
}
