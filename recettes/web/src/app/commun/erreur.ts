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
