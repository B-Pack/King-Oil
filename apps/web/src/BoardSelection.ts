import { createContext, useContext, useLayoutEffect, type RefObject } from 'react'
import type { Preview } from '@king/protocol'

export type BoardPick = (target: NonNullable<Preview>) => boolean
export const BoardSelection = createContext<RefObject<BoardPick | null> | null>(null)

// Only the mounted controller picker knows which choices are currently legal.
// The 3D board can preselect one, but it cannot confirm it or submit a command.
export function useBoardSelection(pick: BoardPick) {
  const selection = useContext(BoardSelection)
  useLayoutEffect(() => {
    if (!selection) return
    selection.current = pick
    return () => {
      selection.current = null
    }
  }, [selection, pick])
}
