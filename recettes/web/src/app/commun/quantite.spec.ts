import { ecrireQuantite, lireQuantite } from './quantite';

describe('quantités', () => {
  it.each([['250', 250], ['1,5', 1.5], ['0.5', 0.5], ['1/2', 0.5], ['1 1/2', 1.5], [' 3 ', 3], ['', null], ['  ', null]])('lit « %s »', (saisie, attendu) => {
    expect(lireQuantite(saisie)).toBe(attendu);
  });
  it.each(['abc', '0', '-1', '1/0', '1,2,3', '2 œufs', '999999'])('refuse « %s »', (saisie) => {
    expect(lireQuantite(saisie)).toBeUndefined();
  });
  it('écrit en français', () => {
    expect(ecrireQuantite(1.5, 'cs')).toBe('1,5\u00a0c. à soupe');
    expect(ecrireQuantite(3, 'piece')).toBe('3');
    expect(ecrireQuantite(1 / 3, 'l')).toBe('0,33\u00a0l');
    expect(ecrireQuantite(0.001, 'g')).toBe('0,01\u00a0g');
    expect(ecrireQuantite(null, null)).toBe('');
  });
});
