import assert from 'node:assert/strict';
import fs from 'node:fs';

const page = fs.readFileSync('1721310619.html', 'utf8');
const sw = fs.readFileSync('sw.js', 'utf8');
const start = page.indexOf('  var MOTS = [');
const end = page.indexOf('\n  ];', start);
assert.ok(start >= 0 && end > start, 'table MOTS présente');
const block = page.slice(start, end);
const entries = [...block.matchAll(/reponse:\s*'([A-Z]+)'[^\n]*definition:\s*"([^"]+)"\s*,\s*indice:\s*"([^"]+)"/g)];
assert.equal(entries.length, 11, 'les 11 couples définition/indice sont présents');
const normaliser = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
const termesMagasin = ['magasin', 'rayon', 'caisse', 'réserve', 'ticket', 'client', 'platine', 'fiche', 'commande', 'objectif', 'appareil', 'film', 'boîtier', 'ordinateur', 'carte'];
for (const [, answer, definition, hint] of entries) {
  assert.ok(definition.length <= 125, `${answer}: définition concise (${definition.length} caractères)`);
  assert.ok(!normaliser(definition).includes(answer), `${answer}: réponse absente de la définition`);
  assert.ok(!termesMagasin.some(t => definition.toLowerCase().includes(t)), `${answer}: définition non orientée magasin`);
  assert.ok(hint.length >= 65, `${answer}: indice concret et explicatif`);
  assert.ok(!normaliser(hint).includes(answer), `${answer}: réponse absente de l’indice`);
  assert.ok(termesMagasin.some(t => hint.toLowerCase().includes(t)), `${answer}: indice ancré dans le contexte réel`);
}
assert.match(page, /définitions principales sont imagées et peu orientées magasin/);
assert.match(page, /function texteIndiceMot\(mot\)[\s\S]*?mot\.indice/);
assert.doesNotMatch(page.match(/function texteIndiceMot\(mot\)[\s\S]*?\n  }/)?.[0] || '', /\.length/,
  'le nombre de lettres ne fait plus partie de l’indice');
assert.match(sw, /nautilus-v502/);
console.log('✓ Les 11 définitions sont imagées, concises et non orientées magasin.');
console.log('✓ Chaque mot a un indice séparé, concret et ancré dans le magasin, sans révéler la réponse.');
console.log('✓ Aucun indice n’affiche le nombre de lettres.');
console.log('✓ Cache SW nautilus-v502.');
