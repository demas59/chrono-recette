# Recettes

L'application s'ouvre depuis le menu latéral de Home Assistant, pour tous les utilisateurs.
Si elle n'y apparaît pas, activez « Afficher dans la barre latérale » sur sa page.

## Recettes

- Laissez la quantité vide pour un ingrédient « à votre goût ». Les quantités acceptent `1,5` ou `1/2`.
- « Oignon » et « oignons » sont reconnus comme le même ingrédient.
- Les photos sont réduites sur le téléphone avant l'envoi, sans leur position GPS.
- Dans une recette, les boutons − et + recalculent les quantités sans modifier la recette.

## Importer depuis Marmiton

Dans « Nouvelle recette », collez le lien d'une recette Marmiton, puis « Importer ».
Rien n'est enregistré avant votre relecture. Seules les adresses de recettes `marmiton.org` sont acceptées.
Les recettes importées restent chez vous et gardent un lien vers la page d'origine.

## Ingrédients de placard

Dans « Ingrédients », cochez ce que vous avez toujours chez vous.

## Menu et courses

1. Dans une recette, réglez les portions, puis « Ajouter au menu ».
2. Dans « Menu », touchez « Préparer la liste de courses ».
3. Dans « Courses », choisissez un produit pour chaque ingrédient. Ce choix est retenu.
4. « Envoyer au panier » montre ce qui va être ajouté. Rien ne part avant votre confirmation.

Le créneau et le paiement se font toujours sur le site Chronodrive.

## Connexion à Chronodrive

Dans « Courses », puis « Réglages » :

- choisissez votre magasin. La première personne qui le choisit sera la seule à pouvoir en changer ;
- installez le favori « Copier mon jeton » sur un seul appareil, par exemple votre ordinateur ;
- collez-y le jeton : il sert sur tous les appareils où vous utilisez le même compte Home Assistant.
  Cochez « Utilisable par tout le foyer » pour l'ouvrir aux autres comptes.

Vous pouvez aussi coller le jeton dans l'onglet **Configuration** de l'application, dans Home Assistant :
enregistrez, puis redémarrez l'application. Il sert alors à tout le foyer. Le champ se vide au démarrage, c'est
normal. Entre l'enregistrement et le redémarrage, Home Assistant garde le jeton sur le disque.

Le jeton donne accès à votre compte pendant deux heures au plus. Il reste en mémoire, séparé pour chaque
utilisateur de Home Assistant, et disparaît au redémarrage. Ne le collez nulle part ailleurs.
L'application n'utilise que la recherche de produits et le panier : jamais les commandes ni les paiements.

## Sauvegardes

Les recettes et les photos sont dans le dossier privé de l'application et font partie de ses sauvegardes.
L'application s'arrête quelques instants pendant une sauvegarde.
