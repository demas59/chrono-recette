# Recettes

Application Home Assistant pour gérer ses recettes, composer le menu de la semaine et préparer son panier Chronodrive.
Projet personnel, sans lien avec Chronodrive.

- Vocabulaire : [GLOSSARY.md](GLOSSARY.md)
- Décisions : [docs/adr](docs/adr)
- Étapes : [docs/plan.md](docs/plan.md)

## Développer

Node 24 est nécessaire.

```sh
npm ci --prefix recettes/server && npm run build --prefix recettes/server
npm ci --prefix recettes/web && npm run build --prefix recettes/web
node outils/faux-ingress.mjs
```

Puis ouvrir http://localhost:8123, qui imite l'affichage dans Home Assistant.
Tests : `npm test` dans `recettes/server`, `npx ng test --watch=false` dans `recettes/web`.
