# Gradient Grid Studio

Appli web de dessin expérimental sur grille : chaque tracé devient un tube continu (rubans, metaballs, dégradés qui circulent le long du chemin complet).

Stack : Next.js 15, React 19, TypeScript, TailwindCSS, Zustand, WebGL2 (shaders SDF), Framer Motion.

## Lancer en local

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # tests du moteur (graphe, chemins, SDF, SVG, JSON)
npm run build      # build de production
```

## Utilisation

- **Pinceau (B)** : cliquer-glisser sur la grille. Le tracé est snappé sur 4 ou 8 directions. Revenir en arrière sur le tracé l'annule pas à pas.
- **Gomme (E)**, **Remplir (F)** : applique les couleurs actuelles au tracé cliqué, **Sélection (V)** (clic, Maj, rectangle), **Déplacer (M)**, **Dupliquer (D)** : glisser un tracé crée une copie. `⌘/Ctrl D` duplique la sélection.
- **Vue** : molette = zoom sur le curseur, Espace + glisser (ou clic molette) = déplacer. `0` réinitialise.
- `K` bascule Solide / Metaball, `G` la grille, `⌘/Ctrl Z` annuler, `⇧⌘Z` refaire, `Suppr` efface la sélection.

## Panneaux

| Panneau | Réglages |
|---|---|
| Forme | Roundness 0–100 (masqué en Metaball), Épaisseur, Rendu Solide/Metaball (réglages force, influence, seuil repliés), Dégradé par Segment/Cellule/Chemin, Directions 4/8, Croisement Continue/Restart |
| Couleurs | Palettes, ajout de palette, 3 couleurs avec sélecteur avancé (HSV, HEX), espace Chemin/Monde/Radial/Bruit |
| Animation | Flow, Pulse, Liquid, Noise Drift, Breathing : vitesse, intensité, fréquence, direction, boucle |
| Canvas | Taille de grille, visibilité, couleurs, zoom, qualité, exports PNG / SVG / GIF / MP4 / JSON |
| Calques | Un calque par tracé : sélection, verrou, visibilité |

**Dégradé par** : *Segment* = chaque segment droit a son propre dégradé ; *Cellule* = chaque cellule a son dégradé complet ; *Chemin* = un seul dégradé continu sur tout le tracé.

**Metaball** : chaque cellule devient une bille et les champs s'additionnent. Épaisseur faible = ligne de perles, épaisseur forte = tube fusionné. Quand un trait passe par-dessus un autre, le tracé s'épaissit.

**Croisement** : en mode *Continue*, démarrer sur l'extrémité d'un tracé le prolonge (le dégradé continue sans repartir à zéro). En mode *Restart*, un nouveau tracé démarre avec sa propre origine de dégradé.

## Architecture

```
src/core/grid       cellules, snap 4/8 directions, caméra et zoom
src/core/graph      graphe (nœuds = cellules, arêtes = chemin + contacts), gomme, hit-test
src/core/path       segments droits maximaux + bornes de dégradé sur la longueur cumulée
src/core/gradient   palettes, conversions couleur
src/core/animation  types et réglages d'animation
src/core/metaball   noyau de champ, paramètres
src/core/sdf        référence CPU du SDF (boîte arrondie orientée, smin)
src/core/render     renderer WebGL2, shaders GLSL, construction de la scène GPU
src/store           état Zustand : tracés, historique, réglages, projet
src/ui              canvas, barre d'outils, panneaux
src/export          png, svg, gif, mp4, json
```

Principe : le dessin n'est jamais une image. Un tracé est une liste ordonnée de cellules (un chemin du graphe). Il est décomposé en segments, chacun avec ses bornes `[t0, t1]` de dégradé calculées sur la longueur cumulée du chemin entier, ce qui donne un dégradé unique A → B → C → D.

Rendu GPU : un quad instancié par segment, avec le SDF d'une boîte arrondie (rayon des coins = roundness). Mode metaball : passe 1 additive en RGBA16F (champ + couleur pondérée), passe 2 seuillée avec antialiasing. Les dégradés et les 5 animations sont calculés dans le fragment shader. La scène n'est reconstruite que quand le dessin change.

## Limites connues

- Le SVG exporte la frame à t = 0 ; en metaball il utilise un filtre « goo » qui approxime le rendu GPU. L'espace Bruit est exporté comme dégradé le long du chemin.
- MP4 utilise WebCodecs (Chrome, Edge, Safari récents).
- Roundness agit sur les coins externes et les extrémités ; les angles internes ne s'arrondissent qu'en mode Metaball.
- Projet non encore testé dans un vrai navigateur avec `npm run dev` : le moteur WebGL et les tests ont été vérifiés en Chromium headless, l'interface React non.
