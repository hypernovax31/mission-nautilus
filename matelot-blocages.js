/* =============================================================
   BLOCAGES PERSONNELS DES MATELOTS — CODE COMMUN À TOUS LES PALIERS
   (matelot-blocages.js)

   RÈGLE GLOBALE DU JEU (déjà appliquée au Palier 1, étendue ici à
   TOUS les paliers ≥ 2) : les erreurs d'un matelot lui restent
   PERSONNELLES. 3 erreurs = remise en surface de CE matelot,
   consignée dans le document Firestore de SON équipage
   (teams/{equipage}.matelotLocks[memberKey]) — JAMAIS dans le seul
   appareil. Un collègue qui fait 3 erreurs sur le même appareil le
   bloque donc LUI, pas les autres.

   Cas visé : un matelot rentre son Code Matelot pour reprendre la
   partie sur un appareil où un collègue vient d'échouer — il ne
   doit JAMAIS hériter du blocage de ce collègue.

   Barème commun (en phase avec LOCK_HOURS de palier1.html) :
   1 h, 2 h, 4 h, 8 h, 12 h, puis 24 h dès le 6ᵉ échec — le compteur
   d'échecs (failCount) suit le matelot d'un palier à l'autre.

   Identité : Code Matelot (paramètre ?m= de l'URL, à défaut
   localStorage « nautilusMatelotCode » — mêmes conventions que
   palier1.html). La fiche du matelot (teams/{equipage}/matelots/
   {code} puis index matelots/{code}) donne le nom → memberKey
   STRICTEMENT identique à palier1/index (nom en majuscules, sans
   accents ni séparateurs).

    Hors ligne ou sans Code Matelot : identiteCourante() renvoie null
    et la page retombe sur son comportement historique (blocage LOCAL
    à l'appareil). Ce repli ne concerne QUE les joueurs anonymes :
    il n'est JAMAIS lu pour un matelot identifié — sinon le collègue
    anonyme qui a échoué sur le poste bloquerait tout le monde, ce
    qui est exactement le bug résolu ici.

    ABANDON (Paliers 2 → 7) : quitter un mini-jeu EN COURS est sanctionné
    comme 3 erreurs (même barème). Sortie par un bouton : la garde de
    sortie attend la consignation du blocage avant de naviguer. Page
    fermée / application tuée : note locale, pénalité appliquée à la
    prochaine ouverture d'un palier (voir « ABANDON D'UN MINI-JEU »).

    Utilisation :
      <script src="matelot-blocages.js?v=4"></script>
      const moi   = await NautilusBlocages.identiteCourante();
      const bloc  = await NautilusBlocages.blocageActif(moi);
      const pose  = await NautilusBlocages.poserBlocage(moi, 'raison');
      const leves = await NautilusBlocages.leverBlocages(equipage, 'livres');
      NautilusBlocages.installerGardeSortie({ palier, message, estEnCours,
                                              penaliser, apercuAdminAutorise });
      await NautilusBlocages.appliquerAbandonEnAttente();   // avant blocageActif
    ============================================================= */
(function () {
  'use strict';

  var LOCK_HOURS = [1, 2, 4, 8, 12];      // barème commun, = palier1.html
  var CODE_TEST = 'ZZZZ-0000';            // compte d'essai : jamais en base

  var FIREBASE_CONFIG = {
    apiKey: "AIzaSyB5ivqXO1W9fZqqhwJ0uDnLgVgvWSfQz50",
    authDomain: "mission-nautilus.firebaseapp.com",
    projectId: "mission-nautilus",
    storageBucket: "mission-nautilus.firebasestorage.app",
    messagingSenderId: "444670686419",
    appId: "1:444670686419:web:00d186940a2fb8c8c29026"
  };
  var URL_APP = 'https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js';
  var URL_FS  = 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';

  /* memberKey : copie EXACTE de palier1.html / index.html — les clés de
     blocage doivent être identiques d'une page à l'autre, sinon les
     blocages se fragmentent entre paliers. */
  function normalize(s) { return String(s || '').trim().toUpperCase(); }
  function memberKey(name) {
    return normalize(String(name || '').normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z0-9]/gi, ''));
  }

  function heuresBlocage(failCount) {
    var n = Math.max(1, Number(failCount) || 1);
    return n <= LOCK_HOURS.length ? LOCK_HOURS[n - 1] : 24;
  }

  /* Clé du jour courant (au fuseau horaire de France 'Europe/Paris') : "YYYY-MM-DD".
     RÈGLE DU JEU : le barème progressif des pénalités (1h, 2h, 4h, 8h, 12h, 24h)
     se réinitialise tous les jours. Un matelot qui échoue un nouveau jour recommence
     donc à 1 h de surface pour sa première avarie de la journée. */
  function cleJour(d) {
    var date = d ? (d instanceof Date ? d : new Date(d)) : new Date();
    if (isNaN(date.getTime())) date = new Date();
    try {
      return date.toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' });
    } catch (e) {
      var y = date.getFullYear();
      var m = String(date.getMonth() + 1).padStart(2, '0');
      var day = String(date.getDate()).padStart(2, '0');
      return y + '-' + m + '-' + day;
    }
  }

  function estAujourdhui(dateStr) {
    if (!dateStr) return false;
    try {
      return cleJour(dateStr) === cleJour();
    } catch (e) {
      return false;
    }
  }

  /* Nombre d'échecs subis par le matelot AUJOURD'HUI.
     Si le dernier échec date d'un jour précédent, le compteur est remis à 0. */
  function echecsDuJour(ancien) {
    if (!ancien) return 0;
    var today = cleJour();
    if (ancien.lastFailDay) {
      return ancien.lastFailDay === today ? Number(ancien.failCount || 0) : 0;
    }
    if (ancien.blockedAt) {
      return estAujourdhui(ancien.blockedAt) ? Number(ancien.failCount || 0) : 0;
    }
    return 0;
  }

  /* Firebase mutualisé : getApp() si la page (ou le bouton admin) a
     déjà initialisé l'app — jamais deux initializeApp. */
  function importMod(kind) {
    /* Point d'injection pour les tests hors navigateur : define
       window.NautilusBlocagesImport et rien ne sort en réseau. */
    if (window.NautilusBlocagesImport) {
      return Promise.resolve(window.NautilusBlocagesImport(kind));
    }
    return import(kind === 'app' ? URL_APP : URL_FS);
  }
  var _dbPromise = null;
  function db() {
    if (!_dbPromise) {
      _dbPromise = Promise.all([importMod('app'), importMod('fs')]).then(function (mods) {
        var appMod = mods[0], fsMod = mods[1];
        var app = (appMod.getApps && appMod.getApps().length)
          ? appMod.getApp()
          : appMod.initializeApp(FIREBASE_CONFIG);
        return { db: fsMod.getFirestore(app), fs: fsMod };
      });
    }
    return _dbPromise;
  }

  function lireParam(nom) {
    try {
      var m = location.search.match(new RegExp('[?&]' + nom + '=([^&]+)'));
      return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : '';
    } catch (e) { return ''; }
  }

  function equipeCourante() {
    try { return (localStorage.getItem('nautilusCurrentTeam') || '').trim().toUpperCase(); }
    catch (e) { return ''; }
  }

  function codeMatelotCourant() {
    var fromUrl = lireParam('m').trim().toUpperCase();
    if (fromUrl) {
      try { localStorage.setItem('nautilusMatelotCode', fromUrl); } catch (e) {}
      return fromUrl;
    }
    try { return (localStorage.getItem('nautilusMatelotCode') || '').trim().toUpperCase(); }
    catch (e) { return ''; }
  }

  /* Résout QUI joue sur cet appareil — null si personne n'est identifié
     (la page retombe alors sur son repli local historique).
     La fiche du matelot FAIT FOI pour l'équipage : si l'appareil traîne
     le code d'un autre équipage (session précédente), on le corrige au
     passage. Rejeter le matelot, comme le ferait une égalité stricte,
     le renverrait vers le repli local — précisément le verrou que ce
     module supprime. */
  async function identiteCourante() { return identitePourCode(codeMatelotCourant(), true); }

  /* Même résolution pour un code PRÉCIS (l'abandon différé note le code du
     matelot qui a quitté la page : c'est LUI qui doit être sanctionné, même
     si un collègue utilise l'appareil entre-temps). corrigerEquipe = false :
     on ne touche pas à l'équipage mémorisé sur l'appareil. */
  async function identitePourCode(code, corrigerEquipe) {
    if (!code) return null;
    if (code === CODE_TEST) {
      /* RÈGLE : le compte fantôme TEST ne fait JAMAIS partie d'un
         équipage — teamCode null. L'éventuel équipage réel mémorisé sur
         l'appareil n'est pas lu non plus : il serait sinon affiché comme
         « l'équipage du testeur », ce qui a trompé le concepteur. */
      return { code: code, name: 'TEST', memberKey: 'TEST', isTest: true,
               teamCode: null };
    }
    var teamCode = equipeCourante();
    var x;
    try { x = await db(); } catch (e) { return null; }   // hors ligne : repli page
    var fiche = null;
    try {
      if (teamCode) {
        var s1 = await x.fs.getDoc(x.fs.doc(x.db, 'teams', teamCode, 'matelots', code));
        if (s1.exists()) fiche = s1.data();
      }
      if (!fiche) {
        var s2 = await x.fs.getDoc(x.fs.doc(x.db, 'matelots', code));
        if (s2.exists()) fiche = s2.data();
      }
    } catch (e) { return null; }                          // hors ligne : repli page
    if (!fiche || !fiche.name) return null;
    var equipe = normalize(fiche.teamCode || teamCode);
    if (!equipe) return null;
    if (corrigerEquipe && equipe !== teamCode) {
      try { localStorage.setItem('nautilusCurrentTeam', equipe); } catch (e) {}
    }
    return { code: code, name: normalize(fiche.name),
             memberKey: memberKey(fiche.name), teamCode: equipe, isTest: false };
  }

  /* Blocage ACTIF du matelot (lockedUntil dans le futur), sinon null.
     Toute erreur réseau → null : on ne verrouille JAMAIS un matelot sur
     un doute de connexion (fail-open assumé, documenté). */
  async function blocageActif(ident) {
    if (!ident || ident.isTest) return null;
    try {
      var x = await db();
      var snap = await x.fs.getDoc(x.fs.doc(x.db, 'teams', ident.teamCode));
      if (!snap.exists()) return null;
      var l = ((snap.data().matelotLocks || {})[ident.memberKey]) || null;
      if (l && l.lockedUntil && new Date(l.lockedUntil).getTime() > Date.now()) return l;
      return null;
    } catch (e) { return null; }
  }

  /* Consigne l'échec : compteur PERSONNEL +1, durée selon le barème
     commun, écriture par CHEMIN (« matelotLocks.CLE ») pour ne jamais
     écraser le blocage d'un coéquipier écrit au même instant.
     failCount de l'équipage reste tenu à jour, comme au Palier 1 :
     il ne sert qu'à l'affichage du nombre d'avaries. */
  async function poserBlocage(ident, reason) {
    if (!ident || ident.isTest) return null;
    var x = await db();
    var ref = x.fs.doc(x.db, 'teams', ident.teamCode);
    var snap = await x.fs.getDoc(ref);
    var data = snap.exists() ? (snap.data() || {}) : {};
    var ancien = (data.matelotLocks || {})[ident.memberKey] || null;
    var echecsJour = echecsDuJour(ancien);
    var nextFail = echecsJour + 1;
    var hours = heuresBlocage(nextFail);
    var until = new Date(Date.now() + hours * 3600e3).toISOString();
    var today = cleJour();
    var patch = {};
    patch['matelotLocks.' + ident.memberKey] = {
      name: ident.name,
      failCount: nextFail,
      totalFailCount: Number((ancien && (ancien.totalFailCount || ancien.failCount)) || 0) + 1,
      lastFailDay: today,
      lastLockHours: hours,
      lockedUntil: until,
      reason: reason || '',
      blockedAt: new Date().toISOString()
    };
    patch.failCount = Number(data.failCount || 0) + 1;
    patch.lastEvent = 'matelot_blocked';
    await x.fs.updateDoc(ref, patch);
    /* Cache local de lecture rapide pour l'accueil : après la redirection,
       la session mémorisée peut précéder la relecture Firestore. Ce reçu
       personnel est appliqué immédiatement, puis remplacé par la vérité
       réseau dès que resumeWithMatelotCode aboutit. */
    try {
      localStorage.setItem('nautilusBlocagePersonnelInstantane', JSON.stringify({
        code: ident.code, equipe: ident.teamCode, memberKey: ident.memberKey,
        name: ident.name, lockedUntil: until, lastLockHours: hours,
        failCount: nextFail, reason: reason || '', blockedAt: new Date().toISOString()
      }));
    } catch (e) {}
    return { failCount: nextFail, hours: hours, lockedUntil: until };
  }

  /* Palier franchi : TOUT blocage personnel encore actif s'efface pour
     l'équipage — même règle que advanceTeam() du Palier 1 (un matelot
     qui réussit redonne la mission à ses camarades). failCount est
     CONSERVÉ : seule la mise à l'écart s'efface. */
  async function leverBlocages(teamCode, etape) {
    try {
      var x = await db();
      var ref = x.fs.doc(x.db, 'teams', normalize(teamCode));
      var snap = await x.fs.getDoc(ref);
      if (!snap.exists()) return 0;
      var data = snap.data() || {};
      var locks = Object.assign({}, data.matelotLocks || {});
      var maintenant = Date.now();
      var instant = new Date().toISOString();
      var leves = 0;
      Object.keys(locks).forEach(function (k) {
        var l = locks[k];
        if (l && l.lockedUntil && new Date(l.lockedUntil).getTime() > maintenant) {
          locks[k] = Object.assign({}, l, {
            lockedUntil: null, liftedByStep: etape || '', liftedAt: instant
          });
          leves++;
        }
      });
      if (leves > 0) await x.fs.updateDoc(ref, { matelotLocks: locks });
      return leves;
    } catch (e) { return 0; }
  }

  /* ================= ABANDON D'UN MINI-JEU (Paliers 2 → 7) =================
     RÈGLE DU JEU : quitter un mini-jeu EN COURS est un ABANDON — même
     sanction que 3 erreurs (barème commun ci-dessus : 1 h, 2 h, 4 h, 8 h,
     12 h, 24 h, remis à zéro chaque jour), blocage PERSONNEL du matelot.
     Deux cas, deux mécanismes :
       • SORTIE par un bouton / lien de la page (garde de sortie) : la page
         confirme, affiche l'écran de défaite, puis ON ATTEND que le blocage
         soit consigné dans Firestore (4 s au plus) avant de laisser partir
         la navigation. Avant, l'écriture partait en même temps que la
         navigation et sautait le plus souvent.
       • PAGE FERMÉE / APPLICATION TUÉE : impossible d'attendre une écriture
         réseau. On NOTE l'abandon sur l'appareil (localStorage, synchrone,
         fiable) et la pénalité est APPLIQUÉE À LA PROCHAINE OUVERTURE D'UN
         PALIER (appliquerAbandonEnAttente : lancé au chargement de ce module
         sur chaque palier, et attendu par les pages avant leur vérification
         de blocage — le matelot retrouve alors son écran « remontée en
         surface » avec la bonne durée).
     Jamais en mode test (ZZZZ-0000) ni en aperçu organisateur. */
  var CLE_ABANDON = 'nautilusAbandonEnAttente';
  var ABANDON_MAX_AGE_MS = 24 * 3600e3;   /* au-delà : note périmée, on la jette */

  function lireAbandonLocal() {
    try {
      var brut = localStorage.getItem(CLE_ABANDON);
      if (!brut) return null;
      var o = JSON.parse(brut);
      return (o && typeof o === 'object' && o.at && o.code) ? o : null;
    } catch (e) { return null; }
  }
  function effacerAbandonLocal() { try { localStorage.removeItem(CLE_ABANDON); } catch (e) {} }

  /* Note SYNCHRONE d'un abandon sur l'appareil (la page est en train de se
     fermer). Uniquement pour un matelot identifié : le compte test ne compte
     pas, et le joueur anonyme garde le repli local de sa page.
     Renvoie false quand rien n'a été noté (anonyme, test, stockage plein). */
  function noterAbandonLocal(o) {
    o = o || {};
    var code = codeMatelotCourant();
    if (!code || code === CODE_TEST) return false;
    var note = { palier: o.palier || 0, motif: o.motif || 'sortie_jeu', at: Date.now(), code: code, equipe: equipeCourante() };
    try { localStorage.setItem(CLE_ABANDON, JSON.stringify(note)); return true; }
    catch (e) { return false; }
  }

  var _abandonEnCours = null;
  /* Applique la note d'abandon laissée sur cet appareil (si elle a moins de
     24 h et que son matelot existe encore) : consigne le blocage selon le
     barème, journalise, puis jette la note. Renvoie { applique:true, hours,
     lockedUntil, ident, palier } ; { applique:false, enAttente:true } si
     l'écriture a échoué (hors ligne) — la note reste pour la prochaine
     occasion ; { applique:false } sans note. Les appels simultanés (module
     au chargement + page au « PRENDRE LES COMMANDES ») partagent la même
     promesse : un abandon n'est JAMAIS compté deux fois. */
  function appliquerAbandonEnAttente() {
    if (_abandonEnCours) return _abandonEnCours;
    /* Sans note : réponse immédiate, sans occuper le verrou (sinon un appel
       juste après le chargement attendait la fin du contrôle initial). */
    if (!lireAbandonLocal()) return Promise.resolve({ applique: false });
    _abandonEnCours = (async function () {
      var note = lireAbandonLocal();
      if (!note) return { applique: false };
      if (Date.now() - Number(note.at) > ABANDON_MAX_AGE_MS) { effacerAbandonLocal(); return { applique: false, perimee: true }; }
      var ident = await identitePourCode(String(note.code), false);
      if (!ident || ident.isTest) { effacerAbandonLocal(); return { applique: false, sansIdentite: true }; }
      try {
        var r = await poserBlocage(ident, note.motif || 'sortie_jeu');
        effacerAbandonLocal();
        try {
          var J = window.JournalDeBord;
          var heure = new Date(Number(note.at)).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
          if (J && J.addActe) J.addActe('a abandonné le Palier ' + (note.palier || '?') + ' (quitté à ' + heure + ') — remonte en surface (' + r.hours + ' h)', 'danger', ident.name);
          if (J && J.addLogEntry) J.addLogEntry('⏈ Abandon consigné : <b>' + ident.name + '</b> a quitté le Palier ' + (note.palier || '?') + ' en cours de partie — remontée en surface de ' + r.hours + ' h (barème commun).', 'warning');
        } catch (e) {}
        return { applique: true, hours: r.hours, lockedUntil: r.lockedUntil, ident: ident, palier: note.palier };
      } catch (e) {
        return { applique: false, enAttente: true };
      }
    })().then(function (r) { _abandonEnCours = null; return r; }, function () { _abandonEnCours = null; return { applique: false, enAttente: true }; });
    return _abandonEnCours;
  }

  /* GARDE DE SORTIE — installée par chaque page de mini-jeu (Paliers 2 → 7) :
       NautilusBlocages.installerGardeSortie({
         palier: 3,
         message: '⚠️ Quitter le mini-jeu en cours…',
         estEnCours: function () { return partieEnCours; },
         apercuAdminAutorise: apercuAdminAutorise,
         penaliser: function () { partieEnCours = false; return declencherBlocage('sortie_jeu'); },
         surFermetureAnonyme: function () { … repli local de la page … }   (facultatif)
       });
     • window.NautilusGardeSortie : palier-sas.js (bouton « 🏠 Retour à
       l'accueil ») lui demande la permission AVANT de naviguer — sans cela
       la navigation partait avant même la confirmation ;
     • « btnSortieJeu » (lien de sortie du bas de page) : même traitement ;
     • pagehide / beforeunload : note d'abandon locale (pénalité à la
       prochaine ouverture d'un palier), repli local de la page pour le
       joueur anonyme. */
  function installerGardeSortie(opts) {
    opts = opts || {};
    var estEnCours = typeof opts.estEnCours === 'function' ? opts.estEnCours : function () { return false; };
    var estApercu = typeof opts.apercuAdminAutorise === 'function' ? opts.apercuAdminAutorise : function () { return false; };
    function naviguer() {
      try { sessionStorage.setItem('nautilusEcoutille', '1'); } catch (_) {}
      location.href = opts.urlSortie || 'index.html?ecoutille=0';
    }
    function fermeture() {
      if (!estEnCours() || estApercu()) return;
      if (!noterAbandonLocal({ palier: opts.palier || 0, motif: opts.motif || 'sortie_jeu' })) {
        if (typeof opts.surFermetureAnonyme === 'function') opts.surFermetureAnonyme();
      }
    }
    window.addEventListener('pagehide', fermeture);
    window.addEventListener('beforeunload', fermeture);
    /* Renvoie true quand la navigation peut suivre son cours, false quand
       elle doit s'arrêter : matelot resté au jeu, ou abandon en cours de
       consignation (la garde naviguera elle-même ensuite). */
    function demander(e) {
      if (!estEnCours()) return true;
      if (!window.confirm(opts.message || "⚠️ Quitter le mini-jeu en cours entraîne la remontée immédiate en surface (blocage matelot). Confirmez-vous l’abandon ?")) {
        if (e && e.preventDefault) e.preventDefault();
        return false;
      }
      if (e && e.preventDefault) e.preventDefault();
      var debut = Date.now(), parti = false, ecriture = null;
      try { ecriture = typeof opts.penaliser === 'function' ? opts.penaliser() : null; } catch (err) { ecriture = null; }
      function partir() { if (parti) return; parti = true; naviguer(); }
      /* On attend la consignation du blocage (4 s au plus) et l'on laisse
         l'écran de défaite visible au moins 1,2 s : le matelot voit sa
         remontée en surface avant de retrouver l'accueil. */
      Promise.resolve(ecriture).catch(function () {}).then(function () {
        setTimeout(partir, Math.max(0, 1200 - (Date.now() - debut)));
      });
      setTimeout(partir, 4000);
      return false;
    }
    window.NautilusGardeSortie = demander;
    var btnSortie = document.getElementById('btnSortieJeu');
    if (btnSortie) btnSortie.addEventListener('click', function (e) { demander(e); });
    return { demander: demander, fermeture: fermeture };
  }

  window.NautilusBlocages = {
    db: db,
    identiteCourante: identiteCourante,
    identitePourCode: identitePourCode,
    blocageActif: blocageActif,
    poserBlocage: poserBlocage,
    leverBlocages: leverBlocages,
    heuresBlocage: heuresBlocage,
    echecsDuJour: echecsDuJour,
    cleJour: cleJour,
    estAujourdhui: estAujourdhui,
    memberKey: memberKey,
    lireAbandonLocal: lireAbandonLocal,
    noterAbandonLocal: noterAbandonLocal,
    appliquerAbandonEnAttente: appliquerAbandonEnAttente,
    installerGardeSortie: installerGardeSortie,
    CODE_TEST: CODE_TEST
  };

  /* Dès l'ouverture du palier : une note d'abandon laissée en fermant la
     page précédente est consignée tout de suite (silencieusement ; la page
     l'attend aussi avant sa vérification de blocage). */
  appliquerAbandonEnAttente();
})();
