import { create } from 'zustand'

// Only send an expanded setup after a separately deployed server advertises it.
export const usePresetLibrary = create<boolean>(() => !import.meta.env.VITE_SERVER_URL)
export const useExpansion = create<boolean>(() => !import.meta.env.VITE_SERVER_URL)
