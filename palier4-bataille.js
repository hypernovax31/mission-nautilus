/* =============================================================
   PALIER 4 — « TRAQUE SONAR : LES MONSTRES DES ABYSSES »
   Moteur de Bataille Navale sous-marine moderne & cinématographique
   (palier4-bataille.js)

   • Radar tactique 8×8 (A-H / 1-8).
   • 4 léviathans abyssaux colossaux (style Jules Verne / 20 000 Lieues) :
     - Kraken Légendaire (4 cases) 🐙
     - Calmar Géant (3 cases) 🦑
     - Anguille Abyssale (2 cases) ⚡
     - Manta des Profondeurs (1 case) 🌊
   • Positionnement déterministe unique par équipage via aleaSeed.
   • Relais d'équipage : l'avancée de la grille (tirs, touches, monstres neutralisés)
     est partagée et persistée entre tous les matelots d'une même équipe.
   • Règle des 5 tirs échoués : chaque tir dans l'eau allume un voyant d'alerte.
     À 5 tirs manqués, le matelot remonte en surface ; toute l'avancée est conservée
     pour l'équipage afin qu'un coéquipier puisse poursuivre.
   • Effets sensationnels : balayage sonar radar, explosions et pings
     Web Audio synthétisés, secousse de coque et alertes immersives.
   ============================================================= */
(function () {
  'use strict';

  var COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  var ROWS = [1, 2, 3, 4, 5, 6, 7, 8];
  var TAILLE_GRILLE = 8;
  var MAX_ECHECS_MATELOT = 5;

  var DEFS_FLOTTE = [
    { id: 'kraken',   nom: 'Kraken Légendaire',     taille: 4, ico: '🐙', desc: 'Léviathan colossal des abysses' },
    { id: 'calmar',   nom: 'Calmar Géant',          taille: 3, ico: '🦑', desc: 'Monstre tentaculaire des fosses' },
    { id: 'anguille', nom: 'Anguille Abyssale',     taille: 2, ico: '⚡', desc: 'Prédateur bio-électrique furtif' },
    { id: 'manta',    nom: 'Manta des Profondeurs', taille: 1, ico: '🌊', desc: 'Spectre marin insaisissable' }
  ];

  /* PRNG déterministe (Mulberry32) */
  function aleaSeed(str) {
    var h = 1779033703 ^ str.length;
    for (var i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return function () {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      return ((h ^= h >>> 16) >>> 0) / 4294967296;
    };
  }

  /* Génération de la flotte pour un équipage donné */
  function getFlottePourEquipe(equipeCode) {
    var rnd = aleaSeed('palier4_bataille_v2_' + String(equipeCode || 'NEMO').toUpperCase());
    var grilleOccupee = {}; // coord -> idNavire
    var navires = [];

    DEFS_FLOTTE.forEach(function (def) {
      var place = false;
      var tentatives = 0;

      while (!place && tentatives < 500) {
        tentatives++;
        var horizontal = rnd() > 0.5;
        var rMax = horizontal ? TAILLE_GRILLE : (TAILLE_GRILLE - def.taille + 1);
        var cMax = horizontal ? (TAILLE_GRILLE - def.taille + 1) : TAILLE_GRILLE;

        var r = Math.floor(rnd() * rMax);
        var c = Math.floor(rnd() * cMax);

        var coords = [];
        var collision = false;

        for (var k = 0; k < def.taille; k++) {
          var cr = horizontal ? r : (r + k);
          var cc = horizontal ? (c + k) : c;
          var cleCoord = COLS[cc] + ROWS[cr];

          if (grilleOccupee[cleCoord]) {
            collision = true;
            break;
          }
          coords.push(cleCoord);
        }

        if (!collision) {
          coords.forEach(function (coord) {
            grilleOccupee[coord] = def.id;
          });
          navires.push({
            id: def.id,
            nom: def.nom,
            taille: def.taille,
            ico: def.ico,
            desc: def.desc,
            coords: coords,
            horizontal: horizontal
          });
          place = true;
        }
      }
    });

    return navires;
  }

  /* Synthétiseur Web Audio sensationnel (pings, torpilles, explosions, alertes) */
  var audioCtx = null;
  function getAudioCtx() {
    if (!audioCtx) {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audioCtx = new AC();
      } catch (e) {}
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(function () {});
    }
    return audioCtx;
  }

  function sonBataille(type) {
    var ctx = getAudioCtx();
    if (!ctx) return;
    try {
      var t = ctx.currentTime;
      if (type === 'ping') {
        // Ping Sonar résonant
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1400, t);
        osc.frequency.exponentialRampToValueAtTime(1200, t + 0.35);
        gain.gain.setValueAtTime(0.18, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(t); osc.stop(t + 0.6);
      } else if (type === 'splash') {
        // Tir manqué / Dans l'eau
        var osc2 = ctx.createOscillator();
        var gain2 = ctx.createGain();
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(260, t);
        osc2.frequency.exponentialRampToValueAtTime(90, t + 0.28);
        gain2.gain.setValueAtTime(0.20, t);
        gain2.gain.exponentialRampToValueAtTime(0.001, t + 0.30);
        osc2.connect(gain2); gain2.connect(ctx.destination);
        osc2.start(t); osc2.stop(t + 0.32);
      } else if (type === 'touche') {
        // Impact / Explosion de torpille
        var osc3 = ctx.createOscillator();
        var gain3 = ctx.createGain();
        osc3.type = 'sawtooth';
        osc3.frequency.setValueAtTime(180, t);
        osc3.frequency.exponentialRampToValueAtTime(45, t + 0.45);
        gain3.gain.setValueAtTime(0.35, t);
        gain3.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
        osc3.connect(gain3); gain3.connect(ctx.destination);
        osc3.start(t); osc3.stop(t + 0.52);
      } else if (type === 'coule') {
        // Détonation majeure / Navire coulé
        var osc4 = ctx.createOscillator();
        var gain4 = ctx.createGain();
        osc4.type = 'square';
        osc4.frequency.setValueAtTime(220, t);
        osc4.frequency.exponentialRampToValueAtTime(30, t + 0.85);
        gain4.gain.setValueAtTime(0.40, t);
        gain4.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
        osc4.connect(gain4); gain4.connect(ctx.destination);
        osc4.start(t); osc4.stop(t + 0.95);
      } else if (type === 'alerte') {
        // Klaxon d'évacuation de coque
        var oscA = ctx.createOscillator();
        var gainA = ctx.createGain();
        oscA.type = 'sawtooth';
        oscA.frequency.setValueAtTime(440, t);
        oscA.frequency.setValueAtTime(330, t + 0.15);
        oscA.frequency.setValueAtTime(440, t + 0.30);
        gainA.gain.setValueAtTime(0.30, t);
        gainA.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
        oscA.connect(gainA); gainA.connect(ctx.destination);
        oscA.start(t); oscA.stop(t + 0.58);
      }
    } catch (e) {}
  }

  var instanceCourante = null;

  /* Persistance de la progression d'équipe */
  function chargerProgressionLocale(equipeCode, isTest) {
    try {
      var cle = isTest ? 'nautilusP4Partie:TEST' : ('nautilusP4Partie:' + equipeCode);
      var raw = localStorage.getItem(cle);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return { tirs: [], touches: [], coules: [] };
  }

  function sauverProgressionLocale(equipeCode, data, isTest) {
    try {
      var cle = isTest ? 'nautilusP4Partie:TEST' : ('nautilusP4Partie:' + equipeCode);
      localStorage.setItem(cle, JSON.stringify(data));
    } catch (e) {}
  }

  /* NEMO : purge unique de la progression préexistante (signalée comme
     commencée avant le premier tir de l'équipage). La marque distante vit
     dans teams/NEMO.batailleNavale afin qu'un autre appareil ne réinitialise
     jamais les parties suivantes. Les autres équipes ne sont pas touchées. */
  async function preparerProgressionEquipe(equipeCode) {
    var code = String(equipeCode || '').trim().toUpperCase();
    if (code !== 'NEMO') return true;
    var CLE_MIGRATION_LOCALE = 'nautilusP4NemoPurgeV476';
    try {
      if (localStorage.getItem(CLE_MIGRATION_LOCALE) !== 'ok') {
        localStorage.removeItem('nautilusP4Partie:NEMO');
        localStorage.setItem(CLE_MIGRATION_LOCALE, 'ok');
      }
    } catch (e) {}

    if (!window.NautilusBlocages || !window.NautilusBlocages.db) {
      throw new Error('Connexion nécessaire pour nettoyer la progression NEMO du Palier 4.');
    }
    var x = await window.NautilusBlocages.db();
    var ref = x.fs.doc(x.db, 'teams', 'NEMO');
    var snap = await x.fs.getDoc(ref);
    if (!snap.exists()) throw new Error('Document de l’équipage NEMO introuvable.');
    var data = snap.data() || {};
    if (data.batailleNavaleInitialisationV476 === true) return true;
    await x.fs.updateDoc(ref, {
      batailleNavale: { tirs: [] },
      batailleNavaleInitialisationV476: true,
      batailleNavaleNettoyeeLe: new Date().toISOString()
    });
    return true;
  }

  /* Moteur interactif */
  function init(host, options) {
    if (!host) return null;
    var opts = options || {};
    var isTest = !!(opts.isTest
      || opts.equipe === 'TEST'
      || (function () {
        try { return (localStorage.getItem('nautilusMatelotCode') || '') === 'ZZZZ-0000'; } catch (_) { return false; }
      })()
      || (typeof location !== 'undefined' && /[?&]apercu=(?:admin|jeu)\b/i.test(location.search))
      || (typeof location !== 'undefined' && /[?&]m=ZZZZ-0000\b/i.test(location.search)));

    var equipeCode = isTest ? 'TEST' : String(opts.equipe || '').trim().toUpperCase();
    /* Ne jamais rattacher une partie à NEMO par défaut : un appelant sans
       identité d'équipage pourrait alors charger/enregistrer le radar d'un
       autre équipage sous un code arbitraire. */
    if (!isTest && !equipeCode) {
      host.innerHTML = '<div class="bt-log-status is-warning">⚠️ Équipage non identifié. Reconnectez-vous avec votre Code Matelot avant de lancer le radar : aucune progression n’a été chargée ni enregistrée.</div>';
      return null;
    }
    var matelotNom = isTest ? 'Matelot Concepteur' : (opts.matelot || 'Matelot');
    var onVictoire = opts.onVictoire || function () {};
    var onEchec = opts.onEchec || function () {};

    if (opts.reinitialiser && isTest) {
      try {
        localStorage.removeItem('nautilusP4Partie:TEST');
        localStorage.removeItem('nautilusP4Partie:ZZZZ-0000');
      } catch (_) {}
    }

    var flotte = getFlottePourEquipe(equipeCode);
    var mapCasesNavire = {}; // coord -> navire
    var totalCasesNavires = 0;

    flotte.forEach(function (nav) {
      totalCasesNavires += nav.coords.length;
      nav.coords.forEach(function (c) {
        mapCasesNavire[c] = nav;
      });
    });

    // Chargement de l'état partagé d'équipe (ou session test isolée)
    var etatPartage = chargerProgressionLocale(equipeCode, isTest);
    var tirsEnregistres = new Set(etatPartage.tirs || []);
    var echecsSessionCourante = 0;
    var verrouille = false;

    // Synchronisation Firestore en temps réel UNIQUEMENT pour les vraies équipes
    if (!isTest && window.NautilusBlocages && window.NautilusBlocages.db) {
      window.NautilusBlocages.db().then(function (x) {
        var docRef = x.fs.doc(x.db, 'teams', equipeCode);
        x.fs.getDoc(docRef).then(function (snap) {
          if (snap.exists()) {
            var data = snap.data();
            if (data && data.batailleNavale && Array.isArray(data.batailleNavale.tirs)) {
              data.batailleNavale.tirs.forEach(function (coord) {
                tirsEnregistres.add(coord);
              });
              sauverProgressionLocale(equipeCode, { tirs: Array.from(tirsEnregistres) }, false);
              rafraichirTouteLaGrille();
              verifierVictoireImmediate();
            }
          }
        }).catch(function () {});
      }).catch(function () {});
    }

    // Bouton de réinitialisation visible en mode test
    var reinitBoutonHtml = isTest
      ? '<button type="button" class="bt-btn-reinit-test" id="btReinitTestBtn" title="Réinitialiser la grille de test">🔄 Réinitialiser le radar</button>'
      : '';

    // Construction du DOM immersif
    host.innerHTML = ''
      + '<div class="bt-container">'
      + '  <!-- 1. HUD & Jauge torpilles -->'
      + '  <div class="bt-hud">'
      + '    <div class="bt-hud-top">'
      + '      <div class="bt-step-badge">RADAR TACTIQUE <b>ABYSSAL</b>' + (isTest ? ' <span class="bt-test-badge">MODE TEST</span>' : '') + '</div>'
      + '    </div>'
      + '    <div class="bt-relais-info">'
      + '      <span>⚓ Équipage : <b>' + equipeCode + '</b></span>'
      + '      <span id="btTouchesCompteur">Impacts : <b>0 / ' + totalCasesNavires + '</b></span>'
      + '      ' + reinitBoutonHtml
      + '    </div>'
      + '  </div>'

      + '  <!-- 2. État de la flotte ennemie -->'
      + '  <div class="bt-fleet-box" id="btFleetBox">'
      +      flotte.map(function (nav) {
               return '<div class="bt-ship-card" id="btShipCard-' + nav.id + '">'
                 + '<div class="bt-ship-head">'
                 + '  <span class="bt-ship-ico">' + nav.ico + '</span>'
                 + '  <div class="bt-ship-meta">'
                 + '    <span class="bt-ship-nom">' + nav.nom + '</span>'
                 + '    <span class="bt-ship-desc">' + nav.desc + ' (' + nav.taille + ' cases)</span>'
                 + '  </div>'
                 + '</div>'
                 + '<div class="bt-ship-pips">'
                 +    nav.coords.map(function (c, i) {
                        return '<span class="bt-ship-pip" data-ship="' + nav.id + '" data-coord="' + c + '"></span>';
                      }).join('')
                 + '</div>'
                 + '</div>';
             }).join('')
      + '  </div>'

      + '  <!-- 3. Radar Sonar 8x8 -->'
      + '  <div class="bt-radar-wrap">'
      + '    <div class="bt-radar-sweep" aria-hidden="true"></div>'
      + '    <div class="bt-radar-grid" id="btRadarGrid">'
      + '      <div class="bt-corner-cell">🧭</div>'
      +        COLS.map(function (c) { return '<div class="bt-header-col">' + c + '</div>'; }).join('')
      +        ROWS.map(function (r) {
                 return '<div class="bt-header-row">' + r + '</div>'
                   + COLS.map(function (c) {
                       var coord = c + r;
                       return '<button type="button" class="bt-cell" data-coord="' + coord + '" aria-label="Coordonnée ' + coord + '">'
                         + '<span class="bt-cell-inner"></span>'
                         + '</button>';
                     }).join('');
               }).join('')
      + '    </div>'
      + '  </div>'
      + '      <div class="nautilus-voyants-rack bt-voyants" id="btVoyantsBox" title="5 tirs manqués maximum par matelot">'
      + '        <span class="nautilus-voyants-lbl bt-voyants-lbl">ERREURS</span>'
      + '        <span class="nautilus-voyant bt-voyant" id="btVoyant1"></span>'
      + '        <span class="nautilus-voyant bt-voyant" id="btVoyant2"></span>'
      + '        <span class="nautilus-voyant bt-voyant" id="btVoyant3"></span>'
      + '        <span class="nautilus-voyant bt-voyant" id="btVoyant4"></span>'
      + '        <span class="nautilus-voyant bt-voyant" id="btVoyant5"></span>'
      + '      </div>'

      + '  <!-- 4. Journal tactique instantané -->'
      + '  <div class="bt-log-status" id="btLogStatus">Visez les coordonnées sur le radar pour lancer une torpille acoustique.</div>'
      + '</div>';

    var gridEl = host.querySelector('#btRadarGrid');
    var logStatusEl = host.querySelector('#btLogStatus');
    var touchesCompteurEl = host.querySelector('#btTouchesCompteur');
    var voyant1 = host.querySelector('#btVoyant1');
    var voyant2 = host.querySelector('#btVoyant2');
    var voyant3 = host.querySelector('#btVoyant3');
    var voyant4 = host.querySelector('#btVoyant4');
    var voyant5 = host.querySelector('#btVoyant5');

    function majVoyantsUI() {
      if (voyant1) voyant1.classList.toggle('active', echecsSessionCourante >= 1);
      if (voyant2) voyant2.classList.toggle('active', echecsSessionCourante >= 2);
      if (voyant3) voyant3.classList.toggle('active', echecsSessionCourante >= 3);
      if (voyant4) voyant4.classList.toggle('active', echecsSessionCourante >= 4);
      if (voyant5) voyant5.classList.toggle('active', echecsSessionCourante >= 5);
    }

    function rafraichirTouteLaGrille() {
      var nbTouches = 0;
      var shipsSunken = {};

      flotte.forEach(function (nav) {
        var touchesNav = 0;
        nav.coords.forEach(function (c) {
          var pip = host.querySelector('.bt-ship-pip[data-coord="' + c + '"]');
          if (tirsEnregistres.has(c)) {
            touchesNav++;
            nbTouches++;
            if (pip) pip.classList.add('hit');
          }
        });
        if (touchesNav === nav.coords.length) {
          shipsSunken[nav.id] = true;
          var card = host.querySelector('#btShipCard-' + nav.id);
          if (card) card.classList.add('is-sunk');
        }
      });

      if (touchesCompteurEl) {
        touchesCompteurEl.innerHTML = 'Impacts : <b>' + nbTouches + ' / ' + totalCasesNavires + '</b>';
      }

      var cells = host.querySelectorAll('.bt-cell');
      cells.forEach(function (cell) {
        var coord = cell.getAttribute('data-coord');
        if (tirsEnregistres.has(coord)) {
          cell.disabled = true;
          var navire = mapCasesNavire[coord];
          if (navire) {
            var estCoule = !!shipsSunken[navire.id];
            cell.classList.add('is-hit');
            if (estCoule) cell.classList.add('is-sunk');
            cell.innerHTML = '<span class="bt-cell-ico">' + (estCoule ? '💥' : '🔥') + '</span>';
          } else {
            cell.classList.add('is-miss');
            cell.innerHTML = '<span class="bt-cell-ico">💧</span>';
          }
        }
      });
    }

    function synchroniserVersFirestore() {
      if (isTest) {
        // En mode test : isolation locale uniquement
        sauverProgressionLocale(equipeCode, { tirs: Array.from(tirsEnregistres) }, true);
        return;
      }
      var arr = Array.from(tirsEnregistres);
      sauverProgressionLocale(equipeCode, { tirs: arr }, false);

      if (window.NautilusBlocages && window.NautilusBlocages.db) {
        window.NautilusBlocages.db().then(function (x) {
          x.fs.updateDoc(x.fs.doc(x.db, 'teams', equipeCode), {
            batailleNavale: {
              tirs: arr,
              derniersTirsPar: matelotNom,
              updatedAt: new Date().toISOString()
            }
          }).catch(function () {});
        }).catch(function () {});
      }
    }

    function reinitialiserGrille() {
      tirsEnregistres.clear();
      echecsSessionCourante = 0;
      verrouille = false;
      try {
        localStorage.removeItem(isTest ? 'nautilusP4Partie:TEST' : ('nautilusP4Partie:' + equipeCode));
        if (isTest) {
          localStorage.removeItem('nautilusP4Partie:ZZZZ-0000');
        }
      } catch (e) {}

      // Réinitialiser les pips des monstres
      var pips = host.querySelectorAll('.bt-ship-pip');
      pips.forEach(function (pip) { pip.classList.remove('hit'); });

      // Réinitialiser les cartes monstres
      var cards = host.querySelectorAll('.bt-ship-card');
      cards.forEach(function (card) { card.classList.remove('is-sunk'); });

      // Réinitialiser les cellules radar
      var cells = host.querySelectorAll('.bt-cell');
      cells.forEach(function (cell) {
        cell.disabled = false;
        cell.classList.remove('is-hit', 'is-sunk', 'is-miss');
        cell.innerHTML = '<span class="bt-cell-inner"></span>';
      });

      majVoyantsUI();
      if (touchesCompteurEl) {
        touchesCompteurEl.innerHTML = 'Impacts : <b>0 / ' + totalCasesNavires + '</b>';
      }
      if (logStatusEl) {
        logStatusEl.className = 'bt-log-status';
        logStatusEl.innerHTML = isTest
          ? '🧪 <b>Radar réinitialisé (mode test).</b> Visez une coordonnée pour lancer une torpille acoustique.'
          : 'Visez les coordonnées sur le radar pour lancer une torpille acoustique.';
      }
      sonBataille('ping');
    }

    function verifierVictoireImmediate() {
      var tousCoules = flotte.every(function (nav) {
        return nav.coords.every(function (c) {
          return tirsEnregistres.has(c);
        });
      });

      if (tousCoules && !verrouille) {
        verrouille = true;
        sonBataille('coule');
        if (logStatusEl) {
          logStatusEl.innerHTML = '🏆 <b>FOSSE SÉCURISÉE ! LES 4 LÉVIATHANS SONT NEUTRALISÉS !</b>';
          logStatusEl.className = 'bt-log-status is-win';
        }
        setTimeout(function () {
          onVictoire({
            tirsTotaux: tirsEnregistres.size,
            flotte: flotte.length
          });
        }, 1200);
      }
    }

    /* Traitement d'un tir sur une case */
    function tirer(coord) {
      if (verrouille || tirsEnregistres.has(coord)) return;

      tirsEnregistres.add(coord);
      var navire = mapCasesNavire[coord];

      // Animation d'impact
      var cell = host.querySelector('.bt-cell[data-coord="' + coord + '"]');

      if (navire) {
        // TOUCHÉ !
        var navCoule = navire.coords.every(function (c) {
          return tirsEnregistres.has(c);
        });

        if (navCoule) {
          sonBataille('coule');
          declencherSecousse('forte');
          if (logStatusEl) {
            logStatusEl.innerHTML = '💥 <b>TERRASSÉ !</b> Le ' + navire.nom + ' ' + navire.ico + ' sombre dans la fosse abyssale !';
            logStatusEl.className = 'bt-log-status is-hit';
          }
        } else {
          sonBataille('touche');
          declencherSecousse('legere');
          if (logStatusEl) {
            logStatusEl.innerHTML = '🔥 <b>TOUCHÉ !</b> Le ' + navire.nom + ' ' + navire.ico + ' est atteint en <b>' + coord + '</b> !';
            logStatusEl.className = 'bt-log-status is-hit';
          }
        }
      } else {
        // DANS L'EAU (ERREUR)
        sonBataille('splash');
        echecsSessionCourante++;
        majVoyantsUI();

        if (logStatusEl) {
          window.NautilusErreurPalier.afficher(logStatusEl, '💧 Tir manqué.',
            'Aucun navire détecté en ' + coord + '. ' + (MAX_ECHECS_MATELOT - echecsSessionCourante) + ' torpille(s) restante(s).');
        }

        if (echecsSessionCourante >= MAX_ECHECS_MATELOT) {
          // 3 erreurs -> ÉJECTION EN SURFACE
          verrouille = true;
          sonBataille('alerte');
          declencherSecousse('forte');
          synchroniserVersFirestore();
          rafraichirTouteLaGrille();

          if (logStatusEl) {
            logStatusEl.innerHTML = '🚨 <b>ALERTE BRÈCHE DE COQUE : 5 TIRS MANQUÉS !</b> Remontée du matelot. Toute l’avancée est conservée pour l’équipage.';
            logStatusEl.className = 'bt-log-status is-danger';
          }

          setTimeout(function () {
            onEchec('3_erreurs');
          }, 1500);
          return;
        }
      }

      synchroniserVersFirestore();
      rafraichirTouteLaGrille();
      verifierVictoireImmediate();
    }

    function declencherSecousse(intensite) {
      host.classList.remove('bt-shake-soft', 'bt-shake-hard');
      void host.offsetWidth; // trigger reflow
      host.classList.add(intensite === 'forte' ? 'bt-shake-hard' : 'bt-shake-soft');
    }

    /* Écouteur d'impact sur le radar */
    if (gridEl) {
      gridEl.addEventListener('click', function (e) {
        var cell = e.target.closest('.bt-cell');
        if (!cell || cell.disabled || verrouille) return;
        var coord = cell.getAttribute('data-coord');
        if (coord) tirer(coord);
      });
    }

    /* Écouteur de réinitialisation en mode test */
    var reinitBtn = host.querySelector('#btReinitTestBtn');
    if (reinitBtn) {
      reinitBtn.addEventListener('click', function () {
        reinitialiserGrille();
      });
    }

    // Affichage initial
    sonBataille('ping');
    rafraichirTouteLaGrille();
    majVoyantsUI();

    var instance = {
      abandonner: function () {
        verrouille = true;
      },
      reinitialiser: reinitialiserGrille,
      getFlotte: function () {
        return flotte;
      },
      getTirs: function () {
        return Array.from(tirsEnregistres);
      }
    };
    instanceCourante = instance;
    return instance;
  }

  function reinitialiser(equipeCode) {
    var eq = String(equipeCode || 'TEST').toUpperCase();
    try {
      localStorage.removeItem('nautilusP4Partie:' + eq);
      if (eq === 'TEST' || eq === 'ZZZZ-0000') {
        localStorage.removeItem('nautilusP4Partie:TEST');
        localStorage.removeItem('nautilusP4Partie:ZZZZ-0000');
      }
    } catch (_) {}
    if (instanceCourante && instanceCourante.reinitialiser) {
      instanceCourante.reinitialiser();
    }
  }

  // Export pour les tirages et le panneau admin
  window.NautilusBataille = {
    init: init,
    preparerProgressionEquipe: preparerProgressionEquipe,
    reinitialiser: reinitialiser,
    getFlottePourEquipe: getFlottePourEquipe,
    DEFS_FLOTTE: DEFS_FLOTTE
  };
})();
