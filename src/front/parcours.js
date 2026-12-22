// Le cadrage : où se tient la caméra à chaque étape, pour que le tableau de face tienne
// dans la partie de l'écran que le texte laisse libre.
//
// Tout part de la mise en page : main.js mesure la place de chaque texte dans l'écran, et
// ce fichier en déduit la pose de la caméra. Ce sont des calculs seuls, sans Three.js ni
// navigateur : on peut les vérifier avec de simples tests (voir tests/unite).

import { MANEGE, MOULURE, SALLE } from './plan.js';
import { cadrer, optique } from './visite.js';

// "page" vient de main.js (voir sa fonction "mesurer") : la taille de l'écran, la part
// toujours visible et la place de chaque texte, en pixels. "tailles" donne la largeur et
// la hauteur de chaque peinture, en mètres (voir tailleDe, dans plan.js).
// Renvoie l'objectif retenu pour cet écran et, pour chaque étape, la pose de la caméra.
export function tracer(page, tailles) {
  const objectif = optique(page.largeur, page.hauteur);
  const versImage = (x, y) => [(x / page.largeur) * 2 - 1, 1 - (y / page.hauteur) * 2];
  // Sur téléphone, le bas du canvas peut être caché par la barre du navigateur :
  // "basVisible" est le bas de la partie toujours visible.
  const basVisible = 1 - 2 * page.utile;
  const cles = page.textes.map((texte, k) => {
    // Ce qui doit tenir dans l'image : la peinture et son cadre.
    const demiLarge = tailles[k].largeur / 2 + MOULURE;
    const demiHaut = tailles[k].hauteur / 2 + MOULURE;
    const coins = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [a * demiLarge, MANEGE.centre + b * demiHaut, 0]);
    // Le tableau va à côté du texte si l'écran est assez large pour les deux, sinon
    // au-dessus. Sous lui, on garde de la place pour le parquet et son reflet.
    const [texteDroit, texteHaut] = versImage(texte.gauche + texte.largeur, texte.haut);
    const aCote = texte.largeur < page.largeur * 0.62;
    const zone = aCote
      ? { gauche: texteDroit + 0.1, droite: 0.9, bas: basVisible + 0.36 * page.utile, haut: 0.88 }
      : { gauche: -0.78, droite: 0.78, bas: texteHaut + 0.08, haut: 0.92 };
    const pose = cadrer({ points: coins, cap: 0, zone, objectif, depart: [0, 4.5], oeil: SALLE.oeil });
    // La distance au tableau : c'est lui qui reste en place dans l'image quand la souris
    // décale un peu la caméra (voir "calculer", dans scene.js).
    pose.plan = pose.z;
    return { u: k, pose, arret: true };
  });
  return { objectif, cles };
}
