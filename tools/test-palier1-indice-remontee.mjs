import assert from 'node:assert/strict';
import fs from 'node:fs';

const page = fs.readFileSync('palier1.html', 'utf8');
const debut = page.indexOf('async function requestHint()');
const fin = page.indexOf('function buildHintContent(idx)', debut);
assert.ok(debut >= 0 && fin > debut, 'requestHint est présent');
const requestHint = page.slice(debut, fin);
assert.match(requestHint, /renderGameArea\(\);[\s\S]*?if \(state\.isTest\)[\s\S]*?renderMatelotLockScreen\(equipeVisuelleSeulement, state\.me\)/,
  'le mode test affiche l’écran de remontée après une demande d’indice au lieu du briefing');
assert.match(requestHint, /jusquaVisuel = new Date\(Date\.now\(\) \+ HINT_LOCK_HOURS[\s\S]*?equipeVisuelleSeulement/,
  'l’échéance de remontée de démo est temporaire et locale au rendu');
assert.match(page, /function saveTeam\(team, patch\)[\s\S]*?if \(isTestMode\(\)\) return \{ \.\.\.team, \.\.\.updated \}/,
  'l’état de l’équipe test reste en mémoire et n’est pas écrit sur le serveur');
console.log('✓ Après une demande d’indice en mode test, l’écran de remontée s’affiche sans enregistrer de blocage réel.');
