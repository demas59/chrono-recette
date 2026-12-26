# Héberger dans une application Home Assistant plutôt que dans une VM dédiée

L'application doit être accessible hors de la maison sans être exposée seule sur Internet. Elle est livrée comme application (add-on) Home Assistant et servie par Ingress : elle réutilise la connexion Home Assistant et le tunnel Cloudflare existants, sans port ouvert ni gestion de comptes. Une VM Debian avec Docker Compose aurait demandé sa propre authentification.

## Conséquences

- Le chemin de base change à chaque installation : l'interface n'utilise que des URL relatives et lit `X-Forwarded-Prefix`.
- Seules les connexions du Supervisor (172.30.32.2) sont acceptées, sinon les en-têtes d'identité `X-Remote-User-*` pourraient être falsifiés.
- La base SQLite et les photos vivent dans `/data`, inclus dans les sauvegardes.
- Si Home Assistant est arrêté, les recettes sont inaccessibles.
