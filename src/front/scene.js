// La scène 3D : la salle sombre, le manège des tableaux, le projecteur et la caméra.
//
// Principe : à chaque image, main.js dit où en est le défilement (l'étape "u" : 0 pour
// l'accueil, 1 pour la cuisine, 1,5 à mi-chemin de l'école). La scène fait tourner le
// manège jusque-là, en douceur, et place la caméra pour que le tableau de face tienne à
// côté du texte. Elle renvoie à main.js l'étape où elle en est vraiment, pour que les
// textes la suivent. Quand plus rien ne bouge depuis quelques secondes, elle arrête de
// dessiner.

import {
  BackSide, BoxGeometry, Color, MathUtils, Mesh, MeshBasicMaterial, NeutralToneMapping, PerspectiveCamera, PMREMGenerator,
  PointLight, Scene, SpotLight, Vector3, VSMShadowMap, WebGLRenderer,
} from 'three';
import { MANEGE, MOULURE, SALLE } from './plan.js';
import { tracer } from './parcours.js';
import { cadrer, deprojeter, optique, poseSurParcours } from './visite.js';
import { creerSalle } from './salle.js';
import { creerManege } from './tableaux.js';

const { clamp, smoothstep } = MathUtils;
// Secondes sans geste du visiteur avant de s'endormir. Moins de cinq : c'est la limite
// des WCAG pour un mouvement qui tourne tout seul à côté d'un texte (critère 2.2.2).
const VEILLE = 4.5;
const ALLURE = 2.6;                    // la rotation la plus rapide, en tableaux par seconde
// La finesse la plus basse sur une machine lente : un point calculé pour deux points d'écran
// dans chaque sens, soit quatre fois moins de points à calculer qu'à la finesse 1.
const FINESSE_MIN = 0.5;
const PROCHE = 0.3;
const LOIN = 60;
// Le projecteur : au plafond, en avant du tableau de face et sur sa gauche. "CONE" est le
// demi-angle de sa lumière, "FAISCEAU" celui du cône qu'on voit dans l'air (en radians).
const LAMPE = new Vector3(-1.2, 5, 2.5);
const CONE = 0.36;
const FAISCEAU = 0.17;
const PUISSANCE = 64;                  // la force du projecteur, en plein
const RASANTE = 34;                    // celle des deux lampes du mur du fond
// De combien la souris peut décaler la caméra, en mètres.
const JEU = 0.3;

// "surPeinture" est appelé chaque fois que l'image d'une peinture vient d'arriver.
export async function creerScene(canvas, { leger = false, fige: figeAuDepart = false, mesurer, oeuvres, surPeinture = () => {} }) {
  // Figée, la scène ne sert qu'à prendre des images fixes (voir "photographier").
  let statique = figeAuDepart;

  const rendu = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  // La finesse de l'image : au mieux deux points calculés par point d'écran. Si la machine
  // peine, on la baisse d'un cran (voir "menager") : une image un peu moins fine vaut mieux
  // qu'un manège saccadé.
  let finesse = Math.min(window.devicePixelRatio, leger ? 1.5 : 2);
  let lenteurs = 0;
  rendu.setPixelRatio(finesse);
  rendu.toneMapping = NeutralToneMapping;
  rendu.shadowMap.enabled = true;
  rendu.shadowMap.type = VSMShadowMap;      // ombres aux bords doux
  rendu.setClearColor('#07080a');

  const scene = new Scene();
  // La lumière d'ambiance : celle d'une salle plongée dans la pénombre, avec quelques
  // sources plus vives. C'est ce que reflète l'or des cadres.
  const eclairer = () => {
    scene.environment?.dispose();
    const generateur = new PMREMGenerator(rendu);
    scene.environment = generateur.fromScene(creerAmbiance(), 0.03).texture;
    generateur.dispose();
  };
  eclairer();

  let sommeil = 0;                 // secondes depuis le dernier mouvement
  function reveiller() { sommeil = 0; }

  const anisotropie = Math.min(8, rendu.capabilities.getMaxAnisotropy());
  const salle = creerSalle({ leger, anisotropie });
  const manege = creerManege({ oeuvres, anisotropie, avecReflet: !leger, auChargement() { reveiller(); surPeinture(); } });
  scene.add(salle.monde, salle.sol, salle.faisceau, salle.poussiere, manege.groupe);
  if (salle.reflet) scene.add(salle.reflet, manege.reflet);

  // Le projecteur éclaire le tableau de face, et c'est lui qui porte les ombres.
  const projecteur = new SpotLight('#fff7ea', PUISSANCE, 16, CONE, 0.9, 1.4);
  projecteur.position.copy(LAMPE);
  projecteur.target.position.set(0, MANEGE.centre, 0);
  projecteur.castShadow = true;
  projecteur.shadow.mapSize.set(leger ? 1024 : 2048, leger ? 1024 : 2048);
  projecteur.shadow.camera.near = 1;
  projecteur.shadow.camera.far = 16;
  projecteur.shadow.bias = -0.0006;
  projecteur.shadow.radius = 5;
  projecteur.shadow.blurSamples = 12;
  scene.add(projecteur, projecteur.target);
  // Deux lampes rasantes sur le mur du fond : elles font ressortir ses boiseries.
  const rasantes = [-1, 1].map((cote) => {
    const rasante = new SpotLight('#c6d3ea', RASANTE, 13, 0.8, 1, 1.2);
    rasante.position.set(cote * 5, SALLE.hauteur - 0.15, SALLE.fond + 2.3);
    rasante.target.position.set(cote * 5.4, 1.4, SALLE.fond);
    scene.add(rasante, rasante.target);
    return rasante;
  });
  // La lampe du visiteur : elle suit la souris devant le tableau et fait jouer sa dorure.
  const torche = new PointLight('#ffd9a8', 0, 3.4, 1.6);
  scene.add(torche);

  const camera = new PerspectiveCamera(40, 1, PROCHE, LOIN);

  /* --------------------------------------------------------- mise en place */

  let objectif = optique(1, 1);
  let taille = { largeur: 1, hauteur: 1 };
  let cles = [];                  // la pose de la caméra à chaque étape

  // Tout ce qui dépend de la mise en page : la pose de la caméra à chaque étape. Le calcul
  // est dans parcours.js.
  function disposer() {
    const page = mesurer();
    taille = { largeur: page.largeur, hauteur: page.hauteur };
    rendu.setSize(page.largeur, page.hauteur, false);
    ({ objectif, cles } = tracer(page, manege.tailles));
    reveiller();
  }

  /* ------------------------------------------------------------ mouvement */

  const cible = { u: 0, tenue: 0 };
  let etape = 0;                   // où en est le manège (il suit "cible.u")
  let elan = 0;                    // son petit mouvement pendant un arrêt
  let torsion = 0;                 // de combien les tableaux pivotent sur eux-mêmes
  let vitesseDeTorsion = 0;
  const vue = {};                  // la pose de la caméra, souris comprise
  const pointeur = { x: 0, y: 0, present: 0 };
  const souris = { x: 0, y: 0, present: 0 };
  let premiere = true;
  let horloge = 0;                 // le temps du décor (il s'arrête pendant le sommeil)
  // Le projecteur : éteint à l'arrivée du visiteur, il s'allume une seconde plus tard
  // (voir "allumer"). "chauffe" compte les secondes depuis la première image.
  let allumage = statique ? 1 : 0;
  let chauffe = 0;
  let eclat = 0;                   // le surcroît de lumière quand un tableau arrive de face
  let pose = true;                 // le manège est-il arrêté devant un tableau ?

  // Applique une pose à la caméra. L'objectif est « à décentrement » : la ligne d'horizon
  // peut monter ou descendre dans l'image sans que la caméra se penche, et les cadres
  // restent bien d'aplomb, comme sur une photo d'architecture.
  function viser(pose) {
    camera.position.set(pose.x, pose.y, pose.z);
    camera.rotation.set(0, -pose.cap, 0);
    camera.updateMatrixWorld(true);
    const { tanH, tanV } = objectif;
    camera.projectionMatrix.makePerspective(
      -PROCHE * tanH * (1 + pose.decalage), PROCHE * tanH * (1 - pose.decalage),
      PROCHE * tanV * (1 - pose.horizon), -PROCHE * tanV * (1 + pose.horizon),
      PROCHE, LOIN,
    );
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  // Met le décor dans l'état d'une étape : le manège, le projecteur et son faisceau.
  function eclairerLeTableau(tour, penche) {
    manege.tourner(tour, { penche, torsion, allumage });
    projecteur.target.position.set(penche[0] * 0.22, MANEGE.centre + penche[1] * 0.14, 0);
    salle.braquer(LAMPE, projecteur.target.position, FAISCEAU);
    salle.animer(horloge);
    // La lumière respire avec le manège : elle baisse quand il tourne et remonte quand un
    // tableau se présente de face, avec un léger surcroît à l'arrivée.
    const entreDeux = Math.abs(tour - Math.round(tour));
    const souffle = 0.6 + 0.4 * smoothstep(1 - entreDeux / 0.4, 0, 1);
    const part = allumage * souffle * (1 + 0.16 * eclat);
    projecteur.intensity = PUISSANCE * part;
    salle.doser(part);
    for (const rasante of rasantes) rasante.intensity = RASANTE * (0.3 + 0.7 * allumage);
  }

  // L'allumage du projecteur, "t" secondes après la première image : rien d'abord (la
  // salle apparaît dans la pénombre), un premier éclat bref, puis la lumière monte.
  function allumer(t) {
    if (t < 0.75) return 0;
    if (t < 0.83) return 0.5 * smoothstep(t, 0.75, 0.83);
    if (t < 0.95) return 0.5 - 0.4 * smoothstep(t, 0.83, 0.95);
    return 0.1 + 0.9 * smoothstep(t, 0.95, 2);
  }

  function calculer(dt) {
    const direct = premiere || statique;
    let ecart = 0;

    // Le manège suit le défilement en douceur. Sa vitesse est limitée : même quand la page
    // saute d'un coup (lien, touche Fin), on voit passer les tableaux un par un.
    const reste = cible.u - etape;
    ecart += Math.abs(reste);
    const avant = etape;
    etape += direct ? reste : clamp(reste * (1 - Math.exp(-dt * 7)), -ALLURE * dt, ALLURE * dt);
    // Pendant l'arrêt devant un tableau, il ne se fige pas : il tourne d'un rien, puis revient.
    const voulu = 0.04 * Math.sin(Math.PI * cible.tenue) ** 2;
    ecart += Math.abs(voulu - elan);
    elan += (voulu - elan) * (direct ? 1 : 1 - Math.exp(-dt * 6));
    // Les tableaux sont comme suspendus : quand le manège est lancé, ils pivotent un peu
    // sur eux-mêmes, en retard sur lui, et se remettent droits quand il s'arrête.
    if (direct) {
      torsion = 0;
      vitesseDeTorsion = 0;
    } else {
      const lancee = dt > 0 ? (etape - avant) / dt : 0;
      vitesseDeTorsion += ((-lancee * 0.06 - torsion) * 55 - vitesseDeTorsion * 8) * dt;
      torsion += vitesseDeTorsion * dt;
      ecart += Math.abs(torsion) + Math.abs(vitesseDeTorsion) * 0.05;
    }

    // La souris décale un peu la caméra : la salle glisse en profondeur derrière le
    // tableau de face, qui lui ne quitte pas sa place à côté du texte.
    const suivi = direct ? 1 : 1 - Math.exp(-dt * 5);
    ecart += Math.abs(pointeur.x - souris.x) + Math.abs(pointeur.y - souris.y) + Math.abs(pointeur.present - souris.present);
    souris.x += (pointeur.x - souris.x) * suivi;
    souris.y += (pointeur.y - souris.y) * suivi;
    souris.present += (pointeur.present - souris.present) * suivi;
    const courant = poseSurParcours(cles, etape);
    const pas = { x: souris.x * JEU * souris.present, y: souris.y * JEU * 0.4 * souris.present };
    Object.assign(vue, courant);
    vue.x += pas.x;
    vue.y += pas.y;
    vue.decalage += pas.x / (courant.plan * objectif.tanH);
    vue.horizon += pas.y / (courant.plan * objectif.tanV);
    viser(vue);

    if (allumage < 1) {
      chauffe += dt;
      allumage = statique ? 1 : allumer(chauffe);
      ecart += 1;
    }
    // Un tableau vient de s'arrêter de face : la lumière monte un instant, puis retombe.
    const arrete = Math.abs(etape - Math.round(etape)) < 0.03;
    if (arrete && !pose && !direct) eclat = 1;
    pose = arrete;
    eclat = direct ? 0 : eclat * Math.exp(-dt * 3.2);
    if (eclat > 0.02) ecart += eclat;

    const penche = [souris.x * souris.present, souris.y * souris.present];
    eclairerLeTableau(etape + elan, penche);

    // La lampe du visiteur, là où pointe la souris, un peu en avant du tableau.
    const loin = deprojeter(vue, objectif, souris.x, souris.y, 1);
    const rayon = [loin[0] - vue.x, loin[1] - vue.y, loin[2] - vue.z];
    const portee = rayon[2] < -1e-4 ? (0.6 - vue.z) / rayon[2] : 3;
    torche.position.set(vue.x + rayon[0] * portee, vue.y + rayon[1] * portee, 0.6);
    torche.intensity = 2.4 * souris.present;

    premiere = false;
    return ecart;
  }

  // Compte les images lentes (moins de 25 par seconde). Quand elles s'enchaînent, la
  // finesse baisse d'un cran : d'un demi-point jusqu'à un point calculé par point d'écran,
  // puis d'un quart de point jusqu'à FINESSE_MIN si la machine peine encore. Le décor
  // devient plus doux, mais le texte reste net : c'est du HTML, posé par-dessus.
  function menager(duree) {
    if (duree > 0.04 && duree < 0.5) lenteurs += 1;
    else lenteurs = Math.max(0, lenteurs - 1);
    if (lenteurs < 40 || finesse <= FINESSE_MIN) return;
    lenteurs = 0;
    finesse = finesse > 1 ? Math.max(1, finesse - 0.5) : Math.max(FINESSE_MIN, finesse - 0.25);
    rendu.setPixelRatio(finesse);
  }

  let dernier = 0;
  const api = {
    // Une image. "etat" vient de main.js : { u, tenue }. Renvoie l'étape où en est le
    // manège : les textes de la page s'effacent et apparaissent en le suivant.
    image(maintenant, etat) {
      const t = maintenant / 1000;
      // Temps écoulé depuis l'image précédente, borné : la scène ne fait jamais de bond.
      const duree = t - dernier;
      const dt = clamp(duree, 0, 0.1);
      dernier = t;
      if (etat && (etat.u !== cible.u || etat.tenue !== cible.tenue)) {
        Object.assign(cible, etat);
        reveiller();
      }
      if (sommeil > VEILLE) return etape;
      menager(duree);
      sommeil += dt;
      horloge += dt;
      const ecart = calculer(dt);
      if (ecart > 0.0008) reveiller();
      rendu.render(scene, camera);
      api.images += 1;
      return etape;
    },
    images: 0,
    // La mise en page a changé (fenêtre, texte agrandi, traduction) : tout remesurer.
    remesurer() {
      if (!statique) disposer();
    },
    // Passe du manège animé aux images fixes, ou l'inverse (voir les modes dans main.js).
    figer(oui) {
      statique = oui;
      premiere = true;
      if (oui) allumage = 1;
      pointeur.present = 0;
      if (!statique) disposer();
    },
    // Rejoint tout de suite l'étape demandée, sans faire tourner le manège (navigation au clavier).
    rejoindre() {
      premiere = true;
      reveiller();
    },
    // Une image fixe d'une étape, dessinée dans un canvas ordinaire de la page (mode à
    // plat) : son tableau dans la lumière, vu un peu de côté.
    photographier(k, cadre) {
      const largeur = cadre.width;
      const hauteur = cadre.height;
      const avant = { taille, objectif };
      rendu.setPixelRatio(1);
      rendu.setSize(largeur, hauteur, false);
      objectif = optique(largeur, hauteur);
      taille = { largeur, hauteur };
      const demiLarge = manege.tailles[k].largeur / 2 + MOULURE;
      const demiHaut = manege.tailles[k].hauteur / 2 + MOULURE;
      const points = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [a * demiLarge, MANEGE.centre + b * demiHaut, 0]);
      const pose = cadrer({ points, cap: 0, zone: { gauche: -0.42, droite: 0.74, bas: -0.5, haut: 0.84 }, objectif, depart: [0, 4.5], oeil: SALLE.oeil });
      viser(pose);
      torsion = 0;
      vitesseDeTorsion = 0;
      horloge = 3.3;
      allumage = 1;
      eclat = 0;
      eclairerLeTableau(k, [0, 0]);
      torche.intensity = 0;
      rendu.render(scene, camera);
      cadre.getContext('2d').drawImage(canvas, 0, 0, largeur, hauteur);
      rendu.setPixelRatio(finesse);
      taille = avant.taille;
      objectif = avant.objectif;
      rendu.setSize(taille.largeur, taille.hauteur, false);
      premiere = true;
    },
  };

  if (!statique) disposer();

  // Sur téléphone, le navigateur peut reprendre la mémoire graphique d'un onglet resté en
  // arrière-plan. Quand il la rend, il faut recalculer la lumière d'ambiance.
  canvas.addEventListener('webglcontextrestored', () => {
    eclairer();
    reveiller();
  });

  window.addEventListener('pointermove', (evenement) => {
    if (statique || evenement.pointerType !== 'mouse') return;
    const cadre = canvas.getBoundingClientRect();
    pointeur.x = ((evenement.clientX - cadre.left) / cadre.width) * 2 - 1;
    pointeur.y = 1 - ((evenement.clientY - cadre.top) / cadre.height) * 2;
    pointeur.present = 1;
    reveiller();
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => {
    pointeur.present = 0;
    reveiller();
  });
  // Un toucher ou un clic réveille le décor, même sans défilement.
  window.addEventListener('pointerdown', reveiller, { passive: true });

  return api;
}

/* ---------------------------------------------------------------- ambiance */

// La lumière d'ambiance vient d'une boîte presque noire, où brillent trois sources : ce
// sont elles qui font les éclats sur l'or des cadres.
function creerAmbiance() {
  const ambiance = new Scene();
  const face = (r, v, b) => new MeshBasicMaterial({ color: new Color(r, v, b), side: BackSide });
  const murs = face(0.05, 0.055, 0.065);
  ambiance.add(new Mesh(new BoxGeometry(12, 6, 12), [murs, murs, face(0.2, 0.2, 0.21), face(0.035, 0.03, 0.025), murs, murs]));
  const source = (x, y, z, largeur, hauteur, force) => {
    const eclat = new Mesh(new BoxGeometry(largeur, hauteur, 0.1), new MeshBasicMaterial({ color: new Color(force, force * 0.98, force * 0.94) }));
    eclat.position.set(x, y, z);
    eclat.lookAt(0, 0, 0);
    ambiance.add(eclat);
  };
  source(-3.5, 2.2, 4, 2.5, 3, 3.4);
  source(4.5, 1.5, 1, 1.2, 3.5, 1.6);
  source(0, 2.9, 3, 3.5, 0.6, 4.5);
  return ambiance;
}
