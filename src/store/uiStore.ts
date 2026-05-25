import { create } from 'zustand';

interface UiStore {
  toast: string | null;
  showToast: (message: string) => void;
}

let timer: ReturnType<typeof setTimeout> | undefined;

export const useUi = create<UiStore>()((set) => ({
  toast: null,
  showToast: (message) => {
    set({ toast: message });
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => set({ toast: null }), 1900);
  },
}));
