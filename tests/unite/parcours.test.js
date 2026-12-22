// Tests du cadrage (src/front/parcours.js) : pour plusieurs tailles d'écran, la caméra
// se place de façon que le tableau de face tienne en entier à côté du texte, ou
// au-dessus sur un écran étroit, sans jamais passer dessus.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MANEGE, MOULURE, SALLE, tailleDe } from '../../src/front/plan.js';
import { tracer } from '../../src/front/parcours.js';
import { poseSurParcours, projeter } from '../../src/front/visite.js';
import { PAGES, PROPORTIONS } from './pages.js';

const tailles = PROPORTIONS.map((proportion) => tailleDe(proportion));

for (const [nom, page] of Object.entries(PAGES)) {
  const { objectif, cles } = tracer(page, tailles);
  const enPixels = (vu) => [((vu.x + 1) / 2) * page.largeur, ((1 - vu.y) / 2) * page.hauteur];
  // Le rectangle que le tableau k (peinture et cadre) occupe à l'écran quand on s'arrête devant.
  const tableauVu = (k) => {
    const demiLarge = tailles[k].largeur / 2 + MOULURE;
    const demiHaut = tailles[k].hauteur / 2 + MOULURE;
    const coins = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => projeter(cles[k].pose, objectif, [a * demiLarge, MANEGE.centre + b * demiHaut, 0]));
    const pixels = coins.map(enPixels);
    return {
      coins,
      gauche: Math.min(...pixels.map(([x]) => x)),
      droite: Math.max(...pixels.map(([x]) => x)),
      haut: Math.min(...pixels.map(([, y]) => y)),
      bas: Math.max(...pixels.map(([, y]) => y)),
    };
  };

  test(`${nom} : un arrêt par étape, dans l’ordre`, () => {
    assert.equal(cles.length, page.textes.length);
    cles.forEach((cle, k) => {
      assert.equal(cle.u, k);
      assert.equal(cle.arret, true);
    });
  });

  test(`${nom} : à chaque arrêt, le tableau et son cadre sont en entier dans l’écran`, () => {
    cles.forEach((cle, k) => {
      const vu = tableauVu(k);
      for (const coin of vu.coins) {
        assert.ok(coin.distance > 1, `étape ${k} : tableau trop près ou derrière la caméra`);
        assert.ok(Math.abs(coin.x) <= 1 && Math.abs(coin.y) <= 1, `étape ${k} : coin hors de l’écran (${coin.x.toFixed(2)}, ${coin.y.toFixed(2)})`);
      }
    });
  });

  test(`${nom} : le tableau ne passe jamais sur le texte`, () => {
    page.textes.forEach((texte, k) => {
      const vu = tableauVu(k);
      const aCote = texte.largeur < page.largeur * 0.62;
      if (aCote) assert.ok(vu.gauche >= texte.gauche + texte.largeur + 8, `étape ${k} : le cadre commence à ${vu.gauche.toFixed(0)} px`);
      else assert.ok(vu.bas <= texte.haut - 8, `étape ${k} : le cadre descend à ${vu.bas.toFixed(0)} px, le texte commence à ${texte.haut}`);
    });
  });

  test(`${nom} : le tableau reste l’objet principal de l’écran`, () => {
    page.textes.forEach((texte, k) => {
      const vu = tableauVu(k);
      const part = ((vu.droite - vu.gauche) * (vu.bas - vu.haut)) / (page.largeur * page.hauteur);
      assert.ok(part > 0.15, `étape ${k} : le tableau n’occupe que ${(part * 100).toFixed(0)} % de l’écran`);
    });
  });

  test(`${nom} : la caméra reste devant le manège, à hauteur de regard, dans la salle`, () => {
    for (let u = 0; u <= cles.length - 1 + 1e-9; u += 0.01) {
      const pose = poseSurParcours(cles, u);
      assert.ok(Math.abs(pose.y - SALLE.oeil) < 1e-9, `u = ${u.toFixed(2)} : y = ${pose.y}`);
      assert.ok(pose.z > 1.5 && pose.z < SALLE.devant - 1, `u = ${u.toFixed(2)} : z = ${pose.z.toFixed(2)}`);
      assert.ok(Math.abs(pose.x) < SALLE.cote - 2, `u = ${u.toFixed(2)} : x = ${pose.x.toFixed(2)}`);
      assert.equal(pose.cap, 0);
    }
  });

  test(`${nom} : d’un arrêt au suivant, la caméra glisse sans dépasser`, () => {
    for (let k = 0; k < cles.length - 1; k += 1) {
      const depart = cles[k].pose;
      const arrivee = cles[k + 1].pose;
      for (let f = 0; f <= 1; f += 0.02) {
        const pose = poseSurParcours(cles, k + f);
        for (const axe of ['x', 'z', 'horizon', 'decalage']) {
          const mini = Math.min(depart[axe], arrivee[axe]) - 1e-9;
          const maxi = Math.max(depart[axe], arrivee[axe]) + 1e-9;
          assert.ok(pose[axe] >= mini && pose[axe] <= maxi, `entre ${k} et ${k + 1}, ${axe} = ${pose[axe]}`);
        }
      }
    }
  });
}
