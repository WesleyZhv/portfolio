// Les tableaux : de vraies peintures, chacune dans son cadre doré, accrochées en rond sur
// un manège que le défilement fait tourner. Le dernier cadre est vide.
//
// Chaque tableau est un objet complet : on peut en faire le tour. Devant, la peinture et
// la moulure sculptée ; derrière, le fond du cadre, le châssis de bois et la toile brute.

import { Group, Mesh, PlaneGeometry, SRGBColorSpace, TextureLoader } from 'three';
import { MANEGE, MOULURE, placeDe, tailleDe } from './plan.js';
import { LARGEUR_DE_MOULURE, creerCadre } from './cadres.js';
import { boite, matiere, matiereUnique } from './atelier.js';

const lisse = (v) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };
// La moulure de cadres.js est dessinée à grande échelle : on la ramène à sa vraie largeur.
const ECHELLE = MOULURE / LARGEUR_DE_MOULURE;
// Les proportions du cadre vide de la dernière étape.
const VIDE = 0.8;

// "oeuvres" vient de la page : pour chaque étape, l'adresse de l'image et ses proportions
// (ou rien pour le cadre vide). "auChargement" est appelé chaque fois qu'une image arrive.
export function creerManege({ oeuvres, anisotropie = 4, avecReflet = true, auChargement = () => {} }) {
  const groupe = new Group();
  // Le reflet dans le parquet : les mêmes tableaux, tête en bas sous le sol.
  const reflet = avecReflet ? new Group() : null;
  if (reflet) reflet.scale.y = -1;
  const chargeur = new TextureLoader();
  const fondDeCadre = matiere('#33271d', { rugosite: 0.8, reflets: 0.3 });
  const chassis = matiere('#7b6349', { rugosite: 0.75, reflets: 0.3 });
  const lin = matiere('#8a7c66', { rugosite: 0.95, reflets: 0.2 });

  const tableaux = oeuvres.map((oeuvre) => {
    const taille = tailleDe(oeuvre ? oeuvre.proportion : VIDE);
    const { largeur, hauteur } = taille;
    const dehors = { largeur: largeur + 2 * MOULURE, hauteur: hauteur + 2 * MOULURE };
    const objet = new Group();

    // Le cadre doré et sculpté (voir cadres.js). Chaque tableau a sa propre dorure : elle
    // brille quand il est dans la lumière et s'éteint quand il s'en éloigne.
    const cadre = creerCadre(largeur / ECHELLE, hauteur / ECHELLE);
    cadre.scale.setScalar(ECHELLE);
    const dorure = cadre.children[0].material.clone();
    cadre.children[0].material = dorure;
    objet.add(cadre);

    let toile = null;
    if (oeuvre) {
      // La peinture : sombre tant que son image n'est pas arrivée.
      toile = matiereUnique({ color: '#1a1714', roughness: 0.58, envMapIntensity: 0.2 });
      const peinture = new Mesh(new PlaneGeometry(largeur + 0.012, hauteur + 0.012), toile);
      peinture.position.z = -0.011;
      objet.add(peinture);
      chargeur.load(oeuvre.source, (image) => {
        image.colorSpace = SRGBColorSpace;
        image.anisotropy = anisotropie;
        toile.map = image;
        // Sous le projecteur, une peinture claire serait brûlée : on la retient un peu, pour
        // qu'elle garde à l'écran les valeurs de l'image d'origine.
        toile.color.set('#dddddd');
        toile.needsUpdate = true;
        auChargement();
      });
      // Le dos : le fond du cadre, puis la toile brute tendue sur son châssis de bois.
      objet.add(boite(dehors.largeur - 0.004, dehors.hauteur - 0.004, 0.038, fondDeCadre, { z: -0.031, arrondi: 0.004 }));
      const envers = new Mesh(new PlaneGeometry(largeur, hauteur), lin);
      envers.position.z = -0.0505;
      envers.rotation.y = Math.PI;
      objet.add(envers);
      const barre = 0.055;
      for (const cote of [-1, 1]) {
        objet.add(boite(largeur, barre, 0.02, chassis, { y: (cote * (hauteur - barre)) / 2, z: -0.061, arrondi: 0.004 }));
        objet.add(boite(barre, hauteur - 2 * barre, 0.02, chassis, { x: (cote * (largeur - barre)) / 2, z: -0.061, arrondi: 0.004 }));
      }
      objet.add(boite(largeur - 2 * barre, barre, 0.02, chassis, { z: -0.061, arrondi: 0.004 }));
    } else {
      // Le cadre vide : on voit la salle à travers. Son dos est une simple feuillure de bois.
      const large = MOULURE - 0.012;
      for (const cote of [-1, 1]) {
        objet.add(boite(dehors.largeur - 0.004, large, 0.028, fondDeCadre, { y: (cote * (dehors.hauteur - large - 0.004)) / 2, z: -0.026, arrondi: 0.004 }));
        objet.add(boite(large, dehors.hauteur - 2 * large - 0.004, 0.028, fondDeCadre, { x: (cote * (dehors.largeur - large - 0.004)) / 2, z: -0.026, arrondi: 0.004 }));
      }
    }
    objet.traverse((piece) => {
      if (!piece.isMesh) return;
      piece.castShadow = true;
      piece.receiveShadow = true;
    });
    groupe.add(objet);

    let double = null;
    if (reflet) {
      double = objet.clone(true);
      double.traverse((piece) => { piece.castShadow = false; piece.receiveShadow = false; });
      reflet.add(double);
    }
    return { objet, double, dorure, toile, taille };
  });

  // Fait tourner le manège jusqu'à l'étape "tour" (1,5 : à mi-chemin entre le premier et
  // le deuxième tableau). "penche" incline un peu le tableau de face vers la souris, et
  // "torsion" le fait pivoter d'un rien sur lui-même, comme un objet suspendu qu'on lance.
  // "allumage" va de 0 (projecteur éteint) à 1 : l'or ne brille que s'il y a de la lumière.
  function tourner(tour, { penche = [0, 0], torsion = 0, allumage = 1 } = {}) {
    const jour = 0.25 + 0.75 * allumage;
    tableaux.forEach((tableau, k) => {
      const place = placeDe(k, tour);
      const { objet, double } = tableau;
      objet.visible = place.enVue;
      if (double) double.visible = place.enVue;
      if (!place.enVue) return;
      // Sa part de lumière : entière de face, presque nulle de profil.
      const lumiere = lisse(1 - Math.abs(place.angle) / 1.05);
      objet.position.set(place.x, MANEGE.centre, place.z);
      objet.rotation.set(-penche[1] * 0.05 * lumiere, place.angle + penche[0] * 0.1 * lumiere + torsion, 0);
      if (double) {
        double.position.copy(objet.position);
        double.rotation.copy(objet.rotation);
      }
      tableau.dorure.envMapIntensity = (0.03 + 0.92 * lumiere) * jour;
      if (tableau.toile) tableau.toile.envMapIntensity = (0.02 + 0.16 * lumiere) * jour;
    });
  }

  return { groupe, reflet, tailles: tableaux.map((tableau) => tableau.taille), tourner };
}
