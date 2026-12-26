const COTE_MAX = 1600;

/** Réduit la photo sur le téléphone. Le réencodage retire aussi la position GPS. */
export async function reduirePhoto(fichier: Blob): Promise<Blob> {
  const image = await createImageBitmap(fichier, { imageOrientation: 'from-image' });
  try {
    const echelle = Math.min(1, COTE_MAX / Math.max(image.width, image.height));
    const toile = document.createElement('canvas');
    toile.width = Math.round(image.width * echelle);
    toile.height = Math.round(image.height * echelle);
    const dessin = toile.getContext('2d')!;
    dessin.fillStyle = '#fff'; // Le JPEG n'a pas de transparence.
    dessin.fillRect(0, 0, toile.width, toile.height);
    dessin.drawImage(image, 0, 0, toile.width, toile.height);
    return await new Promise((resolve, reject) =>
      toile.toBlob((b) => (b ? resolve(b) : reject(new Error('Conversion impossible'))), 'image/jpeg', 0.82),
    );
  } finally {
    image.close();
  }
}
