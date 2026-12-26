/**
 * Favori « Copier mon jeton », lancé par le foyer sur chronodrive.com avec sa propre session.
 * Il fait lire le panier par le site et relève l'en-tête de cette demande ; il n'envoie rien ailleurs.
 */
export const FAVORI =
  'javascript:' +
  `(async()=>{
const n=document.getElementById('__nuxt')?.__vue_app__?.$nuxt,f=window.fetch;let t;
if(!/(^|\\.)chronodrive\\.com$/.test(location.hostname)||!n?.$privateAPI?.customer)return alert('Ouvrez d’abord www.chronodrive.com, puis relancez ce favori.');
window.fetch=(i,o)=>{t=new Headers(o?.headers||i?.headers).get('authorization')||t;return f.call(window,i,o)};
try{await n.$privateAPI.customer.getCarts()}catch{}finally{window.fetch=f}
if(!t)return alert('Connectez-vous à votre compte Chronodrive, puis relancez ce favori.');
t=t.replace('Bearer ','');
try{await navigator.clipboard.writeText(t);alert('Jeton copié. Collez-le dans Recettes, et nulle part ailleurs.')}
catch{prompt('Copiez ce jeton, puis collez-le dans Recettes, et nulle part ailleurs :',t)}
})()`.replace(/\n/g, '');
