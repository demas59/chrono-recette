// Relais d'essai devant la vraie API Chronodrive : le « compte » est un panier anonyme.
// Le jeton reçu n'est jamais transmis. Le panier anonyme est vidé à l'arrêt.
import http from 'node:http';

const API = 'https://api.chronodrive.com';

export function demarrerFauxCompte(port) {
  let panier = null;
  const demander = (methode, chemin, entetes, corps) =>
    fetch(API + chemin, { method: methode, headers: entetes, ...(corps ? { body: corps } : {}) });

  const serveur = http.createServer(async (req, res) => {
    const morceaux = [];
    for await (const m of req) morceaux.push(m);
    const entetes = Object.fromEntries(Object.entries(req.headers).filter(([nom]) => nom === 'x-api-key' || nom === 'content-type' || nom.startsWith('x-chronodrive-')));
    const repondre = (statut, texte) => res.writeHead(statut, { 'content-type': 'application/json' }).end(texte);
    try {
      if (req.url.startsWith('/v1/customers/me/carts')) {
        if (!req.headers.authorization) return repondre(401, '{}');
        if (!panier) return repondre(200, '{"content":[]}');
        const r = await demander('GET', `/v1/carts/${panier.id}`, panier.entetes);
        return repondre(r.status, r.ok ? `{"content":[${await r.text()}]}` : await r.text());
      }
      const r = await demander(req.method, req.url, entetes, Buffer.concat(morceaux).toString());
      const texte = await r.text();
      if (req.method === 'POST' && req.url === '/v1/carts' && r.ok) panier = { id: JSON.parse(texte).id, entetes };
      console.log(`Chronodrive : ${req.method} ${req.url} -> ${r.status}`);
      repondre(r.status, texte);
    } catch (e) {
      repondre(502, JSON.stringify({ title: e.message }));
    }
  });
  serveur.listen(port, '127.0.0.1');
  return async () => {
    if (panier) await fetch(`${API}/v1/carts/${panier.id}/items`, { method: 'DELETE', headers: panier.entetes }).catch(() => {});
  };
}
