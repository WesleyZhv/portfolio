// Rendu : la visite en 3D, la page à plat, les tailles d'écran, l'impression.
import { test, expect } from '@playwright/test';
import { COUCHE, SALLES, allerA, attendre3d, attendreLaSalle, contraste, couleurEn, presenceDe, sans3d } from './outils.js';

const TRANSPARENT = 'rgba(0, 0, 0, 0)';
// Une couleur CSS "rgb(28, 42, 64)" en trois nombres.
const nombres = (couleur) => couleur.match(/\d+/g).slice(0, 3).map(Number);

test('la visite, du premier au dernier tableau : aucune erreur, un seul texte à la fois, en entier dans l’écran', async ({ page }) => {
  test.setTimeout(480_000);
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  await page.goto('/');
  test.skip(!(await attendre3d(page)), 'pas de WebGL dans ce navigateur');
  await expect(page.locator('html')).toHaveClass(/visite/);
  // Le prénom est un vrai titre, lisible dès l'arrivée.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Wesley');
  await expect(page.locator('h1')).toBeInViewport();
  for (let k = 0; k < SALLES.length; k += 1) {
    await allerA(page, k);
    await attendreLaSalle(page, expect, k);
    // Tout est relevé en une fois dans la page : pendant que le manège tourne, le navigateur est occupé.
    const etat = await page.evaluate((numero) => {
      const textes = [...document.querySelectorAll('.salle__texte')];
      const cadre = textes[numero].getBoundingClientRect();
      return {
        autres: textes.filter((_, i) => i !== numero).map((texte) => `${getComputedStyle(texte).opacity} ${getComputedStyle(texte).pointerEvents}`),
        dansLEcran: cadre.left >= -1 && cadre.top >= -1 && cadre.right <= innerWidth + 1 && cadre.bottom <= innerHeight + 1,
        transformation: textes[numero].style.transform,
        deborde: document.documentElement.scrollWidth > innerWidth,
      };
    }, k);
    // Un seul texte à la fois : les autres sont effacés et ne gênent pas le clic.
    expect(etat.autres, `étape ${k}`).toEqual(Array(SALLES.length - 1).fill('0 none'));
    expect(etat.dansLEcran, `étape ${k} : texte hors de l’écran`).toBe(true);
    // À l'arrêt, le texte est à sa place : il ne glisse que pendant que le manège tourne.
    expect(etat.transformation, `étape ${k}`).toBe('');
    expect(etat.deborde, 'défilement horizontal').toBe(false);
  }
  expect(erreurs).toEqual([]);
});

test('devant un tableau, la peinture est à l’écran dans la place que le texte laisse libre', async ({ page }) => {
  test.setTimeout(240_000);
  const images = [];
  page.on('response', (reponse) => { if (/\/tableaux\/.+\.webp$/.test(new URL(reponse.url()).pathname)) images.push(reponse.status()); });
  await page.goto('/');
  test.skip(!(await attendre3d(page)), 'pas de WebGL dans ce navigateur');
  await allerA(page, 1);
  await attendreLaSalle(page, expect, 1);
  // Les cinq peintures sont arrivées, depuis le site lui-même.
  await expect.poll(() => images.length, { timeout: 60_000 }).toBeGreaterThanOrEqual(SALLES.length - 1);
  expect(images.every((etat) => etat === 200 || etat === 304)).toBe(true);
  // Un point au milieu de la place libre : à côté du texte sur un écran large, au-dessus
  // sinon. On doit y trouver la peinture, claire, et pas le noir de la salle.
  const point = await page.locator('.salle__texte').nth(1).evaluate((texte) => {
    const cadre = texte.getBoundingClientRect();
    const aCote = cadre.width < innerWidth * 0.62;
    return aCote ? [Math.round((cadre.right + innerWidth) / 2), Math.round(innerHeight * 0.45)] : [Math.round(innerWidth / 2), Math.round(cadre.top * 0.5)];
  });
  await expect.poll(async () => Math.max(...(await couleurEn(page, point[0], point[1]))), { timeout: 60_000 }).toBeGreaterThan(70);
});

test('la 3D démarre, ou s’efface proprement si WebGL manque', async ({ page }) => {
  await page.goto('/');
  // Soit la scène est prête et visible, soit le canvas est retiré ou caché : jamais un canvas vide à l'écran.
  if (await attendre3d(page)) await expect(page.locator('.scene')).toBeVisible();
  else await expect(page.locator('.scene')).toBeHidden();
});

test('sur l’image rendue, les textes gardent un contraste d’au moins 4,5', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/');
  test.skip(!(await attendre3d(page)), 'pas de WebGL dans ce navigateur');
  for (const k of [0, 1]) {
    await allerA(page, k);
    await attendreLaSalle(page, expect, k);
    const texte = page.locator('.salle__texte').nth(k);
    const encre = nombres(await texte.locator('p').first().evaluate((p) => getComputedStyle(p).color));
    // Des points du fond juste autour des paragraphes, là où il n'y a pas de lettres.
    const points = await texte.locator('p').evaluateAll((paragraphes) => paragraphes.flatMap((p) => {
      const cadre = p.getBoundingClientRect();
      return [[cadre.left - 5, cadre.top + cadre.height / 2], [cadre.left + cadre.width / 2, cadre.top - 4], [cadre.left + cadre.width / 2, cadre.bottom + 4]];
    }));
    for (const [x, y] of points) {
      const fond = await couleurEn(page, Math.round(x), Math.round(y));
      expect(contraste(encre, fond), `étape ${k}, point ${Math.round(x)}, ${Math.round(y)} : fond ${fond}`).toBeGreaterThanOrEqual(4.5);
    }
  }
});

test('sans la 3D, la page est complète : six étapes à plat, chaque peinture en image avec son cartel', async ({ page }) => {
  await sans3d(page);
  await page.goto('/');
  expect(await attendre3d(page)).toBe(false);
  await expect(page.locator('.scene')).toBeHidden();
  await expect(page.locator('html')).not.toHaveClass(/visite/);
  await expect(page.locator('.salle')).toHaveCount(SALLES.length);
  for (const salle of SALLES) {
    await expect(page.locator(`${salle} .salle__texte`)).toBeVisible();
    await expect(page.locator(`${salle} .salle__texte`)).toHaveCSS('opacity', '1');
  }
  await expect(page.locator('body')).not.toHaveCSS('background-color', TRANSPARENT);
  await expect(page.locator('h1')).not.toHaveCSS('color', TRANSPARENT);
  // Les peintures : de vraies images, chargées, chacune avec son cartel.
  const images = page.locator('.oeuvre img');
  await expect(images).toHaveCount(SALLES.length - 1);
  for (const image of await images.all()) {
    await image.scrollIntoViewIfNeeded();
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate((element) => element.complete && element.naturalWidth > 0)).toBe(true);
    // Et elle est vraiment peinte : sur cinq points de l'image, on trouve autre chose que
    // le noir de la page (une peinture a aussi des zones sombres, d'où plusieurs points).
    const cadre = await image.boundingBox();
    const points = [[0.5, 0.25], [0.5, 0.5], [0.3, 0.65], [0.7, 0.35], [0.5, 0.8]]
      .map(([x, y]) => [Math.round(cadre.x + cadre.width * x), Math.round(cadre.y + cadre.height * y)]);
    await expect.poll(async () => {
      const couleurs = [];
      for (const [x, y] of points) couleurs.push(...(await couleurEn(page, x, y)));
      return Math.max(...couleurs);
    }).toBeGreaterThan(90);
  }
  for (const cartel of await page.locator('.oeuvre figcaption').all()) await expect(cartel).toBeVisible();
});

for (const chemin of ['/', '/une-page-qui-n-existe-pas']) {
  for (const largeur of [320, 768, 1280, 1920]) {
    test(`${chemin} : pas de défilement horizontal à ${largeur}px`, async ({ page }) => {
      await sans3d(page);
      await page.setViewportSize({ width: largeur, height: 900 });
      await page.goto(chemin);
      const deborde = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      expect(deborde).toBe(false);
    });
  }
}

test('la 3D s’endort quand rien ne bouge et se réveille au défilement', async ({ page }) => {
  test.setTimeout(300_000);
  // On compte les images de la boucle d'animation, et on note la dernière où WebGL a dessiné.
  await page.addInitScript(() => {
    let traits = 0;
    window.__images = 0;
    window.__derniere = 0;
    for (const nom of ['drawElements', 'drawArrays']) {
      const origine = WebGL2RenderingContext.prototype[nom];
      WebGL2RenderingContext.prototype[nom] = function dessiner(...parametres) {
        traits += 1;
        return origine.apply(this, parametres);
      };
    }
    const demander = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (suite) => demander((temps) => {
      traits = 0;
      suite(temps);
      window.__images += 1;
      if (traits > 0) window.__derniere = window.__images;
    });
  });
  await page.goto('/');
  test.skip(!(await attendre3d(page)), 'pas de WebGL dans ce navigateur');
  const auRepos = () => expect.poll(() => page.evaluate(() => window.__images - window.__derniere), { timeout: 120_000 }).toBeGreaterThanOrEqual(20);
  // À l'ouverture, le projecteur s'allume. Ensuite : vingt images de suite sans dessin.
  await auRepos();
  // Un cran de molette la réveille.
  await page.mouse.wheel(0, 240);
  await expect.poll(() => page.evaluate(() => window.__images - window.__derniere)).toBeLessThan(20);
  await auRepos();
});

test('si un texte ne tient pas dans l’écran, la page se met à plat : rien n’est coupé', async ({ browser }) => {
  test.setTimeout(240_000);
  // 844×390 : un téléphone couché. 320×256 : un écran de 1280×1024 agrandi à 400 %.
  for (const [largeur, hauteur] of [[844, 390], [320, 256]]) {
    const contexte = await browser.newContext({ viewport: { width: largeur, height: hauteur } });
    const page = await contexte.newPage();
    await page.goto('/');
    await attendre3d(page);
    await expect(page.locator('html'), `${largeur}×${hauteur}`).not.toHaveClass(/visite/);
    await page.evaluate(() => document.fonts.ready);
    // Chaque texte est en entier dans son étape, et rien ne dépasse en largeur.
    const coupes = await page.locator('.salle').evaluateAll((salles) => salles.filter((salle) => {
      const texte = salle.querySelector('.salle__texte');
      const dedans = salle.getBoundingClientRect();
      const cadre = texte.getBoundingClientRect();
      return cadre.top < dedans.top - 1 || cadre.bottom > dedans.bottom + 1 || texte.scrollWidth > texte.clientWidth + 1;
    }).length);
    expect(coupes, `${largeur}×${hauteur}`).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), `${largeur}×${hauteur}`).toBe(false);
    await contexte.close();
  }
});

test('le mode suit la fenêtre et la taille du texte : visite si tout tient, à plat sinon', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  test.skip(!(await attendre3d(page)), 'pas de WebGL dans ce navigateur');
  const racine = page.locator('html');
  await expect(racine).toHaveClass(/visite/);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(racine).not.toHaveClass(/visite/);
  await expect(page.locator('#cuisine .salle__place')).not.toHaveCSS('position', 'fixed');
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(racine).toHaveClass(/visite/);
  await expect(page.locator('#cuisine .salle__place')).toHaveCSS('position', 'fixed');
  // Le texte grossit sans que la fenêtre change : comme un visiteur qui agrandit seulement
  // le texte dans son navigateur, ou une traduction automatique qui allonge les phrases.
  await page.evaluate(() => { document.documentElement.style.fontSize = '300%'; });
  await expect(racine).not.toHaveClass(/visite/);
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  await expect(racine).toHaveClass(/visite/);
});

test('le réglage « réduire les animations » du système ne retire pas la visite en 3D', async ({ browser }) => {
  test.setTimeout(240_000);
  const contexte = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await contexte.newPage();
  await page.goto('/');
  test.skip(!(await attendre3d(page)), 'pas de WebGL dans ce navigateur');
  expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
  await expect(page.locator('html')).toHaveClass(/visite/);
  // Le manège suit le défilement, comme chez tout le monde.
  await attendreLaSalle(page, expect, 0);
  await allerA(page, 2);
  await attendreLaSalle(page, expect, 2);
  expect(await presenceDe(page, 0)).toBe(0);
  await contexte.close();
});

test('à plat, avec la 3D : rien ne bouge, une image fixe de chaque tableau', async ({ browser }) => {
  test.setTimeout(240_000);
  const contexte = await browser.newContext({ viewport: COUCHE });
  const page = await contexte.newPage();
  await page.goto('/');
  const avec3d = await attendre3d(page);
  await expect(page.locator('html')).not.toHaveClass(/visite/);
  for (const texte of await page.locator('.salle__texte').all()) {
    await expect(texte).toBeVisible();
    await expect(texte).toHaveCSS('opacity', '1');
    await expect(texte).toHaveCSS('transform', 'none');
  }
  if (avec3d) {
    await expect(page.locator('html')).toHaveClass(/images/, { timeout: 60_000 });
    // La scène animée reste cachée : elle ne sert qu'à dessiner les six images.
    await expect(page.locator('.scene')).toBeHidden();
    const images = page.locator('.salle__image');
    await expect(images).toHaveCount(SALLES.length);
    await expect(page.locator('.salle__image[data-pris]')).toHaveCount(SALLES.length, { timeout: 120_000 });
    // Chaque image est bien dessinée : on y trouve plusieurs couleurs, pas un aplat.
    const couleurs = await images.evaluateAll((canvas) => canvas.map((image) => {
      const contexte2d = image.getContext('2d');
      const vues = new Set();
      for (let i = 1; i < 12; i += 1) {
        for (let j = 1; j < 12; j += 1) {
          const [r, v, b] = contexte2d.getImageData(Math.floor((image.width * i) / 12), Math.floor((image.height * j) / 12), 1, 1).data;
          vues.add(`${r >> 4},${v >> 4},${b >> 4}`);
        }
      }
      return vues.size;
    }));
    for (const nombre of couleurs) expect(nombre).toBeGreaterThan(5);
  }
  await contexte.close();
});

test('à plat, avec la 3D : une peinture arrivée en retard finit quand même dans son image fixe', async ({ browser }) => {
  test.setTimeout(240_000);
  const contexte = await browser.newContext({ viewport: COUCHE });
  const page = await contexte.newPage();
  // Sur une connexion lente, une peinture peut arriver bien après le reste. Ici, on retient
  // La Laitière jusqu'à ce que les images fixes soient prises sans elle.
  let laisserPasser;
  const feuVert = new Promise((suite) => { laisserPasser = suite; });
  await page.route('**/tableaux/vermeer-laitiere.webp', async (route) => {
    await feuVert;
    await route.continue();
  });
  await page.goto('/');
  test.skip(!(await attendre3d(page)), 'pas de WebGL dans ce navigateur');
  await expect(page.locator('.salle__image[data-pris]')).toHaveCount(SALLES.length, { timeout: 120_000 });
  // Le point le plus clair au milieu de la toile, dans l'image fixe de la cuisine.
  const image = page.locator('#cuisine .salle__image');
  const clarte = () => image.evaluate((canvas) => {
    const contexte2d = canvas.getContext('2d');
    let plusClair = 0;
    for (let i = -2; i <= 2; i += 1) {
      for (let j = -2; j <= 2; j += 1) {
        const [r, v, b] = contexte2d.getImageData(Math.floor(canvas.width * (0.58 + i * 0.03)), Math.floor(canvas.height * (0.415 + j * 0.04)), 1, 1).data;
        plusClair = Math.max(plusClair, (r + v + b) / 3);
      }
    }
    return Math.round(plusClair);
  });
  // Sans la peinture, la toile est sombre.
  expect(await clarte()).toBeLessThan(110);
  // La peinture arrive : l'image est reprise, on y trouve le mur clair de la cuisine.
  laisserPasser();
  await expect.poll(clarte, { timeout: 60_000 }).toBeGreaterThan(170);
  await contexte.close();
});

test('à l’impression : tout le texte à la suite, noir sur blanc, sans décor', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/');
  const avec3d = await attendre3d(page);
  // Au milieu de la visite, cinq textes sur six sont effacés : c'est le pire cas pour imprimer.
  if (avec3d) {
    await allerA(page, 3);
    await attendreLaSalle(page, expect, 3);
  }
  await page.emulateMedia({ media: 'print' });
  for (const texte of await page.locator('.salle__texte').all()) {
    await expect(texte).toBeVisible();
    await expect(texte).toHaveCSS('opacity', '1');
    await expect(texte).toHaveCSS('transform', 'none');
  }
  await expect(page.locator('.scene')).toBeHidden();
  await expect(page.locator('h1')).toHaveCSS('color', 'rgb(0, 0, 0)');
  await expect(page.locator('#accueil p').first()).toHaveCSS('color', 'rgb(0, 0, 0)');
  await expect(page.locator('#cuisine .salle__place')).toHaveCSS('position', 'static');
  // Plus de hauteur réservée au défilement : chaque étape a juste la hauteur de son texte.
  const vides = await page.locator('.salle').evaluateAll((salles) => salles.filter((salle) => salle.offsetHeight > salle.querySelector('.salle__place').offsetHeight + 1).length);
  expect(vides).toBe(0);
});

test('sans JavaScript : tout le contenu est lisible', async ({ browser }) => {
  const contexte = await browser.newContext({ javaScriptEnabled: false });
  const page = await contexte.newPage();
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Wesley');
  await expect(page.locator('.salle')).toHaveCount(SALLES.length);
  for (const texte of await page.locator('.salle__texte').all()) await expect(texte).toBeVisible();
  await expect(page.getByRole('link', { name: 'Mon profil GitHub' })).toBeVisible();
  await expect(page.locator('body')).not.toHaveCSS('background-color', TRANSPARENT);
  await expect(page.locator('.oeuvre img')).toHaveCount(SALLES.length - 1);
  await expect(page.locator('.oeuvre img').first()).toBeVisible();
  await expect(page.locator('.scene')).toBeHidden();
  await contexte.close();
});

test('collée dans un message, l’adresse du site montre un titre, une phrase et une image', async ({ page }) => {
  await sans3d(page);
  await page.goto('/');
  const balise = (nom) => page.locator(`meta[property="og:${nom}"]`).getAttribute('content');
  const adresse = await page.locator('link[rel="canonical"]').getAttribute('href');
  expect(adresse).toMatch(/^https:\/\/[a-z0-9.-]+\/$/);
  expect(await balise('url')).toBe(adresse);
  expect(await balise('title')).toBe(await page.title());
  expect(await balise('description')).toBe(await page.locator('meta[name="description"]').getAttribute('content'));
  // L'image annoncée est servie par le site, à la taille annoncée.
  const image = new URL(await balise('image'));
  expect(`${image.origin}/`).toBe(adresse);
  const taille = await page.evaluate((chemin) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve([img.naturalWidth, img.naturalHeight]);
    img.onerror = () => reject(new Error(`${chemin} est introuvable`));
    img.src = chemin;
  }), image.pathname);
  expect(taille).toEqual([Number(await balise('image:width')), Number(await balise('image:height'))]);
  expect(await balise('image:alt')).not.toBe('');
});
