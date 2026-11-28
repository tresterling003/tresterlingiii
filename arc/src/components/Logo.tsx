export function Logo({ size = 64 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-label="ARC">
      <path d="M14 78 A40 40 0 0 1 86 78" fill="none" stroke="#D4FF3A" strokeWidth="9" strokeLinecap="round" />
      <text x="50" y="80" textAnchor="middle" fontFamily="Barlow Condensed, sans-serif" fontStyle="italic" fontWeight="800" fontSize="40" fill="#F5F5F2">ARC</text>
    </svg>
  );
}
