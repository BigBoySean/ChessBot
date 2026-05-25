import type { Theme } from '@/themes/types';

export const midnight: Theme = {
  id: 'midnight',
  name: 'Midnight',
  pieceSet: 'modern',
  boardColors: {
    light: '#9aa1b8',
    dark: '#4a5170',
    highlight: '#8ea2ff',
    lastMove: '#6f7fd6',
    check: '#ff5d73',
    legalMove: '#1f274a',
    coordOnLight: '#4a5170',
    coordOnDark: '#c7cce0',
    arrow: '#62b6ff',
  },
  boardTexture: 'linear-gradient(135deg, rgba(255,255,255,0.05), rgba(0,0,0,0.12))',
};
