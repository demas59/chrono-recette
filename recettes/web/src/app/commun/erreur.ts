import { HttpErrorResponse } from '@angular/common/http';

/** Message à montrer : celui du serveur quand il en donne un. */
export function messageErreur(erreur: unknown): string {
  if (erreur instanceof HttpErrorResponse) {
    if (erreur.status === 0 || erreur.status >= 502) return "L'application ne répond pas. Vérifiez votre connexion, puis réessayez.";
    if (erreur.status === 413) return 'Contenu trop volumineux.';
    if (typeof erreur.error?.message === 'string' && erreur.status < 500) return erreur.error.message;
  }
  return "L'opération a échoué. Réessayez.";
}

/** Code donné par le serveur pour proposer la bonne action (« jeton », « magasin »). */
export function codeErreur(erreur: unknown): string | null {
  return erreur instanceof HttpErrorResponse && typeof erreur.error?.code === 'string' ? erreur.error.code : null;
}
