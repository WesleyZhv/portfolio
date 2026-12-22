// Des mises en page réelles, mesurées dans le navigateur à quatre tailles d'écran : la
// taille de l'écran et la place de chaque texte, en pixels. C'est ce que main.js envoie à
// la 3D (voir sa fonction "mesurer").
import { readFileSync } from 'node:fs';

export const PAGES = {
  ordinateur: {
    largeur: 1280, hauteur: 720, utile: 1,
    textes: [
      { gauche: 58, haut: 166, largeur: 669, hauteur: 387 },
      { gauche: 58, haut: 230, largeur: 474, hauteur: 261 },
      { gauche: 58, haut: 164, largeur: 474, hauteur: 393 },
      { gauche: 58, haut: 168, largeur: 474, hauteur: 385 },
      { gauche: 58, haut: 132, largeur: 474, hauteur: 455 },
      { gauche: 58, haut: 212, largeur: 474, hauteur: 295 },
    ],
  },
  telephone: {
    largeur: 390, hauteur: 844, utile: 1,
    textes: [
      { gauche: 20, haut: 487, largeur: 350, hauteur: 338 },
      { gauche: 20, haut: 589, largeur: 350, hauteur: 236 },
      { gauche: 20, haut: 480, largeur: 350, hauteur: 344 },
      { gauche: 20, haut: 504, largeur: 350, hauteur: 320 },
      { gauche: 20, haut: 504, largeur: 350, hauteur: 320 },
      { gauche: 20, haut: 608, largeur: 350, hauteur: 217 },
    ],
  },
  tablette: {
    largeur: 768, hauteur: 1024, utile: 1,
    textes: [
      { gauche: 35, haut: 655, largeur: 699, hauteur: 350 },
      { gauche: 35, haut: 812, largeur: 699, hauteur: 193 },
      { gauche: 35, haut: 719, largeur: 699, hauteur: 286 },
      { gauche: 35, haut: 746, largeur: 699, hauteur: 259 },
      { gauche: 35, haut: 746, largeur: 699, hauteur: 259 },
      { gauche: 35, haut: 783, largeur: 699, hauteur: 222 },
    ],
  },
  grandEcran: {
    largeur: 1920, hauteur: 1080, utile: 1,
    textes: [
      { gauche: 72, haut: 298, largeur: 865, hauteur: 483 },
      { gauche: 72, haut: 396, largeur: 544, hauteur: 289 },
      { gauche: 72, haut: 358, largeur: 544, hauteur: 365 },
      { gauche: 72, haut: 347, largeur: 544, hauteur: 386 },
      { gauche: 72, haut: 312, largeur: 544, hauteur: 456 },
      { gauche: 72, haut: 377, largeur: 544, hauteur: 326 },
    ],
  },
};

// Les étapes de la page et les proportions de leurs peintures (largeur divisée par
// hauteur), lues dans index.html comme le fait main.js. La dernière étape n'a pas de
// peinture : son cadre est vide, aux proportions de VIDE.
const page = readFileSync(new URL('../../public/index.html', import.meta.url), 'utf8');
const sections = page.split('<section ').slice(1);
export const IDS = sections.map((section) => /^id="([^"]+)"/.exec(section)[1]);
export const VIDE = 0.8;
export const PROPORTIONS = sections.map((section) => {
  const image = /<img src="\/tableaux\/[^"]+" width="(\d+)" height="(\d+)"/.exec(section);
  return image ? Number(image[1]) / Number(image[2]) : VIDE;
});
