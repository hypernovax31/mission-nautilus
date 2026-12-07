import assert from 'node:assert/strict';
import fs from 'node:fs';
const p2 = fs.readFileSync('1721310619.html', 'utf8');
const p6 = fs.readFileSync('21617141023.html', 'utf8');
const quiz = fs.readFileSync('quiz-palier6.js', 'utf8');
const css = fs.readFileSync('css/palier6.css', 'utf8');
const sw = fs.readFileSync('sw.js', 'utf8');

assert.match(p2, /motsCroises\.indices/);
assert.match(p2, /indices: \(mc\.indices && typeof mc\.indices === 'object'\)/);
assert.match(p2, /Indices de l’ÉQUIPAGE|INDICES DE L’ÉQUIPAGE/);
assert.match(p2, /reste acquis et visible pour les futurs matelots de la même équipe/);
assert.match(p6, /async function chargerAidesQuizEquipe\([\s\S]*?quizPalier6Aides/);
assert.match(p6, /async function enregistrerAideQuizEquipe\([\s\S]*?quizPalier6Aides\.' \+ aide/);
assert.match(p6, /!ident \|\| enModeTest\(\) \|\| apercuAdminAutorise\(\) \|\| ident\.isTest/,
  'aucun état d’aide d’équipe n’est lu ou écrit par le compte test ou l’aperçu');
assert.match(p6, /aidesPartagees: aidesEquipe/);
assert.match(quiz, /aideDejaUtilisee\('cinquante'\)/);
assert.match(quiz, /aideDejaUtilisee\('temps'\)/);
assert.match(quiz, /aideDejaUtilisee\('passe'\)/);
assert.match(quiz, /marquerAideUtilisee\('cinquante'\)/);
assert.match(quiz, /marquerAideUtilisee\('temps'\)/);
assert.match(quiz, /marquerAideUtilisee\('passe'\)/);
assert.match(quiz, /Acquis par l’équipe/);
assert.match(css, /\.qz-indices-box[\s\S]*?linear-gradient/);
assert.match(sw, /nautilus-v507/);
console.log('✓ Palier 2 : indices par mot relus depuis l’état partagé et conservés pour l’équipe.');
console.log('✓ Palier 6 : aides consommées marquées dans teams/{code}, réutilisation empêchée pour les futurs équipiers.');
console.log('✓ Mode test et aperçus non persistés ; les deux panneaux d’indices ont un style harmonisé.');
