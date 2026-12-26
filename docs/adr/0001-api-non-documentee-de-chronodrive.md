# Remplir le panier par l'API non documentée de Chronodrive

Chronodrive ne propose pas d'API publique. L'application appelle directement l'API JSON qu'utilise son site, avec un jeton issu de la session du foyer, et se limite à la recherche de produits et au panier : jamais les commandes ni les paiements. Un test réel du 26/12/2026 a ajouté puis retiré un produit sans toucher au reste du panier.

## Options écartées

- **Extension de navigateur** : pas d'envoi depuis un téléphone. Reste la solution de repli.
- **Navigateur piloté par le serveur** : plus lourd et plus exposé aux protections anti-robot.

## Conséquences

- L'API peut changer sans préavis : tout ce qui la concerne reste dans un seul module.
- Les clés publiques du site sont lues sur sa page d'accueil, pas recopiées dans le code.
- L'ajout est relatif (1 + 1 = 2) : après une réponse incertaine, on relit le panier au lieu de réessayer, sinon on crée un doublon.
- Tout envoi relève le panier avant et après, et signale chaque article disparu ou réduit.
- Le jeton dure 120 minutes et le site ne fournit pas de jeton de renouvellement. Le foyer le copie donc à chaque envoi, avec un favori qui relève l'en-tête d'une demande du site. L'application le garde en mémoire, jamais sur le disque. Seule exception, demandée par le foyer : l'onglet Configuration de Home Assistant, qui l'écrit sur le disque jusqu'au démarrage suivant, où l'application l'efface.
- Chaque confirmation ne sert qu'une fois : un double appui ou un second téléphone ne peut pas doubler l'envoi.
