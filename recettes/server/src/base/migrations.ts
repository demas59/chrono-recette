/** Migrations dans l'ordre. Ne jamais modifier une migration livrée : en ajouter une. */
export const migrations: string[] = [
  `CREATE TABLE reglage (
     cle TEXT PRIMARY KEY,
     valeur TEXT NOT NULL
   ) STRICT;
   INSERT INTO reglage (cle, valeur) VALUES ('creeLe', strftime('%Y-%m-%dT%H:%M:%SZ', 'now'));`,
];
