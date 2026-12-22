// Tests du plan de la salle (src/front/plan.js) : la place de chaque tableau sur le
// manège selon l'étape, et la taille des peintures. Ils tournent avec Node seul.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ETAPES, MANEGE, MOULURE, SALLE, TOILE, placeDe, tailleDe } from '../../src/front/plan.js';
import { IDS, PROPORTIONS } from './pages.js';

const proche = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) <= tolerance, `${a} devrait valoir ${b}`);
const DERNIERE = ETAPES.length - 1;

test('les étapes du plan sont celles de la page, dans le même ordre', () => {
  assert.deepEqual(ETAPES, IDS);
  assert.equal(PROPORTIONS.length, ETAPES.length);
});

test('placeDe : le tableau de l’étape en cours est de face, au centre', () => {
  for (let k = 0; k <= DERNIERE; k += 1) {
    const place = placeDe(k, k);
    proche(place.angle, 0);
    proche(place.x, 0);
    proche(place.z, 0);
    assert.equal(place.enVue, true);
  }
});

test('placeDe : le suivant attend à droite, le précédent est parti à gauche, tous deux en retrait', () => {
  const suivant = placeDe(3, 2);
  const precedent = placeDe(1, 2);
  assert.ok(suivant.x > 1 && suivant.z < -0.5);
  proche(precedent.x, -suivant.x);
  proche(precedent.z, suivant.z);
  // Tous les tableaux sont à la même distance de l'axe du manège, qui est en z = -rayon.
  for (const place of [suivant, precedent, placeDe(5, 2), placeDe(2, 2.37)]) {
    proche(Math.hypot(place.x, place.z + MANEGE.rayon), MANEGE.rayon);
  }
});

test('placeDe : à l’arrêt on dessine le tableau de face et ses voisins, pas ceux qui tournent le dos', () => {
  for (let k = 0; k <= DERNIERE; k += 1) {
    const vus = ETAPES.map((_, j) => j).filter((j) => placeDe(j, k).enVue);
    const attendus = [k - 1, k, k + 1].filter((j) => j >= 0 && j <= DERNIERE);
    assert.deepEqual(vus, attendus, `étape ${k}`);
  }
});

test('placeDe : à mi-chemin, les deux tableaux qui se croisent sont à la même distance du centre', () => {
  const quiPart = placeDe(1, 1.5);
  const quiArrive = placeDe(2, 1.5);
  proche(quiPart.x, -quiArrive.x);
  proche(quiPart.z, quiArrive.z);
  assert.ok(quiPart.enVue && quiArrive.enVue);
});

test('tailleDe : la peinture garde ses proportions et remplit la place prévue dans un sens', () => {
  for (const proportion of [0.5, ...PROPORTIONS, 1, 2.4]) {
    const { largeur, hauteur } = tailleDe(proportion);
    proche(largeur / hauteur, proportion, 1e-9);
    assert.ok(largeur <= TOILE.largeur + 1e-9 && hauteur <= TOILE.hauteur + 1e-9);
    assert.ok(Math.abs(largeur - TOILE.largeur) < 1e-9 || Math.abs(hauteur - TOILE.hauteur) < 1e-9);
  }
});

// Vu de dessus, un tableau est un segment : son centre est sur le manège et il est
// tourné de son angle. On vérifie que deux voisins gardent de l'air entre eux.
function segment(k, u) {
  const place = placeDe(k, u);
  const demi = tailleDe(PROPORTIONS[k]).largeur / 2 + MOULURE;
  const dx = Math.cos(place.angle) * demi;
  const dz = -Math.sin(place.angle) * demi;
  return [[place.x - dx, place.z - dz], [place.x + dx, place.z + dz]];
}
function distanceAuSegment([px, pz], [[ax, az], [bx, bz]]) {
  const dx = bx - ax;
  const dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - ax - t * dx, pz - az - t * dz);
}

test('deux tableaux voisins ne se touchent pas sur le manège', () => {
  for (let k = 0; k < DERNIERE; k += 1) {
    const un = segment(k, k);
    const autre = segment(k + 1, k);
    const ecart = Math.min(...un.map((bout) => distanceAuSegment(bout, autre)), ...autre.map((bout) => distanceAuSegment(bout, un)));
    assert.ok(ecart > 0.3, `tableaux ${k} et ${k + 1} : ${ecart.toFixed(2)} m`);
  }
});

test('le manège tient dans la salle, loin des murs', () => {
  const demiMax = TOILE.largeur / 2 + MOULURE;
  // Le tableau le plus au fond est à deux rayons du tableau de face.
  assert.ok(-2 * MANEGE.rayon - demiMax > SALLE.fond + 1);
  assert.ok(MANEGE.rayon + demiMax < SALLE.cote - 1);
  // Le haut du plus grand cadre reste sous le plafond.
  assert.ok(MANEGE.centre + TOILE.hauteur / 2 + MOULURE < SALLE.hauteur - 1);
});
