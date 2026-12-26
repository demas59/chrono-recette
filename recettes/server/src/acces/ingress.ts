import type { NextFunction, Request, Response } from 'express';

export interface Utilisateur {
  id: string;
  nom: string | null;
}

/** Refuse toute connexion qui ne vient pas d'Ingress : ses en-têtes d'identité ne sont fiables qu'à cette condition. */
export function ingressSeulement(adresseIngress: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    // Adresse réelle de la connexion, jamais X-Forwarded-For que le client peut écrire.
    const adresse = req.socket.remoteAddress?.replace(/^::ffff:/, '');
    if (adresse === adresseIngress) return next();
    res.status(403).json({ message: 'Accès uniquement par Home Assistant.' });
  };
}

/** Utilisateur Home Assistant, ou null si le Supervisor ne l'a pas identifié. */
export function lireUtilisateur(req: Request): Utilisateur | null {
  const id = req.get('X-Remote-User-Id');
  if (!id) return null;
  const nom = req.get('X-Remote-User-Display-Name') || req.get('X-Remote-User-Name') || null;
  // Node lit les en-têtes en latin1 : on retrouve les accents envoyés en UTF-8.
  return { id, nom: nom && decoderUtf8(nom) };
}

function decoderUtf8(texte: string): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(texte, 'latin1'));
  } catch {
    return texte;
  }
}

/** Chemin sous lequel Home Assistant sert l'application, sans barre finale. */
export function lirePrefixe(req: Request): string {
  const prefixe = req.get('X-Forwarded-Prefix')?.replace(/\/+$/, '') ?? '';
  return /^(\/[\w-]+)+$/.test(prefixe) ? prefixe : '';
}
