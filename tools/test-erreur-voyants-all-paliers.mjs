import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(f, 'utf8');
const p2 = read('1721310619.html');
const p4 = read('palier4-bataille.js');
const p5 = read('juste-prix.js');
const p6 = read('quiz-palier6.js');
const css = [read('css/palier2.css'), read('css/palier4.css'), read('css/palier5.css'), read('css/palier6.css')].join('\n');

assert.ok(p2.indexOf('id="mcVoyantsRack"') < p2.indexOf('id="mcHost"'), 'Palier 2 : voyants centrés au-dessus de la grille');
assert.ok(p2.includes("afterGridText: '💡 Des indices peuvent être débloqués en bas de page 👇'") && read('mots-croises.js').indexOf('hote.appendChild(grille)') < read('mots-croises.js').indexOf('noteSousGrille') && read('mots-croises.js').indexOf('noteSousGrille') < read('mots-croises.js').indexOf('hote.appendChild(defs)'), 'Palier 2 : indication placée immédiatement après la grille et avant les définitions');
assert.match(p2, /function onErreur\(n, max\)[\s\S]*?majVoyants\(n\)/, 'Palier 2 : chaque faute actualise les voyants');
assert.ok(p4.indexOf("<!-- 3. Radar Sonar 8x8 -->") < p4.indexOf('id="btVoyantsBox"') && p4.indexOf('id="btVoyantsBox"') < p4.indexOf('id="btLogStatus"'), 'Palier 4 : voyants sous la zone de tir, avant son retour de statut');
assert.match(p4, /ERREURS[\s\S]*?id="btVoyant1"[\s\S]*?id="btVoyant2"[\s\S]*?id="btVoyant3"[\s\S]*?id="btVoyant4"[\s\S]*?id="btVoyant5"/);
assert.match(p4, /var MAX_ECHECS_MATELOT = 5/);
assert.match(p4, /echecsSessionCourante >= 5/);
assert.ok(p5.indexOf('id="jpProdTitle"') < p5.indexOf('jp-voyants-box') && p5.indexOf('jp-voyants-box') < p5.indexOf('id="jpFeedback"'), 'Palier 5 : voyants près de la saisie, sous le produit');
assert.match(p5, /jpVoyant1[^>]*>\s*<\/span>/, 'Palier 5 : voyants circulaires sans chiffres');
assert.ok(p6.indexOf('id="qzReponses"') < p6.indexOf('id="qzVoyants"') && p6.indexOf('id="qzVoyants"') < p6.indexOf('qz-indices-box'), 'Palier 6 : voyants sous les réponses et avant les aides');
assert.match(p6, /function majVoyants\(\)[\s\S]*?erreurs >= 1[\s\S]*?erreurs >= 2[\s\S]*?erreurs >= 3/);
assert.match(css, /\.mc-game-voyants[\s\S]*?width: 22px/);
assert.match(css, /\.bt-voyants[\s\S]*?width: 22px/);
assert.match(css, /\.jp-voyant[\s\S]*?width: 22px/);
assert.match(css, /\.qz-voyants[\s\S]*?width: 22px/);
console.log('✓ Voyants d’erreur uniformisés et placés au plus près de la zone de réponse (Paliers 2, 4, 5 et 6).');
