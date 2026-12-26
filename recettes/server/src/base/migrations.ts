/** Migrations dans l'ordre. Ne jamais modifier une migration livrée : en ajouter une. */
export const migrations: string[] = [
  `CREATE TABLE reglage (
     cle TEXT PRIMARY KEY,
     valeur TEXT NOT NULL
   ) STRICT;
   INSERT INTO reglage (cle, valeur) VALUES ('creeLe', strftime('%Y-%m-%dT%H:%M:%SZ', 'now'));`,

  `CREATE TABLE ingredient (
     id INTEGER PRIMARY KEY,
     nom TEXT NOT NULL,
     cle TEXT NOT NULL UNIQUE,
     de_placard INTEGER NOT NULL DEFAULT 0 CHECK (de_placard IN (0, 1))
   ) STRICT;
   CREATE TABLE recette (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     nom TEXT NOT NULL,
     portions INTEGER NOT NULL CHECK (portions > 0),
     revision INTEGER NOT NULL DEFAULT 1
   ) STRICT;
   CREATE TABLE recette_ingredient (
     recette_id INTEGER NOT NULL REFERENCES recette (id) ON DELETE CASCADE,
     position INTEGER NOT NULL,
     ingredient_id INTEGER NOT NULL REFERENCES ingredient (id),
     quantite REAL CHECK (quantite > 0),
     unite TEXT CHECK (unite IN ('g', 'kg', 'ml', 'cl', 'l', 'piece', 'cc', 'cs')),
     PRIMARY KEY (recette_id, position),
     CHECK ((quantite IS NULL) = (unite IS NULL))
   ) STRICT;
   CREATE INDEX recette_ingredient_par_ingredient ON recette_ingredient (ingredient_id);
   CREATE TABLE etape (
     recette_id INTEGER NOT NULL REFERENCES recette (id) ON DELETE CASCADE,
     position INTEGER NOT NULL,
     texte TEXT NOT NULL,
     PRIMARY KEY (recette_id, position)
   ) STRICT;
   CREATE TABLE photo (
     id TEXT PRIMARY KEY,
     recette_id INTEGER NOT NULL REFERENCES recette (id) ON DELETE CASCADE,
     position INTEGER NOT NULL
   ) STRICT;
   CREATE INDEX photo_par_recette ON photo (recette_id, position);`,

  `ALTER TABLE recette ADD COLUMN source TEXT;`,

  `ALTER TABLE ingredient ADD COLUMN poids_piece REAL CHECK (poids_piece > 0);
   CREATE TABLE association (
     ingredient_id INTEGER PRIMARY KEY REFERENCES ingredient (id) ON DELETE CASCADE,
     produit_id TEXT NOT NULL,
     nom TEXT NOT NULL,
     marque TEXT,
     conditionnement TEXT,
     unite TEXT CHECK (unite IN ('g', 'ml', 'piece')),
     contenu REAL NOT NULL,
     poids REAL,
     prix REAL,
     image TEXT
   ) STRICT;
   CREATE TABLE menu (
     recette_id INTEGER PRIMARY KEY REFERENCES recette (id) ON DELETE CASCADE,
     portions INTEGER NOT NULL CHECK (portions > 0)
   ) STRICT;
   CREATE TABLE course (
     ingredient_id INTEGER PRIMARY KEY REFERENCES ingredient (id),
     g REAL NOT NULL,
     ml REAL NOT NULL,
     pieces REAL NOT NULL,
     coche INTEGER NOT NULL CHECK (coche IN (0, 1)),
     nombre INTEGER CHECK (nombre > 0)
   ) STRICT;`,
];
