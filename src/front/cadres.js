// Les cadres des tableaux : des cadres de galerie, dorés et sculptés.
//
// Un cadre se décrit par sa moulure vue en coupe, du bord qui touche la peinture jusqu'au
// bord extérieur : une petite baguette, un bandeau plat où court un rang de perles, une
// grande gorge creuse, un jonc arrondi au sommet, puis la retombée vers le mur. Aux quatre
// coins et au milieu de chaque côté, un motif de feuilles en relief, comme sur les cadres
// français du XVIIIe siècle.

import { BufferAttribute, BufferGeometry, Group, IcosahedronGeometry, Matrix4, Mesh } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hasard, matiereUnique, texture } from './atelier.js';

const lisse = (v) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };

// La moulure en coupe : [écart depuis l'ouverture, relief, arête vive ?]. Les points sans
// arête vive sont adoucis, ce qui donne les courbes de la gorge et du jonc.
const gorge = [0.2, 0.4, 0.6, 0.8].map((t) => [0.092 + 0.118 * t, 0.046 + 0.112 * (1 - Math.sqrt(1 - t * t)), false]);
const PROFIL = [
  [0, -0.06, true], [0, 0.036, true], [0.011, 0.05, false], [0.026, 0.046, false], [0.033, 0.03, true],
  [0.078, 0.03, true], [0.084, 0.046, true], [0.092, 0.046, true], ...gorge, [0.21, 0.158, true],
  [0.222, 0.176, false], [0.242, 0.184, false], [0.262, 0.176, false], [0.274, 0.156, true],
  [0.296, 0.128, false], [0.318, 0.108, false], [0.338, 0.064, false], [0.35, 0.02, true], [0.35, -0.03, true],
];
export const LARGEUR_DE_MOULURE = 0.35;
const BANDEAU = { ecart: 0.0555, relief: 0.03 };   // là où court le rang de perles
const SOMMET = { ecart: 0.2, relief: 0.15 };       // là où se posent les feuilles
const JONC = { ecart: 0.242, relief: 0.182 };      // le jonc du sommet, torsadé

// La dorure : un or chaud, inégal, avec par endroits le rouge de l'assiette qui affleure
// (la couche d'argile sur laquelle on pose la feuille d'or).
let dorure = null;
function matiereDoree() {
  if (!dorure) {
    const alea = hasard(17);
    const image = texture(256, 256, (c, l, h) => {
      c.fillStyle = '#ffffff';
      c.fillRect(0, 0, l, h);
      for (let i = 0; i < 220; i += 1) {
        c.fillStyle = alea() < 0.3 ? `rgb(150 60 30 / ${0.015 + alea() * 0.035})` : `rgb(70 45 10 / ${0.012 + alea() * 0.03})`;
        c.beginPath();
        c.ellipse(alea() * l, alea() * h, 4 + alea() * 30, 3 + alea() * 14, alea() * 3, 0, Math.PI * 2);
        c.fill();
      }
      for (let i = 0; i < 500; i += 1) {
        c.fillStyle = `rgb(40 25 5 / ${0.03 + alea() * 0.05})`;
        c.fillRect(alea() * l, alea() * h, 1 + alea() * 9, 1);
      }
    }, { repete: [1, 1] });
    dorure = matiereUnique({ color: '#cfa85e', metalness: 1, roughness: 0.4, envMapIntensity: 1.2, vertexColors: true, map: image });
  }
  return dorure;
}

// La patine : au creux des moulures, là où le chiffon ne passe pas, l'or s'assombrit et
// tire sur le brun. "part" va de 0 (fond d'un creux) à 1 (or vif d'une arête).
const patine = (relief) => lisse((relief - 0.025) / 0.11);
const ton = (part) => [0.42 + 0.58 * part, 0.33 + 0.67 * part, 0.24 + 0.76 * part];

// La moulure qui fait le tour de l'ouverture (largeur × hauteur), les quatre angles coupés
// en onglet. Le cadre est à plat dans le plan x, y ; son relief va vers z positif.
function moulure(largeur, hauteur) {
  const coins = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const dehors = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const positions = [];
  const normales = [];
  const uv = [];
  const couleurs = [];
  // La normale de chaque tronçon de la coupe, puis celle de chaque point (moyenne des deux
  // tronçons voisins, sauf sur une arête vive).
  const troncons = PROFIL.slice(0, -1).map(([e0, r0], i) => {
    const [e1, r1] = PROFIL[i + 1];
    const longueur = Math.hypot(e1 - e0, r1 - r0);
    return [-(r1 - r0) / longueur, (e1 - e0) / longueur, longueur];
  });
  const normaleEn = (point, troncon) => {
    if (PROFIL[point][2] || point === 0 || point === PROFIL.length - 1) return troncons[troncon];
    const a = troncons[point - 1];
    const b = troncons[point];
    const n = [a[0] + b[0], a[1] + b[1]];
    const longueur = Math.hypot(n[0], n[1]);
    return [n[0] / longueur, n[1] / longueur];
  };
  let chemin = 0;
  const parcouru = PROFIL.map((_, i) => { if (i > 0) chemin += troncons[i - 1][2]; return chemin; });
  for (let c = 0; c < 4; c += 1) {
    const ici = coins[c];
    const suivant = coins[(c + 1) % 4];
    const cote = c % 2 === 0 ? largeur : hauteur;
    const sommet = (coin, p, troncon, long) => {
      const [ecart, relief] = PROFIL[p];
      const n = normaleEn(p, troncon);
      positions.push(coin[0] * (largeur / 2 + ecart), coin[1] * (hauteur / 2 + ecart), relief);
      normales.push(dehors[c][0] * n[0], dehors[c][1] * n[0], n[1]);
      uv.push(long / 0.7, parcouru[p] / 0.7);
      couleurs.push(...ton(patine(relief)));
    };
    for (let p = 0; p < PROFIL.length - 1; p += 1) {
      sommet(ici, p, p, 0); sommet(suivant, p + 1, p, cote); sommet(suivant, p, p, cote);
      sommet(ici, p, p, 0); sommet(ici, p + 1, p, 0); sommet(suivant, p + 1, p, cote);
    }
  }
  const forme = new BufferGeometry();
  forme.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  forme.setAttribute('normal', new BufferAttribute(new Float32Array(normales), 3));
  forme.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  forme.setAttribute('color', new BufferAttribute(new Float32Array(couleurs), 3));
  return forme;
}

// Une petite forme ronde ou allongée, dorée : une perle, un bouton, une feuille.
// "angle" tourne la forme à plat sur le cadre ; "teinte" règle sa patine.
const galet = new IcosahedronGeometry(1, 2);
// Les perles et les godrons sont minuscules et très nombreux : vingt facettes suffisent,
// lissées en donnant à chaque sommet la direction du centre vers lui.
const grain = new IcosahedronGeometry(1, 0);
grain.setAttribute('normal', grain.attributes.position.clone());
function motif(base, x, y, z, long, large, haut, angle = 0, teinte = 1) {
  const forme = base.clone();
  forme.applyMatrix4(new Matrix4().makeScale(long, large, haut));
  forme.applyMatrix4(new Matrix4().makeRotationZ(angle));
  forme.applyMatrix4(new Matrix4().makeTranslation(x, y, z));
  const couleurs = new Float32Array(forme.attributes.position.count * 3);
  const [rouge, vert, bleu] = ton(teinte);
  for (let i = 0; i < couleurs.length; i += 3) couleurs.set([rouge, vert, bleu], i);
  forme.setAttribute('color', new BufferAttribute(couleurs, 3));
  return forme;
}

// Les ornements : le rang de perles, les feuilles des coins et celles des milieux.
function ornements(largeur, hauteur) {
  const formes = [];
  const coins = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let c = 0; c < 4; c += 1) {
    const ici = coins[c];
    const suivant = coins[(c + 1) % 4];
    const le = [(suivant[0] - ici[0]) / 2, (suivant[1] - ici[1]) / 2];          // le long du côté
    const dehors = [le[1], -le[0]];                                              // vers l'extérieur
    const sens = Math.atan2(le[1], le[0]);
    const cote = c % 2 === 0 ? largeur : hauteur;
    const en = (long, ecart) => [
      ici[0] * largeur / 2 + le[0] * long + dehors[0] * ecart,
      ici[1] * hauteur / 2 + le[1] * long + dehors[1] * ecart,
    ];

    // Le rang de perles, sur le bandeau.
    const perles = Math.round((cote + BANDEAU.ecart * 2) / 0.044);
    for (let i = 0; i < perles; i += 1) {
      const [x, y] = en(-BANDEAU.ecart + ((i + 0.5) / perles) * (cote + BANDEAU.ecart * 2), BANDEAU.ecart);
      formes.push(motif(grain, x, y, BANDEAU.relief + 0.006, 0.0125, 0.0125, 0.0125, 0, 0.95));
    }

    // La torsade du jonc : de petits godrons couchés en biais, entre les motifs.
    const godrons = Math.round(cote / 0.042);
    for (let i = 0; i < godrons; i += 1) {
      const long = ((i + 0.5) / godrons) * cote;
      if (long < 0.3 || long > cote - 0.3 || Math.abs(long - cote / 2) < 0.4) continue;
      const [x, y] = en(long, JONC.ecart);
      formes.push(motif(grain, x, y, JONC.relief, 0.024, 0.011, 0.012, sens + 0.6, 1));
    }

    // Le motif du milieu : un bouton, une palmette tournée vers l'extérieur et deux
    // longues feuilles couchées le long du cadre.
    const [mx, my] = en(cote / 2, SOMMET.ecart);
    const versDehors = Math.atan2(dehors[1], dehors[0]);
    formes.push(motif(galet, mx, my, SOMMET.relief + 0.028, 0.04, 0.04, 0.028, 0, 1));
    for (const ecartement of [-0.9, -0.45, 0, 0.45, 0.9]) {
      const a = versDehors + ecartement;
      const portee = 0.085 - Math.abs(ecartement) * 0.022;
      formes.push(motif(galet, mx + Math.cos(a) * portee, my + Math.sin(a) * portee, SOMMET.relief + 0.012, 0.055 - Math.abs(ecartement) * 0.012, 0.016, 0.018, a, 0.95));
    }
    for (const cote2 of [-1, 1]) {
      formes.push(motif(galet, mx + le[0] * cote2 * 0.17, my + le[1] * cote2 * 0.17, SOMMET.relief + 0.012, 0.13, 0.03, 0.024, sens, 0.9));
      formes.push(motif(galet, mx + le[0] * cote2 * 0.32, my + le[1] * cote2 * 0.32, SOMMET.relief + 0.008, 0.07, 0.02, 0.018, sens, 0.86));
    }

    // Le motif du coin : un bouton, une coquille de sept côtes vers la pointe du cadre, et
    // une longue feuille qui part le long de chaque côté.
    const [cx, cy] = [ici[0] * (largeur / 2 + SOMMET.ecart), ici[1] * (hauteur / 2 + SOMMET.ecart)];
    const pointe = Math.atan2(ici[1], ici[0]);
    formes.push(motif(galet, cx, cy, SOMMET.relief + 0.03, 0.046, 0.046, 0.03, 0, 1));
    for (const ecartement of [-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2]) {
      const a = pointe + ecartement;
      const longueur = 0.068 - Math.abs(ecartement) * 0.016;
      const portee = 0.05 + longueur;
      formes.push(motif(galet, cx + Math.cos(a) * portee, cy + Math.sin(a) * portee, SOMMET.relief + 0.012, longueur, 0.017, 0.02, a, 0.95));
    }
    for (const [dx, dy] of [[-ici[0], 0], [0, -ici[1]]]) {
      const a = Math.atan2(dy, dx);
      formes.push(motif(galet, cx + dx * 0.21, cy + dy * 0.21, SOMMET.relief + 0.012, 0.14, 0.032, 0.026, a, 0.9));
      formes.push(motif(galet, cx + dx * 0.38, cy + dy * 0.38, SOMMET.relief + 0.008, 0.075, 0.021, 0.018, a, 0.86));
    }
  }
  return formes;
}

// Un cadre complet pour une ouverture donnée, en une seule forme.
export function creerCadre(largeur, hauteur) {
  const pieces = [moulure(largeur, hauteur), ...ornements(largeur, hauteur)];
  for (const piece of pieces) {
    if (!piece.attributes.uv) piece.setAttribute('uv', new BufferAttribute(new Float32Array(piece.attributes.position.count * 2), 2));
  }
  const cadre = new Group();
  cadre.add(new Mesh(mergeGeometries(pieces, false), matiereDoree()));
  return cadre;
}
