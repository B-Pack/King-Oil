import type { CompanyMark } from '@king/protocol'

// Use the same small line drawing on the 2D roster and the 3D enamel plates.
export const emblems: Record<CompanyMark, string> = {
  derrick: 'M4 22h16M6 22L11 2h2l5 20M8 16l7-6M16 16l-7-6M8 16h8M10 7h4M7 4h10',
  drop: 'M12 2C10 6 5 11 5 15a7 7 0 0 0 14 0c0-4-5-9-7-13ZM8 15q0 3 3 4',
  star: 'M12 2l3 7 7 .5-5.5 5 1.8 7L12 18l-6.3 3.5 1.8-7-5.5-5L9 9Z',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5',
  bolt: 'M14 2 4 14h7l-1 8 10-13h-7Z',
  crown: 'M3 6l5 5 4-8 4 8 5-5-2 11H5ZM6 21h12',
}
export function CompanyLogo({ mark, size = 22 }: { mark: CompanyMark; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={emblems[mark]} />
    </svg>
  )
}
