import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync('index.html', 'utf8');
const sw = fs.readFileSync('sw.js', 'utf8');
const start = html.indexOf('  async function launchSelectedPalier(){');
const end = html.indexOf('\n  /* ===== BOUTON « REPRENDRE LA MISSION »', start);
assert.ok(start >= 0 && end > start, 'launchSelectedPalier doit exister');
const launch = html.slice(start, end);
assert.match(launch, /if\(!currentTeam\.isTest\s*&&\s*!currentMatelot\?\.isTest\)/,
  'le test ne relit pas le vrai état Firestore de l’équipe hôte');
assert.match(launch, /if\(!currentTeam\.isTest\s*&&\s*!currentMatelot\?\.isTest\)\s*\{\s*startMissionOfficial/,
  'le compte test ne modifie pas le chrono global');
assert.match(launch, /effectiveCurrentStep\(currentTeam\)/,
  'le routage utilise la progression fictive du profil test');
assert.match(html, /currentStep:'start',[\s\S]*?completedSteps:\[\],[\s\S]*?isTest:true/,
  'le profil test reste fictivement au départ');
assert.match(sw, /nautilus-v492/);
console.log('✓ Le test reste au Palier 1 et ne lit pas la progression réelle de son équipe hôte.');
console.log('✓ Le test ne déclenche pas le démarrage du chrono global.');
console.log('✓ Cache SW nautilus-v492.');
