# Portfolio

Mon site : **<https://portfolio.wesleyzhv.workers.dev>**

Une page pour me présenter. Elle a la forme d'une salle de galerie plongée dans la pénombre.
Six cadres dorés y sont accrochés en rond, comme sur un manège. Quand on fait défiler la page,
le manège tourne : le tableau de l'étape en cours vient se placer de face, sous un projecteur,
et son texte s'affiche à côté.

Les cinq premiers cadres portent des peintures célèbres, choisies pour ce que chacune montre.
Le dernier est vide : c'est la suite, qui n'est pas encore peinte.

## Ce qu'on trouve sur la page

| Étape | Ce qu'elle raconte | Le tableau |
|---|---|---|
| L'accueil | À quoi sert le site, à qui il s'adresse et qui je suis | *La Joconde*, Léonard de Vinci |
| Cuisinier | Mon premier métier, et ce que j'en garde | *La Laitière*, Johannes Vermeer |
| Étudiant | Pourquoi j'ai changé de métier, ma reprise d'études et le bachelor en informatique de gestion | *L'École d'Athènes*, Raphaël |
| Informaticien | Mon poste actuel | *Un bureau de coton à La Nouvelle-Orléans*, Edgar Degas |
| L'assistant IA | Le projet que je préfère | *La Création d'Adam*, Michel-Ange |
| La suite | Ce que je veux faire après, avec les liens vers ce code et vers mon profil GitHub | Un cadre vide |

L'accueil dit en une phrase comment la page est faite, et invite à la faire défiler.

## Technique

- HTML, CSS et JavaScript, sans framework ni constructeur de site.
- Deux bibliothèques : [Three.js](https://threejs.org/) pour la 3D et
  [Lenis](https://lenis.darkroom.engineering/) pour lisser le défilement à la molette.
- Aucun modèle 3D téléchargé : la salle, le parquet et les cadres sculptés sont construits ou
  dessinés par le code. Les seules images sont les photos des cinq peintures (de 115 à 251 Ko
  chacune, au format WebP), servies par le site lui-même.
- Une seule police, Archivo. C'est une police variable : un seul fichier de 88 Ko donne toutes
  les graisses et toutes les largeurs utilisées.
- [esbuild](https://esbuild.github.io/) assemble `src/front/` en deux fichiers : celui de la
  page (8 Ko compressés) et celui de la 3D (147 Ko compressés). La 3D est chargée à part,
  pour ne pas retarder le texte.
- Hébergement gratuit sur Cloudflare. Le site est entièrement statique : aucun code ne tourne
  côté serveur.

```
public/                ce qui est en ligne
  index.html           la page : six sections, une par étape, chacune avec sa peinture
  404.html
  _headers             en-têtes de sécurité (CSP, HSTS…) et durées de cache
  css/style.css        une seule feuille de style, variables en tête
  fonts/               la police Archivo et sa licence
  tableaux/            les photos des cinq peintures
  apercu-du-lien.jpg   l'image qui s'affiche quand on colle l'adresse du site dans un message
  js/                  fichiers produits par esbuild (non suivis par Git)
src/front/             le JavaScript du site
  main.js              point d'entrée : défilement, choix du mode d'affichage, lancement de la 3D
  plan.js              les mesures : la salle, le manège, la taille des toiles
  visite.js            les calculs de caméra : projection, cadrage, passage d'une pose à l'autre
  parcours.js          où se tient la caméra à chaque étape, déduit de la mise en page
  scene.js             la scène : caméra, projecteur, réactions à la souris, mise en veille
  salle.js             le décor : murs lambrissés, parquet, faisceau du projecteur, poussière
  tableaux.js          les six tableaux et le manège qui les porte
  cadres.js            les cadres dorés et sculptés
  atelier.js           les outils communs : formes, matières, textures
scripts/nettoyer.mjs   vide public/js avant chaque assemblage
tests/unite/           tests des calculs, avec Node seul
tests/e2e/             tests Playwright : accessibilité, rendu, sécurité
```

## Comment ça marche

### Le défilement fait tourner le manège

Chaque section de la page est plus haute que l'écran. À chaque image, `main.js` regarde où en
est le défilement et en tire une étape : 0 pour l'accueil, 1 pour la cuisine, 1,5 à mi-chemin
entre la cuisine et l'école. Au début de chaque section, le manège est à l'arrêt devant son
tableau. Ensuite il tourne jusqu'au suivant.

Les tableaux sont accrochés sur un cercle de 2,4 m de rayon, à 60° l'un de l'autre, peinture
tournée vers l'extérieur (`placeDe`, dans `plan.js`). La vitesse du manège est limitée : si
on saute d'un coup en bas de la page, on voit passer les tableaux un par un. Les tableaux sont
comme suspendus. Quand le manège est lancé, ils pivotent un peu sur eux-mêmes, en retard sur
lui, puis se remettent droits à l'arrêt : c'est un ressort amorti, calculé dans `scene.js`.

### Le texte reste du HTML

Les textes ne sont pas dessinés dans la 3D. Ce sont les paragraphes de `index.html`, lisibles
par un lecteur d'écran, sélectionnables, traduisibles. Pendant la visite, ils sont posés sur
l'écran, par-dessus la salle, et seul celui de l'étape en cours est visible. Quand le manège
repart, il s'efface en glissant de côté pendant que le suivant arrive.

`main.js` règle l'opacité et le décalage de chaque texte d'après l'étape où en est vraiment le
manège, que la scène lui renvoie à chaque image. Texte et tableau arrivent donc ensemble, même
quand le manège est en retard sur le défilement.

Un voile sombre, en CSS, passe entre la salle et le texte, du côté où il s'écrit. Le texte
reste lisible quoi qu'il y ait derrière.

### La caméra s'accorde à la mise en page

La mise en page se fait en CSS, comme pour n'importe quelle page : le texte à gauche sur un
écran large, en bas sur un téléphone. `main.js` mesure ensuite la place de chaque texte et la
donne à `parcours.js`, qui en déduit où placer la caméra pour que le tableau de face remplisse
la place restée libre : à côté du texte, ou au-dessus.

L'objectif est à décentrement, comme pour une photo d'architecture : la caméra reste
horizontale et les cadres restent d'aplomb, même quand le tableau est en haut de l'écran
(`viser`, dans `scene.js`).

`parcours.js`, `plan.js` et `visite.js` ne contiennent que des calculs. Ils n'ont besoin ni du
navigateur ni de Three.js, ce qui permet de les tester seuls.

### Les peintures

Chaque peinture est d'abord une image ordinaire de la page : une balise `<img>` avec un texte
de remplacement qui dit ce qu'on y voit, et une légende (peintre, titre, date, lieu).
`main.js` lit dans la page l'adresse de chaque image et ses proportions, et la 3D tend la
photo sur une toile de la bonne forme. Pour changer un tableau, il suffit de changer l'image
et sa légende dans `index.html`.

La page n'a le droit de faire aucun appel réseau par script (`connect-src 'none'` dans la CSP).
Three.js charge donc chaque photo comme le ferait une balise `<img>`, ce que la règle
`img-src 'self'` autorise.

Sous le projecteur, une peinture claire serait brûlée. Sa couleur est retenue d'un cran, pour
qu'elle garde à l'écran les valeurs de la photo.

### Les cadres

Un cadre est décrit par sa moulure vue en coupe, du bord qui touche la peinture jusqu'au bord
extérieur (`PROFIL` dans `cadres.js`). Le code fait tourner cette coupe autour de l'ouverture,
puis ajoute les ornements : un rang de perles, et des feuilles en relief aux angles et au
milieu des côtés. L'or est plus sombre dans les creux, comme sur un cadre ancien. Chaque
tableau est un objet complet : quand il tourne, on voit son dos, la toile brute tendue sur
un châssis de bois.

### La lumière

Un projecteur au plafond éclaire le tableau de face et porte les ombres. On devine son
faisceau dans l'air, avec quelques grains de poussière. À l'arrivée, la salle apparaît dans
la pénombre, puis le projecteur s'allume : un premier éclat bref, et la lumière monte
(`allumer`, dans `scene.js`). Quand le manège tourne, la lumière baisse, et elle remonte quand
un tableau se présente de face.

L'or des cadres reflète une petite scène d'ambiance, calculée une fois au démarrage : une
boîte presque noire où brillent trois sources. Deux lampes rasantes font ressortir les
boiseries du mur du fond. Le parquet est un peu transparent : on voit dessous une copie des
tableaux, tête en bas, et c'est elle qui fait le reflet.

### La souris

Quand la souris bouge, la caméra se décale un peu : le tableau de face reste à sa place et la
salle glisse derrière lui, ce qui donne la profondeur. Le tableau de face se tourne
légèrement vers la souris, et une lampe la suit pour faire jouer la dorure.

### La 3D s'arrête quand rien ne bouge

Si le visiteur ne défile pas et ne bouge pas la souris, la scène s'endort au bout de quatre
secondes et demie : plus aucune image n'est calculée. Le moindre geste la relance.

### Ce que coûte une image

Une image demande au plus 155 000 triangles et 65 appels de dessin, mesurés sur un écran
d'ordinateur et sur un écran de téléphone. Les cadres sculptés en font l'essentiel. Chaque
cadre est réuni en une seule forme, et les tableaux qui tournent le dos au visiteur ne sont
pas dessinés (`enVue`, dans `plan.js`).

### Sur une machine lente

La 3D calcule au mieux deux points par point d'écran. Si les images tardent à venir (moins de
25 par seconde pendant une ou deux secondes), elle baisse cette finesse d'un cran, et
recommence tant que la machine peine, jusqu'à un point calculé pour deux points d'écran. Le
décor devient alors plus doux, mais le manège reste fluide et le texte reste net, puisque
c'est du HTML posé par-dessus. Sur téléphone, la scène est allégée dès le départ : pas de
reflet dans le parquet, des ombres moins fines.

### Deux modes d'affichage

- La visite : celle qui est décrite plus haut.
- À plat : les six sections se suivent l'une sous l'autre, chacune avec une image fixe de son
  tableau, que la 3D dessine une fois (`photographier`, dans `scene.js`).

Le mode à plat sert dans deux cas. Un texte ne tient pas dans l'écran, par exemple sur un
téléphone tenu couché ou sur une page agrandie à 400 %. Ou le navigateur n'a pas de 3D.
`main.js` vérifie que chaque texte tient, et revérifie dès qu'une taille change.

La visite s'affiche aussi quand le système demande moins d'animations
(`prefers-reduced-motion`). C'est un choix : sous Windows, ce réglage est souvent coupé pour
gagner en vitesse, et ces visiteurs ne verraient jamais le manège. Il ne tourne que si le
visiteur fait défiler, et le décor se fige moins de cinq secondes après son dernier geste.

### Sans 3D, sans JavaScript

Tout le contenu est dans le HTML. Sans WebGL, le `<canvas>` est retiré et chaque étape montre
la photo de sa peinture, avec sa légende. Sans JavaScript, c'est la même page.

### Barre du navigateur sur téléphone

Au chargement, elle cache le bas de l'écran, puis elle se replie quand on défile. Le `<canvas>`
a la hauteur de l'écran sans la barre (unité `lvh`) : il ne change donc jamais de taille en
route. Les textes sont placés dans la hauteur de l'écran avec la barre (`svh`), qui reste
toujours visible. Sur un petit téléphone, le prénom et les textes se resserrent un peu avec
cette hauteur, pour que le tableau garde sa place au-dessus.

## Accessibilité

- Le texte est clair sur le fond sombre de la salle. Le contraste est mesuré sur l'image
  rendue, autour de chaque paragraphe : il reste au-dessus des 4,5 pour 1 demandés par le
  niveau AA.
- Au clavier : un lien « Aller au contenu » et un contour visible sur l'élément actif. Si la
  touche Tab amène sur un lien d'une autre étape, le manège y va : le lien actif est toujours
  visible.
- Les `<canvas>` sont un décor et sont cachés aux lecteurs d'écran. Chaque peinture reste
  dans la page comme une image, avec son texte de remplacement et sa légende.
- Les mouvements du décor s'arrêtent d'eux-mêmes moins de cinq secondes après le dernier
  geste du visiteur.
- Zoom à 400 %, texte agrandi et réglage « réduire les animations » : voir « Deux modes
  d'affichage ».
- À l'impression, ou avec « enregistrer en PDF », la page devient un texte noir sur blanc,
  sans décor.

## Lancer le projet

Prérequis : Node.js 22.

```bash
npm install
npm run dev      # assemble le JavaScript, puis ouvre http://localhost:8787
```

## Tests

```bash
npm run test:unite   # les calculs, en moins d'une seconde
npm test             # les calculs, l'assemblage, puis les tests Playwright
```

- 36 tests des calculs : la place de chaque tableau sur le manège, la projection, le cadrage,
  pour quatre tailles d'écran. Ils vérifient par exemple que la peinture tient en entier dans
  la place que le texte laisse libre.
- 47 tests Playwright, joués sur un écran d'ordinateur et sur un écran de téléphone :
  accessibilité (règles WCAG 2.2 A et AA avec axe-core), rendu, sécurité.

À chaque push et chaque lundi, GitHub Actions lance la recherche de secrets dans les commits
(Gitleaks), `npm audit` et ces tests. Le site n'est mis en ligne que si tout passe. La machine
de GitHub n'a pas de carte graphique : Chrome y est lancé sans WebGL, la page se met à plat et
les dix tests qui ont besoin de la 3D sont sautés. Ceux-là se lancent sur un ordinateur, avec
`npm test`.

Lighthouse 13 donne 100 en accessibilité, 100 en bonnes pratiques et 92 en référencement. Les
points qui manquent viennent d'un contrôle que la sécurité du site empêche : Lighthouse
télécharge `robots.txt` depuis la page, et la CSP interdit à la page tout téléchargement par
script (`connect-src 'none'`). Les moteurs de recherche, eux, lisent ce fichier directement.

## Sécurité

Le détail, point par point, est dans [SECURITY.md](SECURITY.md).

## Crédits

- Police : Archivo, d'Omnibus-Type, sous licence SIL Open Font License, hébergée sur le site.
- Three.js et Lenis : licence MIT.
- Peintures : des œuvres du domaine public. Les photos ont été réduites, et certaines recadrées.

| Peinture | Photo |
|---|---|
| *La Joconde*, Léonard de Vinci | Wikimedia Commons, `Mona Lisa, by Leonardo da Vinci, from C2RMF retouched.jpg` |
| *La Laitière*, Johannes Vermeer | Wikimedia Commons, `Johannes Vermeer - Het melkmeisje - Google Art Project.jpg` |
| *L'École d'Athènes*, Raphaël | Wikimedia Commons, `"The School of Athens" by Raffaello Sanzio da Urbino.jpg` |
| *La Création d'Adam*, Michel-Ange | Wikimedia Commons, `Michelangelo - Creation of Adam (cropped).jpg` |
| *Un bureau de coton à La Nouvelle-Orléans*, Edgar Degas | Wikimedia Commons, `Edgar Germain Hilaire Degas 016.jpg` |
