/* =====================================================================
   PHOTO DÉFI DU NAUTILUS — MOTEUR DE L'ÉPREUVE DU PALIER 3
   (photo-defi.js)

   ÉPREUVE EN MAGASIN FNAC :
   Pour calibrer le système optique du Nautilus et déverrouiller le
   prochain sas, chaque équipage doit capturer 5 CIBLES PRÉCISES
   d'articles obligatoirement en vente dans les rayons du magasin,
   dans un temps imparti de 4 minutes (240 secondes).

   MÉTHODES D'ANALYSE 100 % LOCALES & GRATUITES (SANS CODE-BARRES EAN) :
   • Détection spectrale (couleurs vives, teintes saturées, blanc/argent, noir).
   • Détection de formes et d'objets (cercle, rectangle portrait, carré, cylindre, écrans, rayures).
   • Détection de TEXTE IMPRIMÉ NET — sans lecture : le moteur ne reconnaît
     AUCUN mot (il mesure le contraste, la finesse et les lignes de traits).
     Les intitulés de cibles ne promettent donc jamais un mot précis.

   HONNÊTETÉ DES MESSAGES : chaque validation dit ce qui a été MESURÉ
   (« 62 % de jaune dans le viseur »), jamais ce qui aurait été « reconnu ».
   Chaque échantillon passe d'abord un CONTRÔLE DE QUALITÉ (exposition
   toujours ; netteté pour les textes) : une photo floue,
   bougée ou un aplat sans détail est refusée avant d'être comparée à la cible.

   RÈGLES STRICTES DU PALIER :
   1. 5 cibles aléatoires par équipe, apparaissant une par une.
   2. Séries distinctes et non répétitives entre les équipes et les parties.
   3. Bouton « Changement de cible » (usage unique) se transformant
      ensuite en « Abandon » une fois utilisé.
   4. Sanction globale : l'abandon, la sortie du mini-jeu ou l'écoulement
      du temps (4 min) déclenchent le protocole de REMONTÉE IMMÉDIATE
      EN SURFACE (blocage personnel matelot).
   ===================================================================== */
(function () {
  'use strict';

  var CLE_HISTORIQUE_SERIES = 'nautilus_p3_series_history';
  var DUREE_MISSION_SEC = 240; // 4 minutes chrono
  var NB_CIBLES_PAR_PARTIE = 5;

  /* ================= RÉGLAGE DE SÉVÉRITÉ — un seul endroit à ajuster =================
     Les heuristiques ci-dessous mesurent des PROPORTIONS (part du viseur occupée
     par une teinte, contours, transitions…). Elles étaient trop permissives : un
     rayon bariolé validait « jaune », n'importe quelle photo texturée validait
     « prix ,99 € » (l'ancien « OCR » ne lisait rien : il comptait des transitions).
     Désormais :
       · chaque seuil de proportion est multiplié par SEVERITE.facteur
         (1.35 ≈ un tiers plus exigeant ; 1 = ancien niveau, à titre de repère) ;
       · les cibles couleur exigent que la teinte occupe aussi le CŒUR du viseur ;
       · tout échantillon passe un contrôle de qualité (exposition toujours,
         netteté pour les textes) AVANT d'être comparé à la cible ;
       · les messages disent ce qui a été MESURÉ, jamais ce qui a été « reconnu ». */
  var SEVERITE = { facteur: 1.35, qualite: true };

  function seuil(base) {
    return Math.max(1, Math.round(base * SEVERITE.facteur));
  }

  /* ================= CATALOGUE DES CIBLES (articles en vente en Fnac) =================
     Trois familles, toutes mesurables par l'appareil :
       spectral : une teinte occupe une part suffisante du viseur (et de son cœur) ;
       forme    : contours, arêtes, transitions, dégradés caractéristiques ;
       texte    : typographie imprimée nette (contraste, finesse, lignes) — le
                  moteur ne lit AUCUN mot, les intitulés ne le promettent plus.
     Chaque entrée reçoit `analyser` = contrôle de qualité puis `mesure`. */
  var CATALOGUE_BRUT = [
    /* --- 1. DÉTECTION CHROMATIQUE & TEINTES EN RAYON --- */
    { id: 'jaune_article', famille: 'spectral', titre: 'Trouve un élément jaune vif',
      mesure: function (p, w, h) { return analyserCouleur(p, w, h, { hMin: 36, hMax: 68, sMin: 0.25, vMin: 0.18, vMax: 1.0 }, 'jaune'); } },
    { id: 'rouge_article', famille: 'spectral', titre: 'Trouve un élément rouge vif',
      mesure: function (p, w, h) { return analyserCouleur(p, w, h, { hMin: 345, hMax: 16, sMin: 0.30, vMin: 0.18, vMax: 1.0, wraps: true }, 'rouge'); } },
    { id: 'bleu_article', famille: 'spectral', titre: 'Trouve un élément bleu océan',
      mesure: function (p, w, h) { return analyserCouleur(p, w, h, { hMin: 180, hMax: 248, sMin: 0.26, vMin: 0.16, vMax: 1.0 }, 'bleu'); } },
    { id: 'vert_article', famille: 'spectral', titre: 'Trouve un élément vert émeraude',
      mesure: function (p, w, h) { return analyserCouleur(p, w, h, { hMin: 75, hMax: 160, sMin: 0.25, vMin: 0.16, vMax: 1.0 }, 'vert'); } },
    { id: 'orange_article', famille: 'spectral', titre: 'Trouve un élément orange éclatant',
      mesure: function (p, w, h) { return analyserCouleur(p, w, h, { hMin: 16, hMax: 38, sMin: 0.35, vMin: 0.18, vMax: 1.0 }, 'orange'); } },
    { id: 'noir_profond', famille: 'spectral', titre: 'Trouve un élément noir profond',
      mesure: function (p, w, h) { return analyserNoirProfond(p, w, h); } },
    { id: 'blanc_argent', famille: 'spectral', titre: 'Trouve un élément blanc ou argenté',
      mesure: function (p, w, h) { return analyserBlancArgent(p, w, h); } },
    { id: 'violet_article', famille: 'spectral', titre: 'Trouve un élément violet ou mauve',
      mesure: function (p, w, h) { return analyserCouleur(p, w, h, { hMin: 265, hMax: 325, sMin: 0.28, vMin: 0.18, vMax: 1.0 }, 'violet'); } },
    { id: 'rose_article', famille: 'spectral', titre: 'Trouve un élément rose vif',
      mesure: function (p, w, h) { return analyserCouleur(p, w, h, { hMin: 325, hMax: 348, sMin: 0.30, vMin: 0.22, vMax: 1.0 }, 'rose'); } },
    { id: 'dore_or_article', famille: 'spectral', titre: 'Trouve un élément aux reflets dorés / or',
      mesure: function (p, w, h) { return analyserDoreOr(p, w, h); } },
    { id: 'arc_en_ciel', famille: 'spectral', titre: 'Trouve un élément multicolore ou arc-en-ciel',
      mesure: function (p, w, h) { return analyserArcEnCiel(p, w, h); } },

    /* --- 2. DÉTECTION DE FORMES GÉOMÉTRIQUES & OBJETS EN RAYON --- */
    { id: 'objet_rond', famille: 'forme', titre: 'Cherche un objet rond ou circulaire',
      mesure: function (p, w, h) { return analyserObjetRond(p, w, h); } },
    { id: 'forme_rectangulaire_livre', famille: 'forme', titre: 'Cherche un format rectangulaire vertical',
      mesure: function (p, w, h) { return analyserFormeRectanglePortrait(p, w, h); } },
    { id: 'forme_carree_vinyle', famille: 'forme', titre: 'Cherche un objet ou format carré',
      mesure: function (p, w, h) { return analyserFormeCarree(p, w, h); } },
    { id: 'objet_cylindrique', famille: 'forme', titre: 'Cherche un objet cylindrique',
      mesure: function (p, w, h) { return analyserObjetCylindrique(p, w, h); } },
    { id: 'ecran_allume', famille: 'forme', titre: 'Trouve un écran allumé',
      mesure: function (p, w, h) { return analyserEcranAllume(p, w, h); } },
    { id: 'motifs_rayures', famille: 'forme', titre: 'Cherche un motif à rayures',
      mesure: function (p, w, h) { return analyserMotifRayures(p, w, h); } },
    { id: 'touches_clavier', famille: 'forme', titre: 'Trouve un clavier ou des touches alignées',
      mesure: function (p, w, h) { return analyserTouchesClavier(p, w, h); } },
    { id: 'double_cercle_optique', famille: 'forme', titre: 'Cherche deux cercles côte à côte',
      mesure: function (p, w, h) { return analyserDoubleCercle(p, w, h); } },
    { id: 'forme_cube', famille: 'forme', titre: 'Cherche une boîte ou un objet cubique',
      mesure: function (p, w, h) { return analyserFormeCube(p, w, h); } },

    /* --- 3. TEXTE IMPRIMÉ NET (sans lecture : voir analyserTexteNet) --- */
    { id: 'texte_imprime', famille: 'texte', titre: 'Trouve un texte imprimé et photographie-le net en gros plan (titre, quatrième de couverture, étiquette)',
      mesure: function (p, w, h) { return analyserTexteNet(p, w, h, { minLignes: 2 }); } },
    { id: 'etiquette_prix', famille: 'texte', titre: 'Trouve une étiquette de prix et photographie-la nette, en entier',
      mesure: function (p, w, h) { return analyserEtiquettePrix(p, w, h); } }
  ];

  /* Chaque cible expose `analyser(pixels, w, h, canvas)` : contrôle de qualité
     puis mesure spécifique. L'exposition est contrôlée pour toutes ; la netteté
     n'est exigée que des TEXTES (traits fins qu'une photo bougée étale). Les
     formes ont leurs propres tests de contours, et une couverture unie n'a aucun
     détail à mesurer — ce n'est pas pour ça qu'elle est floue. */
  var CATALOGUE_DEFIS = CATALOGUE_BRUT.map(function (d) {
    var nettete = d.famille === 'texte';
    return {
      id: d.id, famille: d.famille, titre: d.titre,
      analyser: function (pixels, w, h, canvas, opts) {
        if (SEVERITE.qualite) {
          var q = verifierQualite(pixels, w, h, { nettete: nettete });
          if (q) return q;
        }
        return d.mesure(pixels, w, h, canvas, opts);
      }
    };
  });

  /* ================= ALGORITHMES D'ANALYSE CHROMATIQUE & VISION ================= */

  function rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var d = max - min;
    var h = 0, s = max === 0 ? 0 : d / max, v = max;
    if (max !== min) {
      switch (max) {
        case r: h = (g - b) / d + (g < b ? 6 : 0); break;
        case g: h = (b - r) / d + 2; break;
        case b: h = (r - g) / d + 4; break;
      }
      h *= 60;
    }
    return { h: h, s: s, v: v };
  }

  // Analyse spectrale HSV
  function analyserCouleur(pixels, w, h, filtre, nomCouleur) {
    var total = 0, match = 0, totalCoeur = 0, matchCoeur = 0;
    var cx = w / 2, cy = h / 2;
    var rayonZone = Math.min(w, h) * 0.40;
    var r2 = rayonZone * rayonZone;
    var rCoeur2 = Math.pow(Math.min(w, h) * 0.18, 2);   // cœur du viseur : la teinte doit y être aussi
    var sMin = filtre.sMin !== undefined ? filtre.sMin : 0.25;
    var vMin = filtre.vMin !== undefined ? filtre.vMin : 0.16;
    var vMax = filtre.vMax !== undefined ? filtre.vMax : 1.0;

    for (var y = 0; y < h; y += 3) {
      for (var x = 0; x < w; x += 3) {
        var dx = x - cx, dy = y - cy;
        var d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        if (d2 <= rCoeur2) totalCoeur++;
        var idx = (y * w + x) * 4;
        var r = pixels[idx], g = pixels[idx + 1], b = pixels[idx + 2];
        var hsv = rgbToHsv(r, g, b);

        total++;
        var okH = false;
        if (filtre.wraps) {
          okH = (hsv.h >= filtre.hMin || hsv.h <= filtre.hMax);
        } else {
          okH = (hsv.h >= filtre.hMin && hsv.h <= filtre.hMax);
        }
        if (okH && hsv.s >= sMin && hsv.v >= vMin && hsv.v <= vMax) {
          match++;
          if (d2 <= rCoeur2) matchCoeur++;
        }
      }
    }

    var pct = total > 0 ? Math.round((match / total) * 100) : 0;
    var pctCoeur = totalCoeur > 0 ? Math.round((matchCoeur / totalCoeur) * 100) : 0;
    var s = seuil(18);
    var sCoeur = Math.round(s * 0.8);

    if (pct >= s && pctCoeur >= sCoeur) {
      return {
        succes: true,
        score: pct,
        message: '🟢 Couleur ' + nomCouleur.toUpperCase() + ' détectée (' + pct + ' % du viseur, ' + pctCoeur + ' % au cœur) ! Cible validée.'
      };
    }
    if (pct >= s) {
      return {
        succes: false,
        score: pct,
        message: '⚠️ ' + nomCouleur.charAt(0).toUpperCase() + nomCouleur.slice(1) + ' présent (' + pct + ' %) mais pas au centre (' + pctCoeur + ' % au cœur, minimum ' + sCoeur + ' %). Centre l’objet dans le collimateur.'
      };
    }
    return {
      succes: false,
      score: pct,
      message: '⚠️ Couleur ' + nomCouleur + ' insuffisante (' + pct + ' % dans le viseur, minimum ' + s + ' %). Cadrez l’objet en plein centre.'
    };
  }

  // Noir profond
  function analyserNoirProfond(pixels, w, h) {
    var total = 0, sombre = 0;
    var cx = w / 2, cy = h / 2;
    var r2 = Math.pow(Math.min(w, h) * 0.38, 2);

    for (var y = 0; y < h; y += 3) {
      for (var x = 0; x < w; x += 3) {
        var dx = x - cx, dy = y - cy;
        if (dx * dx + dy * dy > r2) continue;
        var idx = (y * w + x) * 4;
        var lum = (0.299 * pixels[idx] + 0.587 * pixels[idx + 1] + 0.114 * pixels[idx + 2]) / 255;
        total++;
        if (lum < 0.22) sombre++;
      }
    }
    var pct = total > 0 ? Math.round((sombre / total) * 100) : 0;
    var s = seuil(40);
    if (pct >= s) {
      return {
        succes: true,
        score: pct,
        message: '🟢 Noir profond détecté (' + pct + ' % du viseur) ! Cible validée.'
      };
    }
    return {
      succes: false,
      score: pct,
      message: '⚠️ Densité sombre insuffisante (' + pct + ' % dans le viseur, minimum ' + s + ' %). Cadrez un élément noir au centre.'
    };
  }

  // Blanc / Argenté
  function analyserBlancArgent(pixels, w, h) {
    var total = 0, blanc = 0;
    var cx = w / 2, cy = h / 2;
    var r2 = Math.pow(Math.min(w, h) * 0.38, 2);

    for (var y = 0; y < h; y += 3) {
      for (var x = 0; x < w; x += 3) {
        var dx = x - cx, dy = y - cy;
        if (dx * dx + dy * dy > r2) continue;
        var idx = (y * w + x) * 4;
        var r = pixels[idx], g = pixels[idx + 1], b = pixels[idx + 2];
        var lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        var hsv = rgbToHsv(r, g, b);
        total++;
        if (lum > 0.72 && hsv.s < 0.22) blanc++;
      }
    }
    var pct = total > 0 ? Math.round((blanc / total) * 100) : 0;
    var s = seuil(35);
    if (pct >= s) {
      return {
        succes: true,
        score: pct,
        message: '🟢 Blanc / argenté détecté (' + pct + ' % du viseur) ! Cible validée.'
      };
    }
    return {
      succes: false,
      score: pct,
      message: '⚠️ Luminance blanche insuffisante (' + pct + ' % dans le viseur, minimum ' + s + ' %). Cadrez un élément blanc ou clair au centre.'
    };
  }

  // Écran allumé en rayon
  function analyserEcranAllume(pixels, w, h) {
    var total = 0, lumineux = 0;
    var cx = w / 2, cy = h / 2;
    var r2 = Math.pow(Math.min(w, h) * 0.35, 2);

    for (var y = 0; y < h; y += 3) {
      for (var x = 0; x < w; x += 3) {
        var dx = x - cx, dy = y - cy;
        if (dx * dx + dy * dy > r2) continue;
        var idx = (y * w + x) * 4;
        var lum = (0.299 * pixels[idx] + 0.587 * pixels[idx + 1] + 0.114 * pixels[idx + 2]) / 255;
        total++;
        if (lum > 0.65) lumineux++;
      }
    }
    var pct = total > 0 ? Math.round((lumineux / total) * 100) : 0;
    var s = seuil(32);
    if (pct >= s) {
      return {
        succes: true,
        score: pct,
        message: '🟢 Zone lumineuse d’écran détectée (' + pct + ' % du viseur) ! Cible validée.'
      };
    }
    return {
      succes: false,
      score: pct,
      message: '⚠️ Luminance d’écran non détectée (' + pct + ' % dans le viseur, minimum ' + s + ' %). Visez un écran allumé bien de face.'
    };
  }

  // Circularité
  function analyserObjetRond(pixels, w, h) {
    var cx = Math.floor(w / 2), cy = Math.floor(h / 2);
    var rayonTest = Math.min(w, h) * 0.32;
    var angles = 16, gradients = 0;
    for (var a = 0; a < angles; a++) {
      var rad = (a * 2 * Math.PI) / angles;
      var x1 = Math.floor(cx + (rayonTest * 0.7) * Math.cos(rad));
      var y1 = Math.floor(cy + (rayonTest * 0.7) * Math.sin(rad));
      var x2 = Math.floor(cx + (rayonTest * 1.1) * Math.cos(rad));
      var y2 = Math.floor(cy + (rayonTest * 1.1) * Math.sin(rad));
      if (x1 >= 0 && x1 < w && y1 >= 0 && y1 < h && x2 >= 0 && x2 < w && y2 >= 0 && y2 < h) {
        var i1 = (y1 * w + x1) * 4, i2 = (y2 * w + x2) * 4;
        var lum1 = (pixels[i1] + pixels[i1 + 1] + pixels[i1 + 2]) / 3;
        var lum2 = (pixels[i2] + pixels[i2 + 1] + pixels[i2 + 2]) / 3;
        if (Math.abs(lum1 - lum2) > 24) gradients++;
      }
    }
    var score = Math.round((gradients / angles) * 100);
    var s = seuil(45);
    if (score >= s) {
      return {
        succes: true,
        score: score,
        message: '🟢 Contours circulaires détectés (' + score + ' % des rayons du viseur) ! Forme ronde validée.'
      };
    }
    return {
      succes: false,
      score: score,
      message: '⚠️ Courbure circulaire insuffisante (' + score + ' %, minimum ' + s + ' %). Cadrez une forme ronde bien au centre.'
    };
  }

  // Format Rectangle Portrait (Livre / BD)
  function analyserFormeRectanglePortrait(pixels, w, h) {
    var cx = Math.floor(w / 2), cy = Math.floor(h / 2);
    var demiW = Math.floor(Math.min(w, h) * 0.28);
    var demiH = Math.floor(demiW * 1.45); // Ratio portrait ~1.45

    var bordsDetectes = 0;
    // Bords verticaux (gauche et droite)
    for (var step = -demiH; step <= demiH; step += Math.floor(demiH / 4)) {
      var y = cy + step;
      if (y >= 0 && y < h) {
        var xG1 = cx - demiW - 12, xG2 = cx - demiW + 12;
        var xD1 = cx + demiW - 12, xD2 = cx + demiW + 12;
        if (xG1 >= 0 && xD2 < w) {
          var lumG1 = (pixels[(y * w + xG1) * 4] + pixels[(y * w + xG1) * 4 + 1] + pixels[(y * w + xG1) * 4 + 2]) / 3;
          var lumG2 = (pixels[(y * w + xG2) * 4] + pixels[(y * w + xG2) * 4 + 1] + pixels[(y * w + xG2) * 4 + 2]) / 3;
          var lumD1 = (pixels[(y * w + xD1) * 4] + pixels[(y * w + xD1) * 4 + 1] + pixels[(y * w + xD1) * 4 + 2]) / 3;
          var lumD2 = (pixels[(y * w + xD2) * 4] + pixels[(y * w + xD2) * 4 + 1] + pixels[(y * w + xD2) * 4 + 2]) / 3;
          if (Math.abs(lumG1 - lumG2) > 22) bordsDetectes++;
          if (Math.abs(lumD1 - lumD2) > 22) bordsDetectes++;
        }
      }
    }
    var score = Math.round((bordsDetectes / 16) * 100);
    var s = seuil(40);
    if (score >= s) {
      return {
        succes: true,
        score: score,
        message: '🟢 Bords verticaux nets détectés (' + score + ' % de rectitude) ! Format portrait validé.'
      };
    }
    return {
      succes: false,
      score: score,
      message: '⚠️ Format rectangulaire non net (' + score + ' %, minimum ' + s + ' %). Cadrez une forme rectangulaire de face.'
    };
  }

  // Format Carré
  function analyserFormeCarree(pixels, w, h) {
    var cx = Math.floor(w / 2), cy = Math.floor(h / 2);
    var demiCote = Math.floor(Math.min(w, h) * 0.32);
    var coins = 0;
    var tests = [
      { x: cx - demiCote, y: cy - demiCote },
      { x: cx + demiCote, y: cy - demiCote },
      { x: cx - demiCote, y: cy + demiCote },
      { x: cx + demiCote, y: cy + demiCote }
    ];
    for (var i = 0; i < tests.length; i++) {
      var pt = tests[i];
      if (pt.x >= 15 && pt.x < w - 15 && pt.y >= 15 && pt.y < h - 15) {
        var iIn = (pt.y * w + pt.x) * 4;
        var iOut = ((pt.y + (pt.y > cy ? 12 : -12)) * w + (pt.x + (pt.x > cx ? 12 : -12))) * 4;
        var lumIn = (pixels[iIn] + pixels[iIn + 1] + pixels[iIn + 2]) / 3;
        var lumOut = (pixels[iOut] + pixels[iOut + 1] + pixels[iOut + 2]) / 3;
        if (Math.abs(lumIn - lumOut) > 20) coins++;
      }
    }
    var score = Math.round((coins / 4) * 100);
    var s = seuil(50);
    if (score >= s) {
      return {
        succes: true,
        score: score,
        message: '🟢 Coins nets détectés (' + coins + '/4) ! Format carré validé.'
      };
    }
    return {
      succes: false,
      score: score,
      message: '⚠️ Format carré non net (' + coins + '/4 coins, minimum ' + Math.ceil(s / 25) + '/4). Cadrez une forme carrée bien en face.'
    };
  }

  // Forme cylindrique
  function analyserObjetCylindrique(pixels, w, h) {
    var cx = Math.floor(w / 2), cy = Math.floor(h / 2);
    var demiW = Math.floor(Math.min(w, h) * 0.22);
    var demiH = Math.floor(Math.min(w, h) * 0.38);

    // Analyse du dégradé de réflexion horizontal typique du cylindre (arête brillante centrale)
    var profilValide = 0;
    for (var dy = -demiH; dy <= demiH; dy += Math.floor(demiH / 3)) {
      var y = cy + dy;
      if (y >= 0 && y < h) {
        var lumC = (pixels[(y * w + cx) * 4] + pixels[(y * w + cx) * 4 + 1] + pixels[(y * w + cx) * 4 + 2]) / 3;
        var lumG = (pixels[(y * w + (cx - demiW)) * 4] + pixels[(y * w + (cx - demiW)) * 4 + 1] + pixels[(y * w + (cx - demiW)) * 4 + 2]) / 3;
        var lumD = (pixels[(y * w + (cx + demiW)) * 4] + pixels[(y * w + (cx + demiW)) * 4 + 1] + pixels[(y * w + (cx + demiW)) * 4 + 2]) / 3;
        if (Math.abs(lumC - lumG) > 18 || Math.abs(lumC - lumD) > 18) profilValide++;
      }
    }
    var score = Math.round((profilValide / 7) * 100);
    var s = seuil(45);
    if (score >= s) {
      return {
        succes: true,
        score: score,
        message: '🟢 Dégradé vertical régulier détecté (' + score + ' % de profil) ! Forme cylindrique validée.'
      };
    }
    return {
      succes: false,
      score: score,
      message: '⚠️ Profil cylindrique non détecté (' + score + ' %, minimum ' + s + ' %). Cadrez une forme cylindrique verticalement.'
    };
  }

  // Motifs à rayures
  function analyserMotifRayures(pixels, w, h) {
    var cy = Math.floor(h / 2);
    var demiW = Math.floor(Math.min(w, h) * 0.35);
    var transitions = 0, lastBin = 0;
    for (var x = cx(w) - demiW; x <= cx(w) + demiW; x += 3) {
      var idx = (cy * w + x) * 4;
      var lum = (0.299 * pixels[idx] + 0.587 * pixels[idx + 1] + 0.114 * pixels[idx + 2]);
      var bin = lum > 128 ? 1 : 0;
      if (bin !== lastBin) transitions++;
      lastBin = bin;
    }
    var s = seuil(12);
    var score = Math.min(100, Math.round((transitions / (s * 1.5)) * 100));
    if (transitions >= s) {
      return {
        succes: true,
        score: score,
        message: '🟢 Alternance claire/sombre régulière détectée (' + transitions + ' franges) ! Motif rayé validé.'
      };
    }
    return {
      succes: false,
      score: score,
      message: '⚠️ Pas assez de rayures visibles (' + transitions + ' franges, minimum ' + s + '). Cadrez un article ou carnet rayé.'
    };
  }
  function cx(w) { return Math.floor(w / 2); }

  // Doré / Or scintillant (Tranches de beaux livres, dorures, éditions collector)
  function analyserDoreOr(pixels, w, h) {
    var total = 0, doreCount = 0;
    var cx0 = Math.floor(w / 2), cy0 = Math.floor(h / 2);
    var rayon = Math.floor(Math.min(w, h) * 0.30);

    for (var dy = -rayon; dy <= rayon; dy += 3) {
      for (var dx = -rayon; dx <= rayon; dx += 3) {
        if (dx * dx + dy * dy <= rayon * rayon) {
          var x = cx0 + dx, y = cy0 + dy;
          if (x >= 0 && x < w && y >= 0 && y < h) {
            var idx = (y * w + x) * 4;
            var r = pixels[idx], g = pixels[idx + 1], b = pixels[idx + 2];
            var hsv = rgbToHsv(r, g, b);
            if (hsv.h >= 36 && hsv.h <= 56 && hsv.s >= 0.28 && hsv.s <= 0.88 && hsv.v >= 0.38 && r > g && g > b) {
              doreCount++;
            }
            total++;
          }
        }
      }
    }
    var ratio = total > 0 ? (doreCount / total) : 0;
    var score = Math.min(100, Math.round(ratio * 380));
    var s = seuil(40);
    if (score >= s) {
      return {
        succes: true,
        score: score,
        message: '🟢 Reflets dorés détectés (' + score + ' %) ! Cible validée.'
      };
    }
    return {
      succes: false,
      score: score,
      message: '⚠️ Reflets or / dorures insuffisants (' + score + ' %, minimum ' + s + ' %). Visez un élément doré au centre.'
    };
  }

  // Alignement de touches
  function analyserTouchesClavier(pixels, w, h) {
    var cx0 = Math.floor(w / 2), cy0 = Math.floor(h / 2);
    var demi = Math.floor(Math.min(w, h) * 0.32);
    var transX = 0, transY = 0;

    for (var dy = -demi; dy <= demi; dy += Math.floor(demi / 2)) {
      var y = cy0 + dy, lastBin = 0;
      for (var x = cx0 - demi; x <= cx0 + demi; x += 4) {
        var idx = (y * w + x) * 4;
        var lum = (pixels[idx] * 0.299 + pixels[idx + 1] * 0.587 + pixels[idx + 2] * 0.114);
        var bin = lum > 115 ? 1 : 0;
        if (bin !== lastBin) transX++;
        lastBin = bin;
      }
    }
    for (var dx = -demi; dx <= demi; dx += Math.floor(demi / 2)) {
      var xC = cx0 + dx, lastBinY = 0;
      for (var yC = cy0 - demi; yC <= cy0 + demi; yC += 4) {
        var idxY = (yC * w + xC) * 4;
        var lumY = (pixels[idxY] * 0.299 + pixels[idxY + 1] * 0.587 + pixels[idxY + 2] * 0.114);
        var binY = lumY > 115 ? 1 : 0;
        if (binY !== lastBinY) transY++;
        lastBinY = binY;
      }
    }
    var totalTrans = transX + transY;
    var s = seuil(24);
    var score = Math.min(100, Math.round((totalTrans / (s * 2)) * 100));
    if (totalTrans >= s) {
      return {
        succes: true,
        score: score,
        message: '🟢 Grille régulière détectée (' + totalTrans + ' arêtes) ! Touches alignées validées.'
      };
    }
    return {
      succes: false,
      score: score,
      message: '⚠️ Motif de touches non net (' + totalTrans + ' arêtes, minimum ' + s + '). Rapprochez-vous et cadrez l’alignement de touches.'
    };
  }

  // Évaluation de courbure circulaire
  function testerCercleGradient(pixels, w, h, cx0, cy0, rayon) {
    var angles = 12, grad = 0;
    for (var a = 0; a < angles; a++) {
      var rad = (a * 2 * Math.PI) / angles;
      var x1 = Math.floor(cx0 + (rayon * 0.72) * Math.cos(rad));
      var y1 = Math.floor(cy0 + (rayon * 0.72) * Math.sin(rad));
      var x2 = Math.floor(cx0 + (rayon * 1.15) * Math.cos(rad));
      var y2 = Math.floor(cy0 + (rayon * 1.15) * Math.sin(rad));
      if (x1 >= 0 && x1 < w && y1 >= 0 && y1 < h && x2 >= 0 && x2 < w && y2 >= 0 && y2 < h) {
        var i1 = (y1 * w + x1) * 4, i2 = (y2 * w + x2) * 4;
        var lum1 = (pixels[i1] + pixels[i1 + 1] + pixels[i1 + 2]) / 3;
        var lum2 = (pixels[i2] + pixels[i2 + 1] + pixels[i2 + 2]) / 3;
        if (Math.abs(lum1 - lum2) > 20) grad++;
      }
    }
    return grad;
  }

  // Double cercle
  function analyserDoubleCercle(pixels, w, h) {
    var cx0 = Math.floor(w / 2), cy0 = Math.floor(h / 2);
    var r = Math.floor(Math.min(w, h) * 0.18);
    var offset = Math.floor(Math.min(w, h) * 0.22);

    var gArc = testerCercleGradient(pixels, w, h, cx0 - offset, cy0, r);
    var dArc = testerCercleGradient(pixels, w, h, cx0 + offset, cy0, r);
    var cArc1 = testerCercleGradient(pixels, w, h, cx0, cy0, r);
    var cArc2 = testerCercleGradient(pixels, w, h, cx0, cy0, Math.floor(r * 1.55));

    var scoreDual = Math.round(((gArc + dArc) / 24) * 100);
    var scoreConcentric = Math.round(((cArc1 + cArc2) / 24) * 100);
    var score = Math.max(scoreDual, scoreConcentric);
    var s = seuil(40);

    if (score >= s) {
      return {
        succes: true,
        score: score,
        message: '🟢 Deux courbures circulaires détectées (' + score + ' %) ! Double cercle validé.'
      };
    }
    return {
      succes: false,
      score: score,
      message: '⚠️ Cercles non nets (' + score + ' %, minimum ' + s + ' %). Cadrez une double forme circulaire bien en face.'
    };
  }

  // Helper calcul de luminance d'un pixel (sécurisé hors-limites)
  function lumAt(pixels, w, h, x, y) {
    if (x < 0 || x >= w || y < 0 || y >= h) return 0;
    var idx = (y * w + x) * 4;
    return (pixels[idx] * 0.299 + pixels[idx + 1] * 0.587 + pixels[idx + 2] * 0.114);
  }

  // Objet multicolore ou arc-en-ciel (forte diversité chromatique à travers les teintes du spectre)
  function analyserArcEnCiel(pixels, w, h) {
    var step = 4;
    var secteurs = [0, 0, 0, 0, 0, 0]; // 6 secteurs de teinte : Rouge, Jaune, Vert, Cyan, Bleu, Magenta/Violet
    var pixelsColores = 0;
    var totalEchantillons = 0;

    for (var y = Math.floor(h * 0.15); y < Math.floor(h * 0.85); y += step) {
      for (var x = Math.floor(w * 0.15); x < Math.floor(w * 0.85); x += step) {
        var idx = (y * w + x) * 4;
        var r = pixels[idx], g = pixels[idx + 1], b = pixels[idx + 2];
        var hsv = rgbToHsv(r, g, b);
        totalEchantillons++;

        // Pixel saturé et lumineux
        if (hsv.s >= 0.25 && hsv.v >= 0.20 && hsv.v <= 1.0) {
          pixelsColores++;
          var hue = hsv.h;
          if (hue >= 345 || hue < 25) {
            secteurs[0]++; // Rouge / Orange vif
          } else if (hue >= 25 && hue < 70) {
            secteurs[1]++; // Jaune / Ambré
          } else if (hue >= 70 && hue < 165) {
            secteurs[2]++; // Vert
          } else if (hue >= 165 && hue < 210) {
            secteurs[3]++; // Cyan / Bleu ciel
          } else if (hue >= 210 && hue < 265) {
            secteurs[4]++; // Bleu roi / outremer
          } else {
            secteurs[5]++; // Violet / Mauve / Magenta
          }
        }
      }
    }

    var seuilSecteur = Math.max(8, Math.floor(pixelsColores * 0.04));
    var teintesActives = 0;
    for (var s = 0; s < 6; s++) {
      if (secteurs[s] >= seuilSecteur) {
        teintesActives++;
      }
    }

    var ratioColores = totalEchantillons > 0 ? (pixelsColores / totalEchantillons) : 0;
    var score = Math.min(100, Math.round((teintesActives / 5) * 60 + (Math.min(ratioColores, 0.6) / 0.6) * 40));

    var s = seuil(42);
    if (teintesActives >= 4 && score >= s) {
      return {
        succes: true,
        score: score,
        message: '🟢 Palette multicolore détectée (' + teintesActives + ' teintes vives) ! Cible validée.'
      };
    }
    return {
      succes: false,
      score: score,
      message: '⚠️ Diversité chromatique insuffisante (' + teintesActives + '/6 teintes vives, minimum 4 ; score ' + score + ' %, minimum ' + s + ' %). Cadrez un objet, livre ou emballage aux multiples couleurs vives.'
    };
  }

  // Boîte cubique ou coffret volumique (jeux de société, figurines Funko Pop, coffrets)
  function analyserFormeCube(pixels, w, h) {
    var cx = Math.floor(w / 2), cy = Math.floor(h / 2);
    var demi = Math.floor(Math.min(w, h) * 0.28);
    var coinsDetectes = 0;
    var aretesDetectees = 0;

    // 1. Détection des 4 coins d'une face carrée / cubique
    var coins = [
      { x: cx - demi, y: cy - demi },
      { x: cx + demi, y: cy - demi },
      { x: cx - demi, y: cy + demi },
      { x: cx + demi, y: cy + demi }
    ];
    for (var i = 0; i < coins.length; i++) {
      var pt = coins[i];
      var lumIn = lumAt(pixels, w, h, pt.x, pt.y);
      var offsetX = pt.x > cx ? 14 : -14;
      var offsetY = pt.y > cy ? 14 : -14;
      var lumOut = lumAt(pixels, w, h, pt.x + offsetX, pt.y + offsetY);
      if (Math.abs(lumIn - lumOut) > 18) {
        coinsDetectes++;
      }
    }

    // 2. Détection de volume / arêtes 3D (différence de luminosité entre faces)
    var lumCentre = lumAt(pixels, w, h, cx, cy);
    var lumHaut = lumAt(pixels, w, h, cx, cy - Math.floor(demi * 0.6));
    var lumBas = lumAt(pixels, w, h, cx, cy + Math.floor(demi * 0.6));
    var lumGauche = lumAt(pixels, w, h, cx - Math.floor(demi * 0.6), cy);
    var lumDroite = lumAt(pixels, w, h, cx + Math.floor(demi * 0.6), cy);

    if (Math.abs(lumHaut - lumBas) > 16 || Math.abs(lumGauche - lumDroite) > 16 || Math.abs(lumCentre - lumHaut) > 16) {
      aretesDetectees++;
    }

    // Bords verticaux et horizontaux équilibrés (format 1:1)
    var diffG = Math.abs(lumAt(pixels, w, h, cx - demi - 10, cy) - lumAt(pixels, w, h, cx - demi + 10, cy));
    var diffD = Math.abs(lumAt(pixels, w, h, cx + demi - 10, cy) - lumAt(pixels, w, h, cx + demi + 10, cy));
    var diffH = Math.abs(lumAt(pixels, w, h, cx, cy - demi - 10) - lumAt(pixels, w, h, cx, cy - demi + 10));
    var diffB = Math.abs(lumAt(pixels, w, h, cx, cy + demi - 10) - lumAt(pixels, w, h, cx, cy + demi + 10));

    if (diffG > 18) aretesDetectees++;
    if (diffD > 18) aretesDetectees++;
    if (diffH > 18) aretesDetectees++;
    if (diffB > 18) aretesDetectees++;

    var score = Math.min(100, Math.round((coinsDetectes / 4) * 50 + (aretesDetectees / 5) * 50));
    var s = seuil(40);
    if (score >= s && coinsDetectes >= 2 && aretesDetectees >= 2) {
      return {
        succes: true,
        score: score,
        message: '🟢 Volume cubique détecté (' + coinsDetectes + '/4 coins, ' + aretesDetectees + '/5 arêtes) ! Forme cubique validée.'
      };
    }
    return {
      succes: false,
      score: score,
      message: '⚠️ Forme cubique non nette (' + score + ' %, minimum ' + s + ' % avec 2 coins et 2 arêtes). Cadrez une boîte de face ou de trois-quarts.'
    };
  }

  /* ================= CONTRÔLE DE QUALITÉ DE L'ÉCHANTILLON =================
     La netteté (variance du Laplacien du cœur) est calibrée sur images
     synthétiques 640×480 : texte net ≈ 0,32 ; flou 3 px ≈ 0,04 ; flou 6 px ≈ 0,008 ;
     flou 10 px ≈ 0,0025 ; bruit de capteur seul ≈ 0,0007. Seuil 0,015 : on tolère
     un léger flou, on refuse au-delà de ~5 px (≈ 10 px en 1280 de large). */
  var QUALITE = {
    rayon: 0.40,        // disque central analysé (× côté le plus court de l'image)
    pas: 2,             // pas d'échantillonnage (px)
    ecartLap: 4,        // écart (px) du Laplacien : netteté à l'échelle du trait de texte
    netteteMin: 0.015,  // variance du Laplacien en dessous de laquelle l'image est « molle »
    lumMin: 0.04,       // luminance moyenne du cœur : objectif masqué / pièce noire en dessous
    lumMax: 0.985       // surexposition totale (reflet direct, lampe) au-dessus
  };

  function echec(message, score) {
    return { succes: false, score: score || 0, message: message };
  }

  /* Renvoie null si l'échantillon est exploitable, sinon le résultat d'échec.
     opts.nettete : exiger des contours nets (textes, formes) — une photo bougée
     ou un aplat sans détail est refusé ici, avant toute comparaison à la cible. */
  function verifierQualite(pixels, w, h, opts) {
    opts = opts || {};
    var m = mesurerQualite(pixels, w, h, !!opts.nettete);
    if (!m || m.n < 50) return null;
    if (m.moy < QUALITE.lumMin) return echec('⚠️ Image trop sombre : retire ce qui couvre l’objectif ou vise une zone éclairée.', Math.round(m.moy * 100));
    if (m.moy > QUALITE.lumMax) return echec('⚠️ Image surexposée : évite les reflets directs et les lampes.', Math.round(m.moy * 100));
    if (opts.nettete && m.variance < QUALITE.netteteMin) {
      return echec('⚠️ Photo molle (floue, bougée ou sans détail) : immobilise l’appareil, rapproche-toi ou active le Gros plan.', Math.round(m.variance * 10000));
    }
    return null;
  }

  /* Mesure brute du cœur du viseur : luminance moyenne et, si demandé, variance
     du Laplacien (netteté). Sert aussi aux tests Node (calibration des seuils). */
  function mesurerQualite(pixels, w, h, nettete) {
    var cx = Math.floor(w / 2), cy = Math.floor(h / 2);
    var R = Math.floor(Math.min(w, h) * QUALITE.rayon);
    var pas = QUALITE.pas, e = QUALITE.ecartLap;
    function lum(x, y) {
      var k = (y * w + x) * 4;
      return (0.299 * pixels[k] + 0.587 * pixels[k + 1] + 0.114 * pixels[k + 2]) / 255;
    }
    /* Luminance moyennée sur 2×2 px : étouffe le bruit du capteur, garde les contours. */
    function lum2(x, y) {
      return (lum(x, y) + lum(x + 1, y) + lum(x, y + 1) + lum(x + 1, y + 1)) / 4;
    }
    var somme = 0, n = 0, sommeLap = 0, sommeLap2 = 0;
    for (var y = cy - R + e; y <= cy + R - e - 1; y += pas) {
      for (var x = cx - R + e; x <= cx + R - e - 1; x += pas) {
        var dx = x - cx, dy = y - cy;
        if (dx * dx + dy * dy > R * R) continue;
        var l = lum2(x, y);
        somme += l; n++;
        if (nettete) {
          var lap = 4 * l - lum2(x - e, y) - lum2(x + e, y) - lum2(x, y - e) - lum2(x, y + e);
          sommeLap += lap; sommeLap2 += lap * lap;
        }
      }
    }
    if (!n) return null;
    var mLap = sommeLap / n;
    return { n: n, moy: somme / n, variance: sommeLap2 / n - mLap * mLap };
  }

  /* ================= TEXTE IMPRIMÉ NET — SANS LECTURE =================
     Le moteur ne lit AUCUN mot (aucun OCR embarqué : trop lourd pour une PWA
     hors ligne, et l'ancien comptage de transitions validait n'importe quelle
     photo texturée). Il vérifie que le viseur contient de la typographie
     imprimée nette, à partir de quatre signatures mesurables (seuils calibrés
     sur de vraies polices rendues en 640×480 : DejaVu Sans / Serif / Mono,
     pages de livre, jaquette, étiquette de prix) :
       1. deux populations de luminance bien séparées (fond / encre) — critère d'Otsu ;
       2. des traits FINS : longueur médiane des pleins (segments d'encre) et des
          creux (segments de fond ENTRE deux pleins) faible devant le viseur ;
       3. des IRRÉGULARITÉS : les longueurs de pleins varient beaucoup (des lettres),
          contrairement à un motif rayé ou une grille de touches régulière ;
       4. des LIGNES : la densité de transitions varie d'une rangée à l'autre
          (lignes de texte séparées par des interlignes presque vides).
     Rien ne prouve le MOT photographié : les intitulés de cibles ne le promettent plus. */
  var TEXTE = {
    rayon: 0.40,           // disque central analysé (× côté le plus court)
    classes: 64,           // classes de l'histogramme de luminance
    separationMin: 0.55,   // η d'Otsu : part de la variance expliquée par la séparation fond / encre
    contrasteMin: 0.30,    // écart de luminance entre le fond et l'encre (0–1)
    encreMin: 0.015,       // part minimale de la population minoritaire (l'encre) dans le viseur
    encreMax: 0.48,        // au-delà : deux aplats, pas du texte
    traitMax: 0.12,        // longueur médiane d'un plein, en fraction du diamètre du viseur
    creuxMax: 0.30,        // longueur médiane d'un creux
    irregulariteMin: 0.25, // écart-type / moyenne des longueurs de pleins, par rangée (vraies polices 0,37–0,42 ; grille 0 ; tranches 0,07)
    transitionsMin: 60     // transitions encre/fond sur tout le viseur (sinon : trop peu de texte)
  };

  function echecTexte(raison, valeur, stats) {
    var m = {
      population: '⚠️ Pas de texte imprimé net au viseur (fond et encre mal séparés, ' + valeur + ' %). Cadre un titre, une étiquette ou une page de face, en gros plan.',
      contraste: '⚠️ Contraste insuffisant entre le texte et son fond (' + valeur + ' %). Cherche un texte plus sombre sur fond clair (ou l’inverse).',
      encre: '⚠️ Part de texte dans le viseur inadaptée (' + valeur + ' %) : rapproche-toi du texte ou vise un passage plus aéré.',
      traits: '⚠️ Marques trop épaisses pour de la typographie (traits de ' + valeur + ' % du viseur) : vise du texte imprimé, pas un logo ni un aplat.',
      creux: '⚠️ Trop d’espace entre les caractères visés (' + valeur + ' % du viseur) : rapproche-toi ou vise un passage plus dense.',
      irregularite: '⚠️ Motif trop régulier pour du texte (rayures, grille, touches…) : vise de la typographie imprimée.',
      lignes: '⚠️ Une seule ligne de texte détectée : cadre au moins deux lignes (titre et auteur, étiquette complète…).',
      transitions: '⚠️ Trop peu de texte dans le viseur (' + valeur + ' transitions) : rapproche-toi ou active le Gros plan.'
    };
    var r = echec(m[raison] || m.population, 0);
    if (stats) r.stats = stats;
    return r;
  }

  function mediane(t) {
    if (!t.length) return 0;
    var c = t.slice().sort(function (a, b) { return a - b; });
    return c[Math.floor(c.length / 2)];
  }

  function analyserTexteNet(pixels, w, h, options) {
    options = options || {};
    var minLignes = options.minLignes || 2;
    var cx = Math.floor(w / 2), cy = Math.floor(h / 2);
    var R = Math.floor(Math.min(w, h) * TEXTE.rayon);
    var D = 2 * R;
    var pas = Math.max(1, Math.round(Math.min(w, h) / 240));
    var NC = TEXTE.classes;
    var stats = {};
    var hist = [], i;
    for (i = 0; i < NC; i++) hist.push(0);
    var total = 0;

    function lum(x, y) {
      var k = (y * w + x) * 4;
      return (0.299 * pixels[k] + 0.587 * pixels[k + 1] + 0.114 * pixels[k + 2]) / 255;
    }

    /* 1. Histogramme de luminance du disque central, puis séparation fond / encre (Otsu). */
    for (var dy = -R; dy <= R; dy += pas) {
      for (var dx = -R; dx <= R; dx += pas) {
        if (dx * dx + dy * dy > R * R) continue;
        var x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        hist[Math.min(NC - 1, Math.floor(lum(x, y) * NC))]++;
        total++;
      }
    }
    if (total < 100) return echecTexte('transitions', 0);

    var somme = 0;
    for (i = 0; i < NC; i++) somme += i * hist[i];
    var moy = somme / total, varT = 0;
    for (i = 0; i < NC; i++) varT += hist[i] * (i - moy) * (i - moy);
    varT /= total;

    var cum = 0, cumPond = 0, meilleur = -1, t = 0;
    for (var c = 0; c < NC - 1; c++) {
      cum += hist[c];
      if (!cum) continue;
      var reste = total - cum;
      if (!reste) break;
      cumPond += c * hist[c];
      var mB = cumPond / cum, mF = (somme - cumPond) / reste;
      var entre = cum * reste * (mB - mF) * (mB - mF);
      if (entre > meilleur) { meilleur = entre; t = c; }
    }
    var pSombre = 0, pondSombre = 0;
    for (i = 0; i <= t; i++) { pSombre += hist[i]; pondSombre += i * hist[i]; }
    var mSombre = pondSombre / Math.max(1, pSombre);
    var mClair = (somme - pondSombre) / Math.max(1, total - pSombre);
    var eta = varT > 0 ? (meilleur / (total * total)) / varT : 0;
    var contraste = (mClair - mSombre) / NC;
    var partEncre = Math.min(pSombre, total - pSombre) / total;
    var encreSombre = pSombre <= total - pSombre;   // l'encre est la population minoritaire
    var frontiere = (t + 0.5) / NC;
    stats.separation = Math.round(eta * 100);
    stats.contraste = Math.round(contraste * 100);
    stats.partEncre = Math.round(partEncre * 100);

    if (eta < TEXTE.separationMin) return echecTexte('population', Math.round(eta * 100), stats);
    if (contraste < TEXTE.contrasteMin) return echecTexte('contraste', Math.round(contraste * 100), stats);
    if (partEncre < TEXTE.encreMin || partEncre > TEXTE.encreMax) return echecTexte('encre', Math.round(partEncre * 100), stats);

    /* 2–4. Profil ligne à ligne : pleins, creux, transitions, lignes de texte.
       Pour chaque rangée du disque on relève la suite alternée pleins / creux ;
       les deux segments des extrémités (marges, ou lettres coupées par le bord du
       viseur) sont écartés : ils ne disent rien de la typographie. */
    var traits = [], creux = [], transitionsParLigne = [], cvsLigne = [];
    var pasY = Math.max(1, Math.round(pas * 0.6));
    var totalTransitions = 0;
    function estEncre(l) { return encreSombre ? l < frontiere : l >= frontiere; }

    for (var ry = -R; ry <= R; ry += pasY) {
      var yL = cy + ry;
      if (yL < 0 || yL >= h) continue;
      var demi = Math.floor(Math.sqrt(Math.max(0, R * R - ry * ry)));
      var precedent = null, longueur = 0;
      var series = [];
      for (var rx = -demi; rx <= demi; rx++) {
        var xL = cx + rx;
        if (xL < 0 || xL >= w) continue;
        var encre = estEncre(lum(xL, yL));
        if (precedent === null) { precedent = encre; longueur = 1; }
        else if (encre === precedent) { longueur++; }
        else { series.push({ encre: precedent, n: longueur }); precedent = encre; longueur = 1; }
      }
      if (precedent !== null) series.push({ encre: precedent, n: longueur });
      if (series.length > 2) { series.shift(); series.pop(); } else { series = []; }

      var trans = Math.max(0, series.length - 1);
      var pleinsLigne = [];
      for (var q = 0; q < series.length; q++) {
        if (series[q].encre) { traits.push(series[q].n); pleinsLigne.push(series[q].n); }
        else creux.push(series[q].n);
      }
      /* Irrégularité PROPRE à la rangée : des lettres ont des pleins de largeurs
         variées ; des touches, des rayures ou des briques alignées, non. */
      if (pleinsLigne.length >= 3) {
        var mL = 0, u;
        for (u = 0; u < pleinsLigne.length; u++) mL += pleinsLigne[u];
        mL /= pleinsLigne.length;
        var eL = 0;
        for (u = 0; u < pleinsLigne.length; u++) { var dL = pleinsLigne[u] - mL; eL += dL * dL; }
        eL = Math.sqrt(eL / pleinsLigne.length);
        cvsLigne.push(mL > 0 ? eL / mL : 0);
      }
      transitionsParLigne.push(trans);
      totalTransitions += trans;
    }

    stats.transitions = totalTransitions;
    if (totalTransitions < TEXTE.transitionsMin) return echecTexte('transitions', totalTransitions, stats);
    if (!traits.length) return echecTexte('transitions', totalTransitions, stats);

    var medTrait = mediane(traits), medCreux = mediane(creux);
    stats.traitPct = Math.round((medTrait / D) * 100);
    stats.creuxPct = medCreux ? Math.round((medCreux / D) * 100) : 0;
    if (medTrait > TEXTE.traitMax * D) return echecTexte('traits', stats.traitPct, stats);
    if (medCreux > TEXTE.creuxMax * D) return echecTexte('creux', stats.creuxPct, stats);

    var irregularite;
    if (cvsLigne.length >= 5) {
      irregularite = mediane(cvsLigne);
    } else {
      var moyT = 0, k;
      for (k = 0; k < traits.length; k++) moyT += traits[k];
      moyT /= traits.length;
      var ecT = 0;
      for (k = 0; k < traits.length; k++) { var dT = traits[k] - moyT; ecT += dT * dT; }
      ecT = Math.sqrt(ecT / traits.length);
      irregularite = moyT > 0 ? ecT / moyT : 0;
    }
    stats.irregularite = Math.round(irregularite * 100);
    if (irregularite < TEXTE.irregulariteMin) return echecTexte('irregularite', stats.irregularite, stats);

    /* Lignes : bandes de rangées « avec texte » (≥ 2 transitions) séparées par des
       rangées presque vides (≤ 1 transition : interlignes). */
    var lignes = 0, dansLigne = false, k2;
    for (k2 = 0; k2 < transitionsParLigne.length; k2++) {
      var actif = transitionsParLigne[k2] >= 2;
      if (actif && !dansLigne) lignes++;
      dansLigne = actif;
    }
    stats.lignes = lignes;
    if (lignes < minLignes) return echecTexte('lignes', lignes, stats);

    return {
      succes: true,
      score: Math.round(eta * 100),
      message: '🟢 Texte imprimé net capturé (séparation fond/encre ' + Math.round(eta * 100) + ' %, ' + lignes + ' ligne' + (lignes > 1 ? 's' : '') + ', traits de ' + stats.traitPct + ' % du viseur) ! Cible validée.',
      stats: stats
    };
  }

  /* Étiquette de prix : du texte net (une ligne suffit) DANS un rectangle
     délimité — la couleur de l'étiquette (médiane du tout petit disque central :
     le matelot la vise) s'interrompt sur au moins 3 côtés (gauche, droite, haut,
     bas) entre 12 % et 48 % du côté court depuis le centre. Une page ouverte qui
     remplit tout le cadre n'a pas de bord : c'est « texte », pas « étiquette ». */
  function analyserEtiquettePrix(pixels, w, h) {
    var base = analyserTexteNet(pixels, w, h, { minLignes: 1 });
    if (!base.succes) return base;
    var cx = Math.floor(w / 2), cy = Math.floor(h / 2), court = Math.min(w, h);
    var pasD = Math.max(1, Math.round(court / 100));
    function lum(x, y) {
      if (x < 0 || y < 0 || x >= w || y >= h) return -1;
      var k = (y * w + x) * 4;
      return (0.299 * pixels[k] + 0.587 * pixels[k + 1] + 0.114 * pixels[k + 2]) / 255;
    }
    var rc = Math.max(3, Math.round(court * 0.05)), echantillon = [];
    for (var yy = cy - rc; yy <= cy + rc; yy += 2) {
      for (var xx = cx - rc; xx <= cx + rc; xx += 2) {
        if ((xx - cx) * (xx - cx) + (yy - cy) * (yy - cy) <= rc * rc) echantillon.push(lum(xx, yy));
      }
    }
    var lumEtiquette = mediane(echantillon);
    function surEtiquette(x, y) { return Math.abs(lum(x, y) - lumEtiquette) < 0.15; }
    /* Un bord est trouvé quand 3 pas successifs quittent la couleur de l'étiquette
       (les lettres, elles, sont fines : on les traverse sans conclure). */
    var dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    var dec = Math.round(court * 0.08);
    var cotes = 0;
    for (var d = 0; d < dirs.length; d++) {
      var suite = 0, trouve = false;
      for (var dist = Math.round(court * 0.12); dist <= Math.round(court * 0.48); dist += pasD) {
        var hors = 0;
        for (var o = -1; o <= 1; o++) {
          var x = cx + dirs[d][0] * dist + (dirs[d][0] === 0 ? o * dec : 0);
          var y = cy + dirs[d][1] * dist + (dirs[d][1] === 0 ? o * dec : 0);
          if (!surEtiquette(x, y)) hors++;
        }
        if (hors >= 2) { suite++; if (suite >= 3) { trouve = true; break; } }
        else { suite = 0; }
      }
      if (trouve) cotes++;
    }
    if (cotes < 3) {
      return echec('⚠️ Texte net, mais pas d’étiquette délimitée (' + cotes + '/4 bords) : recule un peu pour voir tout le pourtour de l’étiquette de prix.', base.score);
    }
    return {
      succes: true,
      score: base.score,
      message: '🟢 Étiquette délimitée (' + cotes + '/4 bords) avec texte net capturée ! Cible validée.'
    };
  }

  /* ================= SÉRIES ALÉATOIRES DE 5 CIBLES PAR ÉQUIPE ================= */

  var LABELS_COURTS = {
    jaune_article: 'Jaune',
    rouge_article: 'Rouge',
    bleu_article: 'Bleu océan',
    vert_article: 'Vert émeraude',
    orange_article: 'Orange éclatant',
    noir_profond: 'Noir profond',
    blanc_argent: 'Blanc / argenté',
    violet_article: 'Violet / mauve',
    rose_article: 'Rose vif',
    dore_or_article: 'Doré / or',
    arc_en_ciel: 'Multicolore / arc-en-ciel',
    objet_rond: 'Objet rond',
    forme_rectangulaire_livre: 'Format rectangle',
    forme_carree_vinyle: 'Format carré',
    objet_cylindrique: 'Objet cylindrique',
    ecran_allume: 'Écran allumé',
    motifs_rayures: 'Rayures',
    touches_clavier: 'Clavier / touches',
    double_cercle_optique: 'Deux cercles',
    forme_cube: 'Objet cubique',
    texte_imprime: 'Texte net',
    etiquette_prix: 'Étiquette de prix'
  };

  function formaterCibles(liste) {
    return (liste || []).map(function (d, i) {
      return {
        id: d.id,
        num: i + 1,
        titre: d.titre,
        court: LABELS_COURTS[d.id] || d.titre || d.id,
        famille: d.famille
      };
    });
  }

  function sauvegarderEtatEquipe(equipeCode, serie, indexActuel, changementUtilise) {
    if (!equipeCode) return;
    var ciblesFormattees = formaterCibles(serie);
    try {
      localStorage.setItem('nautilusP3Cibles:' + equipeCode, JSON.stringify(ciblesFormattees));
      localStorage.setItem('nautilusP3Index:' + equipeCode, String(indexActuel || 0));
    } catch (e) {}

    try {
      window.dispatchEvent(new CustomEvent('nautilus:p3-cibles-change', {
        detail: { equipe: equipeCode, cibles: ciblesFormattees, indexActuel: indexActuel }
      }));
    } catch (e) {}

    try {
      if (window.NautilusBlocages && window.NautilusBlocages.db) {
        window.NautilusBlocages.db().then(function (x) {
          var docRef = x.fs.doc(x.db, 'teams', equipeCode);
          x.fs.setDoc(docRef, {
            photoDefi: {
              cibles: ciblesFormattees,
              indexActuel: indexActuel,
              changementUtilise: !!changementUtilise,
              misAJourLe: new Date().toISOString()
            }
          }, { merge: true }).catch(function () {});
        }).catch(function () {});
      }
    } catch (e) {}
  }

  function getCiblesEquipe(equipeCode) {
    if (!equipeCode) equipeCode = 'NEMO';
    equipeCode = String(equipeCode).trim().toUpperCase();

    try {
      var raw = localStorage.getItem('nautilusP3Cibles:' + equipeCode);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length === NB_CIBLES_PAR_PARTIE) {
          return parsed;
        }
      }
    } catch (e) {}

    var serie = genererSerieUnique(equipeCode);
    var ciblesFormattees = formaterCibles(serie);
    try {
      localStorage.setItem('nautilusP3Cibles:' + equipeCode, JSON.stringify(ciblesFormattees));
    } catch (e) {}
    return ciblesFormattees;
  }

  function getHistorique() {
    try {
      var raw = localStorage.getItem(CLE_HISTORIQUE_SERIES);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function enregistrerHistorique(serieIds) {
    try {
      var hist = getHistorique();
      hist.push(serieIds.join('+'));
      if (hist.length > 80) hist = hist.slice(-80);
      localStorage.setItem(CLE_HISTORIQUE_SERIES, JSON.stringify(hist));
    } catch (e) {}
  }

  // Tirage au sort de 5 cibles aléatoires et uniques
  function genererSerieUnique(equipeCode) {
    var hist = getHistorique();
    var pool = CATALOGUE_DEFIS.slice();
    var maxTentatives = 120;

    for (var t = 0; t < maxTentatives; t++) {
      for (var i = pool.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
      }
      var selection = pool.slice(0, NB_CIBLES_PAR_PARTIE);
      var cle = selection.map(function (d) { return d.id; }).join('+');

      if (hist.indexOf(cle) === -1) {
        enregistrerHistorique(selection.map(function (d) { return d.id; }));
        return selection;
      }
    }
    return pool.slice(0, NB_CIBLES_PAR_PARTIE);
  }

  /* ================= MOTEUR D'AFFICHAGE & DE JEU ================= */

  function init(host, opts) {
    if (!host) return;

    opts = opts || {};
    var equipeCode = opts.equipe || 'NEMO';
    var onVictoire = opts.onVictoire || function () {};
    var onEchecTemps = opts.onEchecTemps || function () {};
    var onAbandon = opts.onAbandon || function () {};
    var onSortieJeu = opts.onSortieJeu || function () {};

    var serieDefis = genererSerieUnique(equipeCode);
    var indexDefi = 0;
    var tempsRestant = DUREE_MISSION_SEC;
    var timerInterval = null;
    var conseilInterval = null;
    var captureEnCours = false;
    var changementUtilise = false; // Usage unique du changement de cible

    var videoStream = null;
    var videoTrack = null;
    var zoomNiveau = 1;
    var macroActive = false;
    var estMacroOptique = false;
    var cameraDeviceIdDefaut = null;
    var cameraDeviceIdMacro = null;
    var torcheActive = false;
    var audioCtx = null;

    function playBeep(type) {
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        var osc = audioCtx.createOscillator();
        var gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        var now = audioCtx.currentTime;

        if (type === 'shutter') {
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(800, now);
          osc.frequency.exponentialRampToValueAtTime(180, now + 0.12);
          gain.gain.setValueAtTime(0.3, now);
          gain.gain.linearRampToValueAtTime(0.01, now + 0.12);
          osc.start(now);
          osc.stop(now + 0.12);
        } else if (type === 'success') {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(440, now);
          osc.frequency.setValueAtTime(659.25, now + 0.10);
          osc.frequency.setValueAtTime(880, now + 0.22);
          gain.gain.setValueAtTime(0.25, now);
          gain.gain.linearRampToValueAtTime(0.01, now + 0.40);
          osc.start(now);
          osc.stop(now + 0.40);
        } else if (type === 'warn') {
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(220, now);
          osc.frequency.setValueAtTime(196, now + 0.15);
          gain.gain.setValueAtTime(0.22, now);
          gain.gain.linearRampToValueAtTime(0.01, now + 0.30);
          osc.start(now);
          osc.stop(now + 0.30);
        }
      } catch (e) {}
    }

    // Structure HTML du viseur optique avec 5 étapes
    host.innerHTML =
      '<div class="photo-mission" style="display:flex;flex-direction:column;gap:12px;width:100%;max-width:580px;margin:0 auto;box-sizing:border-box;">'
      + '  <div class="photo-hud-top">'
      + '    <div class="photo-timer-box">'
      + '      <span class="photo-timer-ico">⏱️</span>'
      + '      <span class="photo-timer-val" id="photoTimer">03:00</span>'
      + '    </div>'
      + '    <div class="photo-steps-box">'
      + '      <span class="photo-step-dot" id="pStep0">1</span>'
      + '      <span class="photo-step-dot" id="pStep1">2</span>'
      + '      <span class="photo-step-dot" id="pStep2">3</span>'
      + '      <span class="photo-step-dot" id="pStep3">4</span>'
      + '      <span class="photo-step-dot" id="pStep4">5</span>'
      + '    </div>'
      + '  </div>'

      + '  <div class="photo-defi-card" id="photoDefiCard">'
      + '    <div class="photo-defi-kicker">CIBLE ACTUELLE — ARTEFNACT <span id="defiNum">1</span>/5</div>'
      + '    <h3 class="photo-defi-title" id="defiTitle">Chargement…</h3>'
      + '  </div>'

      + '  <div class="photo-viewfinder" id="photoViewfinder" style="position:relative;width:100%;aspect-ratio:16/9;max-height:380px;min-height:180px;border-radius:18px;overflow:hidden;border:2px solid rgba(245,176,39,.55);background:#020810;box-sizing:border-box;">'
      + '    <video id="photoVideo" class="photo-video" playsinline webkit-playsinline x5-playsinline autoplay muted disablePictureInPicture disableremoteplayback style="position:absolute;top:0;left:0;right:0;bottom:0;inset:0;width:100%!important;height:100%!important;min-width:100%!important;min-height:100%!important;max-width:none!important;max-height:none!important;object-fit:cover!important;object-position:center center!important;display:block!important;pointer-events:none;"></video>'
      + '    <canvas id="photoCanvas" class="photo-canvas" hidden></canvas>'
      + '    <div class="photo-cam-off-overlay" id="photoCamOffOverlay" hidden>'
      + '      <span class="photo-cam-off-icon">📷</span>'
      + '      <span class="photo-cam-off-text">Objectif en veille ou désactivé</span>'
      + '      <button type="button" class="photo-btn-reactivate-cam" id="btnReactivateCam">📸 ACTIVER LA CAMÉRA</button>'
      + '    </div>'
      + '    <div class="photo-reticle" id="photoReticle">'
      + '      <div class="reticle-corner reticle-tl"></div>'
      + '      <div class="reticle-corner reticle-tr"></div>'
      + '      <div class="reticle-corner reticle-bl"></div>'
      + '      <div class="reticle-corner reticle-br"></div>'
      + '      <div class="reticle-center" id="reticleCenter"></div>'
      + '      <div class="reticle-scanline"></div>'
      + '      <div class="reticle-tag">COLLIMATEUR OPTIQUE DU NAUTILUS</div>'
      + '    </div>'
      + '    <div class="photo-flash-fx" id="photoFlashFx"></div>'
      + '  </div>'

      + '  <div class="photo-controls">'
      + '    <div class="photo-tools-bar">'
      + '      <button type="button" class="photo-tool-btn is-cam-btn" id="btnCamToggle" title="Activer / réactiver la caméra">📸 Caméra</button>'
      + '      <button type="button" class="photo-tool-btn" id="btnZoom" title="Changer le grossissement">🔍 1×</button>'
      + '      <button type="button" class="photo-tool-btn" id="btnMacro" title="Activer l’objectif macro ou le gros plan net">🔬 Macro : OFF</button>'
      + '      <button type="button" class="photo-tool-btn" id="btnTorche" title="Activer la torche">⚡ Flash : OFF</button>'
      + '    </div>'
      + '    <button type="button" class="photo-trigger-btn" id="btnTrigger">'
      + '      <span class="trigger-core">📸 CAPTURER L’ARTEFNACT</span>'
      + '    </button>'
      + '  </div>'

      + '  <div class="photo-feedback" id="photoFeedback" role="status">Cadrez l’artefnact au centre du collimateur et appuyez sur Capturer.</div>'

      + '  <div class="photo-emergency-sec">'
      + '    <button type="button" class="photo-btn-emergency" id="btnUrgence">'
      + '      🔄 Changement de cible'
      + '    </button>'
      + '    <div class="photo-emergency-warning" id="urgenceWarn">Usage unique : change la cible en cours (se transforme ensuite en bouton d’Abandon).</div>'
      + '  </div>'
      + '</div>';

    var timerEl = host.querySelector('#photoTimer');
    var defiNumEl = host.querySelector('#defiNum');
    var defiTitleEl = host.querySelector('#defiTitle');
    var videoEl = host.querySelector('#photoVideo');
    var canvasEl = host.querySelector('#photoCanvas');
    var camOverlayEl = host.querySelector('#photoCamOffOverlay');
    var reticleCenterEl = host.querySelector('#reticleCenter');
    var flashFxEl = host.querySelector('#photoFlashFx');
    var feedbackEl = host.querySelector('#photoFeedback');
    var btnTrigger = host.querySelector('#btnTrigger');
    var btnCamToggle = host.querySelector('#btnCamToggle');
    var btnReactivateCam = host.querySelector('#btnReactivateCam');
    var btnZoom = host.querySelector('#btnZoom');
    var btnMacro = host.querySelector('#btnMacro');
    var btnTorche = host.querySelector('#btnTorche');
    var btnUrgence = host.querySelector('#btnUrgence');
    var urgenceWarnEl = host.querySelector('#urgenceWarn');

    function majDefiAffiche() {
      var d = serieDefis[indexDefi];
      if (!d) return;
      defiNumEl.textContent = (indexDefi + 1);
      defiTitleEl.textContent = d.titre;

      for (var s = 0; s < NB_CIBLES_PAR_PARTIE; s++) {
        var dot = host.querySelector('#pStep' + s);
        if (dot) {
          dot.className = 'photo-step-dot'
            + (s < indexDefi ? ' is-done' : '')
            + (s === indexDefi ? ' is-current' : '');
        }
      }
    }

    /* ---------------- DÉMARRAGE CAMÉRA WEBRTC ---------------- */
    async function demarrerCamera() {
      try {
        feedbackEl.innerHTML = '⚡ <b>Initialisation de l’objectif…</b>';
        feedbackEl.className = 'photo-feedback is-analyzing';
        var constraints = {
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
            aspectRatio: { ideal: 16 / 9 }
          },
          audio: false
        };
        videoStream = await navigator.mediaDevices.getUserMedia(constraints);
        videoEl.srcObject = videoStream;
        videoEl.setAttribute('playsinline', '');
        videoEl.setAttribute('webkit-playsinline', '');
        videoEl.muted = true;
        videoEl.style.position = 'absolute';
        videoEl.style.top = '0';
        videoEl.style.left = '0';
        videoEl.style.right = '0';
        videoEl.style.bottom = '0';
        videoEl.style.width = '100%';
        videoEl.style.height = '100%';
        videoEl.style.objectFit = 'cover';
        videoEl.style.objectPosition = 'center center';
        await videoEl.play();
        videoTrack = videoStream.getVideoTracks()[0];
        await identifierCapteurs();
        if (camOverlayEl) camOverlayEl.hidden = true;
        if (btnCamToggle) {
          btnCamToggle.textContent = '📸 Caméra : ON';
          btnCamToggle.classList.add('is-active');
        }
        feedbackEl.innerHTML = 'Cadrez l’artefnact au centre du collimateur et appuyez sur Capturer.';
        feedbackEl.className = 'photo-feedback';
      } catch (err) {
        if (camOverlayEl) camOverlayEl.hidden = false;
        if (btnCamToggle) {
          btnCamToggle.textContent = '📸 ACTIVER LA CAMÉRA';
          btnCamToggle.classList.remove('is-active');
        }
        feedbackEl.innerHTML = '⚠️ <b>Accès caméra requis</b> : autorisez la caméra pour utiliser le viseur optique du Nautilus. <button type="button" class="photo-btn-inline-reactivate" id="btnInlineCam">📸 Activer la caméra</button>';
        feedbackEl.className = 'photo-feedback is-danger';
        var inlineBtn = host.querySelector('#btnInlineCam');
        if (inlineBtn) inlineBtn.addEventListener('click', demarrerCamera);
      }
    }

    function arreterCamera() {
      if (videoTrack) {
        try { videoTrack.stop(); } catch (e) {}
      }
      if (videoStream) {
        try {
          videoStream.getTracks().forEach(function (t) { t.stop(); });
        } catch (e) {}
      }
      videoTrack = null;
      videoStream = null;
      if (camOverlayEl) camOverlayEl.hidden = false;
      if (btnCamToggle) {
        btnCamToggle.textContent = '📸 ACTIVER LA CAMÉRA';
        btnCamToggle.classList.remove('is-active');
      }
    }

    /* ---------------- CONTRÔLES OBJECTIF (ZOOM, MACRO, FLASH) ---------------- */
    btnZoom.addEventListener('click', async function () {
      if (zoomNiveau === 1) zoomNiveau = 2;
      else if (zoomNiveau === 2) zoomNiveau = 3;
      else zoomNiveau = 1;

      btnZoom.textContent = '🔍 ' + zoomNiveau + '×';
      if (videoTrack && videoTrack.applyConstraints) {
        try {
          await videoTrack.applyConstraints({ advanced: [{ zoom: zoomNiveau }] });
        } catch (e) {}
      }
      if (!macroActive || estMacroOptique) {
        videoEl.style.transform = zoomNiveau > 1 ? 'scale(' + zoomNiveau + ')' : '';
      }
    });

    async function identifierCapteurs() {
      cameraDeviceIdMacro = null;
      estMacroOptique = false;
      if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
      try {
        var devices = await navigator.mediaDevices.enumerateDevices();
        var videoInputs = devices.filter(function (d) { return d.kind === 'videoinput'; });
        if (videoTrack && videoTrack.getSettings) {
          var s = videoTrack.getSettings();
          if (s && s.deviceId) cameraDeviceIdDefaut = s.deviceId;
        }
        var macroDev = videoInputs.find(function (d) {
          var lbl = (d.label || '').toLowerCase();
          return lbl.indexOf('macro') >= 0 ||
                 lbl.indexOf('ultra wide') >= 0 ||
                 lbl.indexOf('ultrawide') >= 0 ||
                 lbl.indexOf('grand angle') >= 0 ||
                 lbl.indexOf('0.5') >= 0 ||
                 /(back|rear).*([2-4]|macro)/i.test(lbl);
        });
        if (macroDev && macroDev.deviceId && macroDev.deviceId !== cameraDeviceIdDefaut) {
          cameraDeviceIdMacro = macroDev.deviceId;
        }
      } catch (e) {}
      majLibelleBoutonMacro();
    }

    function testerSupportFocusMacro(track) {
      if (!track || !track.getCapabilities) return null;
      try {
        var caps = track.getCapabilities();
        if (caps.focusDistance && typeof caps.focusDistance.min === 'number') {
          return { type: 'distance', min: caps.focusDistance.min };
        }
        if (caps.focusMode && Array.isArray(caps.focusMode) && caps.focusMode.indexOf('macro') >= 0) {
          return { type: 'mode' };
        }
      } catch (e) {}
      return null;
    }

    function aMacroMateriel() {
      return !!cameraDeviceIdMacro || !!testerSupportFocusMacro(videoTrack);
    }

    function majLibelleBoutonMacro() {
      if (!btnMacro) return;
      var dispo = aMacroMateriel();
      if (macroActive) {
        btnMacro.textContent = dispo ? '🔬 Macro : ACTIVE' : '🔬 Gros plan : ACTIF';
        btnMacro.classList.add('is-active');
      } else {
        btnMacro.textContent = dispo ? '🔬 Macro : OFF' : '🔬 Gros plan : OFF';
        btnMacro.classList.remove('is-active');
      }
      btnMacro.title = dispo
        ? 'Forcer l’objectif macro de l’appareil'
        : 'Mode Gros plan net (télé-macro numérique) : agrandit et isole le centre';
    }

    btnMacro.addEventListener('click', async function () {
      macroActive = !macroActive;
      btnMacro.classList.toggle('is-active', macroActive);
      reticleCenterEl.classList.toggle('is-macro', macroActive);

      if (macroActive) {
        var optiqueOk = false;
        var focusCaps = testerSupportFocusMacro(videoTrack);

        // 1. Essai de forcer la mise au point macro matérielle si supportée
        if (focusCaps) {
          try {
            if (focusCaps.type === 'distance') {
              await videoTrack.applyConstraints({
                advanced: [{ focusMode: 'manual', focusDistance: focusCaps.min }]
              });
              optiqueOk = true;
            } else if (focusCaps.type === 'mode') {
              await videoTrack.applyConstraints({
                advanced: [{ focusMode: 'macro' }]
              });
              optiqueOk = true;
            }
          } catch (e) {}
        }

        // 2. Si pas de focus macro direct, essai de basculer sur le capteur physique macro / ultra-wide
        if (!optiqueOk && cameraDeviceIdMacro && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          try {
            var streamMacro = await navigator.mediaDevices.getUserMedia({
              video: {
                deviceId: { exact: cameraDeviceIdMacro },
                width: { ideal: 1280 },
                height: { ideal: 720 },
                aspectRatio: { ideal: 16 / 9 }
              },
              audio: false
            });
            if (videoStream) {
              videoStream.getTracks().forEach(function (t) { try { t.stop(); } catch (_) {} });
            }
            videoStream = streamMacro;
            videoEl.srcObject = videoStream;
            await videoEl.play();
            videoTrack = videoStream.getVideoTracks()[0];
            optiqueOk = true;
          } catch (e) {}
        }

        estMacroOptique = optiqueOk;

        if (estMacroOptique) {
          btnMacro.textContent = '🔬 Macro : ACTIVE';
          feedbackEl.innerHTML = '🔬 <b>Objectif Macro optique enclenché</b> : approchez le capteur pour capturer les détails nets.';
          feedbackEl.className = 'photo-feedback is-analyzing';
        } else {
          // 3. Meilleure utilité de repli : GROS PLAN NET / TÉLÉ-MACRO NUMÉRIQUE
          // Agrandit le centre à 2.2x pour que le joueur puisse rester à distance de netteté (~15 cm)
          // sans projeter d'ombre avec son téléphone et sans flou de mise au point trop proche.
          btnMacro.textContent = '🔬 Gros plan : ACTIF';
          videoEl.style.transform = 'scale(2.2)';
          feedbackEl.innerHTML = '🔬 <b>Gros plan net actif</b> : restez à ~15 cm de l’objet pour une netteté maximale (évite le flou trop proche).';
          feedbackEl.className = 'photo-feedback is-analyzing';
        }
      } else {
        // Désactivation du mode macro / gros plan
        if (estMacroOptique) {
          if (cameraDeviceIdDefaut && cameraDeviceIdMacro && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
            try {
              var streamDefaut = await navigator.mediaDevices.getUserMedia({
                video: {
                  deviceId: { exact: cameraDeviceIdDefaut },
                  width: { ideal: 1280 },
                  height: { ideal: 720 },
                  aspectRatio: { ideal: 16 / 9 }
                },
                audio: false
              });
              if (videoStream) {
                videoStream.getTracks().forEach(function (t) { try { t.stop(); } catch (_) {} });
              }
              videoStream = streamDefaut;
              videoEl.srcObject = videoStream;
              await videoEl.play();
              videoTrack = videoStream.getVideoTracks()[0];
            } catch (e) {}
          } else if (videoTrack && videoTrack.applyConstraints) {
            try {
              await videoTrack.applyConstraints({
                advanced: [{ focusMode: 'continuous' }]
              });
            } catch (e) {}
          }
        }
        estMacroOptique = false;
        videoEl.style.transform = zoomNiveau > 1 ? 'scale(' + zoomNiveau + ')' : '';
        majLibelleBoutonMacro();
        feedbackEl.innerHTML = 'Cadrez l’artefnact au centre du collimateur et appuyez sur Capturer.';
        feedbackEl.className = 'photo-feedback';
      }
    });

    btnTorche.addEventListener('click', async function () {
      torcheActive = !torcheActive;
      btnTorche.textContent = torcheActive ? '⚡ Flash : ON' : '⚡ Flash : OFF';
      btnTorche.classList.toggle('is-active', torcheActive);

      if (videoTrack && videoTrack.applyConstraints) {
        try {
          await videoTrack.applyConstraints({
            advanced: [{ torch: torcheActive }]
          });
        } catch (e) {
          feedbackEl.textContent = '⚡ Flash/Torche non supporté par ce capteur.';
        }
      }
    });

    if (btnCamToggle) {
      btnCamToggle.addEventListener('click', function () {
        if (videoStream) {
          arreterCamera();
          feedbackEl.innerHTML = '⏹ Objectif désactivé. <button type="button" class="photo-btn-inline-reactivate" id="btnInlineCam">📸 Réactiver</button>';
          feedbackEl.className = 'photo-feedback is-warning';
          var inlineBtn = host.querySelector('#btnInlineCam');
          if (inlineBtn) inlineBtn.addEventListener('click', demarrerCamera);
        } else {
          demarrerCamera();
        }
      });
    }

    if (btnReactivateCam) {
      btnReactivateCam.addEventListener('click', function (e) {
        e.stopPropagation();
        demarrerCamera();
      });
    }

    if (camOverlayEl) {
      camOverlayEl.addEventListener('click', function () {
        demarrerCamera();
      });
    }

    /* Découpe la source au format fixe du viseur (16:9), puis applique le zoom
       au centre. La vidéo peut fournir du 4:3 sur l'objectif macro : recadrer
       ici garantit que l'analyse voit exactement la zone affichée à l'écran. */
    function dessinerCadre16x9(source, contexte, largeur, hauteur, facteurZoom) {
      var sw = source.videoWidth || largeur;
      var sh = source.videoHeight || hauteur;
      var ratioCadre = 16 / 9;
      var cropW = (sw / sh > ratioCadre) ? sh * ratioCadre : sw;
      var cropH = cropW / ratioCadre;
      facteurZoom = Math.max(1, facteurZoom || 1);
      var cw = cropW / facteurZoom;
      var ch = cropH / facteurZoom;
      var sx = ((sw - cropW) / 2) + (cropW - cw) / 2;
      var sy = ((sh - cropH) / 2) + (cropH - ch) / 2;
      contexte.drawImage(source, sx, sy, cw, ch, 0, 0, largeur, hauteur);
    }

    var conseilCanvas = document.createElement('canvas');
    conseilCanvas.width = 640;
    conseilCanvas.height = 360;
    var conseilCtx = conseilCanvas.getContext('2d');

    function actualiserConseilCadrage() {
      if (captureEnCours || !videoEl || !videoStream || !videoEl.videoWidth || !conseilCtx) return;
      var defi = serieDefis[indexDefi];
      if (!defi) return;
      try {
        var zoomPourAnalyse = (macroActive && !estMacroOptique) ? 2.2 : (zoomNiveau > 1 ? zoomNiveau : 1);
        dessinerCadre16x9(videoEl, conseilCtx, 640, 360, zoomPourAnalyse);
        var image = conseilCtx.getImageData(0, 0, 640, 360);
        var resultat = defi.analyser(image.data, 640, 360, conseilCanvas, { zoom: zoomNiveau, macro: macroActive });
        feedbackEl.textContent = resultat.succes
          ? '✅ Cadrage prêt : ' + resultat.message.replace(/^🟢\s*/, '') + ' Appuie sur Capturer.'
          : 'À corriger — ' + resultat.message.replace(/^⚠️\s*/, '');
        feedbackEl.className = 'photo-feedback ' + (resultat.succes ? 'is-success' : 'is-info');
      } catch (err) {
        feedbackEl.textContent = 'Vise la cible actuelle dans le collimateur, puis stabilise l’appareil.';
        feedbackEl.className = 'photo-feedback is-info';
      }
    }

    /* ---------------- DÉCLENCHEMENT & ANALYSE DE L'ÉCHANTILLON ---------------- */
    btnTrigger.addEventListener('click', async function () {
      if (!videoEl || videoEl.videoWidth === 0 || !videoStream) {
        feedbackEl.innerHTML = '⏳ <b>Objectif désactivé</b> : réactivation de la caméra en cours…';
        feedbackEl.className = 'photo-feedback is-analyzing';
        await demarrerCamera();
        return;
      }

      btnTrigger.disabled = true;
      captureEnCours = true;
      playBeep('shutter');

      flashFxEl.classList.add('is-active');
      setTimeout(function () { flashFxEl.classList.remove('is-active'); }, 140);

      feedbackEl.innerHTML = '⚡ <b>Analyse optique en cours…</b>';
      feedbackEl.className = 'photo-feedback is-analyzing';

      /* L'échantillon est toujours un 16:9 tiré du même crop centré que le
         viseur, même si le capteur macro fournit nativement du 4:3. */
      var w = 1280;
      var h = 720;
      canvasEl.width = w;
      canvasEl.height = h;
      var ctx = canvasEl.getContext('2d');
      var facteurZoom = (macroActive && !estMacroOptique) ? 2.2 : (zoomNiveau > 1 ? zoomNiveau : 1);
      dessinerCadre16x9(videoEl, ctx, w, h, facteurZoom);

      var imgData = ctx.getImageData(0, 0, w, h);
      var currentDefi = serieDefis[indexDefi];

      var res = await currentDefi.analyser(imgData.data, w, h, canvasEl, { zoom: zoomNiveau, macro: macroActive });

      if (res.succes) {
        playBeep('success');
        feedbackEl.innerHTML = res.message;
        feedbackEl.className = 'photo-feedback is-success';

        indexDefi++;
        sauvegarderEtatEquipe(equipeCode, serieDefis, indexDefi, changementUtilise);
        if (indexDefi >= serieDefis.length) {
          // VICTOIRE DES 5 CIBLES DU PALIER 3 !
          clearInterval(timerInterval);
          clearInterval(conseilInterval);
          arreterCamera();
          setTimeout(function () {
            onVictoire({ duree: DUREE_MISSION_SEC - tempsRestant, nbCibles: NB_CIBLES_PAR_PARTIE });
          }, 900);
        } else {
          setTimeout(function () {
            majDefiAffiche();
            feedbackEl.innerHTML = '🎯 <b>Échantillon validé !</b> Prochaine cible (' + (indexDefi + 1) + '/5) affichée ci-dessus.';
            feedbackEl.className = 'photo-feedback is-info';
            captureEnCours = false;
            btnTrigger.disabled = false;
          }, 1400);
        }
      } else {
        playBeep('warn');
        window.NautilusErreurPalier.afficher(feedbackEl, '⚠️ Capture refusée.',
          String(res.message || 'La cible n’est pas encore validée.').replace(/^[⚠️\s]+/, ''));
        captureEnCours = false;
        btnTrigger.disabled = false;
      }
    });

    /* ---------------- CHANGEMENT DE CIBLE -> TRANSFORMATION EN ABANDON ---------------- */
    btnUrgence.addEventListener('click', function () {
      if (!changementUtilise) {
        // Premier clic : Changement de cible accordé
        changementUtilise = true;
        var idsActuels = serieDefis.map(function (d) { return d.id; });
        var disponibles = CATALOGUE_DEFIS.filter(function (d) {
          return idsActuels.indexOf(d.id) === -1;
        });

        var nouveauDefi = disponibles[Math.floor(Math.random() * disponibles.length)];
        serieDefis[indexDefi] = nouveauDefi;
        majDefiAffiche();
        sauvegarderEtatEquipe(equipeCode, serieDefis, indexDefi, changementUtilise);

        // Transformation immédiate en bouton "Abandon"
        btnUrgence.className = 'photo-btn-emergency is-abandon';
        btnUrgence.textContent = '🚨 Abandon';
        urgenceWarnEl.innerHTML = '⚠️ <b>Changement épuisé.</b> Tout appui sur ce bouton déclenche l’<b>Abandon immédiat et la remontée en surface</b> !';
        urgenceWarnEl.className = 'photo-emergency-warning is-urgent';

        feedbackEl.innerHTML = '🔄 <b>Cible permutée !</b> Nouveau défi assigné. ⚠️ <b>Attention : plus aucun changement possible. Le bouton est désormais « Abandon ».</b>';
        feedbackEl.className = 'photo-feedback is-warning';
        playBeep('warn');
      } else {
        // Clic sur "Abandon" une fois transformé : sanction immédiate !
        clearInterval(timerInterval);
        clearInterval(conseilInterval);
        arreterCamera();
        onAbandon();
      }
    });

    /* ---------------- CHRONOMÈTRE DE 4 MINUTES (240 SECONDES) ---------------- */
    function formatTemps(sec) {
      var m = Math.floor(sec / 60);
      var s = sec % 60;
      return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
    }

    timerInterval = setInterval(function () {
      tempsRestant--;
      timerEl.textContent = formatTemps(tempsRestant);

      if (tempsRestant <= 30) {
        timerEl.classList.add('is-urgent');
      }

      if (tempsRestant <= 0) {
        clearInterval(timerInterval);
        clearInterval(conseilInterval);
        arreterCamera();
        feedbackEl.innerHTML = '⏱️ <b>TEMPS ÉCOULÉ !</b> Réserve d’oxygène épuisée dans les rayons. Remontée immédiate en surface.';
        feedbackEl.className = 'photo-feedback is-danger';
        btnTrigger.disabled = true;
        btnUrgence.disabled = true;
        playBeep('warn');
        setTimeout(function () {
          onEchecTemps();
        }, 1500);
      }
    }, 1000);

    majDefiAffiche();
    demarrerCamera();
    conseilInterval = setInterval(actualiserConseilCadrage, 1100);
    sauvegarderEtatEquipe(equipeCode, serieDefis, indexDefi, changementUtilise);

    return {
      arreter: function () {
        clearInterval(timerInterval);
        clearInterval(conseilInterval);
        arreterCamera();
      }
    };
  }

  window.NautilusPhotoDefi = {
    init: init,
    catalogue: CATALOGUE_DEFIS,
    getCiblesEquipe: getCiblesEquipe,
    formaterCibles: formaterCibles,
    sauvegarderEtatEquipe: sauvegarderEtatEquipe,
    /* Accès aux mesureurs pour les tests Node (tools/) — aucun effet sur le jeu. */
    _interne: {
      DUREE_MISSION_SEC: DUREE_MISSION_SEC, SEVERITE: SEVERITE, QUALITE: QUALITE, TEXTE: TEXTE,
      seuil: seuil, verifierQualite: verifierQualite, mesurerQualite: mesurerQualite,
      analyserTexteNet: analyserTexteNet, analyserEtiquettePrix: analyserEtiquettePrix,
      analyserCouleur: analyserCouleur, analyserNoirProfond: analyserNoirProfond,
      analyserBlancArgent: analyserBlancArgent, analyserEcranAllume: analyserEcranAllume,
      analyserObjetRond: analyserObjetRond, analyserFormeRectanglePortrait: analyserFormeRectanglePortrait,
      analyserFormeCarree: analyserFormeCarree, analyserObjetCylindrique: analyserObjetCylindrique,
      analyserMotifRayures: analyserMotifRayures, analyserDoreOr: analyserDoreOr,
      analyserTouchesClavier: analyserTouchesClavier, analyserDoubleCercle: analyserDoubleCercle,
      analyserArcEnCiel: analyserArcEnCiel, analyserFormeCube: analyserFormeCube
    }
  };
})();
