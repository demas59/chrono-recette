import test from 'node:test';
import assert from 'node:assert/strict';
import { testerPanier } from './panier.mjs';

const farine = { id: '9' };

function fauxPanier(contenu, { surModifier } = {}) {
  const etat = new Map(Object.entries(contenu));
  const appels = [];
  return {
    etat,
    appels,
    async lire() {
      return { items: [...etat].map(([id, quantity]) => ({ quantity, product: { id } })) };
    },
    async modifier(id, delta) {
      appels.push([id, delta]);
      const appliquer = () => {
        const q = (etat.get(id) ?? 0) + delta;
        if (q > 0) etat.set(id, q);
        else etat.delete(id);
      };
      if (surModifier) return surModifier({ etat, delta, appliquer });
      appliquer();
    },
  };
}

test('cas normal : ajout, retrait, panier identique', async () => {
  const api = fauxPanier({ 1: 2, 2: 1 });
  const r = await testerPanier(api, farine);
  assert.equal(r.succes, true);
  assert.deepEqual([...api.etat], [['1', 2], ['2', 1]]);
});

test("un article disparu pendant l'ajout est signalé", async () => {
  const api = fauxPanier({ 1: 2, 2: 1 }, { surModifier: ({ etat, appliquer }) => { appliquer(); etat.delete('2'); } });
  const r = await testerPanier(api, farine);
  assert.equal(r.succes, false);
  assert.deepEqual(r.pertes.map((p) => [p.id, p.avant, p.apres]), [['2', 1, 0]]);
});

test('une quantité réduite pendant le retrait est signalée', async () => {
  const api = fauxPanier({ 1: 2 }, { surModifier: ({ etat, delta, appliquer }) => { appliquer(); if (delta < 0) etat.set('1', 1); } });
  const r = await testerPanier(api, farine);
  assert.equal(r.succes, false);
  assert.deepEqual(r.pertes.map((p) => [p.id, p.avant, p.apres]), [['1', 2, 1]]);
});

test('ajout abouti malgré une erreur réseau : pas de doublon', async () => {
  const api = fauxPanier({ 1: 1 }, { surModifier: ({ delta, appliquer }) => { appliquer(); if (delta > 0) throw new Error('coupure'); } });
  const r = await testerPanier(api, farine);
  assert.equal(r.succes, true);
  assert.deepEqual(api.appels, [['9', 1], ['9', -1]]);
});

test('ajout refusé : échec, aucun retrait tenté', async () => {
  const api = fauxPanier({ 1: 1 }, { surModifier: () => { throw new Error('401'); } });
  const r = await testerPanier(api, farine);
  assert.equal(r.succes, false);
  assert.deepEqual(api.appels, [['9', 1]]);
});

test("première lecture en échec : aucune modification", async () => {
  const api = fauxPanier({ 1: 1 });
  api.lire = async () => { throw new Error('401'); };
  await assert.rejects(testerPanier(api, farine));
  assert.deepEqual(api.appels, []);
});

test('réponse de panier illisible : aucune modification', async () => {
  const api = fauxPanier({ 1: 1 });
  api.lire = async () => ({});
  await assert.rejects(testerPanier(api, farine));
  assert.deepEqual(api.appels, []);
});

test('produit de test déjà présent : annulé sans modification', async () => {
  const api = fauxPanier({ 9: 1 });
  await assert.rejects(testerPanier(api, farine));
  assert.deepEqual(api.appels, []);
});
