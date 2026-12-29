// Point d'entrée. esbuild assemble ce fichier et ses imports dans public/js/
// (voir "npm run build"). La 3D part dans un fichier séparé, chargé après coup.
//
// La page a deux modes :
// - « visite » : la salle des tableaux occupe l'écran. Le défilement fait tourner le
//   manège, et le texte de chaque étape apparaît à côté de son tableau ;
// - « à plat » : les étapes se suivent l'une sous l'autre, chacune avec une image fixe.
// Le mode à plat sert si un texte ne tient pas dans l'écran (téléphone couché, page très
// agrandie) ou si le navigateur n'a pas de 3D.
// La visite s'affiche aussi quand le système demande moins d'animations. Sous Windows, ce
// réglage est souvent coupé pour gagner en vitesse : ces visiteurs ne verraient jamais le
// manège. Il ne tourne que si le visiteur fait défiler, et le décor se fige quelques
// secondes après son dernier geste.

import Lenis from 'lenis';

// Petit écran ou écran tactile : la 3D passe en version légère (pas de reflet au sol,
// images moins fines).
const petitEcran = matchMedia('(max-width: 54rem), (pointer: coarse)').matches;
const racine = document.documentElement;
const canvas = document.querySelector('.scene');
const salles = [...document.querySelectorAll('.salle')];
const places = salles.map((salle) => salle.querySelector('.salle__place'));
const textes = salles.map((salle) => salle.querySelector('.salle__texte'));
const cadres = salles.map((salle) => salle.querySelector('.salle__image'));
// Les peintures : l'adresse de l'image et ses proportions, lues dans la page. La dernière
// étape n'en a pas : son cadre est vide.
const oeuvres = salles.map((salle) => {
  const image = salle.querySelector('.oeuvre img');
  if (!image) return null;
  return { source: image.getAttribute('src'), proportion: Number(image.getAttribute('width')) / Number(image.getAttribute('height')) };
});
const borne = (v) => Math.min(1, Math.max(0, v));
const lisse = (v) => { const t = borne(v); return t * t * (3 - 2 * t); };
// La part du défilement d'une étape passée à l'arrêt devant le tableau, avant de repartir.
const PAUSE_ACCUEIL = 0.2;
const PAUSE = 0.34;

let scene = null;
let lenis = null;
let visite = false;
let troisD = aLa3D();
let hauts = [];                 // position de chaque étape dans la page
let photos = 0;
// Ce qui est appliqué à chaque texte, pour ne toucher à la page que si quelque chose change.
const poses = textes.map(() => ({ presence: -1, transformation: '' }));

choisirLeMode();
reperer();
relierLesAncres();
document.addEventListener('focusin', (evenement) => montrerLeFocus(evenement.target));
// La mise en page change avec la fenêtre, mais aussi quand un texte change de taille sans
// elle : police arrivée, texte agrandi dans les réglages du navigateur, traduction
// automatique. Un seul observateur surveille la page, le canvas et les textes.
const observateur = new ResizeObserver(toutRevoir);
[document.body, canvas, ...textes].forEach((element) => observateur.observe(element));
document.fonts.ready.then(toutRevoir);
window.addEventListener('resize', surChangementDeTaille);

// Three.js pèse environ 600 Ko : on le charge à part pour ne pas retarder le texte.
if (troisD) {
  try {
    const { creerScene } = await import('./scene.js');
    scene = await creerScene(canvas, { leger: petitEcran, fige: !visite, mesurer, oeuvres, surPeinture: reprendreLesPhotos });
    racine.classList.add('scene-prete');
    if (visite) dessiner(performance.now());
    else photographier();
  } catch {
    // La carte graphique a refusé : la page continue sans la 3D.
    troisD = false;
    canvas.remove();
    choisirLeMode();
    reperer();
  }
}

// Le navigateur sait-il dessiner en 3D ? On le lui demande sur un canvas d'essai, qu'on
// libère aussitôt.
function aLa3D() {
  try {
    const essai = document.createElement('canvas').getContext('webgl2');
    essai?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(essai);
  } catch {
    return false;
  }
}

// Le mode et la place des étapes : peu coûteux, on peut le refaire souvent.
function surChangementDeTaille() {
  choisirLeMode();
  reperer();
}

// La même chose, et la 3D remesure la page : place des textes, taille du canvas. À plat,
// on reprend les images fixes.
function toutRevoir() {
  surChangementDeTaille();
  if (!scene) return;
  if (visite) scene.remesurer();
  else photographier();
}

// Chaque texte tient-il dans l'écran en laissant sa place au tableau ?
// La question se pose avec la mise en page de la visite : on l'applique le temps de mesurer.
function tientDansLaVisite() {
  const classes = racine.className;
  racine.classList.add('visite');
  racine.classList.remove('images');
  const tient = textes.every((texte, i) => {
    const style = getComputedStyle(places[i]);
    const hauteur = places[i].clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const largeur = places[i].clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    if (texte.scrollWidth > largeur + 1) return false;
    // Le texte est à côté du tableau si l'écran est large, sinon dessous : il doit alors
    // lui laisser au moins quatre dixièmes de la hauteur.
    const aCote = texte.offsetWidth < places[i].clientWidth * 0.62;
    return texte.offsetHeight <= hauteur * (aCote ? 0.9 : 0.6) + 1;
  });
  if (racine.className !== classes) racine.className = classes;
  return tient;
}

function choisirLeMode() {
  const voulu = troisD && tientDansLaVisite();
  if (voulu === visite) return;
  visite = voulu;
  racine.classList.toggle('visite', visite);
  if (visite) {
    racine.classList.remove('images');
    // Lenis lisse le défilement à la molette : le manège tourne sans à-coups. De lui-même,
    // il arrêterait de lisser quand le système demande moins d'animations : on lui demande de
    // garder le même défilement pour tout le monde (voir en tête de fichier).
    lenis = new Lenis({ lerp: 0.1, respectReducedMotion: false });
    requestAnimationFrame(boucle);
  } else {
    lenis.destroy();
    lenis = null;
    textes.forEach((texte, i) => {
      poses[i] = { presence: -1, transformation: '' };
      texte.style.opacity = '';
      texte.style.transform = '';
      texte.style.pointerEvents = '';
    });
  }
  scene?.figer(!visite);
  if (scene && !visite) photographier();
}

// Une seule boucle pour tout : le défilement d'abord, la 3D ensuite, puis les textes.
// Ainsi un texte et son tableau arrivent et repartent dans la même image.
function boucle(maintenant) {
  if (!visite) return;
  lenis.raf(maintenant);
  dessiner(maintenant);
  requestAnimationFrame(boucle);
}

function dessiner(maintenant) {
  const etat = lire();
  // La 3D dit où en est vraiment le manège, qui suit le défilement avec un peu de retard.
  // Tant qu'elle n'est pas arrivée, les textes suivent le défilement tel quel.
  const etape = scene ? scene.image(maintenant, etat) : etat.u;
  textes.forEach((texte, k) => {
    const pose = poses[k];
    const ecart = etape - k;
    // Un texte ne se voit que devant son tableau : il s'efface quand le manège repart, en
    // glissant dans le même sens que lui.
    const presence = Math.round(lisse(1 - Math.abs(ecart) * 2.7) * 50) / 50;
    if (presence !== pose.presence) {
      pose.presence = presence;
      texte.style.opacity = presence;
      // Un texte effacé ne doit gêner ni le clic ni la sélection.
      texte.style.pointerEvents = presence > 0.5 ? '' : 'none';
    }
    const transformation = presence > 0 && presence < 1 ? `translate3d(${(-ecart * 7).toFixed(2)}vw, 0, 0)` : '';
    if (transformation !== pose.transformation) {
      pose.transformation = transformation;
      texte.style.transform = transformation;
    }
  });
}

function reperer() {
  const defilement = window.scrollY;
  hauts = salles.map((salle) => salle.getBoundingClientRect().top + defilement);
}

// Où en est la visite. "u" est l'étape : 0 à l'accueil, 1 en cuisine, 1,5 à mi-chemin de
// l'école. Au début de chaque étape le manège s'arrête ("tenue" va de 0 à 1
// pendant cet arrêt), puis il tourne jusqu'au tableau suivant.
function lire() {
  const defilement = window.scrollY;
  const derniere = hauts.length - 1;
  let k = 0;
  // (À un demi-pixel près : selon le zoom, la position d'une étape ne tombe pas toujours
  // sur un pixel entier, et le défilement ne pourrait alors jamais l'atteindre tout à fait.)
  for (let i = 1; i <= derniere; i += 1) if (defilement >= hauts[i] - 0.5) k = i;
  if (k === derniere) return { u: k, tenue: 0 };
  const longueur = hauts[k + 1] - hauts[k];
  const pause = longueur * (k === 0 ? PAUSE_ACCUEIL : PAUSE);
  const avance = defilement - hauts[k];
  if (avance <= pause) return { u: k, tenue: borne(avance / pause) };
  return { u: k + borne((avance - pause) / (longueur - pause)), tenue: 1 };
}

// Ce que la 3D doit savoir de la mise en page pour s'y accorder, en pixels : la taille
// du canvas, la part toujours visible et la place de chaque texte (elle met le tableau à
// côté, ou au-dessus). Les mesures "offset" donnent la place du texte dans la page sans
// tenir compte du glissement qu'on lui applique quand le manège tourne.
function mesurer() {
  const largeur = canvas.clientWidth || 1;
  const hauteur = canvas.clientHeight || 1;
  return {
    largeur,
    hauteur,
    // Sur téléphone, la barre du navigateur cache le bas de l'écran tant qu'on n'a pas
    // défilé : "utile" est la part haute du canvas qui reste toujours visible.
    utile: Math.min(1, (places[0].offsetHeight || hauteur) / hauteur),
    textes: textes.map((texte) => ({
      gauche: texte.offsetLeft,
      haut: texte.offsetTop,
      largeur: texte.offsetWidth,
      hauteur: texte.offsetHeight,
    })),
  };
}

// À plat, chaque étape montre une image fixe de son tableau : la 3D la dessine une fois
// dans le canvas ordinaire de l'étape. On attend un instant que la mise en page se pose.
function photographier() {
  clearTimeout(photos);
  photos = setTimeout(() => {
    if (!scene || visite) return;
    racine.classList.add('images');
    const finesse = Math.min(window.devicePixelRatio, 2);
    cadres.forEach((cadre, k) => {
      const largeur = Math.round(cadre.clientWidth * finesse);
      const hauteur = Math.round(cadre.clientHeight * finesse);
      if (!largeur || !hauteur) return;
      if (cadre.width === largeur && cadre.height === hauteur && cadre.dataset.pris) return;
      cadre.width = largeur;
      cadre.height = hauteur;
      scene.photographier(k, cadre);
      cadre.dataset.pris = 'oui';
    });
  }, 120);
}

// Une peinture vient d'arriver (sur une connexion lente, bien après le reste). À plat, les
// images fixes déjà prises montrent encore une toile sombre : on les reprend avec elle.
function reprendreLesPhotos() {
  cadres.forEach((cadre) => { delete cadre.dataset.pris; });
  if (scene && !visite) photographier();
}

// Au clavier (Tab, Maj+Tab), le focus peut arriver sur un lien d'une étape où l'on n'est
// pas : il serait actif sans être visible. On y emmène alors le visiteur, tout de suite.
function montrerLeFocus(element) {
  if (!visite || !element.matches(':focus-visible')) return;
  const k = textes.findIndex((texte) => texte.contains(element));
  if (k < 0) return;
  const ajuster = () => {
    if (lire().u === k) return;
    lenis.scrollTo(hauts[k], { immediate: true, force: true });
    scene?.rejoindre();
  };
  ajuster();
  // Le navigateur fait parfois défiler la page de lui-même juste après : on revérifie à l'image suivante.
  requestAnimationFrame(() => { if (visite && document.activeElement === element) ajuster(); });
}

// Liens internes : défilement lissé jusqu'à l'étape, puis le focus la rejoint (clavier,
// lecteurs d'écran). À plat, le navigateur fait le saut lui-même.
function relierLesAncres() {
  document.querySelectorAll('a[href^="#"]').forEach((lien) => {
    lien.addEventListener('click', (evenement) => {
      const ancre = lien.getAttribute('href');
      const destination = document.querySelector(ancre);
      if (!destination || !lenis) return;
      evenement.preventDefault();
      lenis.scrollTo(destination);
      history.replaceState(null, '', ancre);
      destination.setAttribute('tabindex', '-1');
      destination.focus({ preventScroll: true });
    });
  });
}
