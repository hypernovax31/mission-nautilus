import assert from 'node:assert/strict';
import fs from 'node:fs';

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
assert.match(page, /palier4-bataille\.js\?v=4/);
assert.match(sw, /nautilus-v475/);
assert.match(sw, /palier4-bataille\.js\?v=4/);
console.log('✓ Pas de repli silencieux NEMO ; aucune partie ne démarre sans équipe confirmée.');
console.log('✓ Progression locale et Firestore confinés au code équipe confirmé.');
console.log('✓ Versions palier4-bataille.js?v=4, nautilus-v475.');
console.log('\n=== TOUS LES TESTS PASSENT ===');
