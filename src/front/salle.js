// La salle : un parquet sombre et ciré, des murs lambrissés peints d'un bleu presque noir,
// et le faisceau du projecteur où flotte un peu de poussière. Aucune image n'est
// téléchargée : tout est dessiné ici.

import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, Mesh, Points,
  PointsMaterial, ShaderMaterial, Vector3,
} from 'three';
import { SALLE } from './plan.js';
import { boite, fusionner, hasard, matiere, matiereUnique, moulure, pan, poser, texture } from './atelier.js';

const lisse = (v) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };
// La peinture d'un mur éclairé d'en haut : un peu plus sombre vers le sol et sous le plafond.
const ombrer = (y) => 0.8 + 0.2 * lisse(y / 1.5) - 0.12 * lisse((y - 3.9) / 1.3);

// Le bleu nuit des murs, et le même un peu plus clair pour les boiseries qui s'en détachent.
const MUR = '#191e26';
const BOISERIE = '#222933';

/* ------------------------------------------------------------------ textures */

// Le parquet : du chêne teinté foncé, posé en point de Hongrie comme dans les galeries
// anciennes. Les lames sont coupées en biais et forment des chevrons, travée après travée.
// Le dessin se raccorde bord à bord : la même image couvre tout le sol.
function parquet(anisotropie) {
  const alea = hasard(2);
  return texture(1024, 1024, (c, l, h) => {
    const travee = 128;       // largeur d'une travée de chevrons
    const lame = 64;          // épaisseur d'une lame
    const rangs = h / lame;
    for (let i = 0; i < l / travee; i += 1) {
      const pente = i % 2 ? 1 : -1;
      const x = i * travee;
      // Chaque lame a sa teinte et son fil, tirés une fois pour que le haut et le bas de
      // l'image se raccordent.
      const lames = Array.from({ length: rangs }, () => ({
        teinte: `hsl(${22 + alea() * 8}, ${26 + alea() * 12}%, ${15 + alea() * 8}%)`,
        fils: Array.from({ length: 4 }, () => [alea(), 0.06 + alea() * 0.1]),
      }));
      for (let j = -3; j < rangs + 3; j += 1) {
        const { teinte, fils } = lames[((j % rangs) + rangs) % rangs];
        const y = j * lame;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + travee, y + pente * travee);
        c.lineTo(x + travee, y + pente * travee + lame);
        c.lineTo(x, y + lame);
        c.closePath();
        c.fillStyle = teinte;
        c.fill();
        // Le fil du bois, dans le sens de la lame.
        for (const [place, force] of fils) {
          c.strokeStyle = `rgb(8 4 1 / ${force})`;
          c.lineWidth = 1.5;
          c.beginPath();
          c.moveTo(x, y + place * lame);
          c.lineTo(x + travee, y + place * lame + pente * travee);
          c.stroke();
        }
        // Le joint entre deux lames.
        c.strokeStyle = 'rgb(5 3 1 / 0.7)';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + travee, y + pente * travee);
        c.stroke();
      }
      c.fillStyle = 'rgb(5 3 1 / 0.6)';
      c.fillRect(x - 1, 0, 2, h);
    }
  }, { repete: [1, 1], anisotropie });
}

// L'enduit des murs : presque blanc (il se multiplie à la couleur du mur), avec les
// légères inégalités d'une peinture au rouleau. La lumière rasante les fait ressortir.
function enduit(anisotropie) {
  const alea = hasard(9);
  return texture(512, 512, (c, l, h) => {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, l, h);
    for (let i = 0; i < 260; i += 1) {
      c.fillStyle = `rgb(0 0 0 / ${0.01 + alea() * 0.03})`;
      c.beginPath();
      c.ellipse(alea() * l, alea() * h, 10 + alea() * 40, 20 + alea() * 80, 0, 0, Math.PI * 2);
      c.fill();
    }
    for (let i = 0; i < 2200; i += 1) {
      c.fillStyle = `rgb(0 0 0 / ${0.02 + alea() * 0.05})`;
      c.fillRect(alea() * l, alea() * h, 1.5, 2 + alea() * 4);
    }
  }, { repete: [0.4, 0.4], anisotropie });
}

// Un grain de poussière : un point de lumière aux bords fondus.
function grain() {
  return texture(32, 32, (c) => {
    const degrade = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    degrade.addColorStop(0, 'rgb(255 255 255 / 1)');
    degrade.addColorStop(0.4, 'rgb(255 255 255 / 0.35)');
    degrade.addColorStop(1, 'rgb(255 255 255 / 0)');
    c.fillStyle = degrade;
    c.fillRect(0, 0, 32, 32);
  });
}

/* ------------------------------------------------------------------- formes */

// Un rectangle horizontal (sol ou plafond) entre x0 et x1, z0 et z1, à la hauteur y.
function dalle(x0, x1, z0, z1, y, mat, versLeHaut, pas = 2.4) {
  const positions = versLeHaut
    ? [x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0]
    : [x0, y, z0, x1, y, z1, x0, y, z1, x0, y, z0, x1, y, z0, x1, y, z1];
  const uv = [];
  const normales = [];
  for (let i = 0; i < positions.length; i += 3) {
    uv.push(positions[i] / pas, positions[i + 2] / pas);
    normales.push(0, versLeHaut ? 1 : -1, 0);
  }
  const forme = new BufferGeometry();
  forme.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  forme.setAttribute('normal', new BufferAttribute(new Float32Array(normales), 3));
  forme.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  return new Mesh(forme, mat);
}

/* -------------------------------------------------------------------- salle */

export function creerSalle({ leger = false, anisotropie = 4 } = {}) {
  const { hauteur, fond, cote, devant } = SALLE;
  const monde = new Group();        // tout ce qui est fixe et se reflète dans le parquet

  // Les trois murs que l'on voit, et le plafond.
  const peinture = matiereUnique({ color: MUR, roughness: 0.8, map: enduit(anisotropie), vertexColors: true, envMapIntensity: 0.5 });
  monde.add(pan([cote, fond], [-cote, fond], 0, hauteur, peinture, ombrer));
  monde.add(pan([-cote, fond], [-cote, devant], 0, hauteur, peinture, ombrer));
  monde.add(pan([cote, devant], [cote, fond], 0, hauteur, peinture, ombrer));
  monde.add(dalle(-cote, cote, fond, devant, hauteur, matiere('#0c0e12', { rugosite: 0.9, reflets: 0.2 }), false));

  // Les boiseries du mur du fond : une plinthe, une cimaise à hauteur d'appui, de grands
  // panneaux moulurés au-dessus, des petits en dessous, et la corniche sous le plafond.
  const boiserie = matiere(BOISERIE, { rugosite: 0.5, reflets: 0.6 });
  const surLeMur = fond + 0.001;
  monde.add(boite(2 * cote, 0.24, 0.04, boiserie, { x: 0, y: 0.12, z: surLeMur + 0.02, arrondi: 0.01 }));
  monde.add(boite(2 * cote, 0.08, 0.05, boiserie, { x: 0, y: 1.1, z: surLeMur + 0.025, arrondi: 0.016 }));
  monde.add(boite(2 * cote, 0.2, 0.07, boiserie, { x: 0, y: hauteur - 0.1, z: surLeMur + 0.035, arrondi: 0.02 }));
  monde.add(boite(2 * cote, 0.07, 0.12, boiserie, { x: 0, y: hauteur - 0.235, z: surLeMur + 0.06, arrondi: 0.02 }));
  const baguette = [[0, 0], [0.012, 0.024], [0.05, 0.024], [0.066, 0]];
  for (let i = -3; i <= 3; i += 1) {
    monde.add(poser(moulure(2.15, 0.52, baguette, boiserie), { x: i * 2.72, y: 0.67, z: surLeMur }));
    monde.add(poser(moulure(2.15, 3.05, baguette, boiserie), { x: i * 2.72, y: 2.94, z: surLeMur }));
  }
  monde.traverse((objet) => { if (objet.isMesh) objet.material.userData.ombre = false; });
  fusionner(monde);

  // Le parquet est un peu transparent : on voit dessous une copie de la salle, tête en bas.
  // C'est elle qui fait le reflet. Sur téléphone, pas de copie : le parquet est opaque.
  const bois = matiereUnique({ map: parquet(anisotropie), roughness: 0.34, transparent: !leger, opacity: leger ? 1 : 0.8, envMapIntensity: 0.5 }, { ombre: false });
  const sol = dalle(-cote, cote, fond, devant, 0, bois, true);
  sol.receiveShadow = true;
  sol.renderOrder = 2;
  let reflet = null;
  if (!leger) {
    reflet = monde.clone(true);
    reflet.scale.y = -1;
    reflet.traverse((objet) => { objet.castShadow = false; objet.receiveShadow = false; });
  }

  /* ---------------------------------------------------------- le faisceau */

  // Le faisceau du projecteur : un cône de lumière qu'on devine dans l'air de la salle.
  // Il est plus dense près de la lampe, et ses bords se fondent dans le noir.
  const faisceau = new Mesh(
    new CylinderGeometry(0.035, 1, 1, 48, 1, true),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      uniforms: { teinte: { value: new Color('#ffe9c8') }, force: { value: 0.2 } },
      vertexShader: `
        varying vec3 vNormale;
        varying vec3 vRegard;
        varying float vLong;
        void main() {
          vLong = uv.y;
          vec4 place = modelViewMatrix * vec4(position, 1.0);
          vNormale = normalize(normalMatrix * normal);
          vRegard = normalize(-place.xyz);
          gl_Position = projectionMatrix * place;
        }`,
      fragmentShader: `
        uniform vec3 teinte;
        uniform float force;
        varying vec3 vNormale;
        varying vec3 vRegard;
        varying float vLong;
        void main() {
          float face = abs(dot(normalize(vNormale), normalize(vRegard)));
          float bord = pow(face, 2.4);
          float fuite = smoothstep(0.0, 0.3, vLong) * (0.25 + 0.75 * vLong * vLong);
          gl_FragColor = vec4(teinte * force * bord * fuite, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  faisceau.renderOrder = 3;
  faisceau.frustumCulled = false;

  // La poussière : quelques grains qui flottent dans le faisceau.
  const alea = hasard(5);
  const nombre = leger ? 45 : 110;
  const grains = Array.from({ length: nombre }, () => ({ long: 0.25 + alea() * 0.72, rayon: Math.sqrt(alea()) * 0.92, angle: alea() * Math.PI * 2, allure: 0.4 + alea() }));
  const places = new Float32Array(nombre * 3);
  const formeDesGrains = new BufferGeometry();
  formeDesGrains.setAttribute('position', new BufferAttribute(places, 3));
  const poussiere = new Points(formeDesGrains, new PointsMaterial({
    map: grain(), size: 0.026, sizeAttenuation: true, transparent: true, opacity: 0.5, depthWrite: false, blending: AdditiveBlending, color: '#ffe4bd',
  }));
  poussiere.renderOrder = 4;
  poussiere.frustumCulled = false;

  // Où est le faisceau : de la lampe à ce qu'elle vise, avec son rayon à l'arrivée.
  const lampe = new Vector3();
  const axe = new Vector3();
  const travers = new Vector3();
  const montant = new Vector3();
  const haut = new Vector3(0, 1, 0);
  let longueur = 1;
  let rayon = 1;
  function braquer(depuis, vers, ouverture) {
    lampe.copy(depuis);
    axe.copy(vers).sub(depuis);
    longueur = axe.length() * 1.12;
    axe.normalize();
    rayon = Math.tan(ouverture) * longueur;
    travers.crossVectors(axe, haut).normalize();
    montant.crossVectors(travers, axe).normalize();
    // Le cône : sa pointe sur la lampe, sa base un peu au-delà de ce qu'elle vise.
    faisceau.position.copy(lampe).addScaledVector(axe, longueur / 2);
    faisceau.scale.set(rayon, longueur, rayon);
    faisceau.quaternion.setFromUnitVectors(haut, axe.clone().negate());
  }

  // Les grains tournent lentement autour de l'axe du faisceau et descendent avec lui.
  function animer(temps) {
    grains.forEach((unGrain, i) => {
      const long = 0.25 + ((unGrain.long - 0.25 + temps * 0.006 * unGrain.allure) % 0.72);
      const angle = unGrain.angle + temps * 0.05 * unGrain.allure;
      const ecart = unGrain.rayon * rayon * long;
      places[i * 3] = lampe.x + axe.x * long * longueur + (travers.x * Math.cos(angle) + montant.x * Math.sin(angle)) * ecart;
      places[i * 3 + 1] = lampe.y + axe.y * long * longueur + (travers.y * Math.cos(angle) + montant.y * Math.sin(angle)) * ecart;
      places[i * 3 + 2] = lampe.z + axe.z * long * longueur + (travers.z * Math.cos(angle) + montant.z * Math.sin(angle)) * ecart;
    });
    formeDesGrains.attributes.position.needsUpdate = true;
  }

  // La force du faisceau et de sa poussière : 0 quand le projecteur est éteint, 1 en plein.
  function doser(part) {
    faisceau.material.uniforms.force.value = 0.2 * part;
    poussiere.material.opacity = 0.5 * part;
  }

  return { monde, sol, reflet, faisceau, poussiere, braquer, animer, doser };
}
