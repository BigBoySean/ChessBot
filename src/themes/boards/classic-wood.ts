import type { Theme } from '@/themes/types';

export const classicWood: Theme = {
  id: 'classic-wood',
  name: 'Classic Wood',
  pieceSet: 'standard',
  boardColors: {
    light: '#f0d9b5',
    dark: '#b58863',
    highlight: '#e6c200',
    lastMove: '#f2c14e',
    check: '#e84444',
    legalMove: '#6b4a2b',
    coordOnLight: '#a87f55',
    coordOnDark: '#f0d9b5',
    arrow: '#e8870e',
  },
  boardTexture: 'linear-gradient(135deg, rgba(255,255,255,0.04), rgba(0,0,0,0.06))',
};
