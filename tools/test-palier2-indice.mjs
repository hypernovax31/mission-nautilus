import assert from 'node:assert/strict';
import fs from 'node:fs';

const page = fs.readFileSync('1721310619.html', 'utf8');
const engine = fs.readFileSync('mots-croises.js', 'utf8');
const css = fs.readFileSync('css/palier2.css', 'utf8');
const sw = fs.readFileSync('sw.js', 'utf8');
console.log('=== TEST : PALIER 2 — INDICE DU MOT SÉLECTIONNÉ ===\n');

assert.match(page, /id="mcIndiceRack"[\s\S]*?id="mcIndiceBtn"[\s\S]*?Demander un indice \(1 h\)/,
  'encart dédié et bouton de demande présents');
assert.match(page, /onSelection:\s*function\s*\(m, resolu\)[\s\S]*?afficherEncartIndice\(m\)/,
  'sélection de la définition reliée à l’encart');
assert.match(engine, /opts\.onSelection\(mot,\s*!!motsJustes\[mot\.dir \+ mot\.num\]\)/,
  'le moteur renvoie le mot sélectionné et son état trouvé');
assert.match(page, /function texteIndiceMot\(mot\)[\s\S]*?mot\.indice/,
  'indice concret séparé de la définition principale');
assert.match(page, /Demander cet indice pour le mot[\s\S]*?remontes en surface pendant 1 heure/,
  'confirmation explicite du coût avant transmission');
assert.ok(page.includes("?\\n\\n'") && !page.includes('\\\\n'),
  'les retours à la ligne sont des échappements simples, pas du texte « \\n » littéral');
assert.match(page, /patch\['motsCroises\.indices\.' \+ cle\] = true/,
  'l’indice est partagé atomiquement dans le document de l’équipage');
assert.match(page, /patch\['matelotLocks\.' \+ ident\.memberKey\][\s\S]*?reason: 'indice_demande'/,
  'blocage personnel spécifique à l’indice');
assert.match(page, /failCount: window\.NautilusBlocages\.echecsDuJour\(ancien\)/,
  'demander un indice ne compte pas comme un échec');
assert.match(page, /totalFailCount: Number\(\(ancien\.totalFailCount \|\| ancien\.failCount\) \|\| 0\)/,
  'le cumul des échecs est préservé');
assert.match(page, /texteIndiceMot\(mot\)[\s\S]*?showIndiceFlottant/,
  'l’indice révélé reste visible au demandeur même si son écran de remontée s’affiche');
assert.match(page, /mc\.indices && typeof mc\.indices === 'object'/,
  'les indices équipage sont rechargés lors du relais');
assert.match(page, /nautilusBlocagePersonnelInstantane/,
  'l’accueil peut afficher immédiatement le blocage personnel après demande');
assert.match(css, /\.mc-indice-rack/);
assert.match(css, /\.mc-indice-toast/);
assert.match(page, /💡 Des indices peuvent être débloqués en bas de page 👇/,
  'aide discrète placée juste après la grille');
assert.doesNotMatch(page, /id="epreuveStatut"/, 'aucun encart de texte au-dessus de la grille');
assert.match(page, /function onErreur\(n, max\)[\s\S]*?majVoyants\(n\)[\s\S]*?Le retour d'erreur du Palier 2 est uniquement visuel/,
  'les erreurs n’affichent que les voyants rouges, sans message textuel');
assert.match(page, /function afficherBlocage[\s\S]*?voyantsJeu\.style\.display = 'none'[\s\S]*?indice\.style\.display = 'none'[\s\S]*?aideIndice\.style\.display = 'none'[\s\S]*?mc-defaite-voyants[\s\S]*?nautilus-voyant active/,
  'les blocs de jeu et d’indice sont masqués en défaite, un seul bloc de trois voyants reste visible');
assert.match(page, /var cause = ecranDefaite\.querySelector\('\.lost-cause'\);\s*if \(cause && cause\.parentNode\) cause\.remove\(\);/,
  'le texte de cause est retiré de l’écran de défaite du Palier 2');
assert.match(page, /mots-croises\.js\?v=12/);
assert.match(page, /css\/palier2\.css\?v=34/);
assert.match(sw, /nautilus-v492/);
assert.match(sw, /mots-croises\.js\?v=12/);
assert.match(sw, /css\/palier2\.css\?v=34/);
console.log('✓ Sélection → indice contextuel issu du champ concret du mot, sans dévoiler la réponse.');
console.log('✓ Indice équipe persisté, blocage personnel fixe d’1 h sans incrémenter les échecs.');
console.log('✓ Test/aperçu gratuit ; les autres matelots retrouvent l’indice sur la reprise.');
console.log('✓ Versions Palier 2 et service worker à jour.');
console.log('\n=== TOUS LES TESTS PASSENT ===');
