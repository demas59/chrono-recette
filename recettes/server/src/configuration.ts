import { resolve } from 'node:path';

export interface Configuration {
  port: number;
  /** Dossier persistant : base de données et, plus tard, photos. */
  dossierDonnees: string;
  /** Interface Angular compilée. */
  dossierWeb: string;
  /** Seule adresse autorisée à se connecter : le proxy Ingress du Supervisor. */
  adresseIngress: string;
  version: string;
  /** Donné par le Supervisor : permet de vider l'option « jeton_chronodrive » une fois lue. */
  cleSupervisor?: string;
  /** Remplace l'API de Chronodrive pour les essais. */
  apiChronodrive?: string;
}

export function lireConfiguration(env: NodeJS.ProcessEnv = process.env): Configuration {
  return {
    port: Number(env.PORT ?? 8099),
    dossierDonnees: resolve(env.DOSSIER_DONNEES ?? '/data'),
    dossierWeb: resolve(env.DOSSIER_WEB ?? 'web'),
    adresseIngress: env.ADRESSE_INGRESS ?? '172.30.32.2',
    version: env.VERSION_APP ?? 'dev',
    cleSupervisor: env.SUPERVISOR_TOKEN,
    apiChronodrive: env.API_CHRONODRIVE,
  };
}
