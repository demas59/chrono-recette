// Logique du test, sans réseau ni saisie : vérifiable avec un faux panier (voir panier.test.mjs).

/** Transforme un panier de l'API en Map idProduit -> { quantite, nom }. */
export function releve(panier) {
  if (!panier || !Array.isArray(panier.items)) {
    throw new Error("Réponse inattendue : le panier ne contient pas de liste d'articles.");
  }
  const lignes = new Map();
  for (const { product, quantity } of panier.items) {
    if (!product?.id || typeof quantity !== 'number') {
      throw new Error('Réponse inattendue : une ligne du panier est illisible.');
    }
    const id = String(product.id);
    const nom = [product.labels?.productLabel, product.labels?.brandLabel].filter(Boolean).join(' - ') || id;
    lignes.set(id, { quantite: (lignes.get(id)?.quantite ?? 0) + quantity, nom });
  }
  return lignes;
}

/** Articles présents avant qui ont disparu ou dont la quantité a baissé. */
export function pertes(avant, apres) {
  return [...avant]
    .map(([id, { quantite, nom }]) => ({ id, nom, avant: quantite, apres: apres.get(id)?.quantite ?? 0 }))
    .filter((l) => l.apres < l.avant);
}

/**
 * Ajoute une unité d'un produit absent du panier, vérifie, la retire, vérifie encore.
 * api : { lire(): panier, modifier(idProduit, delta): void }
 */
export async function testerPanier(api, produit, dire = () => {}) {
  const id = String(produit.id);
  const lire = async () => releve(await api.lire());
  const quantite = (lignes) => lignes.get(id)?.quantite ?? 0;
  const rapport = { ajoutOk: false, retraitOk: false, pertes: [], reste: 0 };

  const avant = await lire(); // Si cette lecture échoue, rien n'est modifié.
  if (avant.has(id)) throw new Error('Le produit de test est déjà dans le panier : test annulé.');

  try {
    await api.modifier(id, 1);
  } catch (e) {
    // La demande a pu aboutir malgré l'erreur : seule la relecture fait foi, sans nouvel essai.
    dire(`  Réponse incertaine à l'ajout (${e.message}) : relecture du panier.`);
  }
  let apres = await lire();
  rapport.ajoutOk = quantite(apres) === 1;
  rapport.pertes = pertes(avant, apres);
  dire(`  Ajout ${rapport.ajoutOk ? 'constaté' : 'NON constaté'} dans le panier.`);

  if (quantite(apres) > 0) {
    try {
      await api.modifier(id, -1); // Retire notre unité seulement.
    } catch (e) {
      dire(`  Réponse incertaine au retrait (${e.message}) : relecture du panier.`);
    }
    apres = await lire();
  }
  rapport.reste = quantite(apres);
  rapport.retraitOk = rapport.ajoutOk && rapport.reste === 0;
  for (const p of pertes(avant, apres)) {
    const connue = rapport.pertes.find((x) => x.id === p.id);
    if (connue) connue.apres = p.apres;
    else rapport.pertes.push(p);
  }
  rapport.succes = rapport.ajoutOk && rapport.retraitOk && rapport.pertes.length === 0;
  return rapport;
}
