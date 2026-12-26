/**
 * Clé de rapprochement : « Oignons », « oignon » et « OIGNON » désignent le même ingrédient.
 * Sert seulement à comparer, jamais à afficher : « noix » devient « noi », sans conséquence.
 */
export function cleIngredient(nom: string): string {
  return nom
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[’'-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((mot) => (mot.length > 3 ? mot.replace(/[sx]$/, '') : mot))
    .join(' ');
}
