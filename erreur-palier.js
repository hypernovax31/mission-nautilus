/* =============================================================
   RETOUR D'ERREUR COMMUN — PALIERS 2 → 7
   Encadré d'erreur au même format que le Palier 1. Cette présentation
   est purement visuelle : les moteurs restent responsables de leur
   compteur local et le mode test ne crée jamais de pénalité réelle.
   ============================================================= */
(function () {
  'use strict';

  function afficher(cible, titre, detail) {
    if (!cible) return;
    cible.hidden = false;
    cible.style.display = 'block';
    cible.className = 'status-banner warning nautilus-error-box';
    cible.setAttribute('role', 'alert');
    cible.setAttribute('aria-live', 'assertive');
    cible.replaceChildren();

    var enTete = document.createElement('b');
    enTete.className = 'nautilus-error-title';
    enTete.textContent = titre || '❌ Mauvaise réponse.';
    cible.appendChild(enTete);

    if (detail) {
      var texte = document.createElement('span');
      texte.className = 'nautilus-error-detail';
      texte.textContent = String(detail);
      cible.appendChild(texte);
    }
    return cible;
  }

  function effacer(cible, classeInitiale) {
    if (!cible) return;
    cible.className = classeInitiale || '';
    cible.removeAttribute('role');
    cible.removeAttribute('aria-live');
    cible.replaceChildren();
  }

  window.NautilusErreurPalier = { afficher: afficher, effacer: effacer };
})();
