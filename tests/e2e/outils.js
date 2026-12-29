// Outils communs aux tests.

export const SALLES = ['#accueil', '#cuisine', '#ecole', '#bureau', '#assistant', '#suite'];

// Un téléphone tenu couché : les textes ne tiennent pas à côté des tableaux. La page se met
// à plat et, quand la 3D a démarré, elle montre une image fixe de chaque tableau.
export const COUCHE = { width: 844, height: 390 };

// Bloque le fichier de la 3D : la page se comporte comme sur un navigateur sans WebGL.
// Les tests qui ne portent pas sur la 3D vont plus vite ainsi.
export async function sans3d(page) {
  await page.route('**/js/scene-*.js', (route) => route.abort());
}

// Le navigateur sait-il faire de la 3D ? C'est la question que la page se pose au démarrage.
// La réponse ne change pas d'un test à l'autre : on ne la demande qu'une fois.
let webgl;
async function aWebGL(page) {
  webgl ??= await page.evaluate(() => {
    try {
      const essai = document.createElement('canvas').getContext('webgl2');
      essai?.getExtension('WEBGL_lose_context')?.loseContext();
      return Boolean(essai);
    } catch {
      return false;
    }
  });
  return webgl;
}

// Attend la fin du démarrage de la 3D. Renvoie faux quand il n'y en aura pas : soit ce
// navigateur n'a pas WebGL (la page reste à plat et garde son canvas caché), soit la 3D n'a
// pas pu démarrer (la page retire alors le canvas).
export async function attendre3d(page) {
  if (!(await aWebGL(page))) return false;
  await page.locator('html.scene-prete, body:not(:has(.scene))').first().waitFor({ state: 'attached', timeout: 60_000 });
  const prete = (await page.locator('html.scene-prete').count()) === 1;
  // En visite, la salle arrive en fondu : on attend qu'elle soit pleinement affichée.
  if (prete && (await page.locator('html.visite').count()) === 1) {
    await page.locator('.scene').evaluate((scene) => new Promise((suite) => {
      const verifier = () => (getComputedStyle(scene).opacity === '1' ? suite() : setTimeout(verifier, 50));
      verifier();
    }));
  }
  return prete;
}

// Fait défiler jusqu'à l'étape numéro k (chaque étape est une section "salle" de la page).
// "part" avance dans sa hauteur de défilement : 0 pour son tout début (l'arrêt devant le
// tableau), 0.5 pour la mi-chemin.
export async function allerA(page, k, part = 0) {
  await page.evaluate(([numero, avance]) => {
    const salles = [...document.querySelectorAll('.salle')];
    const haut = salles[numero].getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, Math.ceil(haut + salles[numero].offsetHeight * avance));
  }, [k, part]);
}

// L'opacité du texte d'une étape, telle que le navigateur l'affiche.
export function presenceDe(page, k) {
  return page.locator('.salle__texte').nth(k).evaluate((texte) => Number(getComputedStyle(texte).opacity));
}

// Attend que le manège soit arrêté sur le tableau k : son texte est alors pleinement visible.
export async function attendreLaSalle(page, expect, k) {
  await expect.poll(() => presenceDe(page, k), { message: `texte de l’étape ${k}`, timeout: 60_000 }).toBe(1);
}

// Couleur d'un point de l'écran : [rouge, vert, bleu]. On photographie un seul pixel et on
// lit le fichier PNG à la main (ses données sont compressées avec zlib, fourni par Node).
export async function couleurEn(page, x, y) {
  const { inflateSync } = await import('node:zlib');
  const png = await page.screenshot({ clip: { x, y, width: 1, height: 1 } });
  const morceaux = [];
  let position = 8;                                   // après la signature du fichier
  while (position < png.length) {
    const longueur = png.readUInt32BE(position);
    const type = png.toString('latin1', position + 4, position + 8);
    if (type === 'IDAT') morceaux.push(png.subarray(position + 8, position + 8 + longueur));
    position += 12 + longueur;
  }
  // Premier octet : le filtre de la ligne. Pour le tout premier pixel, il ne change rien.
  const pixels = inflateSync(Buffer.concat(morceaux));
  return [pixels[1], pixels[2], pixels[3]];
}

// Le contraste entre deux couleurs, selon la formule des WCAG (de 1 à 21).
export function contraste(a, b) {
  const luminance = ([rouge, vert, bleu]) => {
    const [r, v, bl] = [rouge, vert, bleu].map((valeur) => {
      const part = valeur / 255;
      return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * v + 0.0722 * bl;
  };
  const [clair, sombre] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (clair + 0.05) / (sombre + 0.05);
}
