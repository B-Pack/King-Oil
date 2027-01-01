import { boardFor, colours, owner } from '@king/config'
import { inkOn } from '../PlayerKey'
import { Highlands } from './Highlands'
import { plotFrame, type Chart } from './navigation'

export function FieldPaper({
  room,
  activeId,
  visible,
  linked,
  select,
}: {
  room: Chart
  activeId?: number
  visible: Set<number>
  linked?: number[]
  select: (id: number) => void
}) {
  const map = boardFor(room)
  const { width, height, plots } = map
  const scale = width / Math.ceil(Math.sqrt(plots.length))
  return (
    <div className="field-paper">
      <svg
        aria-label="Field map with numbered plots"
        role="img"
        viewBox={[500 - width / 2 - 10, 500 - height / 2 - 10, width + 20, height + 20].join(' ')}
      >
        {map.highlands && <Highlands map={map} />}
        {plots.map((parcel) => {
          const { id, polygon } = parcel
          const active = id === activeId
          const available = visible.has(id)
          const company = owner(room, id)
          const closed = room.closed.includes(id)
          const { x, y } = plotFrame(parcel)
          const fill = closed
            ? '#605d50'
            : company
              ? colours[company.colour]
              : ['#e6ce90', '#f2e2b4', '#dace93'][id % 3]
          const ink = closed ? '#fff' : company ? inkOn(company.colour) : '#273e2d'
          return (
            <g
              key={id}
              data-parcel={id}
              opacity={available ? 1 : 0.24}
              onClick={() => {
                if (available) select(id)
              }}
              style={{ cursor: available ? 'pointer' : 'default' }}
            >
              <title>
                Plot {id} ·{' '}
                {closed ? 'Closed' : company?.company || company?.name || (company ? 'Owned' : 'Unowned')}
              </title>
              <polygon
                points={polygon.map((p) => p.join(',')).join(' ')}
                fill={fill}
                stroke="#143e31"
                strokeWidth={scale * 0.028}
              />
              {!active && linked?.includes(id) && (
                <polygon
                  points={polygon.map((p) => p.join(',')).join(' ')}
                  fill="none"
                  stroke="#ffca51"
                  strokeWidth={scale * 0.07}
                  pointerEvents="none"
                />
              )}
              {active && (
                <circle
                  cx={x}
                  cy={y}
                  pointerEvents="none"
                  r={scale * 0.325}
                  fill="#15392f"
                  stroke="#ffca51"
                  strokeWidth={scale * 0.065}
                />
              )}
              <text
                x={x}
                y={y}
                fontSize={scale * 0.34}
                fontWeight="bold"
                fill={active ? '#fff4d2' : ink}
                textAnchor="middle"
                dominantBaseline="central"
                pointerEvents="none"
              >
                {id}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
