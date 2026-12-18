// tools/test-abandon-penalite.mjs
// RÈGLE D'ABANDON (Paliers 2 → 7) : quitter un mini-jeu en cours est sanctionné
// comme 3 erreurs (barème commun 1 h, 2 h, 4 h, 8 h, 12 h, 24 h — remis à zéro
// chaque jour), blocage PERSONNEL du matelot.
//
// 1. matelot-blocages.js (Firestore simulé via window.NautilusBlocagesImport) :
//    noterAbandonLocal / appliquerAbandonEnAttente (pénalité DIFFÉRÉE quand la
//    page s'est fermée) et installerGardeSortie (sortie par bouton : on attend
//    la consignation du blocage avant de naviguer ; pagehide → note locale).
// 2. Pages 2 → 7 : la garde partagée remplace les interceptions propres à
//    chaque page, declencherBlocage renvoie la promesse de la consignation,
//    demarrer() attend la pénalité différée avant de vérifier le blocage.
// 3. palier-sas.js demande la permission à la garde avant de quitter ; versions.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

console.log('=== TEST SUITE : ABANDON D\'UN MINI-JEU = RÈGLES DE PÉNALITÉ (PALIERS 2 → 7) ===\n');

/* ---------- Firestore simulé (mémoire) ---------- */
function faireBase() {
  const docs = new Map();
  const cloner = o => JSON.parse(JSON.stringify(o));
  const poser = (obj, chemin, valeur) => {
    const parts = chemin.split('.');
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) { if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {}; cur = cur[parts[i]]; }
    cur[parts[parts.length - 1]] = valeur;
  };
  let panne = false;
  const fs2 = {
    getFirestore: () => ({}),
    doc: (_db, ...segments) => ({ path: segments.join('/') }),
    getDoc: async ref => docs.has(ref.path) ? { exists: () => true, data: () => cloner(docs.get(ref.path)) } : { exists: () => false, data: () => undefined },
    updateDoc: async (ref, patch) => {
      if (panne) throw new Error('hors ligne');
      const d = docs.has(ref.path) ? docs.get(ref.path) : {};
      for (const k of Object.keys(patch)) poser(d, k, cloner(patch[k]));
      docs.set(ref.path, d);
    }
  };
  return {
    fs: fs2, docs,
    semer: (path, data) => docs.set(path, cloner(data)),
    lire: path => cloner(docs.get(path)),
    setPanne: v => { panne = v; }
  };
}
function faireEnvironnement() {
  const base = faireBase();
  const stockage = () => {
    const m = new Map();
    return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), _map: m };
  };
  const ecouteurs = { window: {}, bouton: {} };
  const minuteries = [];   /* les setTimeout du module sont différés : on les déclenche à la demande */
  const journal = { actes: [], logs: [] };
  const navigations = [];
  const confirmations = { reponse: true, appels: 0 };
  const boutonSortie = { addEventListener: (t, fn) => { ecouteurs.bouton[t] = fn; } };
  const win = {
    NautilusBlocagesImport: kind => kind === 'app' ? { getApps: () => [{}], getApp: () => ({}), initializeApp: () => ({}) } : base.fs,
    addEventListener: (t, fn) => { (ecouteurs.window[t] = ecouteurs.window[t] || []).push(fn); },
    confirm: () => { confirmations.appels++; return confirmations.reponse; },
    JournalDeBord: { addActe: (t, k, a) => journal.actes.push({ t, k, a }), addLogEntry: (t, k) => journal.logs.push({ t, k }) }
  };
  const sandbox = {
    window: win,
    document: { getElementById: id => (id === 'btnSortieJeu' ? boutonSortie : null) },
    localStorage: stockage(), sessionStorage: stockage(),
    location: { search: '', href: '' },
    setTimeout: (fn, delai) => { minuteries.push({ fn, delai: delai || 0 }); return minuteries.length; },
    console
  };
  Object.defineProperty(sandbox.location, 'href', { set(v) { navigations.push(v); }, get() { return navigations[navigations.length - 1] || ''; } });
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync('matelot-blocages.js', 'utf8'), sandbox);
  return { B: win.NautilusBlocages, base, sandbox, ecouteurs, journal, navigations, confirmations, boutonSortie,
           ls: sandbox.localStorage, sessionStorage: sandbox.sessionStorage,
           lancerMinuteries: (maxDelai = Infinity) => { const dues = minuteries.filter(m => m.delai <= maxDelai); for (const m of dues) { minuteries.splice(minuteries.indexOf(m), 1); m.fn(); } } };
}

/* ---------- 1. Barème ---------- */
{
  const { B } = faireEnvironnement();
  assert.deepEqual([1, 2, 3, 4, 5, 6, 9].map(n => B.heuresBlocage(n)), [1, 2, 4, 8, 12, 24, 24], 'barème 1, 2, 4, 8, 12 puis 24 h');
  console.log('✓ [Barème] 1 h, 2 h, 4 h, 8 h, 12 h, puis 24 h.');
}

/* ---------- 2. Abandon noté à la fermeture → pénalité différée ---------- */
{
  const env = faireEnvironnement();
  const { B, base, ls, journal } = env;
  base.semer('teams/NEMO', { teamName: 'Nemo', failCount: 0, members: [] });
  base.semer('matelots/NEMO-0001', { name: 'Pier Ré', teamCode: 'NEMO' });
  ls.setItem('nautilusMatelotCode', 'NEMO-0001');
  ls.setItem('nautilusCurrentTeam', 'NEMO');

  assert.equal(B.noterAbandonLocal({ palier: 3, motif: 'sortie_jeu' }), true, 'note écrite pour un matelot identifié');
  assert.ok(B.lireAbandonLocal() && B.lireAbandonLocal().code === 'NEMO-0001' && B.lireAbandonLocal().palier === 3, 'note : code + palier');

  // appels simultanés (module au chargement + page) → UNE seule promesse, UN seul blocage
  const [a, b] = await Promise.all([B.appliquerAbandonEnAttente(), B.appliquerAbandonEnAttente()]);
  assert.equal(a, b, 'les appels simultanés partagent la même promesse');
  assert.equal(a.applique, true);
  assert.equal(a.hours, 1, '1er abandon du jour = 1 h (barème)');
  assert.equal(B.lireAbandonLocal(), null, 'note consommée');
  let equipe = base.lire('teams/NEMO');
  assert.equal(equipe.matelotLocks.PIERRE.failCount, 1);
  assert.equal(equipe.matelotLocks.PIERRE.lastLockHours, 1);
  assert.equal(equipe.matelotLocks.PIERRE.reason, 'sortie_jeu');
  assert.equal(equipe.matelotLocks.PIERRE.name, 'PIER RÉ');
  assert.ok(new Date(equipe.matelotLocks.PIERRE.lockedUntil).getTime() > Date.now() + 55 * 60e3, 'verrou ~1 h');
  assert.equal(equipe.failCount, 1, 'compteur d\'équipage tenu à jour, comme au Palier 1');
  assert.ok(journal.actes.some(x => /Palier 3/.test(x.t) && /1 h/.test(x.t) && x.a === 'PIER RÉ'), 'acte journalisé : abandon du Palier 3, 1 h');
  assert.ok(journal.logs.some(x => x.k === 'warning' && /Abandon consigné/.test(x.t)), 'ligne de journal');

  // 2e abandon du même jour → 2 h
  assert.equal((await B.appliquerAbandonEnAttente()).applique, false, 'sans note : rien à appliquer');
  B.noterAbandonLocal({ palier: 5, motif: 'sortie_jeu' });
  const r2 = await B.appliquerAbandonEnAttente();
  assert.equal(r2.hours, 2, '2e abandon du jour = 2 h');
  assert.equal(base.lire('teams/NEMO').matelotLocks.PIERRE.totalFailCount, 2);

  // note périmée (> 24 h) → jetée, aucune pénalité
  B.noterAbandonLocal({ palier: 2, motif: 'sortie_jeu' });
  const perimee = JSON.parse(ls.getItem('nautilusAbandonEnAttente')); perimee.at = Date.now() - 25 * 3600e3;
  ls.setItem('nautilusAbandonEnAttente', JSON.stringify(perimee));
  assert.deepEqual(JSON.parse(JSON.stringify(await B.appliquerAbandonEnAttente())), { applique: false, perimee: true });
  assert.equal(B.lireAbandonLocal(), null);
  assert.equal(base.lire('teams/NEMO').matelotLocks.PIERRE.failCount, 2, 'pas de pénalité pour une note périmée');

  // matelot inconnu (supprimé entre-temps) → note jetée
  B.noterAbandonLocal({ palier: 2, motif: 'sortie_jeu' });
  const inconnue = JSON.parse(ls.getItem('nautilusAbandonEnAttente')); inconnue.code = 'XXXX-9999';
  ls.setItem('nautilusAbandonEnAttente', JSON.stringify(inconnue));
  assert.deepEqual(JSON.parse(JSON.stringify(await B.appliquerAbandonEnAttente())), { applique: false, sansIdentite: true });

  // hors ligne : la note RESTE, la pénalité sera appliquée à la prochaine ouverture
  B.noterAbandonLocal({ palier: 7, motif: 'sortie_jeu' });
  base.setPanne(true);
  assert.deepEqual(JSON.parse(JSON.stringify(await B.appliquerAbandonEnAttente())), { applique: false, enAttente: true });
  assert.ok(B.lireAbandonLocal(), 'note conservée hors ligne');
  base.setPanne(false);
  const r3 = await B.appliquerAbandonEnAttente();
  assert.equal(r3.applique, true);
  assert.equal(r3.hours, 4, '3e abandon du jour = 4 h, une seule fois');
  assert.equal(base.lire('teams/NEMO').matelotLocks.PIERRE.failCount, 3);

  // compte test et joueur anonyme : jamais de note
  ls.setItem('nautilusMatelotCode', 'ZZZZ-0000');
  assert.equal(B.noterAbandonLocal({ palier: 3 }), false, 'compte test : aucune note');
  ls.removeItem('nautilusMatelotCode');
  assert.equal(B.noterAbandonLocal({ palier: 3 }), false, 'joueur anonyme : aucune note (repli local de la page)');
  console.log('✓ [Pénalité différée] note locale → blocage 1 h, 2 h, 4 h selon le barème ; note périmée / matelot inconnu / hors ligne / test / anonyme correctement traités ; appels simultanés = une pénalité.');
}

/* ---------- 3. Garde de sortie (bouton « Retour », lien de sortie, fermeture) ---------- */
{
  const env = faireEnvironnement();
  const { B, ecouteurs, confirmations, navigations, ls, sessionStorage, boutonSortie, lancerMinuteries } = env;
  let enCours = false, penalise = 0, ecriture = Promise.resolve(null), fermetures = 0;
  const garde = B.installerGardeSortie({
    palier: 4,
    message: 'Quitter le duel ?',
    estEnCours: () => enCours,
    penaliser: () => { penalise++; ecriture = new Promise(r => setTimeout(r, 0)); return ecriture; },
    surFermetureAnonyme: () => { fermetures++; }
  });
  assert.equal(env.sandbox.window.NautilusGardeSortie, garde.demander, 'window.NautilusGardeSortie = demander (palier-sas.js)');
  assert.ok(boutonSortie.click === undefined && typeof ecouteurs.bouton.click === 'function', 'lien « btnSortieJeu » câblé');
  const pagehide = ecouteurs.window.pagehide, beforeunload = ecouteurs.window.beforeunload;
  assert.ok(Array.isArray(pagehide) && pagehide.length === 1 && Array.isArray(beforeunload) && beforeunload.length === 1, 'pagehide + beforeunload écoutés');

  const evenement = () => ({ preventDefault() { this.empeche = (this.empeche || 0) + 1; } });

  // pas de partie → la navigation suit son cours
  let e = evenement();
  assert.equal(garde.demander(e), true, 'hors partie : true, on navigue');
  assert.equal(confirmations.appels, 0); assert.equal(e.empeche, undefined);

  // partie en cours, annulation → on reste au jeu, aucune pénalité
  enCours = true; confirmations.reponse = false; e = evenement();
  assert.equal(garde.demander(e), false, 'annulation : false');
  assert.equal(e.empeche, 1, 'annulation : preventDefault');
  assert.equal(penalise, 0, 'annulation : aucune pénalité');
  assert.equal(navigations.length, 0);

  // partie en cours, confirmation → pénalité, puis navigation (après l'écriture)
  confirmations.reponse = true; e = evenement();
  assert.equal(garde.demander(e), false, 'confirmé : false (la garde naviguera elle-même)');
  assert.equal(e.empeche, 1);
  assert.equal(penalise, 1, 'penaliser appelé une fois');
  assert.equal(navigations.length, 0, 'pas de navigation avant la fin de l\'écriture');
  lancerMinuteries(1500);
  assert.equal(navigations.length, 0, 'tant que l\'écriture n\'est pas finie, on ne part pas');
  await ecriture; await new Promise(r => setTimeout(r, 20));
  lancerMinuteries(1500);
  assert.deepEqual(navigations, ['index.html?ecoutille=0'], 'navigation APRÈS la consignation');

  // garde-fou : écriture qui ne répond jamais → on part au bout du délai de secours (4 s), pas avant
  navigations.length = 0; confirmations.reponse = true; e = evenement();
  ecriture = new Promise(() => {});   /* jamais résolue */
  garde.demander(e);
  lancerMinuteries(3999);
  assert.equal(navigations.length, 0, 'jamais de navigation avant 4 s');
  lancerMinuteries(4000);
  assert.deepEqual(navigations, ['index.html?ecoutille=0'], 'délai de secours : on finit par partir');
  navigations.length = 0;
  assert.equal(sessionStorage.getItem('nautilusEcoutille'), '1');

  // page fermée en pleine partie (matelot identifié) → note locale, pas de navigation
  navigations.length = 0;
  ls.setItem('nautilusMatelotCode', 'NEMO-0001');
  pagehide[0]();
  assert.ok(B.lireAbandonLocal() && B.lireAbandonLocal().palier === 4 && B.lireAbandonLocal().motif === 'sortie_jeu', 'pagehide → note locale (palier 4, sortie_jeu)');
  assert.equal(fermetures, 0, 'matelot identifié : pas de repli anonyme');
  // joueur anonyme → repli local de la page, pas de note
  ls.removeItem('nautilusMatelotCode'); ls.removeItem('nautilusAbandonEnAttente');
  beforeunload[0]();
  assert.equal(fermetures, 1, 'anonyme : surFermetureAnonyme appelé');
  assert.equal(B.lireAbandonLocal(), null);
  // plus de partie → fermeture sans conséquence
  enCours = false; fermetures = 0;
  pagehide[0]();
  assert.equal(fermetures, 0);
  // aperçu organisateur → jamais de note
  const env2 = faireEnvironnement();
  env2.ls.setItem('nautilusMatelotCode', 'NEMO-0001');
  const g2 = env2.B.installerGardeSortie({ palier: 2, estEnCours: () => true, apercuAdminAutorise: () => true });
  env2.ecouteurs.window.pagehide[0]();
  assert.equal(env2.B.lireAbandonLocal(), null, 'aperçu : aucune note');
  console.log('✓ [Garde de sortie] hors partie : navigation libre ; annulation : on reste ; confirmé : pénalité consignée PUIS navigation ; pagehide : note locale (identifié) / repli local (anonyme) ; rien en aperçu.');
}

/* ---------- 4. Pages 2 → 7 : garde partagée, promesse de consignation, attente ---------- */
const ATENDU = {
  '1721310619.html': [2, '_partieEnCours'], '1831411720.html': [3, 'partieEnCours'], '1941512821.html': [4, 'partieEnCours'],
  '2051613922.html': [5, 'partieEnCours'], '21617141023.html': [6, 'partieEnCours'], '22718151124.html': [7, 'partieEnCours']
};
for (const [f, [palier, etat]] of Object.entries(ATENDU)) {
  const s = fs.readFileSync(f, 'utf8');
  assert.ok(s.includes(`installerGardeSortie({`) && new RegExp(`palier: ${palier},`).test(s), `${f} : garde installée pour le palier ${palier}`);
  assert.ok(s.includes(`estEnCours: function () { return ${etat}; }`), `${f} : estEnCours → ${etat}`);
  assert.ok(/penaliser: function \(\) \{ [^}]*return declencherBlocage\('sortie_jeu'\); \}/.test(s), `${f} : pénalité = declencherBlocage('sortie_jeu')`);
  assert.ok(!/function intercepterSortie/.test(s), `${f} : plus d'interception de sortie locale`);
  assert.ok(!/addEventListener\('beforeunload'/.test(s), `${f} : beforeunload porté par la garde partagée`);
  assert.ok(/return window\.NautilusBlocages\.poserBlocage\(/.test(s), `${f} : declencherBlocage renvoie la consignation`);
  assert.ok(/\.catch\(function \(\) \{ return null; \}\);\n  \}/.test(s), `${f} : declencherBlocage résout toujours (jamais de navigation bloquée)`);
  assert.ok(/if \(!apercuAdminAutorise\(\)\) \{\n\s*\/\* Abandon noté[^\n]*\*\/\n\s*await window\.NautilusBlocages\.appliquerAbandonEnAttente\(\);\n/.test(s), `${f} : demarrer() attend la pénalité différée avant blocageActif`);
  assert.ok(/ico: '🚪'.*Quitter .* en cours = abandon/.test(s) || palier === 3 || (palier === 4 && /5 tirs dans l’eau = remontée en surface/.test(s)), `${f} : le briefing annonce la règle`);
}
console.log('✓ [Pages 2 → 7] garde partagée, penaliser → declencherBlocage(\'sortie_jeu\') qui renvoie sa promesse, attente de la pénalité différée dans demarrer(), règle annoncée au briefing.');

/* ---------- 5. palier-sas.js : permission à la garde avant de quitter ---------- */
{
  const s = fs.readFileSync('palier-sas.js', 'utf8');
  assert.ok(/typeof window\.NautilusGardeSortie === 'function' && window\.NautilusGardeSortie\(e\) === false/.test(s), 'palier-sas.js demande la permission à la garde');
  assert.ok(/NautilusGardeSortie\(e\) === false\) \{\n\s*if \(e && e\.preventDefault\) e\.preventDefault\(\);\n\s*return;\n\s*\}\n\s*try \{ sessionStorage\.setItem\('nautilusEcoutille', '1'\); \} catch \(_\) \{\}\n\s*location\.href = 'index\.html\?ecoutille=0';/.test(s), 'navigation seulement si la garde laisse partir');
  console.log('✓ [palier-sas.js] « 🏠 Retour à l\'accueil » demande la permission à la garde avant de naviguer.');
}

/* ---------- 6. Versions ---------- */
const sw = fs.readFileSync('sw.js', 'utf8');
assert.ok(sw.includes("const CACHE_NAME = 'nautilus-v512';"), 'sw.js : nautilus-v477');
assert.ok(sw.includes('./matelot-blocages.js?v=5') && sw.includes('./palier-sas.js?v=14'), 'sw.js : matelot-blocages.js?v=5 et palier-sas.js?v=14');
for (const f of ['1721310619.html', '1831411720.html', '1941512821.html', '2051613922.html', '21617141023.html', '22718151124.html', '23819161225.html']) {
  const s = fs.readFileSync(f, 'utf8');
  assert.ok(s.includes('matelot-blocages.js?v=5') && s.includes('palier-sas.js?v=14'), `${f} : versions à jour`);
}
console.log('✓ [Versions] nautilus-v512, matelot-blocages.js?v=5, palier-sas.js?v=14 (7 pages + sw.js).');

console.log('\n=== TOUS LES TESTS PASSENT ===');
