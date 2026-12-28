// Gold badge with twin striped stacks. Keep one silhouette across reference,
// property map and the fallback board.
export function Refinery({ plot }: { plot?: number }) {
  return (
    <g pointerEvents="none">
      {plot && <title>{'Refinery on plot ' + plot}</title>}
      <circle r="31" fill="#113f37" stroke="#2f241c" strokeWidth="5" />
      <circle r="29" fill="none" stroke="#ffd16b" strokeWidth="3" />
      <path d="M-16 14V-5L-7 0V-6L0-2V-19H7V-3H10V-14H16V14Z" fill="#ffcc63" />
      <path d="M0-14H7M10-9H16" stroke="#a6341b" strokeWidth="4" />
      <path d="M-11 5V10M-4 5V10M4 5V10M11 5V10" stroke="#123832" strokeWidth="4" />
    </g>
  )
}
