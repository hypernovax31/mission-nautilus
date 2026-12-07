import assert from 'node:assert/strict';
import fs from 'node:fs';

const engine = fs.readFileSync('matelot-blocages.js', 'utf8');
const home = fs.readFileSync('index.html', 'utf8');
const sw = fs.readFileSync('sw.js', 'utf8');
console.log('=== TEST : STATUT PERSONNEL IMMÉDIAT AU RETOUR À L’ACCUEIL ===\n');

const writeLock = engine.indexOf("localStorage.setItem('nautilusBlocagePersonnelInstantane'");
const awaitedWrite = engine.indexOf('await x.fs.updateDoc(ref, patch);', engine.indexOf('async function poserBlocage'));
assert.ok(writeLock > awaitedWrite, 'le reçu local est écrit juste après confirmation Firestore');
assert.match(engine.slice(awaitedWrite, writeLock + 600), /code:\s*ident\.code[\s\S]*equipe:\s*ident\.teamCode[\s\S]*memberKey:\s*ident\.memberKey[\s\S]*lockedUntil:\s*until/,
  'le cache distingue code, équipe, matelot et heure de reprise');

const apply = home.indexOf('function appliquerBlocageInstantane');
const restore = home.indexOf('function restaurerSessionLocale');
const render = home.indexOf('renderGame(false);', restore);
assert.ok(apply >= 0 && apply < restore && restore < render, 'cache injecté avant le premier rendu local');
assert.match(home.slice(apply, restore), /cache\.code !== String\(code[\s\S]*cache\.equipe !== team\?\.teamCode[\s\S]*cache\.memberKey !== matelotKeyOf\(matelot\)/,
  'le statut n’est appliqué qu’au matelot et à l’équipe concernés');
assert.match(home, /effacerBlocageInstantaneConfirme\(code, currentTeam\.teamCode\)/,
  'la vérité réseau remplace/efface le reçu après reprise réussie (y compris déblocage admin)');
assert.match(sw, /nautilus-v506/);
for (const f of ['1721310619.html','1831411720.html','1941512821.html','2051613922.html','21617141023.html','22718151124.html','23819161225.html']) {
  assert.match(fs.readFileSync(f, 'utf8'), /matelot-blocages\.js\?v=5/, `${f} charge le module de cache à jour`);
}
console.log('✓ Blocage confirmé → reçu local immédiat → « REMONTÉE FORCÉE » au premier rendu de l’accueil.');
console.log('✓ Identité strictement vérifiée ; la réponse réseau confirme ou remplace le cache.');
console.log('✓ Versions matelot-blocages.js?v=5, nautilus-v506.');
console.log('\n=== TOUS LES TESTS PASSENT ===');
