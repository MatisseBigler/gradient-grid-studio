/** Provenance des icônes SVG Repo utilisées dans le projet (collection unique). */
export interface IconAssetProvenance {
  id: number;
  slug: string;
  title: string;
  usage: string;
  author: string;
  license: string;
  pageUrl: string;
  previewUrl: string;
}

export const SVG_REPO_COLLECTION = {
  slug: "iconsax-line-oval-icons",
  name: "Iconsax Line Oval Icons",
  url: "https://www.svgrepo.com/collection/iconsax-line-oval-icons/",
  author: "Iconsax",
  authorUrl: "https://github.com/lusaxweb/iconsax",
  license: "MIT",
  licenseUrl: "https://www.svgrepo.com/page/licensing/#MIT",
  creditText: "Icons from SVG Repo — https://www.svgrepo.com",
  creditUrl: "https://www.svgrepo.com",
} as const;

const item = (id: number, slug: string, title: string, usage: string): IconAssetProvenance => ({
  id,
  slug,
  title,
  usage,
  author: SVG_REPO_COLLECTION.author,
  license: SVG_REPO_COLLECTION.license,
  pageUrl: `https://www.svgrepo.com/svg/${id}/${slug}/`,
  previewUrl: `https://cdn.svgrepo.com/show/${id}/${slug}.svg`,
});

export const ICON_PROVENANCE: IconAssetProvenance[] = [
  item(496975, "colorfilter", "Colorfilter", "Logo de l'application"),
  item(497197, "home-2", "Home 2", "Réinitialiser la vue (Accueil)"),
  item(497209, "info-circle", "Info circle", "Bouton À propos / Crédits"),
  item(496952, "close-circle", "Close circle", "Fermer la fenêtre À propos"),
  item(496876, "brush", "Brush", "Outil Pinceau"),
  item(497070, "eraser-1", "Eraser 1", "Outil Gomme"),
  item(497369, "paintbucket", "Paintbucket", "Outil Remplir"),
  item(497336, "mouse-1", "Mouse 1", "Outil Sélection"),
  item(497268, "maximize-2", "Maximize 2", "Outil Déplacer"),
  item(496988, "copy", "Copy", "Outil Dupliquer"),
  item(497620, "undo", "Undo", "Annuler"),
  item(497448, "redo", "Redo", "Refaire"),
  item(496796, "arrow-down", "Arrow down", "Chevron de panneau"),
  item(497510, "shapes", "Shapes", "Menu Forme"),
  item(496978, "color-swatch", "Color swatch", "Menu Couleurs"),
  item(496765, "add", "Add", "Ajouter une palette"),
  item(497637, "video-play", "Video play", "Menu Animation"),
  item(497150, "grid-2", "Grid 2", "Menu Canvas"),
  item(497074, "export", "Export", "Menu Export"),
  item(497205, "import-1", "Import 1", "Bouton Importer"),
  item(497224, "layer", "Layer", "Menu Calques"),
  item(497245, "lock-1", "Lock 1", "Calque verrouillé"),
  item(497619, "unlock", "Unlock", "Calque déverrouillé"),
  item(497077, "eye", "Eye", "Calque visible"),
  item(497079, "eye-slash", "Eye slash", "Calque masqué"),
];
