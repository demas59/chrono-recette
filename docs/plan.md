# Plan de construction

Vocabulaire : [GLOSSARY.md](../GLOSSARY.md). Décisions : [adr/](adr/).

Chaque étape donne quelque chose d'utilisable.

## 1. Socle installable
NestJS 12 sert l'interface Angular 22, avec SQLite et une image amd64 publiée par GitHub.
**Fini quand** une page vide s'ouvre dans Home Assistant, y compris par le tunnel, pour un utilisateur non administrateur.

## 2. Recettes
Ingrédients avec quantité et unité (g/kg, ml/cl/l, pièce, cuillères à café et à soupe), étapes ordonnées, photos réduites avant envoi, portions, ingrédients de placard.
**Fini quand** une recette se crée et se lit depuis un téléphone.

## 3. Menu et liste de courses
Menu avec portions par recette. Besoins additionnés par ingrédient. Placard décoché. Relecture et ajustement.
**Fini quand** 300 g + 400 g de farine donnent une seule ligne de 700 g.

## 4. Produits Chronodrive
Choix du magasin, recherche, association retenue, poids moyen d'une pièce demandé une fois, arrondi au conditionnement supérieur, surplus affiché.
**Fini quand** 700 g de farine deviennent 2 paquets de 500 g.

## 5. Envoi au panier
Relevé avant et après, ajouts un par un, rapport d'écarts, bouton « Remettre », produits indisponibles à remplacer à la main, alerte si la liste a déjà été envoyée, mention « déjà dans le panier ».
**Fini quand** les 8 cas de `test-chronodrive/panier.test.mjs` passent dans l'application et qu'un envoi réel laisse le panier existant intact.

## Hors première version
Import de recettes depuis d'autres sites que Marmiton, planning par jour, suivi des stocks, autres enseignes.

## Décision ouverte
Fourniture du jeton Chronodrive, valable 120 minutes (bloque l'étape 5 seulement).
