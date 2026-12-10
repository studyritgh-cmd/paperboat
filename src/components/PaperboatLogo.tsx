export function PaperboatLogo({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <circle cx="24" cy="24" r="22" className="fill-[#FFE8D6] dark:fill-[#1F2547]" />
      <path d="M24 9L12 27H24V9Z" fill="#FF6B4A" />
      <path d="M24 9L36 27H24V9Z" fill="#FBBF24" />
      <path d="M24 14L17 27H24V14Z" fill="#FF896E" />
      <path d="M7 27L13 35H24V27H7Z" fill="#0EA5E9" />
      <path d="M24 27V35H35L41 27H24Z" fill="#0D9488" />
      <path
        d="M10 38.5C13.5 36.5 16.5 36.5 20 38.5C23.5 40.5 26.5 40.5 30 38.5C33.5 36.5 36.5 36.5 39 38.5"
        stroke="#38BDF8"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PaperboatHeroScene() {
  return (
    <svg
      viewBox="0 0 360 240"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="w-full max-w-[330px]"
    >
      <circle cx="180" cy="116" r="96" className="fill-[#FFF0DC] dark:fill-[#1C2242]" />
      <circle cx="180" cy="116" r="72" className="fill-[#FFE2C6] dark:fill-[#252D54]" />

      <g className="dark:hidden">
        <circle cx="256" cy="54" r="18" fill="#FBBF24" />
        <circle cx="256" cy="54" r="25" fill="#FBBF24" fillOpacity="0.22" />
      </g>
      <g className="hidden dark:block">
        <path
          d="M262 39C253.7 39 247 45.7 247 54C247 62.3 253.7 69 262 69C265.2 69 268.2 68 270.6 66.2C264.4 65.4 259.6 60.2 259.6 54C259.6 47.8 264.4 42.6 270.6 41.8C268.2 40 265.2 39 262 39Z"
          fill="#FDE047"
        />
        <circle cx="110" cy="48" r="2.5" fill="#FDE047" />
        <circle cx="222" cy="42" r="2" fill="#38BDF8" />
        <circle cx="288" cy="84" r="2" fill="#F472B6" />
      </g>

      <path
        d="M72 64C72 58.5 76.5 54 82 54C83.5 54 84.9 54.3 86.2 54.9C88.2 50.8 92.4 48 97.2 48C103.9 48 109.4 53.5 109.4 60.2C109.4 60.5 109.4 60.8 109.4 61.1C112.6 62 115 65 115 68.5C115 72.6 111.6 76 107.5 76H79.5C75.4 76 72 72.6 72 68.5V64Z"
        className="fill-white/90 dark:fill-[#2B345E]"
      />

      <g>
        <rect x="40" y="96" width="66" height="36" rx="14" fill="#EC4899" />
        <path d="M54 132L48 140L64 132H54Z" fill="#EC4899" />
        <line x1="54" y1="110" x2="90" y2="110" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
        <line x1="54" y1="119" x2="78" y2="119" stroke="#FBCFE8" strokeWidth="3" strokeLinecap="round" />
      </g>

      <g>
        <rect x="254" y="92" width="66" height="36" rx="14" fill="#6366F1" />
        <path d="M302 128L310 136L294 128H302Z" fill="#6366F1" />
        <line x1="268" y1="106" x2="304" y2="106" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
        <line x1="268" y1="115" x2="292" y2="115" stroke="#C7D2FE" strokeWidth="3" strokeLinecap="round" />
      </g>

      <path
        d="M114 102C146 72 214 72 246 98"
        stroke="#F59E0B"
        strokeWidth="2.5"
        strokeDasharray="5 6"
        strokeLinecap="round"
      />

      <g className="animate-boat-bob" style={{ transformOrigin: '180px 148px' }}>
        <path d="M180 78L154 136H180V78Z" fill="#10B981" />
        <path d="M180 68L136 142H180V68Z" fill="#FF6B4A" />
        <path d="M180 68L224 142H180V68Z" fill="#FBBF24" />
        <path d="M180 84L154 142H180V84Z" fill="#FF896E" />
        <path d="M110 142L134 174H180V142H110Z" fill="#0EA5E9" />
        <path d="M180 142V174H226L250 142H180Z" fill="#0D9488" />
        <path
          d="M110 142H250"
          stroke="#FFFFFF"
          strokeOpacity="0.65"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>

      <path
        d="M44 178C64 168 84 168 104 178C124 188 144 188 164 178C184 168 204 168 224 178C244 188 264 188 284 178C298 171 310 171 320 176"
        stroke="#0EA5E9"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
      <path
        d="M68 194C86 186 104 186 122 194C140 202 158 202 176 194C194 186 212 186 230 194C248 202 266 202 288 194"
        stroke="#14B8A6"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path
        d="M104 209C122 203 138 203 156 209C174 215 190 215 208 209C226 203 242 203 258 209"
        stroke="#38BDF8"
        strokeOpacity="0.6"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}
