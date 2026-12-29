import { create } from 'zustand'

// Pages can be upgraded independently of the API. Older servers validate
// requests strictly and cannot accept new table types or computer options.
export const usePlayTogether = create<boolean>(() => !import.meta.env.VITE_SERVER_URL)
export const useV5 = create<boolean>(() => !import.meta.env.VITE_SERVER_URL)
