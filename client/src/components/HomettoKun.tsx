interface HomettoKunProps {
  size?: number;
  className?: string;
}

/** ほめっとくん: ほめ言葉を友達に届けるマスコットキャラクター */
export default function HomettoKun({ size = 32, className }: HomettoKunProps) {
  return (
    <svg
      role="img"
      aria-label="ほめっとくん"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* antenna */}
      <line x1="32" y1="12" x2="32" y2="5" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
      <path
        d="M32 0.5 l1.9 3.8 4.1 0.6 -3 2.9 0.7 4.1 -3.7 -2 -3.7 2 0.7 -4.1 -3 -2.9 4.1 -0.6z"
        fill="#FF6B9D"
        stroke="#F59E0B"
        strokeWidth="0.8"
        strokeLinejoin="round"
        transform="translate(0 1)"
      />
      {/* arms */}
      <circle cx="7" cy="38" r="5" fill="#FDE047" stroke="#F59E0B" strokeWidth="2" />
      <circle cx="57" cy="38" r="5" fill="#FDE047" stroke="#F59E0B" strokeWidth="2" />
      {/* body */}
      <circle cx="32" cy="37" r="24" fill="#FDE047" stroke="#F59E0B" strokeWidth="2.5" />
      {/* cheeks */}
      <circle cx="18" cy="43" r="4.5" fill="#FF9EC0" opacity="0.85" />
      <circle cx="46" cy="43" r="4.5" fill="#FF9EC0" opacity="0.85" />
      {/* eyes */}
      <circle cx="24" cy="35" r="3.2" fill="#374151" />
      <circle cx="40" cy="35" r="3.2" fill="#374151" />
      <circle cx="25" cy="34" r="1" fill="#fff" />
      <circle cx="41" cy="34" r="1" fill="#fff" />
      {/* smile */}
      <path d="M26 44 Q32 51 38 44" fill="none" stroke="#374151" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
