import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync('photo-defi.js', 'utf8');
const page = fs.readFileSync('1831411720.html', 'utf8');
const css = fs.readFileSync('css/photo-defi.css', 'utf8');
const sw = fs.readFileSync('sw.js', 'utf8');

console.log('=== TEST SUITE : PALIER 3 — CADRAGE 16:9 ET CONSEILS EN DIRECT ===\n');

// Exécute le helper réel de cadrage avec une source simulée.
const match = source.match(/function dessinerCadre16x9\([\s\S]*?\n    }/);
assert.ok(match, 'helper de recadrage 16:9 présent dans photo-defi.js');
const draw = vm.runInNewContext(`(${match[0]})`);
function cropFor(width, height, zoom = 1) {
  let args;
  draw({ videoWidth: width, videoHeight: height }, { drawImage(...a) { args = a; } }, 1280, 720, zoom);
  const [, sx, sy, sw, sh] = args;
  assert.ok(Math.abs(sw / sh - 16 / 9) < 1e-10, `le crop est en 16:9 (${width}×${height})`);
  return { sx, sy, sw, sh };
}
const crop43 = cropFor(1280, 960);
assert.equal(crop43.sx, 0, 'source 4:3 : pas de crop horizontal');
assert.equal(crop43.sy, 120, 'source 4:3 : crop vertical centré pour obtenir 16:9');
const cropWide = cropFor(1920, 1080);
assert.deepEqual([cropWide.sx, cropWide.sy], [0, 0], 'source 16:9 : aucun crop');
const zoom = cropFor(1280, 960, 2);
assert.equal(zoom.sw, 640, 'le zoom numérique garde un crop 16:9 centré');
assert.equal(zoom.sy, 300, 'crop zoomé centré dans la source 4:3');
console.log('✓ [Recadrage] Flux 4:3 de l’optique macro et flux 16:9 s’affichent et s’analysent tous deux en 16:9 ; zoom centré cohérent.');

assert.match(source, /aspect-ratio:16\/9/);
assert.match(css, /aspect-ratio:16\/9/);
assert.doesNotMatch(css, /aspect-ratio\s*:\s*4\/3/);
assert.match(source, /aspectRatio:\s*\{\s*ideal:\s*16\s*\/\s*9\s*\}/);
assert.match(source, /conseilInterval\s*=\s*setInterval\(actualiserConseilCadrage,\s*1100\)/);
assert.match(source, /defi\.analyser\(image\.data,\s*640,\s*360/);
assert.match(source, /À corriger —/);
assert.doesNotMatch(page, /Viseur optique activé\. 4 minutes chrono/,
  'aucun bandeau redondant au démarrage du mini-jeu');
assert.doesNotMatch(source, /Usage unique : change la cible en cours/,
  'le texte explicatif fixe du changement de cible a disparu');
assert.ok(source.indexOf('photo-feedback-panel') < source.indexOf('photo-controls'),
  'le guidage en direct est placé entre le viseur et les commandes');
assert.match(css, /\.photo-feedback-panel[\s\S]*?\.photo-feedback-kicker[\s\S]*?font-size: 16px/,
  'le guidage en direct dispose d’un encart contrasté et lisible');
assert.match(page, /if \(apercuAdminAutorise\(\)\) \{[\s\S]*?banniereModeTest\(\);[\s\S]*?afficherVueBriefing\(false\);/,
  'l’aperçu admin du Palier 3 ouvre le briefing avant le mini-jeu');
assert.doesNotMatch(page, /if \(\/\[\?&\]apercu=jeu\\b\/.test\(location\.search\)\) \{\s*lancer\(\);/,
  'apercu=jeu ne contourne pas le briefing lors du test administrateur');
assert.match(page, /photo-defi\.js\?v=11/);
assert.match(page, /css\/photo-defi\.css\?v=13/);
assert.match(sw, /nautilus-v498/);
assert.match(sw, /photo-defi\.js\?v=11/);
assert.match(sw, /css\/photo-defi\.css\?v=13/);
console.log('✓ [Retours en direct] L’analyseur de la cible active fournit régulièrement le diagnostic utile sous le viseur.');
console.log('✓ [Versions] photo-defi.js?v=11, photo-defi.css?v=13, nautilus-v498.');
console.log('\n=== TOUS LES TESTS PASSENT ===');
