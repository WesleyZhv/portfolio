// La visite : où se tient la caméra, et ce qu'elle voit. Rien que des calculs, sans 3D
// ni page : ce fichier se teste tout seul.
//
// La caméra reste toujours horizontale, comme un visiteur qui regarde droit devant lui.
// Une "pose" dit où elle est (x, y, z), vers où elle regarde ("cap" : 0 vers le fond de
// la salle, positif vers la droite) et où tombe la ligne d'horizon dans l'image
// ("horizon", de -1 en bas à 1 en haut ; "decalage" fait la même chose de gauche à droite).

const borne = (v) => Math.min(1, Math.max(0, v));

export const CLES_DE_POSE = ['x', 'y', 'z', 'cap', 'horizon', 'decalage', 'plan'];

// L'objectif dépend de la forme de l'écran : plus large sur un écran en hauteur, et plus
// encore sur un téléphone tenu debout, sinon on ne verrait qu'une tranche de la salle.
export function optique(largeur, hauteur) {
  const aspect = largeur / hauteur;
  const angle = 38 + 14 * borne((1.3 - aspect) / 0.55) + 6 * borne((0.75 - aspect) / 0.3);
  const tanV = Math.tan((angle * Math.PI) / 360);
  return { aspect, angle, tanV, tanH: tanV * aspect };
}

// Les trois directions de la caméra pour un cap donné.
export function axes(cap) {
  const s = Math.sin(cap);
  const c = Math.cos(cap);
  return { avant: [s, 0, -c], droite: [c, 0, s] };
}

// Un point du monde vu par la caméra : sa place dans l'image (de -1 à 1) et sa distance.
export function projeter(pose, objectif, [x, y, z]) {
  const { avant, droite } = axes(pose.cap);
  const dx = x - pose.x;
  const dz = z - pose.z;
  const distance = dx * avant[0] + dz * avant[2];
  const cote = dx * droite[0] + dz * droite[2];
  return {
    x: cote / (distance * objectif.tanH) + (pose.decalage ?? 0),
    y: (y - pose.y) / (distance * objectif.tanV) + (pose.horizon ?? 0),
    distance,
  };
}

// L'inverse : le point du monde qui se trouve à cet endroit de l'image, à cette distance.
export function deprojeter(pose, objectif, x, y, distance) {
  const { avant, droite } = axes(pose.cap);
  const cote = (x - (pose.decalage ?? 0)) * distance * objectif.tanH;
  const haut = (y - (pose.horizon ?? 0)) * distance * objectif.tanV;
  return [
    pose.x + avant[0] * distance + droite[0] * cote,
    pose.y + haut,
    pose.z + avant[2] * distance + droite[2] * cote,
  ];
}

// Place la caméra pour que des points (les coins d'un tableau) remplissent une zone de
// l'image sans en sortir. Le cap est imposé : la caméra recule, avance et glisse de côté,
// et la ligne d'horizon monte ou descend. "zone" est en coordonnées d'image (-1 à 1).
export function cadrer({ points, cap, zone, objectif, depart, oeil }) {
  const pose = { x: depart[0], y: oeil, z: depart[1], cap, horizon: 0, decalage: 0 };
  const { avant, droite } = axes(cap);
  const largeZone = zone.droite - zone.gauche;
  const hauteZone = zone.haut - zone.bas;
  for (let essai = 0; essai < 40; essai += 1) {
    const vus = points.map((point) => projeter(pose, objectif, point));
    const proche = Math.min(...vus.map((v) => v.distance));
    if (proche < 0.5) {
      pose.x -= avant[0] * (1 - proche);
      pose.z -= avant[2] * (1 - proche);
      continue;
    }
    const gauche = Math.min(...vus.map((v) => v.x));
    const droit = Math.max(...vus.map((v) => v.x));
    const bas = Math.min(...vus.map((v) => v.y));
    const haut = Math.max(...vus.map((v) => v.y));
    const distance = vus.reduce((somme, v) => somme + v.distance, 0) / vus.length;
    // Trop gros : reculer. Trop petit : avancer.
    const exces = Math.max((droit - gauche) / largeZone, (haut - bas) / hauteZone);
    const recul = distance * (exces - 1) * 0.85;
    pose.x -= avant[0] * recul;
    pose.z -= avant[2] * recul;
    // Glisser de côté décale l'image dans l'autre sens.
    const glisse = ((gauche + droit) / 2 - (zone.gauche + zone.droite) / 2) * distance * objectif.tanH * 0.85;
    pose.x += droite[0] * glisse;
    pose.z += droite[2] * glisse;
    pose.horizon += ((zone.bas + zone.haut) / 2 - (bas + haut) / 2) * 0.85;
  }
  return pose;
}

// Le parcours : une suite de poses clés, chacune à une étape "u" (0 pour l'accueil, 1 pour
// le premier tableau, etc.). Entre deux clés, la pose glisse en douceur ; aux arrêts, la
// caméra marque une vraie pause (vitesse nulle).
export function poseSurParcours(cles, u) {
  const dernier = cles.length - 1;
  if (u <= cles[0].u) return { ...cles[0].pose };
  if (u >= cles[dernier].u) return { ...cles[dernier].pose };
  let i = 0;
  while (i < dernier - 1 && cles[i + 1].u <= u) i += 1;
  const a = cles[i];
  const b = cles[i + 1];
  const duree = b.u - a.u;
  const t = (u - a.u) / duree;
  const t2 = t * t;
  const t3 = t2 * t;
  const pose = {};
  for (const cle of CLES_DE_POSE) {
    const pa = a.pose[cle] ?? 0;
    const pb = b.pose[cle] ?? 0;
    const pente = (k) => {
      const clef = cles[k];
      if (clef.arret || k === 0 || k === dernier) return 0;
      return ((cles[k + 1].pose[cle] ?? 0) - (cles[k - 1].pose[cle] ?? 0)) / (cles[k + 1].u - cles[k - 1].u);
    };
    pose[cle] = (2 * t3 - 3 * t2 + 1) * pa + (t3 - 2 * t2 + t) * duree * pente(i)
      + (-2 * t3 + 3 * t2) * pb + (t3 - t2) * duree * pente(i + 1);
  }
  return pose;
}
