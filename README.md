# laForge_a_histoires.com

Extraction propre du frontend web de **La Forge à histoires**.

## But

Ce repo contient uniquement le **site/app web** visible en local sur `http://127.0.0.1:5173`, sans embarquer le backend.

Le backend reste séparé et inchangé. Par défaut, le frontend pointe vers :

- `http://127.0.0.1:17493`

## Origine de l'extraction

Ce repo reprend le plus petit ensemble cohérent provenant du dépôt technique :

- `app/` — UI React partagée
- `web/` — entrée Vite web
- `CHANGELOG.md` — utilisé par le plugin Vite de changelog

Aucun déplacement n'a été fait dans le dépôt source : tout a été **copié**.

## Démarrage

### Installer

- `bun install`

### Lancer le frontend

- `bun run dev`

### Build

- `bun run build`

## Configuration API

Copie `.env.example` vers `.env` si tu veux changer l'API cible :

- `VITE_FORGE_SERVER_URL=http://127.0.0.1:17493`

Sans variable, le frontend garde le comportement actuel et cible `http://127.0.0.1:17493`.

## Note de stabilité

Ce repo ne modifie pas le backend actuel ni le dépôt technique existant. Il sert de base GitHub séparée, propre et publiable.
