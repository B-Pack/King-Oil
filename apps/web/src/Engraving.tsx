// Small two-ink landscape for the title card, drawn entirely in SVG.
export function Engraving() {
  return (
    <svg viewBox="0 0 360 156" className="engraving" aria-hidden="true">
      <defs>
        <pattern id="hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
          <path stroke="#164638" strokeWidth="1.7" d="M0 0V4" />
        </pattern>
        <g id="tower" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round">
          <path d="M-25 0L-6 -114 H6 L25 0 M0 -114V-3M-20 -23H20M-17 -46H17M-14 -69H14M-10 -91H10" />
          <path
            strokeWidth="2.4"
            d="M-25 0L21 -23L-17 -46L14 -69L-10 -91L7 -113M25 0L-21 -23L17 -46L-14 -69L10 -91L-7 -113"
          />
          <path d="M-16 -82H16M-11 -113H11M-8 -117H8M-28 0H28" strokeWidth="4" />
          <path strokeWidth="1" d="M-14 -82V-89H14V-82M-9 -114V-125H9V-114M-6 -107L-49 0M6 -110L54 0" />
          <path strokeWidth="2" d="M-4 -118V-122H4V-118M-28 -31H28M-5 -119V-130" />
        </g>
      </defs>
      <circle cx="188" cy="84" r="66" fill="#e8a631" />
      <path fill="#cb4929" d="M122 84a66 66 0 0 1 132 0v18H122z" />
      <path
        fill="#f7edcc"
        d="M28 46h66l8 -3h22l14 -8h24l-9 5h-15l-13 7H28zm166 14h47l12 -8h30l15 -9h31l-9 4h-18l-13 8h-29l-12 8h-52zM149 68h66l-83 3h-21l-5 -3z"
      />
      <path
        fill="#bb863c"
        d="M0 94l34 -14 26 3 32 -21 14 1 4 -7 14 -1 6 5 8 1 14 15 28 8 32 -3 25 -11 20 2 9 -6 17 1 4 6 11 2 12 7 23 -3 27 10v37H0z"
      />
      <path
        fill="#f4da9a"
        d="M0 99l49 -7L91 68 55 93l48 -21 7 -13 14 -1 -10 17 -18 9 21 -6 15 -14 8 15 26 7 -2 7 64 -12 20 -7 30 0 10 8 26 7 29 -4 17 7v33H0z"
      />
      <path fill="url(#hatch)" d="M0 100l62 -12 26 -11 57 5 16 7 34 2 54 -13 50 16 61 -9v40H0z" />
      <g fill="currentColor">
        <path
          d="M0 115l26 -13 18 1 9 -3 5 2 40 -6 12 -5 18 2 28 10 28 2 56 -13 33 -1 17 9 16 -4 16 1 13 -4 25 1v28H0z"
          opacity=".72"
        />
        <use href="#tower" transform="translate(225 115) scale(.48)" />
        <use href="#tower" transform="translate(289 119) scale(.76)" />
        <use href="#tower" transform="translate(82 137) scale(1.02)" />
        <path d="M0 111l33 -5 35 8 61 2 12 -11 34 2 10 12 69 -3 7 -4 59 2 40 -14v56H0z" />
        <path d="M23 114v-17l14 -7 15 7v17M112 121v-20q9 -7 18 0v22M310 124v-20q12 -6 24 0v24" />
      </g>
      <g fill="none" stroke="#f7edcc" strokeWidth="1.5">
        <path d="M136 115l8 -9 10 10v5m-10 -15 27 1 11 10h-28M146 122v-7h-5v7M314 107h14m-211 -5h11M26 99l10 -6 12 6" />
        <path d="M0 134l38 -3 32 3 53 -4 15 3 39 -4 64 -4 20 2 20 -1 35 1 44 -6M0 147l82 -5m36 -2 68 -5 53 3 65 -6 56 -2M0 153l59 -4 52 2 107 -9 44 2 98 -6m-171 14 87 -4 84 2" />
      </g>
      <path
        d="M239 26q5 -1 10 3 2 -5 10 -7M223 17q4 0 6 3 3 -5 7 -5M28 57q6 0 10 3 3 -5 8 -6"
        stroke="currentColor"
        strokeWidth="1.8"
        fill="none"
      />
    </svg>
  )
}
