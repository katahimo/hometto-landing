interface KizunappiProps {
  size?: number;
  className?: string;
}

/** きずなっぴ: みんなで協力したしるしに生まれる、手をつなぐマスコットキャラクター */
export default function Kizunappi({ size = 32, className }: KizunappiProps) {
  return (
    <svg
      role="img"
      aria-label="きずなっぴ"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* heart on the head */}
      <path
        d="M32 15 C28 8 18 10 22 5 C25 2 30 3 32 7 C34 3 39 2 42 5 C46 10 36 8 32 15z"
        fill="#FF6B9D"
        stroke="#E0457B"
        strokeWidth="1"
        strokeLinejoin="round"
        transform="translate(0 1)"
      />
      {/* arms reaching out to hold hands */}
      <path d="M11 42 Q5 40 4 34" fill="none" stroke="#38BDF8" strokeWidth="5" strokeLinecap="round" />
      <path d="M53 42 Q59 40 60 34" fill="none" stroke="#38BDF8" strokeWidth="5" strokeLinecap="round" />
      <circle cx="4" cy="33" r="4" fill="#BAE6FD" stroke="#0EA5E9" strokeWidth="1.8" />
      <circle cx="60" cy="33" r="4" fill="#BAE6FD" stroke="#0EA5E9" strokeWidth="1.8" />
      {/* body */}
      <circle cx="32" cy="38" r="23" fill="#BAE6FD" stroke="#0EA5E9" strokeWidth="2.5" />
      <ellipse cx="32" cy="48" rx="14" ry="9" fill="#BBF7D0" opacity="0.8" />
      {/* cheeks */}
      <circle cx="18" cy="44" r="4.2" fill="#FF9EC0" opacity="0.85" />
      <circle cx="46" cy="44" r="4.2" fill="#FF9EC0" opacity="0.85" />
      {/* eyes */}
      <circle cx="24" cy="36" r="3.2" fill="#374151" />
      <circle cx="40" cy="36" r="3.2" fill="#374151" />
      <circle cx="25" cy="35" r="1" fill="#fff" />
      <circle cx="41" cy="35" r="1" fill="#fff" />
      {/* smile */}
      <path d="M26 45 Q32 52 38 45" fill="none" stroke="#374151" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
