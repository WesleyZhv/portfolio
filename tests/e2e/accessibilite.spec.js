// Accessibilité : axe-core vérifie les règles WCAG 2.2 niveaux A et AA, puis des tests
// au clavier.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { SALLES, allerA, attendre3d, attendreLaSalle, presenceDe, sans3d } from './outils.js';

const NORMES = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function violations(page) {
  const resultat = await new AxeBuilder({ page }).withTags(NORMES).analyze();
  return resultat.violations.map((v) => ({ regle: v.id, elements: v.nodes.map((n) => n.target.join(' ')) }));
}

test('page à plat, sans la 3D : aucune violation WCAG A/AA', async ({ page }) => {
  await sans3d(page);
  await page.goto('/');
  expect(await attendre3d(page)).toBe(false);
  await expect(page.locator('.scene')).toBeHidden();
  expect(await violations(page)).toEqual([]);
});

test('pendant la visite en 3D : aucune violation WCAG A/AA, à l’accueil comme devant un tableau', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/');
  test.skip(!(await attendre3d(page)), 'pas de WebGL dans ce navigateur');
  // axe ne sait pas lire les couleurs d'un canvas : il compare le texte à la couleur de
  // fond de la page. Le contraste réel, sur l'image rendue, est mesuré dans rendu.spec.js.
  await attendreLaSalle(page, expect, 0);
  expect(await violations(page)).toEqual([]);
  await allerA(page, 2);
  await attendreLaSalle(page, expect, 2);
  expect(await violations(page)).toEqual([]);
});

test('en mouvement réduit, avec les images fixes : aucune violation WCAG A/AA', async ({ browser }) => {
  test.setTimeout(240_000);
  const contexte = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await contexte.newPage();
  await page.goto('/');
  if (await attendre3d(page)) await expect(page.locator('html')).toHaveClass(/images/, { timeout: 60_000 });
  expect(await violations(page)).toEqual([]);
  await contexte.close();
});

test('page 404 : aucune violation WCAG A/AA', async ({ page }) => {
  await page.goto('/une-page-qui-n-existe-pas');
  expect(await violations(page)).toEqual([]);
});

test('un seul h1, et les titres ne sautent pas de niveau', async ({ page }) => {
  await sans3d(page);
  await page.goto('/');
  await expect(page.locator('h1')).toHaveCount(1);
  const niveaux = await page.locator('h1, h2, h3, h4').evaluateAll((titres) => titres.map((t) => Number(t.tagName[1])));
  expect(niveaux).toEqual([1, 2, 2, 2, 2, 2]);
});

test('chaque étape est une région nommée par son titre', async ({ page }) => {
  await sans3d(page);
  await page.goto('/');
  for (const nom of ['Wesley', 'Cuisinier', 'Étudiant', 'Informaticien', 'L’assistant IA', 'La suite']) {
    await expect(page.getByRole('region', { name: nom })).toHaveCount(1);
  }
});

test('chaque peinture a un texte de remplacement et un cartel qui nomme le peintre', async ({ page }) => {
  await sans3d(page);
  await page.goto('/');
  const oeuvres = await page.locator('.oeuvre').evaluateAll((figures) => figures.map((figure) => ({
    alt: figure.querySelector('img').getAttribute('alt') || '',
    cartel: figure.querySelector('figcaption').textContent.trim(),
    titre: figure.querySelector('figcaption cite')?.textContent.trim() || '',
  })));
  expect(oeuvres).toHaveLength(SALLES.length - 1);
  for (const { alt, cartel, titre } of oeuvres) {
    // Le texte de remplacement décrit ce qu'on voit ; le cartel donne peintre, titre, date et lieu.
    expect(alt.length, alt).toBeGreaterThan(30);
    expect(titre, cartel).not.toBe('');
    expect(cartel, cartel).toMatch(/^\p{Lu}.+, .+, .*\d{4}/u);
  }
});

test('le décor est caché aux lecteurs d’écran : la scène et les vues fixes des tableaux', async ({ page }) => {
  // On lit le HTML de départ, avant que le script ne retire ou ne dessine quoi que ce soit.
  const html = await (await page.request.get('/')).text();
  expect(html).toMatch(/<canvas class="scene" aria-hidden="true">/);
  expect(html.match(/<canvas class="salle__image" aria-hidden="true">/g)).toHaveLength(SALLES.length);
  expect(html.match(/<canvas/g)).toHaveLength(SALLES.length + 1);
});

test('au clavier : le lien d’évitement mène au contenu', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'pas de clavier physique sur mobile');
  await sans3d(page);
  await page.goto('/');
  await page.keyboard.press('Tab');
  const lien = page.getByRole('link', { name: 'Aller au contenu' });
  await expect(lien).toBeFocused();
  await expect(lien).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#contenu$/);
});

test('au clavier pendant la visite : le focus emmène le visiteur à l’étape du lien', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'pas de clavier physique sur mobile');
  test.setTimeout(240_000);
  await page.goto('/');
  test.skip(!(await attendre3d(page)), 'pas de WebGL dans ce navigateur');
  await attendreLaSalle(page, expect, 0);
  // Le lien actif est-il bien ce qu'on voit à sa place ?
  const etat = () => page.evaluate(() => {
    const actif = document.activeElement;
    const cadre = actif.getBoundingClientRect();
    const dessus = document.elementFromPoint(cadre.left + cadre.width / 2, cadre.top + cadre.height / 2);
    return { lien: actif.textContent.trim(), visible: actif.contains(dessus) };
  });
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Aller au contenu' })).toBeFocused();
  // Les trois liens suivants sont à la dernière étape, cinq tableaux plus loin.
  for (const nom of ['Le code de ce site', 'Mon profil GitHub', 'Revenir au début']) {
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: nom })).toBeFocused();
    await attendreLaSalle(page, expect, SALLES.length - 1);
    await expect.poll(etat, { timeout: 30_000 }).toEqual({ lien: nom, visible: true });
  }
  // Retour en arrière : le lien d'évitement, tout en haut.
  for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+Tab');
  await expect(page.getByRole('link', { name: 'Aller au contenu' })).toBeFocused();
  await expect(page.getByRole('link', { name: 'Aller au contenu' })).toBeInViewport();
});

test('« Revenir au début » ramène à l’accueil et y place le focus', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/');
  test.skip(!(await attendre3d(page)), 'pas de WebGL dans ce navigateur');
  await allerA(page, SALLES.length - 1);
  await attendreLaSalle(page, expect, SALLES.length - 1);
  await page.getByRole('link', { name: 'Revenir au début' }).click();
  await expect(page.locator('#accueil')).toBeFocused();
  await expect(page).toHaveURL(/#accueil$/);
  await expect.poll(() => page.evaluate(() => Math.round(window.scrollY)), { timeout: 60_000 }).toBe(0);
  await attendreLaSalle(page, expect, 0);
  expect(await presenceDe(page, SALLES.length - 1)).toBe(0);
});

test('à plat, « Revenir au début » remonte en haut de la page', async ({ page }) => {
  await sans3d(page);
  await page.goto('/');
  expect(await attendre3d(page)).toBe(false);
  await expect(page.locator('.scene')).toBeHidden();
  await page.getByRole('link', { name: 'Revenir au début' }).click();
  await expect(page).toHaveURL(/#accueil$/);
  await expect(page.locator('h1')).toBeInViewport();
});

test('chaque lien a un nom, et les liens externes sont en https', async ({ page }) => {
  await sans3d(page);
  await page.goto('/');
  const liens = await page.locator('a').evaluateAll((elements) => elements.map((a) => ({ nom: a.textContent.trim(), adresse: a.getAttribute('href') })));
  expect(liens).toHaveLength(4);
  for (const { nom, adresse } of liens) {
    expect(nom, adresse).not.toBe('');
    expect(adresse, nom).toMatch(/^(#|https:\/\/github\.com\/WesleyZhv(\/portfolio)?$)/);
  }
});
