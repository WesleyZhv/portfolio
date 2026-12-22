// Tests des calculs de la visite (src/front/visite.js). Ils tournent avec Node seul, sans
// navigateur : "npm run test:unite".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cadrer, deprojeter, optique, poseSurParcours, projeter } from '../../src/front/visite.js';

const proche = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) <= tolerance, `${a} devrait valoir ${b}`);

test('optique : l’angle s’ouvre sur un écran en hauteur', () => {
  const paysage = optique(1280, 720);
  const tablette = optique(768, 1024);
  const telephone = optique(390, 844);
  assert.ok(paysage.angle < tablette.angle && tablette.angle < telephone.angle);
  proche(telephone.tanH, telephone.tanV * (390 / 844));
});

test('projeter puis déprojeter ramène au même point', () => {
  const objectif = optique(1280, 720);
  const pose = { x: -1.5, y: 1.6, z: -3, cap: 0.9, horizon: -0.12, decalage: 0.05 };
  for (const point of [[4, 1.8, -5.6], [2, 0, -9], [-3, 4.5, -4.2]]) {
    const vu = projeter(pose, objectif, point);
    const retour = deprojeter(pose, objectif, vu.x, vu.y, vu.distance);
    retour.forEach((valeur, i) => proche(valeur, point[i], 1e-9));
  }
});

test('cadrer : les points remplissent la zone sans en sortir', () => {
  const objectif = optique(1280, 720);
  const points = [[4, 0.3, -7], [4, 3.2, -7], [4, 3.2, -3], [4, 0.3, -3]];
  const zone = { gauche: -0.1, droite: 0.95, bas: -0.8, haut: 0.9 };
  const pose = cadrer({ points, cap: 1.1, zone, objectif, depart: [0, -2], oeil: 1.6 });
  const vus = points.map((point) => projeter(pose, objectif, point));
  for (const vu of vus) {
    assert.ok(vu.x >= zone.gauche - 1e-3 && vu.x <= zone.droite + 1e-3, `x = ${vu.x}`);
    assert.ok(vu.y >= zone.bas - 1e-3 && vu.y <= zone.haut + 1e-3, `y = ${vu.y}`);
  }
  // La zone est remplie dans un sens au moins : en largeur ou en hauteur.
  const large = Math.max(...vus.map((v) => v.x)) - Math.min(...vus.map((v) => v.x));
  const haut = Math.max(...vus.map((v) => v.y)) - Math.min(...vus.map((v) => v.y));
  assert.ok(Math.max(large / (zone.droite - zone.gauche), haut / (zone.haut - zone.bas)) > 0.99);
  proche(pose.y, 1.6);
});

test('poseSurParcours : passe par les clés, s’arrête aux arrêts, ne sort pas du parcours', () => {
  const cles = [
    { u: 0, pose: { x: 0, y: 1.6, z: 8, cap: 0, horizon: 0, decalage: 0, plan: 5 }, arret: true },
    { u: 0.6, pose: { x: -1, y: 1.6, z: 1, cap: 0.2, horizon: 0, decalage: 0, plan: 4 } },
    { u: 1, pose: { x: -2, y: 1.6, z: -3, cap: 0.9, horizon: -0.1, decalage: 0, plan: 3 }, arret: true },
  ];
  for (const cle of cles) {
    const pose = poseSurParcours(cles, cle.u);
    for (const nom of ['x', 'z', 'cap', 'horizon', 'plan']) proche(pose[nom], cle.pose[nom], 1e-9);
  }
  // Vitesse nulle à l'arrêt : un tout petit pas de défilement ne déplace presque pas la caméra.
  const pres = poseSurParcours(cles, 0.999);
  assert.ok(Math.hypot(pres.x + 2, pres.z + 3) < 1e-3);
  // Avant le début et après la fin, on reste à la première et à la dernière pose.
  proche(poseSurParcours(cles, -1).z, 8);
  proche(poseSurParcours(cles, 7).z, -3);
  // Entre deux clés, on avance toujours vers la suivante (z ne fait que diminuer).
  let avant = 8;
  for (let u = 0.02; u <= 1; u += 0.02) {
    const { z } = poseSurParcours(cles, u);
    assert.ok(z <= avant + 1e-9, `recul à u = ${u}`);
    avant = z;
  }
});
