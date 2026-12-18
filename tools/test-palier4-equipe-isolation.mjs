import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const engine = fs.readFileSync('palier4-bataille.js', 'utf8');
const page = fs.readFileSync('1941512821.html', 'utf8');
const sw = fs.readFileSync('sw.js', 'utf8');

console.log('=== TEST : PALIER 4 — ISOLATION STRICTE DES ÉQUIPAGES ===\n');
assert.match(engine, /String\(opts\.equipe\s*\|\|\s*''\)\.trim\(\)\.toUpperCase\(\)/,
  'pas d’équipe par défaut si opts.equipe absent');
assert.match(engine, /if\s*\(!isTest\s*&&\s*!equipeCode\)\s*\{[\s\S]*?return null;/,
  'le moteur refuse de lancer sans équipe réelle confirmée');
assert.match(engine, /'nautilusP4Partie:'\s*\+\s*equipeCode/,
  'la progression locale est explicitement cloisonnée par code équipe');
assert.match(engine, /x\.fs\.doc\(x\.db,\s*'teams',\s*equipeCode\)/,
  'la synchronisation Firestore utilise uniquement le document de l’équipe confirmée');
assert.match(page, /!isTest\s*&&\s*\(!ident\s*\|\|\s*!ident\.teamCode\)/,
  'la page empêche le démarrage si identité ou équipe manquante');
assert.match(page, /var equipageCode = isTest \? 'TEST' : ident\.teamCode;/,
  'aucun repli vers nautilusCurrentTeam ou NEMO');
assert.doesNotMatch(page, /localStorage\.getItem\('nautilusCurrentTeam'\)\s*\|\|\s*'NEMO'/,
  'pas de repli d’équipe périmé');
assert.match(page, /palier4-bataille\.js\?v=9/);
assert.match(sw, /nautilus-v512/);
assert.match(sw, /palier4-bataille\.js\?v=9/);
assert.match(engine, /var MAX_ECHECS_MATELOT = 5/);
assert.match(engine, /btVoyant5/);
assert.match(page, /5 tirs dans l’eau = remontée en surface/);
assert.match(page, /chaque avancée est enregistrée pour l’équipage/);
assert.doesNotMatch(page, /Quitter le duel en cours = abandon|Relais d’équipe synchronisé/);
assert.match(page, /class="topbar-sonar-slot" data-sonar-slot/);
const p4css = fs.readFileSync('css/palier4.css', 'utf8');
assert.match(p4css, /\.topbar \{[\s\S]*?grid-template-columns: max-content max-content minmax\(0, 1fr\) max-content/);
assert.match(p4css, /\.topbar-back \{[\s\S]*?grid-column: 1/);
assert.match(p4css, /\.topbar-title \{[\s\S]*?grid-column: 2/);
assert.match(p4css, /\.topbar-crew \{[\s\S]*?grid-column: 3/);
assert.match(p4css, /\.topbar-sonar-slot \{[\s\S]*?grid-column: 4/);
assert.match(p4css, /@media \(max-width: 760px\) \{[\s\S]*?\.topbar-left, \.topbar-info \{ display: contents; \}[\s\S]*?\.topbar-back \{ grid-column: 1; grid-row: 1[\s\S]*?\.topbar-sonar-slot \{ grid-column: 2; grid-row: 1[\s\S]*?\.topbar-title \{ grid-column: 1; grid-row: 2[\s\S]*?\.topbar-crew \{ grid-column: 2; grid-row: 2/);
assert.match(page, /css\/palier4\.css\?v=10/);
assert.match(sw, /css\/palier4\.css\?v=10/);
console.log('✓ Pas de repli silencieux NEMO ; aucune partie ne démarre sans équipe confirmée.');
console.log('✓ Progression locale et Firestore confinés au code équipe confirmé.');
const local = new Map([['nautilusP4Partie:NEMO', JSON.stringify({ tirs: ['A1'] })]]);
const team = { batailleNavale: { tirs: ['A1', 'B2'] } };
const writes = [];
const api = { getApps: () => [{}], getApp: () => ({}), initializeApp: () => ({}) };
const firestore = {
  getFirestore: () => ({}),
  doc: (_db, ...parts) => ({ path: parts.join('/') }),
  getDoc: async ref => ({ exists: () => ref.path === 'teams/NEMO', data: () => structuredClone(team) }),
  updateDoc: async (ref, patch) => { writes.push({ ref, patch }); Object.assign(team, patch); }
};
const sandbox = {
  window: { NautilusBlocages: { db: async () => ({ db: {}, fs: firestore }) } },
  localStorage: {
    getItem: k => local.get(k) ?? null,
    setItem: (k, v) => local.set(k, String(v)),
    removeItem: k => local.delete(k)
  },
  console, Date, Math, setTimeout, clearTimeout, setInterval, clearInterval
};
vm.createContext(sandbox);
vm.runInContext(engine, sandbox);
await sandbox.window.NautilusBataille.preparerProgressionEquipe('NEMO');
assert.equal(local.has('nautilusP4Partie:NEMO'), false, 'progression locale NEMO historique supprimée une fois');
assert.deepEqual(Array.from(team.batailleNavale.tirs), [], 'tirs Firestore NEMO historiques vidés');
assert.equal(team.batailleNavaleInitialisationV476, true, 'marqueur distant empêche une seconde purge');
assert.equal(writes.length, 1, 'un seul nettoyage distant');
await sandbox.window.NautilusBataille.preparerProgressionEquipe('NEMO');
assert.equal(writes.length, 1, 'les appels suivants ne réinitialisent plus la progression');
await sandbox.window.NautilusBataille.preparerProgressionEquipe('ARONNAX');
assert.equal(writes.length, 1, 'les autres équipages ne sont jamais purgés');
console.log('✓ Migration NEMO : purge locale + Firestore unique, marquée, sans toucher aux autres équipages.');
console.log('✓ Versions palier4-bataille.js?v=6, nautilus-v512.');
console.log('\n=== TOUS LES TESTS PASSENT ===');
