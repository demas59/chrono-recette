// Test de faisabilité : ajoute un produit au panier Chronodrive, vérifie, puis le retire.
// node test-chronodrive.mjs            -> avec votre compte (jeton demandé, jamais affiché ni enregistré)
// node test-chronodrive.mjs --invite   -> sur un panier anonyme, sans compte
import { createInterface } from 'node:readline/promises';
import { releve, testerPanier } from './panier.mjs';

const API = 'https://api.chronodrive.com';
const invite = process.argv.includes('--invite');
const dire = (t = '') => console.log(t);

async function clesPubliques() {
  const r = await fetch('https://www.chronodrive.com/', { signal: AbortSignal.timeout(20_000) });
  const html = await r.text();
  return Object.fromEntries(
    ['CARTS', 'CUSTOMERS', 'PRODUCTS', 'SITES'].map((nom) => {
      const cle = html.match(new RegExp(`CHR_API_${nom}_APIKEY"?\\s*:\\s*"([^"]+)"`))?.[1];
      if (!cle) throw new Error(`Configuration ${nom} introuvable (HTTP ${r.status}) : le site a changé ou bloque l'accès.`);
      return [nom, cle];
    }),
  );
}

function creerAppel(cles, session) {
  return async (methode, chemin, service, corps) => {
    const entetes = { 'x-api-key': cles[service], 'x-chronodrive-site-mode': 'DRIVE' };
    if (session.site) entetes['x-chronodrive-site-id'] = session.site;
    // Le jeton ne part que vers les routes du panier.
    if (session.jeton && (service === 'CARTS' || service === 'CUSTOMERS')) entetes.authorization = `Bearer ${session.jeton}`;
    if (corps) entetes['content-type'] = 'application/json';
    const r = await fetch(API + chemin, {
      method: methode,
      headers: entetes,
      body: corps && JSON.stringify(corps),
      redirect: 'error',
      signal: AbortSignal.timeout(20_000),
    });
    const texte = await r.text();
    let json;
    try { json = JSON.parse(texte); } catch { /* réponse non JSON */ }
    if (!r.ok) throw new Error(`HTTP ${r.status}${json?.title ? ` ${json.title}` : ''}`);
    if (!json && methode === 'GET') throw new Error('réponse non JSON (blocage possible)');
    return json;
  };
}

/** Saisie masquée : rien ne s'affiche pendant le collage. */
function demanderSecret(invitation) {
  const { stdin, stdout } = process;
  if (!stdin.isTTY) throw new Error('Lancez ce script dans un terminal interactif.');
  stdout.write(invitation);
  return new Promise((resolve, reject) => {
    let saisie = '';
    stdin.setRawMode(true);
    stdin.setEncoding('utf8');
    stdin.resume();
    const fin = (action) => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.off('data', recevoir);
      stdout.write('\n');
      action();
    };
    function recevoir(morceau) {
      if (morceau.includes('\u0003')) return fin(() => reject(new Error('Interrompu.')));
      saisie += morceau;
      if (/[\r\n]/.test(morceau)) fin(() => resolve(saisie));
    }
    stdin.on('data', recevoir);
  });
}

async function demander(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try { return (await rl.question(question)).trim(); } finally { rl.close(); }
}

function dureeJeton(jeton) {
  try {
    const { iat, exp } = JSON.parse(Buffer.from(jeton.split('.')[1], 'base64url').toString());
    return { totale: Math.round((exp - iat) / 60), restante: Math.round((exp - Date.now() / 1000) / 60) };
  } catch { return null; }
}

const simplifier = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').replace(/[-\s]+/g, ' ').toLowerCase();

async function choisirMagasin(appel) {
  const magasins = (await appel('GET', '/v1/sites?size=200', 'SITES')).content;
  for (;;) {
    const ville = simplifier(await demander('Votre magasin Chronodrive (ville ou début du nom) : '));
    const trouves = ville ? magasins.filter((m) => simplifier(`${m.name} ${m.location?.city ?? ''}`).includes(ville)) : [];
    if (trouves.length === 1) return trouves[0];
    if (!trouves.length) dire(`  Aucun résultat. Magasins : ${magasins.map((m) => m.name).join(', ')}`);
    else {
      trouves.forEach((m, i) => dire(`  ${i + 1}. ${m.name}`));
      const choix = trouves[Number(await demander('Numéro : ')) - 1];
      if (choix) return choix;
    }
  }
}

async function chercherProduit(appel, terme, exclus) {
  const { content = [] } = await appel('GET', `/v1/products?searchTerm=${encodeURIComponent(terme)}`, 'PRODUCTS');
  return content.find((p) => p.isEligible && p.remainingStock > 5 && !p.flags?.isVariableWeight && !exclus.has(String(p.id)));
}

async function preparerInvite(appel, session) {
  session.site = String((await appel('GET', '/v1/sites?size=200', 'SITES')).content.find((m) => m.status === 'OPEN').id);
  const { id } = await appel('POST', '/v1/carts', 'CARTS');
  const temoin = await chercherProduit(appel, 'beurre', new Map());
  await appel('POST', `/v1/carts/${id}/items`, 'CARTS', { content: [{ productId: temoin.id, quantity: 2 }], optimizedMode: true });
  return { id, lire: () => appel('GET', `/v1/carts/${id}`, 'CARTS') };
}

async function preparerCompte(appel, session) {
  session.site = String((await choisirMagasin(appel)).id);
  const lirePaniers = async () => (await appel('GET', '/v1/customers/me/carts?withCoupons=true', 'CUSTOMERS')).content ?? [];

  const saisie = await demanderSecret('Collez le jeton puis Entrée (rien ne s\'affiche, c\'est normal) : ');
  session.jeton = saisie.match(/[\w-]+\.[\w-]+\.[\w-]+/)?.[0];
  if (!session.jeton) throw new Error('Ce texte ne ressemble pas à un jeton : copiez la valeur complète de « Authorization ».');
  const duree = dureeJeton(session.jeton);
  if (duree) dire(`  Jeton lu : durée totale ${duree.totale} min, reste ${duree.restante} min.`);
  if (duree?.restante <= 0) throw new Error('Jeton expiré : rechargez la page Chronodrive et copiez-en un nouveau.');

  const panier = (await lirePaniers()).find((p) => p.type !== 'MAGIC' && !p.isOrdered);
  if (!panier) throw new Error('Aucun panier pour ce magasin : ajoutez un article sur le site, puis relancez.');
  return {
    id: panier.id,
    lire: async () => {
      const p = (await lirePaniers()).find((x) => x.id === panier.id);
      if (!p) throw new Error('le panier est introuvable à la relecture');
      return p;
    },
  };
}

async function principal() {
  dire(`Test Chronodrive (${invite ? 'panier anonyme' : 'votre compte'})\n`);
  const session = {};
  const appel = creerAppel(await clesPubliques(), session);
  const { id, lire } = await (invite ? preparerInvite : preparerCompte)(appel, session);

  const avant = releve(await lire());
  dire(`\nPanier actuel : ${avant.size} produit(s)`);
  for (const { nom, quantite } of avant.values()) dire(`  ${quantite} x ${nom}`);
  if (!avant.size) throw new Error('Panier vide : ajoutez un article sur le site, sinon le test ne prouve pas que le reste est conservé.');

  const produit = await chercherProduit(appel, 'farine', avant);
  if (!produit) throw new Error('Aucun produit de test disponible dans ce magasin.');
  dire(`\nProduit de test : ${produit.labels.productLabel} (${produit.prices?.defaultPrice} €)`);
  if (!invite && !/^o(ui)?$/i.test(await demander('L\'ajouter puis le retirer de votre panier ? (o/n) '))) {
    return dire('Annulé : rien n\'a été modifié.');
  }

  const modifier = (productId, quantity) =>
    appel('POST', `/v1/carts/${id}/items`, 'CARTS', { content: [{ productId, quantity }], optimizedMode: true });
  const r = await testerPanier({ lire, modifier }, produit, dire);

  if (invite) await appel('DELETE', `/v1/carts/${id}/items`, 'CARTS'); // Panier anonyme créé par ce script.

  dire(`\nAjout au panier      : ${r.ajoutOk ? 'OK' : 'ÉCHEC'}`);
  dire(`Retrait du produit   : ${r.retraitOk ? 'OK' : 'ÉCHEC'}`);
  dire(`Autres articles      : ${r.pertes.length ? 'ÉCART' : 'intacts'}`);
  for (const p of r.pertes) dire(`  ${p.nom} : ${p.avant} avant, ${p.apres} après`);
  if (r.reste) dire(`ATTENTION : ${r.reste} x « ${produit.labels.productLabel} » reste dans le panier, à retirer à la main.`);
  dire(`\nRÉSULTAT : ${r.succes ? 'TEST RÉUSSI' : 'TEST ÉCHOUÉ'}`);
  if (!r.succes) process.exitCode = 1;
}

principal().catch((e) => {
  dire(`\nRÉSULTAT : TEST ARRÊTÉ - ${e.message}`);
  dire('Vérifiez votre panier sur le site si l\'arrêt a eu lieu après la confirmation.');
  process.exitCode = 1;
});
