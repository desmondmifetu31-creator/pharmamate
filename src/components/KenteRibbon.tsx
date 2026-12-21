import { type ReactNode } from 'react';

interface KenteCardFrameProps {
  children: ReactNode;
  className?: string;
}

/**
 * Wraps a card with a continuous woven Kente-inspired geometric ribbon trim around all rounded edges.
 */
export function KenteCardFrame({ children, className = '' }: KenteCardFrameProps) {
  return (
    <div
      className={`relative p-[6px] rounded-[30px] shadow-[0_28px_72px_-16px_rgba(6,50,47,0.38)] overflow-hidden ${className}`}
    >
      {/* Woven Kente border canvas hugging all four rounded edges */}
      <svg
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern
            id="pharmamate-kente-border"
            x="0"
            y="0"
            width="64"
            height="64"
            patternUnits="userSpaceOnUse"
          >
            {/* Base deep emerald weave */}
            <rect width="64" height="64" fill="#0F766E" />
            {/* Vertical gold, crimson, & black warp stripes */}
            <rect x="0" y="0" width="16" height="64" fill="#EAB308" />
            <rect x="6" y="0" width="4" height="64" fill="#0F172A" />
            <rect x="16" y="0" width="16" height="64" fill="#15803D" />
            <rect x="32" y="0" width="16" height="64" fill="#991B1B" />
            <rect x="38" y="0" width="4" height="64" fill="#FACC15" />
            <rect x="48" y="0" width="16" height="64" fill="#0F766E" />
            <rect x="54" y="0" width="4" height="64" fill="#EAB308" />

            {/* Cross-woven horizontal weft bands */}
            <rect x="0" y="0" width="64" height="10" fill="#0F172A" fillOpacity="0.32" />
            <rect x="0" y="16" width="64" height="8" fill="#FACC15" fillOpacity="0.72" />
            <rect x="0" y="19" width="64" height="2" fill="#0F172A" />
            <rect x="0" y="34" width="64" height="10" fill="#B91C1C" fillOpacity="0.55" />
            <rect x="0" y="50" width="64" height="6" fill="#15803D" fillOpacity="0.7" />

            {/* Geometric Kente diamond knots */}
            <polygon points="16,32 24,24 32,32 24,40" fill="#FACC15" />
            <polygon points="20,32 24,28 28,32 24,36" fill="#0F172A" />
            <polygon points="48,12 56,4 64,12 56,20" fill="#EAB308" />
            <polygon points="52,12 56,8 60,12 56,16" fill="#991B1B" />
            <polygon points="0,52 8,44 16,52 8,60" fill="#15803D" />
            <polygon points="4,52 8,48 12,52 8,56" fill="#FACC15" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#pharmamate-kente-border)" />
      </svg>

      {/* Soft specular highlight along the woven outer edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[30px] ring-1 ring-inset ring-white/45"
      />

      {/* Inner glassmorphic card content */}
      <div className="relative z-10 rounded-[24px] overflow-hidden">{children}</div>
    </div>
  );
}
