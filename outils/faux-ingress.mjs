// Imite Home Assistant en local : page hôte avec cadre, chemin d'accès préfixé, en-têtes d'identité.
// Chronodrive : produits réels, mais panier anonyme (voir faux-compte.mjs). N'importe quel jeton non expiré convient.
// Usage : node outils/faux-ingress.mjs   (après npm run build dans recettes/web et recettes/server)
import { spawn } from 'node:child_process';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { demarrerFauxCompte } from './faux-compte.mjs';

const chemin = (p) => fileURLToPath(new URL(p, import.meta.url));
const PORT = Number(process.env.PORT ?? 8123);
const PORT_APP = 8099;
const PORT_CHRONODRIVE = 8098;
const PREFIXE = '/api/hassio_ingress/jeton-de-test_1';

const viderPanier = demarrerFauxCompte(PORT_CHRONODRIVE);
const serveur = spawn(process.execPath, [chemin('../recettes/server/dist/main.js')], {
  stdio: 'inherit',
  env: {
    ...process.env,
    PORT: String(PORT_APP),
    ADRESSE_INGRESS: '127.0.0.1',
    DOSSIER_DONNEES: chemin('../.donnees'),
    DOSSIER_WEB: chemin('../recettes/web/dist/web/browser'),
    VERSION_APP: 'locale',
    API_CHRONODRIVE: `http://127.0.0.1:${PORT_CHRONODRIVE}`,
  },
});
serveur.on('exit', async (code) => { await viderPanier(); process.exit(code ?? 1); });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => serveur.kill());

http
  .createServer((req, res) => {
    if (req.url === '/') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.end(`<!doctype html><title>Faux Home Assistant</title><meta name="viewport" content="width=device-width">
        <style>body{margin:0}iframe{border:0;width:100%;height:100vh;display:block}</style><iframe src="${PREFIXE}/"></iframe>`);
    }
    if (!req.url.startsWith(`${PREFIXE}/`)) return res.writeHead(404).end('Hors du chemin Ingress');
    const headers = Object.fromEntries(Object.entries(req.headers).filter(([nom]) => !nom.startsWith('x-remote-user')));
    Object.assign(headers, {
      'x-forwarded-prefix': PREFIXE,
      // Second compte pour les essais : cookie « utilisateur=leo ».
      'x-remote-user-id': /utilisateur=(\w+)/.exec(req.headers.cookie ?? '')?.[1] ?? 'utilisateur-de-test',
      'x-remote-user-display-name': Buffer.from('Zoé').toString('latin1'),
    });
    const amont = http.request(
      { host: '127.0.0.1', port: PORT_APP, method: req.method, path: req.url.slice(PREFIXE.length), headers },
      (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); },
    );
    amont.on('error', () => res.headersSent ? res.destroy() : res.writeHead(502).end());
    req.pipe(amont);
  })
  .listen(PORT, '127.0.0.1', () => console.log(`Faux Home Assistant : http://localhost:${PORT}`));
