import assert from 'node:assert/strict';
import fs from 'node:fs';
const source = fs.readFileSync('mots-croises.js', 'utf8');
const page = fs.readFileSync('1721310619.html', 'utf8');
const sw = fs.readFileSync('sw.js', 'utf8');
assert.match(source, /function premiereCaseDeSaisie\(mot\)[\s\S]*?var index = \(saisie\[cases\[0\]\] \|\| verrouille\[cases\[0\]\]\) \? 1 : 0[\s\S]*?if \(!verrouille\[cases\[index\]\]\) return cases\[index\]/,
  'une sélection démarre à la première case, ou juste après la première lettre déjà posée');
assert.match(source, /function selectionner\(mot\)[\s\S]*?curseur = premiereCaseDeSaisie\(mot\) \|\| cases\[0\]/,
  'toute sélection de mot, y compris par toucher de case, applique la règle du début ou de la case suivant la première lettre');
assert.doesNotMatch(source, /selectionner\(m, kk\)/,
  'le toucher direct ne transmet plus une position arbitraire du curseur');
assert.match(source, /if \(suivante\) suivante\.focus\(\{ preventScroll: true \}\)/,
  'après frappe, le curseur avance comme avant');
assert.match(source, /function amenerGrilleSousBandeau\(\)[\s\S]*?document\.querySelector\('\.topbar'\)[\s\S]*?getBoundingClientRect\(\)\.bottom[\s\S]*?window\.scrollTo\(\{ top: cible, behavior: 'smooth' \}\)/,
  'le scroll calcule la hauteur réelle du bandeau sticky pour ne jamais recouvrir la grille');
assert.doesNotMatch(source, /grille\.scrollIntoView\(/,
  'le défilement natif ne place plus la grille derrière le bandeau');
assert.match(source, /window\.visualViewport && window\.visualViewport\.height[\s\S]*?var basVisible = viewportVisible - 16/,
  'la hauteur visible est calculée au-dessus du clavier iPhone');
assert.match(source, /Focus synchrone pendant le geste utilisateur[\s\S]*?if \(input\) input\.focus\(\)/,
  'le focus iOS est synchrone et sans preventScroll afin d’ouvrir le clavier');
assert.doesNotMatch(source, /setTimeout\(amenerGrilleSousBandeau/,
  'aucun défilement différé ne vient annuler l’ouverture du clavier');
assert.match(page, /mots-croises\.js\?v=17/);
assert.match(sw, /mots-croises\.js\?v=17/);
console.log('✓ Palier 2 : sélection au début de chaque mot, ou après sa première lettre déjà saisie.');
