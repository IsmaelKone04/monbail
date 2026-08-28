#!/usr/bin/env node
/**
 * Contrôle des vulnérabilités des dépendances de **production**.
 *
 * `pnpm audit` seul est trop bruyant (dépendances de build, faux positifs sans
 * correctif disponible). Ce script :
 *   1. lance `pnpm audit --prod --json` ;
 *   2. ignore les avis listés dans `security/audit-allowlist.json` (chacun daté
 *      et justifié) ;
 *   3. échoue (code 1) s'il reste un avis `high` ou `critical` non couvert.
 *
 * Usage : `node scripts/security-audit.mjs`  (ou `pnpm security:audit`)
 */
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ALLOWLIST_PATH = join(ROOT, 'security', 'audit-allowlist.json');
const BLOCKING = new Set(['high', 'critical']);

function loadAllowlist() {
  try {
    const parsed = JSON.parse(readFileSync(ALLOWLIST_PATH, 'utf8'));
    return new Set((parsed.allow ?? []).map((entry) => String(entry.ghsa ?? entry.id ?? entry)));
  } catch {
    return new Set();
  }
}

function runAudit() {
  // Commande entièrement statique : `shell` est sans risque ici.
  try {
    return execSync('pnpm audit --prod --json', {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 20 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch (err) {
    // `pnpm audit` sort en code != 0 dès qu'il trouve une vulnérabilité :
    // la sortie JSON est quand même sur stdout.
    return err.stdout?.toString() || '{}';
  }
}

const allow = loadAllowlist();
const raw = runAudit();

let report;
try {
  report = JSON.parse(raw);
} catch {
  console.error('Sortie de `pnpm audit` illisible.');
  process.exit(2);
}

const advisories = Object.values(report.advisories ?? {});
const unresolved = advisories.filter((a) => {
  if (!BLOCKING.has(a.severity)) return false;
  const ids = [a.github_advisory_id, a.url?.split('/').pop(), String(a.id)].filter(Boolean);
  return !ids.some((id) => allow.has(id));
});

if (unresolved.length === 0) {
  const ignored = advisories.filter((a) => BLOCKING.has(a.severity)).length;
  console.log(
    `✓ Aucune vulnérabilité de production bloquante (${ignored} avis couverts par l'allowlist).`,
  );
  process.exit(0);
}

console.error(`✗ ${unresolved.length} vulnérabilité(s) de production non traitée(s) :\n`);
for (const a of unresolved) {
  console.error(`  [${a.severity}] ${a.module_name} — ${a.title}`);
  console.error(`    ${a.github_advisory_id ?? a.url}`);
  console.error(`    corrigé par : ${a.patched_versions}\n`);
}
console.error(
  'Corrige la dépendance, ou ajoute une entrée datée et justifiée dans security/audit-allowlist.json.',
);
process.exit(1);
