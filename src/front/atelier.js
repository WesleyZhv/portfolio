// L'atelier : de quoi fabriquer le décor avec des formes simples (boîtes, cylindres,
// sphères, plans) et des textures dessinées à la main. Aucune image n'est téléchargée.

import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide,
  Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, SphereGeometry, SRGBColorSpace,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* ------------------------------------------------------------------ matières */

// Deux formes de la même couleur partagent la même matière : c'est ce qui permet ensuite
// de les réunir en une seule (voir "fusionner").
const matieres = new Map();

export function matiere(couleur, { rugosite = 0.85, metal = 0, lueur = null, force = 1, ombre = true, reflets = 1 } = {}) {
  const cle = [couleur, rugosite, metal, lueur, force, ombre, reflets].join('|');
  if (!matieres.has(cle)) {
    const m = new MeshStandardMaterial({ color: couleur, roughness: rugosite, metalness: metal, envMapIntensity: reflets });
    if (lueur) {
      m.emissive = new Color(lueur);
      m.emissiveIntensity = force;
    }
    m.userData.ombre = ombre;
    matieres.set(cle, m);
  }
  return matieres.get(cle);
}

// Une matière à part (texture, transparence...) : elle n'est partagée avec personne.
export function matiereUnique(options, { ombre = true } = {}) {
  const m = new MeshStandardMaterial(options);
  m.userData.ombre = ombre;
  return m;
}

/* ------------------------------------------------------------------- formes */

// Pose une forme : position, rotation (en radians) et échelle éventuelle.
export function poser(objet, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, ex = 1, ey = 1, ez = 1 } = {}) {
  objet.position.set(x, y, z);
  objet.rotation.set(rx, ry, rz);
  objet.scale.set(ex, ey, ez);
  return objet;
}

// Boîte aux arêtes adoucies : c'est ce qui accroche la lumière et évite l'aspect « carton ».
export function boite(largeur, hauteur, profondeur, mat, place = {}) {
  const rayon = Math.min(place.arrondi ?? 0.012, largeur / 2, hauteur / 2, profondeur / 2);
  // Un arrondi de moins de 2 cm se contente d'un segment : l'écart avec l'arc parfait reste
  // sous 2 mm, et la boîte pèse presque trois fois moins (108 triangles au lieu de 300).
  const forme = rayon > 0.001
    ? new RoundedBoxGeometry(largeur, hauteur, profondeur, rayon > 0.02 ? 2 : 1, rayon)
    : new BoxGeometry(largeur, hauteur, profondeur);
  return poser(new Mesh(forme, mat), place);
}

// Cylindre debout (ou cône si les deux rayons diffèrent).
export function cylindre(rayonHaut, rayonBas, hauteur, mat, place = {}) {
  return poser(new Mesh(new CylinderGeometry(rayonHaut, rayonBas, hauteur, place.cotes ?? 24, 1, place.ouvert ?? false), mat), place);
}

export function sphere(rayon, mat, place = {}) {
  return poser(new Mesh(new SphereGeometry(rayon, 20, 14), mat), place);
}

export function plan(largeur, hauteur, mat, place = {}) {
  return poser(new Mesh(new PlaneGeometry(largeur, hauteur), mat), place);
}

// Un pan de mur vertical entre deux points du plan (x, z), de la hauteur y0 à la hauteur y1.
// Il se voit du côté gauche quand on marche de "a" vers "b". Sa peinture est un peu plus
// sombre près du sol et du plafond, comme sur un mur éclairé d'en haut : "ombrer" donne la
// part de lumière à chaque hauteur.
export function pan(a, b, y0, y1, mat, ombrer = null) {
  const paliers = [y0, ...[0.5, 1.4, 2.4, 3.4, 4.3].filter((y) => y > y0 + 0.01 && y < y1 - 0.01), y1];
  const longueur = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const normale = [(b[1] - a[1]) / longueur, 0, -(b[0] - a[0]) / longueur];
  const positions = [];
  const normales = [];
  const uv = [];
  const couleurs = [];
  const sommet = (point, y, u) => {
    positions.push(point[0], y, point[1]);
    normales.push(...normale);
    uv.push(u, y);
    const part = ombrer ? ombrer(y) : 1;
    couleurs.push(part, part, part);
  };
  for (let i = 0; i < paliers.length - 1; i += 1) {
    const bas = paliers[i];
    const haut = paliers[i + 1];
    sommet(a, bas, 0); sommet(a, haut, 0); sommet(b, haut, longueur);
    sommet(a, bas, 0); sommet(b, haut, longueur); sommet(b, bas, longueur);
  }
  const forme = new BufferGeometry();
  forme.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  forme.setAttribute('normal', new BufferAttribute(new Float32Array(normales), 3));
  forme.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  forme.setAttribute('color', new BufferAttribute(new Float32Array(couleurs), 3));
  return new Mesh(forme, mat);
}

// Un cadre : une moulure qui fait le tour d'une ouverture rectangulaire, posée à plat sur
// un mur (dans le plan x, y ; le relief va vers z positif). "profil" décrit la moulure en
// coupe : des points [écart depuis l'ouverture, relief].
export function moulure(largeur, hauteur, profil, mat) {
  const coins = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const point = (coin, [ecart, relief]) => [coin[0] * (largeur / 2 + ecart), coin[1] * (hauteur / 2 + ecart), relief];
  const positions = [];
  for (let c = 0; c < 4; c += 1) {
    const ici = coins[c];
    const suivant = coins[(c + 1) % 4];
    for (let p = 0; p < profil.length - 1; p += 1) {
      const a = point(ici, profil[p]);
      const b = point(suivant, profil[p]);
      const d = point(ici, profil[p + 1]);
      const e = point(suivant, profil[p + 1]);
      positions.push(...a, ...e, ...b, ...a, ...d, ...e);
    }
  }
  const forme = new BufferGeometry();
  forme.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  forme.setAttribute('uv', new BufferAttribute(new Float32Array((positions.length / 3) * 2), 2));
  forme.computeVertexNormals();
  return new Mesh(forme, mat);
}

/* ------------------------------------------------------------------ textures */

// Une texture dessinée sur un canvas : "dessiner" reçoit le contexte 2D et la taille.
export function texture(largeur, hauteur, dessiner, { repete = null, anisotropie = 4 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = largeur;
  canvas.height = hauteur;
  dessiner(canvas.getContext('2d'), largeur, hauteur);
  const image = new CanvasTexture(canvas);
  image.colorSpace = SRGBColorSpace;
  image.anisotropy = anisotropie;
  if (repete) {
    image.wrapS = RepeatWrapping;
    image.wrapT = RepeatWrapping;
    image.repeat.set(repete[0], repete[1]);
  }
  return image;
}

// Un hasard qui donne toujours la même suite : le décor est identique à chaque visite.
export function hasard(graine = 1) {
  let etat = graine >>> 0;
  return () => {
    etat = (etat + 0x6d2b79f5) >>> 0;
    let t = etat;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------- fusion */

// Réunit toutes les formes fixes d'un groupe en une seule par matière. La carte graphique
// dessine alors une salle entière en quelques appels au lieu de plusieurs centaines.
// Ce qui doit bouger (marqué "mobile") reste à part.
export function fusionner(groupe) {
  groupe.updateMatrixWorld(true);
  const versLeGroupe = new Matrix4().copy(groupe.matrixWorld).invert();
  const lots = new Map();
  const retirer = [];
  const visiter = (objet) => {
    if (objet.userData.mobile || objet.userData.aPart) return;
    if (objet.isMesh) {
      let forme = objet.geometry.index ? objet.geometry.toNonIndexed() : objet.geometry.clone();
      forme.applyMatrix4(new Matrix4().multiplyMatrices(versLeGroupe, objet.matrixWorld));
      const colore = objet.material.vertexColors;
      for (const nom of Object.keys(forme.attributes)) {
        if (!['position', 'normal', 'uv'].includes(nom) && !(nom === 'color' && colore)) forme.deleteAttribute(nom);
      }
      if (colore && !forme.attributes.color) {
        forme.setAttribute('color', new BufferAttribute(new Float32Array(forme.attributes.position.count * 3).fill(1), 3));
      }
      forme.morphAttributes = {};
      if (!lots.has(objet.material)) lots.set(objet.material, []);
      lots.get(objet.material).push(forme);
      retirer.push(objet);
      return;
    }
    for (const enfant of [...objet.children]) visiter(enfant);
  };
  for (const enfant of [...groupe.children]) visiter(enfant);
  for (const objet of retirer) objet.removeFromParent();
  for (const [mat, formes] of lots) {
    const tout = new Mesh(mergeGeometries(formes, false), mat);
    tout.castShadow = mat.userData.ombre !== false;
    tout.receiveShadow = true;
    groupe.add(tout);
    for (const forme of formes) forme.dispose();
  }
  return groupe;
}

// Marque un objet comme mobile : il garde son existence propre après la fusion.
export function mobile(objet, { ombre = true } = {}) {
  objet.userData.mobile = true;
  objet.traverse((enfant) => {
    if (!enfant.isMesh) return;
    enfant.castShadow = ombre && enfant.material.userData.ombre !== false;
    enfant.receiveShadow = true;
  });
  return objet;
}

export { DoubleSide };
