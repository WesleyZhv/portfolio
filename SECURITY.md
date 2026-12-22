# Sécurité

Le principe de départ : moins il y a de serveur, moins il y a de failles.

Ce site est entièrement statique : des fichiers HTML, CSS et JavaScript, une police, cinq
images de peintures et trois icônes. Aucun code ne tourne côté serveur. Il n'y a ni compte, ni connexion, ni formulaire, ni
paiement, ni base de données, ni envoi de fichier, ni clé d'API. La page n'appelle aucun autre
site et ne dépose rien dans le navigateur (ni cookie, ni stockage local).

Pour signaler une faille : [signalement privé sur GitHub](https://github.com/WesleyZhv/portfolio/security/advisories/new).

## Où sont les preuves

| Nom | Ce que c'est | Où |
|---|---|---|
| Tests | Tests Playwright joués contre le serveur local, sur ordinateur et sur mobile | `tests/e2e/securite.spec.js` |
| CI | Vérifications lancées par GitHub à chaque push et chaque lundi. Si une seule échoue, rien n'est mis en ligne | `.github/workflows/verifications.yml` |

Tout se relance avec `npm test`. Dans le tableau ci-dessous, le texte entre guillemets est le
nom du test.

## La liste de contrôle, point par point

| Risque | Sur ce site | Protection | Preuve |
|---|---|---|---|
| Quelqu'un tape `/admin` ou une URL cachée | Aucune page d'administration n'existe | Toute adresse inconnue reçoit la même page 404. Seul le dossier `public/` est publié : `/.env`, `/.git/config`, `/package.json`, `/wrangler.jsonc` et `/src/front/main.js` n'existent pas en ligne. Aucun dossier ne se laisse lister | Tests : « adresses cachées ou devinées : toutes en 404 » |
| Quelqu'un change l'ID dans l'URL | Aucune adresse ne contient d'identifiant, aucune donnée n'appartient à un visiteur | Sans objet. Une adresse modifiée tombe sur la page 404 | Même test |
| Une clé API visible dans le navigateur | Le site n'utilise aucune clé et aucun service extérieur | Rien à cacher dans le navigateur. Un test cherche quand même les formes de clés connues dans chaque fichier servi | Tests : « aucun fichier servi ne contient de clé, de jeton ou de mot de passe » |
| Prix modifié, quantité négative, paiement simulé | Rien à vendre : ni prix, ni panier, ni paiement | Sans objet. Avec une boutique, les prix et les totaux seraient recalculés par le serveur, jamais repris du navigateur | – |
| Un code promo utilisé 100 fois | Aucun code promo | Sans objet | – |
| Quelqu'un s'inscrit avec le rôle « admin » | Aucune inscription, aucun rôle | Sans objet. Le serveur refuse toute écriture, quelle que soit l'adresse | Tests : « le site ne fait que répondre à des lectures : aucune écriture acceptée » |
| Quelqu'un devine un code de connexion (force brute) | Aucune connexion, aucun code | Sans objet | – |
| Une IA qui ignore les consignes (prompt injection) | Aucune fonction d'IA sur le site | Sans objet. Si j'en ajoute une : consignes gardées côté serveur, texte du visiteur traité comme une donnée, réponse affichée avec `textContent`, aucune action possible pour le modèle | – |
| Des scripts dans un champ texte (XSS) | Aucun champ de saisie. La page n'affiche aucun texte venu de l'extérieur, ni de l'adresse, ni d'un autre site | Deux barrières en plus. La CSP n'autorise que les scripts du site (`script-src 'self'`). Trusted Types : le navigateur refuse tout `innerHTML` | Tests : « aucun formulaire, aucun champ de saisie, aucun cadre », « Trusted Types : le navigateur refuse le HTML injecté par innerHTML », « un script ajouté après coup ne s'exécute pas, un envoi vers un autre site échoue », « le HTML ne contient ni script ni style écrit dans la page » |
| L'upload d'un faux fichier | Aucun envoi de fichier | Sans objet. `POST`, `PUT`, `PATCH` et `DELETE` sont refusés partout | Tests : « le site ne fait que répondre à des lectures : aucune écriture acceptée » |
| Un `.env` poussé sur Git | Le site n'a besoin d'aucun secret, donc d'aucun fichier `.env` | `.env*` et `.dev.vars*` sont quand même dans `.gitignore`. Gitleaks relit tout l'historique à chaque push et chaque lundi | CI : « Aucun secret dans les commits » |
| Les injections dans les requêtes à une base de données | Aucune base de données, aucune requête construite à partir d'une saisie | Sans objet | – |
| En-têtes de sécurité (CSP…) | – | Voir la liste plus bas. Ils sont envoyés sur chaque réponse, y compris les redirections et la page 404 | Tests : « en-têtes de sécurité sur chaque réponse » |
| Formulaire protégé contre le spam | Aucun formulaire. On me contacte en dehors du site | Sans objet. La CSP interdit en plus tout envoi de formulaire (`form-action 'none'`) | Tests : « aucun formulaire, aucun champ de saisie, aucun cadre » |
| Validation côté serveur | Le serveur ne reçoit aucune donnée : il renvoie des fichiers | Rien à valider. Les adresses tordues (chemin qui remonte, octet nul, adresse de 9 000 caractères) finissent en 404 | Tests : « adresses tordues : ni fichier hors du site, ni erreur du serveur » |
| Dépendances à jour | Deux bibliothèques dans le navigateur (Three.js et Lenis), servies par le site lui-même, sans CDN | Dependabot propose les mises à jour chaque semaine. `npm audit` tourne à chaque push et chaque lundi, et bloque la mise en ligne dès qu'une faille élevée est connue. Les actions GitHub sont figées sur un commit précis | CI : « Dépendances sans vulnérabilité connue » |
| Aucun secret dans le dépôt | Le seul secret du projet sert à la mise en ligne (voir plus bas) | Gitleaks sur chaque commit, et un test qui cherche des clés dans chaque fichier servi | CI : « Aucun secret dans les commits ». Tests : « aucun fichier servi ne contient de clé, de jeton ou de mot de passe » |

## Ce que j'ai essayé contre le site

Chaque essai est devenu un test, pour qu'il soit rejoué à chaque modification.

- Sortir du dossier publié : `/..%2f..%2fpackage.json`, `/%2e%2e/package.json`, `/..;/package.json`.
- Lister un dossier : `/css/`, `/js/`, `/fonts/`, `/tableaux/`, `/.well-known/`.
- Trouver un fichier oublié : `/js/main.js.map`, `/.DS_Store`, `/_headers`, `/_redirects`.
- Se faire rediriger vers un autre site : `//example.com`, `/%2F%2Fexample.com`, `/%5Cexample.com`.
  Le serveur nettoie l'adresse et reste chez lui.
- Faire planter le serveur : octet nul, adresse de 9 000 caractères.
- Glisser un script dans l'adresse : `/?q=<script>…`. La page ne lit jamais son adresse.
- Écrire : `POST`, `PUT`, `PATCH`, `DELETE`. Fouiller : `OPTIONS`, `TRACE`.
- Depuis la page elle-même : ajouter un script, injecter du HTML, envoyer des données ailleurs.

## En-têtes envoyés

Ils sont dans `public/_headers` et s'appliquent à toutes les réponses.

- `Content-Security-Policy` : tout est interdit par défaut (`default-src 'none'`), puis seulement
  ce qui sert. Scripts, styles, images et police viennent du site. Aucun appel réseau depuis la
  page (`connect-src 'none'`), aucun envoi de formulaire (`form-action 'none'`), aucun script ni
  style écrit dans le HTML
- `require-trusted-types-for 'script'` et `trusted-types 'none'` : pas d'`innerHTML` possible
- `frame-ancestors 'none'` et `X-Frame-Options: DENY` : le site ne s'affiche dans aucun cadre
- `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`
- `Permissions-Policy` : caméra, micro, géolocalisation et paiement désactivés
- `Cross-Origin-Opener-Policy` et `Cross-Origin-Resource-Policy`

## Le seul secret du projet

Le site n'en a aucun. Le seul secret sert à la mise en ligne : un jeton Cloudflare, rangé dans
les secrets de GitHub Actions. Il n'est donné qu'au job « Mise en ligne », qui tourne seulement
sur la branche `main` et seulement si les autres vérifications ont réussi. Une pull request
venue d'un autre dépôt ne le reçoit pas.

## Limites connues

- Les tests tournent contre le serveur local de Cloudflare (`wrangler dev`). Il se comporte
  comme la production pour les fichiers et les en-têtes, mais ce n'est pas elle : les contrôles
  de la liste ci-dessous ont été refaits sur le site en ligne.
- Trusted Types dépend du navigateur. Là où il n'est pas pris en charge, il reste la CSP.
- Les outils de développement (Playwright, wrangler, esbuild) ne sont jamais servis aux
  visiteurs, mais ils tournent dans GitHub Actions. D'où `npm ci`, qui installe exactement les
  versions du fichier `package-lock.json`, et `npm audit`.

## Vérifié sur le site en ligne

Contrôles refaits le 22 décembre 2026 sur <https://portfolio.wesleyzhv.workers.dev> :

- [x] Les en-têtes sont présents sur l'adresse publique, page 404 comprise (`curl -I`)
- [x] `/admin`, `/.env` et `/.git/config` répondent 404 en ligne
- [x] Le signalement privé des failles est activé sur le dépôt : le lien de `security.txt` mène au formulaire de signalement
- [x] La détection de secrets de GitHub et le blocage à l'envoi sont activés sur le dépôt
- [x] Le jeton Cloudflare est limité aux droits du modèle « Edit Cloudflare Workers », sur ce seul compte, qui n'héberge que ce site. Il expire le 22 décembre 2027
