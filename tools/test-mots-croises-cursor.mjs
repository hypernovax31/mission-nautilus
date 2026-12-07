import assert from 'node:assert/strict';
import fs from 'node:fs';
const source = fs.readFileSync('mots-croises.js', 'utf8');
const page = fs.readFileSync('1721310619.html', 'utf8');
const sw = fs.readFileSync('sw.js', 'utf8');
assert.match(source, /function premiereCaseDeSaisie\(mot\)[\s\S]*?var index = \(saisie\[cases\[0\]\] \|\| verrouille\[cases\[0\]\]\) \? 1 : 0[\s\S]*?if \(!verrouille\[cases\[index\]\]\) return cases\[index\]/,
  'une sélection démarre à la première case, ou juste après la première lettre déjà posée');
assert.match(source, /cellCible && cases\.indexOf\(cellCible\) >= 0\) \? cellCible[\s\S]*?premiereCaseDeSaisie\(mot\)/,
  'un toucher direct sur une case garde son emplacement explicite');
assert.match(source, /if \(suivante\) suivante\.focus\(\{ preventScroll: true \}\)/,
  'après frappe, le curseur avance comme avant');
assert.match(source, /function amenerGrilleSousBandeau\(\)[\s\S]*?document\.querySelector\('\.topbar'\)[\s\S]*?getBoundingClientRect\(\)\.bottom[\s\S]*?window\.scrollTo\(\{ top: cible, behavior: 'smooth' \}\)/,
  'le scroll calcule la hauteur réelle du bandeau sticky pour ne jamais recouvrir la grille');
assert.doesNotMatch(source, /grille\.scrollIntoView\(/,
  'le défilement natif ne place plus la grille derrière le bandeau');
assert.match(page, /mots-croises\.js\?v=14/);
assert.match(sw, /mots-croises\.js\?v=14/);
console.log('✓ Palier 2 : sélection au début de chaque mot, ou après sa première lettre déjà saisie.');
