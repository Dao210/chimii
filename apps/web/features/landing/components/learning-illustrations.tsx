function Brick({
  x,
  y,
  units,
  height,
  color,
}: {
  x: number;
  y: number;
  units: number;
  height: number;
  color: string;
}) {
  const width = units * 29;
  return (
    <g transform={`translate(${x} ${y})`} fill={color}>
      <rect width={width} height={height} rx={4} />
      <rect
        x={1}
        y={1}
        width={width - 2}
        height={5}
        rx={2}
        fill="white"
        opacity={0.23}
      />
      {Array.from({ length: units }, (_, i) => (
        <rect key={i} x={6 + i * 29} y={-7} width={17} height={7} rx={2} />
      ))}
    </g>
  );
}

export function BrickCar({ step, turned }: { step: number; turned: boolean }) {
  return (
    <svg viewBox="0 0 368 200" aria-hidden>
      <g transform={turned ? "translate(368 0) scale(-1 1)" : undefined}>
        <ellipse
          cx="184"
          cy="185"
          rx="151"
          ry="7"
          fill="#162961"
          opacity=".1"
        />
        <Brick x={39} y={128} units={10} height={31} color="#1b49a5" />
        {[95, 269].map((x) => (
          <g key={x}>
            <circle cx={x} cy="153" r="34" fill="#192749" />
            <circle cx={x} cy="153" r="21" fill="#fcbd21" />
            <circle cx={x} cy="153" r="10" fill="#ffdf85" />
          </g>
        ))}
        {step >= 2 && (
          <g>
            <Brick x={39} y={96} units={3} height={32} color="#3165df" />
            <Brick x={126} y={96} units={6} height={32} color="#2059dc" />
            <Brick x={300} y={96} units={1} height={32} color="#2657c4" />
            <rect x="35" y="101" width="13" height="22" rx="4" fill="#fcbc32" />
            <rect
              x="321"
              y="103"
              width="10"
              height="18"
              rx="3"
              fill="#e84925"
            />
            <path d="M99 96L126 58H185V96Z" fill="#9ed9ed" />
            <rect x="203" y="58" width="77" height="38" fill="#b5e7fa" />
            <path
              d="M124 92L149 62M224 92L249 62"
              stroke="#dfedff"
              strokeWidth="7"
            />
            <Brick x={180} y={57} units={1} height={39} color="#2c64e6" />
            <Brick x={267} y={57} units={1} height={39} color="#2c64e6" />
          </g>
        )}
        {step === 3 && (
          <g>
            <Brick x={122} y={32} units={6} height={25} color="#2259c9" />
            <Brick x={180} y={12} units={2} height={20} color="#f3512b" />
          </g>
        )}
      </g>
    </svg>
  );
}

export function ButtonLight({
  powered,
  pressed,
}: {
  powered: boolean;
  pressed: boolean;
}) {
  const on = powered && pressed;
  return (
    <svg
      viewBox="0 0 410 180"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path
        d="M39 142H329V105"
        strokeWidth="7"
        stroke={on ? "#ee7621" : "#acb4c3"}
      />
      <rect
        x="17"
        y="112"
        width="76"
        height="49"
        rx="10"
        fill={powered ? "#136451" : "#9099a5"}
      />
      <path d="M46 136H65M56 127V146" stroke="#fff" strokeWidth="4" />
      <rect x="139" y="126" width="76" height="35" rx="9" fill="#264fc1" />
      <rect
        x="151"
        y={pressed ? 115 : 98}
        width="52"
        height={pressed ? 16 : 33}
        rx="6"
        fill="#d93817"
      />
      <rect
        x="151"
        y={pressed ? 113 : 96}
        width="52"
        height="12"
        rx="6"
        fill="#ff6440"
      />
      <rect x="291" y="116" width="76" height="46" rx="10" fill="#146b5f" />
      {on && (
        <g>
          <circle cx="329" cy="69" r="64" fill="#fbd241" opacity=".16" />
          <path
            d="M329 16V4M286 28L277 18M372 28L381 18M275 68H261M382 68H396"
            stroke="#ffb315"
            strokeWidth="6"
          />
        </g>
      )}
      <path
        d="M309 104Q309 99 303 94A37 37 0 1 1 355 94Q349 99 349 104Z"
        fill={on ? "#ffc425" : "#cdd7e4"}
      />
      <path
        d="M324 107L317 67Q329 80 341 67L334 107M305 66Q305 55 317 49"
        stroke="#fff"
        strokeWidth="6"
      />
      <rect x="308" y="103" width="42" height="14" rx="3" fill="#273954" />
    </svg>
  );
}
