import assert from 'node:assert/strict';
import fs from 'node:fs';
const source = fs.readFileSync('mots-croises.js', 'utf8');
const page = fs.readFileSync('1721310619.html', 'utf8');
const sw = fs.readFileSync('sw.js', 'utf8');
assert.match(source, /function premiereCaseDeSaisie\(mot\)[\s\S]*?while \(index < cases\.length && saisie\[cases\[index\]\]\) index\+\+[\s\S]*?if \(!verrouille\[cases\[index\]\]\) return cases\[index\]/,
  'une sélection démarre à la première case vide après les lettres déjà posées');
assert.match(source, /function selectionner\(mot\)[\s\S]*?curseur = premiereCaseDeSaisie\(mot\) \|\| cases\[0\]/,
  'toute sélection de mot, y compris par toucher de case, applique la règle du début ou de la case suivant la première lettre');
assert.doesNotMatch(source, /selectionner\(m, kk\)/,
  'le toucher direct ne transmet plus une position arbitraire du curseur');
assert.match(source, /if \(suivante\) suivante\.focus\(\{ preventScroll: true \}\)/,
  'après frappe, le curseur avance comme avant');
assert.match(source, /function ajusterMotVisible\(\)[\s\S]*?caseDuMot\(actif\)[\s\S]*?visualViewport[\s\S]*?window\.scrollBy\(\{ top: delta, behavior: 'smooth' \}\)/,
  'le mot sélectionné est ajusté dans la zone visible au-dessus du bandeau et du clavier');
assert.match(source, /if \(input\) input\.focus\(\);[\s\S]*?opts\.onSelection[\s\S]*?ajusterMotVisible\(\)/,
  'le focus clavier précède callback et défilement');
assert.match(source, /var bas = haut \+ \(vv \? vv\.height : window\.innerHeight\)/,
  'la hauteur visible est calculée au-dessus du clavier iPhone');
assert.match(source, /iOS n'ouvre le clavier[\s\S]*?if \(input\) input\.focus\(\)/,
  'le focus iOS est synchrone avant callback et défilement');
assert.match(source, /b\.tabIndex = -1[\s\S]*?b\.addEventListener\('click', function \(\)[\s\S]*?selectionner\(m\)/,
  'la sélection de définition est traitée dans le clic utilisateur pour ouvrir le clavier iOS');
assert.doesNotMatch(source, /pointerdown.*preventDefault/,
  'aucune annulation du pointerdown ne bloque l’activation tactile/clic');
assert.match(page, /mots-croises\.js\?v=22/);
assert.match(sw, /mots-croises\.js\?v=22/);
console.log('✓ Palier 2 : sélection au début de chaque mot, ou après sa première lettre déjà saisie.');
