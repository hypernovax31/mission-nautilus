// tools/test-palier2-partage.mjs
// Palier 2 — grille PARTAGÉE de l'équipage + purge des records (panneau admin).
//
// 1. Moteur mots-croises.js : option etatInitial (mots déjà trouvés par
//    l'équipage reposés verts / verrouillés, sans callback) et callback
//    onChangement (uniquement pour un mot trouvé dans CETTE partie).
// 2. Page 1721310619.html : l'état est lu/écrit dans teams/{code}.motsCroises,
//    passé au moteur via etatInitial, effacé à la victoire ; le chrono est
//    celui de l'équipage (t0 partagé).
// 3. Panneau admin (admin-button.js ET sa copie en ligne dans index.html) :
//    purgerRecords existe, est identique dans les deux copies, et est
//    appelé par adminDeleteTeam / resetAllMembers / adminDeleteMember —
//    jamais par adminMoveOrRenameMember ni resetAllProgress ; le reset
//    « progression » efface la grille partagée (motsCroises).
// 4. Versions : sw.js nautilus-v472, mots-croises.js?v=10, admin-button.js?v=38
//    partout où le module est chargé.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

console.log('=== TEST SUITE PALIER 2 : GRILLE PARTAGÉE DE L\'ÉQUIPAGE + RECORDS ===\n');

/* ---------- Mini-DOM : juste ce que le moteur utilise ---------- */
function classes() {
  const set = new Set();
  return {
    add(...c) { c.forEach(x => set.add(x)); },
    remove(...c) { c.forEach(x => set.delete(x)); },
    contains(x) { return set.has(x); },
    toggle(x, force) {
      if (force === undefined) { if (set.has(x)) set.delete(x); else set.add(x); }
      else if (force) set.add(x); else set.delete(x);
    },
    _set: set
  };
}
/* Sélecteurs simples : .class, [attr="v"] et leur combinaison ; combinateur
   descendant (espace). C'est tout ce que le moteur emploie. */
function matchePartie(node, part) {
  for (const tok of part.match(/\.?[A-Za-z0-9_-]+|\[[^\]]+\]/g) || []) {
    if (tok.startsWith('.')) { if (!node.classList.contains(tok.slice(1))) return false; }
    else {
      const m = tok.match(/^\[([\w-]+)="([^"]*)"\]$/);
      if (!m) return false;
      const [, attr, val] = m;
      if (attr.startsWith('data-')) {
        const cle = attr.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        if (!node.dataset || String(node.dataset[cle]) !== val) return false;
      } else if (String(node.getAttribute(attr)) !== val) return false;
    }
  }
  return true;
}
function matche(node, sel) {
  const parties = sel.trim().split(/\s+/);
  if (!matchePartie(node, parties[parties.length - 1])) return false;
  let anc = node.parent, i = parties.length - 2;
  while (i >= 0) {
    while (anc && !matchePartie(anc, parties[i])) anc = anc.parent;
    if (!anc) return false;
    anc = anc.parent; i--;
  }
  return true;
}
class FakeElement {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase();
    this.children = []; this.parent = null;
    this.classList = classes(); this.dataset = {}; this.style = {};
    this.attributes = new Map(); this.listeners = new Map();
    this._innerHTML = ''; this.value = ''; this.readOnly = false;
    this.className = ''; this.type = ''; this.textContent = '';
  }
  get innerHTML() { return this._innerHTML; }
  set innerHTML(v) { this._innerHTML = v; this.children = []; }
  /* className est synchronisé avec classList (le moteur pose « mc-case » par className) */
  get className() { return [...this.classList._set].join(' '); }
  set className(v) {
    this.classList._set.clear();
    String(v).split(/\s+/).filter(Boolean).forEach(c => this.classList._set.add(c));
  }
  appendChild(c) { c.parent = this; this.children.push(c); return c; }
  setAttribute(k, v) { this.attributes.set(k, String(v)); }
  getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; }
  addEventListener(t, fn) { if (!this.listeners.has(t)) this.listeners.set(t, []); this.listeners.get(t).push(fn); }
  focus() {} select() {} scrollIntoView() {}
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  querySelectorAll(sel) {
    const res = [];
    (function walk(n) { for (const c of n.children) { if (matche(c, sel)) res.push(c); walk(c); } })(this);
    return res;
  }
}
const fakeDocument = { createElement: t => new FakeElement(t), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
const sandbox = { window: {}, document: fakeDocument, setTimeout: () => 0, console };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('mots-croises.js', 'utf8'), sandbox);
const Moteur = sandbox.window.NautilusMotsCroises;
assert.ok(Moteur && typeof Moteur.init === 'function', 'window.NautilusMotsCroises.init doit exister');

/* Deux mots croisés en A (0,0) : h1 ALBUM, v1 ARBRE. */
const MOTS = [
  { num: 1, dir: 'h', row: 0, col: 0, reponse: 'ALBUM', definition: 'h1' },
  { num: 1, dir: 'v', row: 0, col: 0, reponse: 'ARBRE', definition: 'v1' }
];

/* --- 1. Grille neuve : aucun callback tant que rien n'est trouvé --- */
{
  const appels = { valide: 0, changement: [], victoire: 0 };
  const hote = new FakeElement('div');
  const m = Moteur.init(hote, { mots: MOTS.map(x => ({ ...x })), maxErreurs: 3,
    onMotValide: () => appels.valide++, onChangement: e => appels.changement.push(e), onVictoire: () => appels.victoire++ });
  assert.ok(m, 'init renvoie l\'API');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(m.etat().motsJustes)), {}, 'grille neuve : aucun mot juste');
  assert.equal(hote.querySelectorAll('.mc-case').length, 9, '5 + 5 lettres − 1 croisement = 9 cases');
  assert.equal(hote.querySelectorAll('.mc-def-ok').length, 0, 'aucun badge ✔ sur une grille neuve');
  assert.equal(appels.valide + appels.victoire, 0, 'aucun callback au démarrage');
  /* On valide h1 « à la main » (sans clavier) : saisie puis validerMot. */
  m._internes.saisie['0,0'] = 'A'; m._internes.saisie['0,1'] = 'L'; m._internes.saisie['0,2'] = 'B';
  m._internes.saisie['0,3'] = 'U'; m._internes.saisie['0,4'] = 'M';
  m._internes.validerMot(m._internes.mots[0]);
  assert.equal(appels.valide, 1, 'onMotValide appelé une fois');
  assert.equal(appels.changement.length, 1, 'onChangement appelé une fois par mot trouvé');
  assert.equal(appels.changement[0].mot.dir + appels.changement[0].mot.num, 'h1', 'onChangement porte le mot trouvé');
  assert.equal(appels.changement[0].motsJustes.h1, true, 'onChangement porte la table des mots justes');
  assert.equal(appels.victoire, 0, 'pas encore de victoire');
  const cases = hote.querySelectorAll('.mc-case');
  assert.equal(cases.filter(c => c.classList.contains('mc-juste')).length, 5, 'les 5 lettres d\'ALBUM sont vertes');
  assert.equal(hote.querySelectorAll('.mc-def-ok').length, 1, 'badge ✔ sur la définition h1');
  /* Erreur : les erreurs restent personnelles → AUCUN onChangement. */
  m._internes.saisie['1,0'] = 'Z'; m._internes.saisie['2,0'] = 'Z'; m._internes.saisie['3,0'] = 'Z'; m._internes.saisie['4,0'] = 'Z';
  let erreursVues = 0;
  // onErreur n'est pas passé ci-dessus : on le vérifie via etat().erreurs
  m._internes.validerMot(m._internes.mots[1]);
  assert.equal(m.etat().erreurs, 1, 'une erreur comptée');
  assert.equal(appels.changement.length, 1, 'une erreur ne déclenche pas onChangement');
  assert.equal(erreursVues, 0);
  /* On termine v1 : victoire + second onChangement. */
  m._internes.saisie['1,0'] = 'R'; m._internes.saisie['2,0'] = 'B'; m._internes.saisie['3,0'] = 'R'; m._internes.saisie['4,0'] = 'E';
  m._internes.validerMot(m._internes.mots[1]);
  assert.equal(appels.victoire, 1, 'onVictoire appelé quand tout est trouvé');
  assert.equal(appels.changement.length, 2, 'deuxième onChangement');
  assert.equal(appels.changement[1].motsJustes.v1, true);
  assert.equal(m.etat().fini, true);
  console.log('✓ [Moteur] grille neuve : onMotValide / onChangement / onVictoire aux bons moments, erreur sans onChangement.');
}

/* --- 2. Reprise : etatInitial repose les mots de l'équipage sans callback --- */
{
  const appels = { valide: 0, changement: [], victoire: 0 };
  const hote = new FakeElement('div');
  const m = Moteur.init(hote, { mots: MOTS.map(x => ({ ...x })), maxErreurs: 3,
    etatInitial: { motsJustes: { h1: true, v6: true } },   // v6 : clé inconnue, ignorée
    onMotValide: () => appels.valide++, onChangement: e => appels.changement.push(e), onVictoire: () => appels.victoire++ });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(m.etat().motsJustes)), { h1: true }, 'seul h1 est reposé (clé inconnue ignorée)');
  assert.equal(m.etat().fini, false);
  assert.equal(m.etat().erreurs, 0, 'les erreurs ne se partagent pas : compteur à 0');
  const lettres = {};
  for (const c of hote.querySelectorAll('.mc-case')) {
    const inp = c.querySelector('.mc-input');
    lettres[c.dataset.k] = { classe: c.classList.contains('mc-juste'), lecture: inp ? inp.readOnly : null, valeur: inp ? inp.value : null };
  }
  for (const [k, l] of [['0,0', 'A'], ['0,1', 'L'], ['0,2', 'B'], ['0,3', 'U'], ['0,4', 'M']]) {
    assert.ok(lettres[k] && lettres[k].classe, `case ${k} verte`);
    assert.equal(lettres[k].lecture, true, `case ${k} en lecture seule`);
    assert.equal(lettres[k].valeur, l, `case ${k} affiche ${l}`);
  }
  for (const k of ['1,0', '2,0', '3,0', '4,0']) {
    assert.ok(lettres[k] && !lettres[k].classe && !lettres[k].lecture, `case ${k} libre`);
  }
  assert.equal(hote.querySelectorAll('.mc-def-ok').length, 1, 'badge ✔ uniquement sur h1');
  assert.equal(appels.valide + appels.changement.length + appels.victoire, 0, 'la restauration ne déclenche AUCUN callback');
  /* Le coéquipier trouve v1 : un seul onChangement (le sien), puis victoire. */
  m._internes.saisie['1,0'] = 'R'; m._internes.saisie['2,0'] = 'B'; m._internes.saisie['3,0'] = 'R'; m._internes.saisie['4,0'] = 'E';
  m._internes.validerMot(m._internes.mots[1]);
  assert.equal(appels.changement.length, 1, 'un onChangement pour LE mot trouvé par ce matelot');
  assert.equal(appels.changement[0].mot.dir + appels.changement[0].mot.num, 'v1');
  assert.equal(appels.changement[0].motsJustes.h1 && appels.changement[0].motsJustes.v1, true, 'table complète transmise');
  assert.equal(appels.victoire, 1, 'victoire une fois v1 trouvé');
  console.log('✓ [Moteur] etatInitial : mots de l\'équipage reposés verts/verrouillés, aucun callback, victoire possible ensuite.');
}

/* --- 3. Reprise d'une grille complète : finie, sans victoire rejouée --- */
{
  let victoire = 0, changement = 0;
  const hote = new FakeElement('div');
  const m = Moteur.init(hote, { mots: MOTS.map(x => ({ ...x })),
    etatInitial: { motsJustes: { h1: true, v1: true } }, onVictoire: () => victoire++, onChangement: () => changement++ });
  assert.equal(m.etat().fini, true, 'grille complète = finie');
  assert.equal(victoire, 0, 'onVictoire n\'est pas rejouée');
  assert.equal(changement, 0);
  assert.ok(hote.classList.contains('mc-termine'));
  console.log('✓ [Moteur] grille complète restaurée : marquée finie, aucun callback rejoué.');
}

/* ---------- Page Palier 2 ---------- */
const page = fs.readFileSync('1721310619.html', 'utf8');
const sansCommentaires = page.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
assert.ok(/mots-croises\.js\?v=10/.test(page), 'la page charge mots-croises.js?v=10');
assert.ok(/function lireGrilleEquipe\(/.test(page) && /function ecrireGrilleEquipe\(/.test(page), 'lireGrilleEquipe / ecrireGrilleEquipe existent');
assert.ok(/\.motsCroises\b/.test(sansCommentaires), 'l\'état partagé vit dans le champ motsCroises du document équipe (règles Firestore : pas de nouvelle sous-collection)');
assert.ok(!/motsCroises['"]?,\s*['"]current/.test(sansCommentaires), 'pas de sous-collection motsCroises/current (refusée par firestore.rules)');
assert.ok(/'motsCroises\.' \+ k/.test(sansCommentaires), 'écriture par CHEMIN de champ (motsCroises.…)');
assert.ok(/etatInitial:\s*etatPartage\s*\?\s*\{\s*motsJustes:\s*etatPartage\.motsJustes\s*\}\s*:\s*null/.test(sansCommentaires), 'etatInitial passé au moteur depuis l\'état partagé');
assert.ok(/onChangement:\s*function/.test(sansCommentaires), 'onChangement branché');
assert.ok(/motsJustes\.' \+ etat\.mot\.dir \+ etat\.mot\.num/.test(sansCommentaires), 'un seul mot consigné par onChangement (chemin motsJustes.<dir><num>)');
assert.ok(/t0Partie = \(etatPartage && etatPartage\.t0\) \? etatPartage\.t0 : Date\.now\(\)/.test(sansCommentaires), 'chrono CUMULÉ : t0Partie reprend le t0 de l\'équipage');
assert.ok(/motsCroises: x\.fs\.deleteField\(\)/.test(sansCommentaires), 'la victoire efface la grille partagée');
assert.ok(/if \(!enModeTest\(\) && !apercuAdminAutorise\(\)\) \{\s*identPartage = await monIdentite\(\)/.test(sansCommentaires), 'pas de partage en mode test / aperçu');
assert.ok(/identPartage\.isTest && identPartage\.teamCode/.test(sansCommentaires), 'pas de partage pour le compte test ZZZZ-0000 ni sans équipage');
assert.ok(/maxErreurs: 3/.test(sansCommentaires), '3 erreurs (personnelles) inchangées');
assert.ok(/onErreur: onErreur/.test(sansCommentaires), 'les erreurs restent gérées par la page (personnelles) — jamais écrites dans l\'état partagé');
assert.ok(!/erreurs['"]?\s*:/.test((sansCommentaires.match(/function ecrireGrilleEquipe[\s\S]*?\n  }/) || [''])[0]), 'ecrireGrilleEquipe ne transmet jamais les erreurs');
console.log('✓ [Page] état partagé lu/écrit dans teams/{code}.motsCroises, chrono cumulé, effacé à la victoire, rien en test/apercu.');

/* ---------- Panneau admin : DEUX copies identiques ---------- */
function extraire(src, nom) {
  const i = src.indexOf('function ' + nom + '(');
  if (i < 0) return null;
  const j = src.indexOf('{', i); let d = 0, k = j;
  while (k < src.length) { const c = src[k]; if (c === '{') d++; else if (c === '}') { d--; if (d === 0) break; } k++; }
  return src.slice(i, k + 1);
}
function normaliser(s) {
  return s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').split('\n')
    .map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
}
const ab = fs.readFileSync('admin-button.js', 'utf8');
const ix = fs.readFileSync('index.html', 'utf8');
for (const nom of ['purgerRecords', 'resetAllMembers', 'resetAllProgress', 'adminDeleteMember', 'adminDeleteTeam', 'adminMoveOrRenameMember']) {
  const a = normaliser(extraire(ab, nom) || ''), b = normaliser(extraire(ix, nom) || '');
  assert.ok(a.length > 0, `admin-button.js : fonction ${nom} introuvable`);
  assert.ok(b.length > 0, `index.html : fonction ${nom} introuvable`);
  assert.deepEqual(a, b, `${nom} : les deux copies du panneau admin doivent être identiques`);
}
const corps = nom => normaliser(extraire(ab, nom)).join(' ');
assert.ok(/purgerRecords\(\{ equipageNom: label, equipageCode: code \}\)/.test(corps('adminDeleteTeam')), 'adminDeleteTeam purge les records de l\'équipe (nom + code)');
assert.ok(/purgerRecords\(\{ equipageNom: t\.name, equipageCode: t\.code \}\)/.test(corps('resetAllMembers')), 'resetAllMembers purge les records de chaque équipe');
assert.ok(/purgerRecords\(\{ matelotNom: victim\.name \}\)/.test(corps('adminDeleteMember')), 'adminDeleteMember purge les records du matelot supprimé');
assert.ok(!/purgerRecords/.test(corps('adminMoveOrRenameMember')), 'un matelot déplacé/renommé GARDE ses records');
assert.ok(!/purgerRecords/.test(corps('resetAllProgress')), 'resetAllProgress garde les records');
assert.ok(/motsCroises: deleteField\(\)/.test(corps('resetAllProgress')), 'resetAllProgress efface la grille partagée du Palier 2');
assert.ok(!/motsCroises/.test(corps('resetAllMembers')), 'resetAllMembers ne touche pas à la progression (grille partagée incluse)');
const purge = corps('purgerRecords');
assert.ok(/doc\(db,'game','records'\)/.test(purge) && /setDoc\(ref, patch, \{ merge:true \}\)/.test(purge), 'purgerRecords lit/écrit game/records par fusion (tableaux remplacés)');
assert.ok(/nomsEquipe\.includes\(simple\(e\.e\)\)/.test(purge) && /simple\(e\.m\) !== nomMatelot/.test(purge), 'comparaison accents ôtés sur m (matelot) et e (nom OU code d\'équipe)');
assert.ok(/garde\.length !== arr\.length\) patch\[step\] = garde/.test(purge), 'seuls les paliers modifiés sont réécrits');
console.log('✓ [Admin] purgerRecords identique dans admin-button.js et index.html ; appelé par suppression d\'équipe, vidage des équipages et suppression d\'un matelot ; absent du déplacement et du reset progression.');

/* ---------- Versions ---------- */
const sw = fs.readFileSync('sw.js', 'utf8');
assert.ok(sw.includes("const CACHE_NAME = 'nautilus-v472';"), 'sw.js : CACHE_NAME nautilus-v472');
assert.ok(sw.includes('./mots-croises.js?v=10') && !sw.includes('mots-croises.js?v=9'), 'sw.js : mots-croises.js?v=10 précaché');
const pages = fs.readdirSync('.').filter(f => f.endsWith('.html'));
let nb = 0;
for (const f of pages) {
  const s = fs.readFileSync(f, 'utf8');
  if (s.includes('admin-button.js?v=')) {
    assert.ok(s.includes('admin-button.js?v=38'), `${f} : admin-button.js?v=38`);
    nb++;
  }
}
assert.ok(sw.includes('./admin-button.js?v=38') && !sw.includes('admin-button.js?v=37'), 'sw.js : admin-button.js?v=38');
assert.ok(nb >= 10, `au moins 10 pages chargent admin-button.js (${nb})`);
console.log(`✓ [Versions] nautilus-v472, mots-croises.js?v=10, admin-button.js?v=38 sur ${nb} pages + sw.js.`);

console.log('\n=== TOUS LES TESTS PASSENT ===');
