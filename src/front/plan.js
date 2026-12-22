// La salle des tableaux, en mètres. Le décor, le manège et la caméra s'appuient dessus.
//
// Les tableaux sont accrochés en rond, peinture tournée vers l'extérieur, comme sur un
// manège. Le défilement de la page fait tourner ce manège : le tableau de l'étape en cours
// vient se placer face au visiteur, dans la lumière du projecteur.

// Les étapes de la page, dans l'ordre : ce sont les id des sections de index.html.
export const ETAPES = ['accueil', 'cuisine', 'ecole', 'bureau', 'assistant', 'suite'];

export const SALLE = {
  hauteur: 5.2,
  fond: -8.2,           // le mur du fond (les z diminuent quand on s'éloigne du visiteur)
  cote: 9.5,            // les murs de côté sont à -cote et +cote
  devant: 9,            // le mur dans le dos du visiteur
  oeil: 1.5,            // hauteur du regard
};

// Le manège : son rayon, l'angle entre deux tableaux voisins (un sixième de tour) et la
// hauteur où ils sont accrochés. Le tableau de face est en x = 0, z = 0 ; l'axe du manège
// est donc derrière lui, en z = -rayon.
export const MANEGE = { rayon: 2.4, pas: Math.PI / 3, centre: 1.52 };

// La place d'une peinture, sans son cadre : elle garde ses proportions et tient dans ce
// rectangle, plus large que haut pour qu'un tableau en largeur ne paraisse pas petit à
// côté d'un portrait. La moulure du cadre s'ajoute tout autour.
export const TOILE = { largeur: 1.5, hauteur: 1.3 };
export const MOULURE = 0.14;

// La taille d'une peinture dont on connaît les proportions (largeur divisée par hauteur).
export function tailleDe(proportion) {
  const hauteur = Math.min(TOILE.hauteur, TOILE.largeur / proportion);
  return { largeur: hauteur * proportion, hauteur };
}

// Où est le tableau k quand la visite en est à l'étape u : son angle sur le manège (0 de
// face, positif vers la droite), sa place au sol, et s'il faut le dessiner. Passé un peu
// plus d'un quart de tour, il tourne le dos au visiteur, dans le noir : on s'en passe.
export function placeDe(k, u) {
  const angle = (k - u) * MANEGE.pas;
  return {
    angle,
    x: MANEGE.rayon * Math.sin(angle),
    z: MANEGE.rayon * (Math.cos(angle) - 1),
    enVue: Math.abs(angle) < 1.75,
  };
}
