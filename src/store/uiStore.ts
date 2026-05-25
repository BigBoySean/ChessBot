import { create } from 'zustand';

interface UiStore {
  toast: string | null;
  newGameOpen: boolean;
  showToast: (message: string) => void;
  openNewGame: () => void;
  closeNewGame: () => void;
}

let timer: ReturnType<typeof setTimeout> | undefined;

export const useUi = create<UiStore>()((set) => ({
  toast: null,
  newGameOpen: false,
  showToast: (message) => {
    set({ toast: message });
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => set({ toast: null }), 1900);
  },
  openNewGame: () => set({ newGameOpen: true }),
  closeNewGame: () => set({ newGameOpen: false }),
}));
