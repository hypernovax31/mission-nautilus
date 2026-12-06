import assert from 'node:assert/strict';
import fs from 'node:fs';

const page = fs.readFileSync('1721310619.html', 'utf8');
const sw = fs.readFileSync('sw.js', 'utf8');
const start = page.indexOf('  var MOTS = [');
const end = page.indexOf('\n  ];', start);
assert.ok(start >= 0 && end > start, 'table MOTS présente');
const block = page.slice(start, end);
const entries = [...block.matchAll(/reponse:\s*'([A-Z]+)'[^\n]*definition:\s*"([^"]+)"/g)];
assert.equal(entries.length, 11, 'les 11 définitions de la grille sont présentes');
const normaliser = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
for (const [, answer, clue] of entries) {
  assert.ok(clue.length <= 150, `${answer}: définition concise (${clue.length} caractères)`);
  assert.ok(!normaliser(clue).includes(answer), `${answer}: réponse absente de la définition`);
  assert.ok(clue.length >= 45, `${answer}: définition assez contextualisée`);
}
for (const term of ['rayon', 'caisse', 'commande en ligne', 'platine vinyle', "fiche d'un ordinateur", 'réserve', 'appareil neuf', 'rayon livres', 'vêtement suspendu', 'objectif photo']) {
  assert.ok(block.toLowerCase().includes(term.toLowerCase()), `ancrage magasin / situation : ${term}`);
}
assert.match(page, /définitions courtes, concrètes et ancrées/);
assert.match(sw, /nautilus-v481/);
console.log('✓ Les 11 définitions sont concises, concrètes, contextualisées magasin et ne donnent pas la réponse.');
console.log('✓ Le briefing annonce le nouveau style des définitions.');
console.log('✓ Cache SW nautilus-v481.');
