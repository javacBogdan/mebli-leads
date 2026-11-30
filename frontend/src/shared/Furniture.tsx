import type { Module, ModuleTemplate } from "./types";
export function FurnitureScene({ wardrobe = false }: { wardrobe?: boolean }) {
  return (
    <svg
      viewBox="0 0 620 380"
      fill="none"
      className="furniture-scene"
      role="img"
      aria-label={wardrobe ? "Wardrobe illustration" : "Kitchen illustration"}
    >
      <defs>
        <linearGradient id="wall" x2="1" y2="1">
          <stop stopColor="#eeece3" />
          <stop offset="1" stopColor="#e2e2d4" />
        </linearGradient>
        <linearGradient id="wood" x2="1" y2=".4">
          <stop stopColor="#bf9d78" />
          <stop offset="1" stopColor="#d5bc97" />
        </linearGradient>
        <pattern
          id="grain"
          width="13"
          height="200"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M2 0Q8 90 2 200M10 0Q3 120 10 200"
            stroke="#a38563"
            strokeOpacity=".17"
          />
        </pattern>
      </defs>
      <path d="M30 60h560v270H30z" fill="url(#wall)" />
      <path d="M30 280h560v50H30z" fill="#d4cec0" />
      <path d="m30 330 58-50h470l32 50" fill="#e2d9c8" />
      {wardrobe ? (
        <>
          <rect
            x="105"
            y="70"
            width="400"
            height="230"
            rx="2"
            fill="url(#wood)"
          />
          <rect x="105" y="70" width="400" height="230" fill="url(#grain)" />
          <path d="M238 70v230M371 70v230" stroke="#8c775d" />
          <path
            d="M226 165v40m24-40v40m109-40v40m24-40v40"
            stroke="#564c3e"
            strokeWidth="3"
          />
        </>
      ) : (
        <>
          <rect x="85" y="78" width="252" height="92" rx="2" fill="#71816b" />
          <path d="M169 79v90m84-90v90" stroke="#4f6452" />
          <path d="M150 151h9m75 0h9m75 0h9" stroke="#d9ddca" strokeWidth="2" />
          <rect x="85" y="220" width="420" height="80" fill="url(#wood)" />
          <rect x="85" y="220" width="420" height="80" fill="url(#grain)" />
          <rect x="78" y="212" width="435" height="9" rx="2" fill="#e6e1d5" />
          <path
            d="M169 222v78m84-78v78m84-78v78m84-78v78M256 248h79m-79 25h79"
            stroke="#9e8362"
          />
          <path
            d="M145 234h14m75 0h9m154 0h14m70 0h14m-186 0h14"
            stroke="#655540"
            strokeWidth="2"
          />
          <rect x="366" y="74" width="110" height="100" fill="#b1baa5" />
          <path d="M421 74v100m-55-50h110" stroke="#eeece3" strokeWidth="5" />
          <rect x="377" y="85" width="36" height="30" fill="#cbd1bc" />
          <ellipse cx="190" cy="215" rx="26" ry="3" fill="#8d9a91" />
          <path
            d="M190 211v-22q0-11 11-11h6"
            stroke="#535f54"
            strokeWidth="3"
          />
          <rect x="435" y="186" width="18" height="26" rx="2" fill="#b29675" />
          <path
            d="M444 186v-30m0 18q-20-13-20-26 18 3 20 26m0-8q17-20 23-13-2 17-23 13"
            stroke="#5b7554"
            strokeWidth="3"
            fill="#6f8662"
          />
        </>
      )}
      <path d="M50 330h520" stroke="#b6ae9d" />
      <circle cx="530" cy="61" r="30" fill="#f6f3e8" opacity=".7" />
    </svg>
  );
}
export function ModuleDiagram({
  modules,
  templates,
  selected,
  onSelect,
}: {
  modules: Module[];
  templates: ModuleTemplate[];
  selected?: string;
  onSelect?: (id: string) => void;
}) {
  const total = modules.reduce((a, m) => a + m.width, 0) || 1;
  const maxHeight = Math.max(1, ...modules.map((m) => m.height));
  let x = 20;
  return (
    <svg
      className="module-diagram"
      viewBox="0 0 900 240"
      role="img"
      aria-label="Furniture modules"
    >
      <line x1="20" x2="880" y1="206" y2="206" stroke="#b9b8a7" />
      {modules.map((m, i) => {
        const width = (m.width / total) * 855;
        const h = Math.max(60, (m.height / maxHeight) * 170);
        const px = x;
        x += width;
        const title =
          templates.find((t) => t.id === m.template)?.name ?? m.template;
        return (
          <g
            key={m.id}
            onClick={() => onSelect?.(m.id)}
            className={onSelect ? "clickable" : ""}
          >
            <title>
              {title}: {m.width} × {m.height} × {m.depth} мм
            </title>
            <rect
              x={px + 2}
              y={200 - h}
              width={Math.max(5, width - 4)}
              height={h}
              rx="2"
              fill={
                m.template === "upper"
                  ? "#dce2d3"
                  : i % 2
                    ? "#c7b18e"
                    : "#d7c5a6"
              }
              stroke={selected === m.id ? "#375747" : "#ae9d81"}
              strokeWidth={selected === m.id ? 3 : 1}
            />
            {m.drawers > 0 ? (
              Array.from({ length: Math.min(m.drawers, 8) }, (_, j) => (
                <line
                  key={j}
                  x1={px + 5}
                  x2={px + width - 5}
                  y1={200 - h + ((j + 1) * h) / (m.drawers + 1)}
                  y2={200 - h + ((j + 1) * h) / (m.drawers + 1)}
                  stroke="#a9987d"
                />
              ))
            ) : m.doors > 1 ? (
              <line
                x1={px + width / 2}
                x2={px + width / 2}
                y1={202 - h}
                y2="199"
                stroke="#ac9c80"
              />
            ) : null}
            <text
              x={px + width / 2}
              y="230"
              textAnchor="middle"
              fontSize="11"
              fill="#788174"
            >
              {m.width}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
