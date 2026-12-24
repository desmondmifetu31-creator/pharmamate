import { useEffect, useId, useState } from 'react';

export type LeticiaMood = 'idle' | 'connecting' | 'listening' | 'thinking' | 'speaking';

interface LeticiaAvatarProps {
  mood: LeticiaMood;
  /** Real-time audio amplitude between 0 (silence) and 1 (loud speech) */
  level?: number;
  /** Display size preset */
  size?: 'xs' | 'sm' | 'lg';
  className?: string;
}

const SIZE_MAP: Record<NonNullable<LeticiaAvatarProps['size']>, string> = {
  xs: 'w-9 h-9',
  sm: 'w-14 h-14',
  lg: 'w-44 h-44 sm:w-52 sm:h-52',
};

const MOOD_LABEL: Record<LeticiaMood, string> = {
  idle: 'Leticia is ready to help',
  connecting: 'Leticia is connecting',
  listening: 'Leticia is listening to you',
  thinking: 'Leticia is thinking',
  speaking: 'Leticia is speaking',
};

/**
 * Animated Ghanaian health companion avatar for Leticia.
 * Uses real-time audio amplitude (0..1) for smooth lip-sync, natural blinking,
 * gentle head tilts, and subtle Kente-inspired Pharmamate coat trim.
 */
export function LeticiaAvatar({
  mood,
  level = 0,
  size = 'lg',
  className = '',
}: LeticiaAvatarProps) {
  const uid = useId().replace(/:/g, '');
  const [blinking, setBlinking] = useState(false);

  // Natural randomized eye blinking (gentle and organic)
  useEffect(() => {
    let active = true;
    let openTimer: number | undefined;
    let nextTimer: number | undefined;

    const scheduleBlink = () => {
      const delay = mood === 'speaking' ? 2400 + Math.random() * 2400 : 3000 + Math.random() * 3200;
      nextTimer = window.setTimeout(() => {
        if (!active) return;
        setBlinking(true);
        openTimer = window.setTimeout(() => {
          if (!active) return;
          setBlinking(false);
          scheduleBlink();
        }, 140);
      }, delay);
    };

    scheduleBlink();
    return () => {
      active = false;
      if (nextTimer) window.clearTimeout(nextTimer);
      if (openTimer) window.clearTimeout(openTimer);
    };
  }, [mood]);

  const clamped = Math.max(0, Math.min(1, level));
  const isSpeaking = mood === 'speaking';
  const isListening = mood === 'listening';
  const isThinking = mood === 'thinking' || mood === 'connecting';

  // Compute smooth mouth opening (viseme height & width) driven by audio level
  const mouthOpen = isSpeaking ? Math.min(1, Math.max(0.08, clamped * 1.45)) : 0;
  const mouthWidth = isSpeaking ? 13.5 - mouthOpen * 1.6 : 12.5;
  const mouthHeight = isSpeaking ? 2.5 + mouthOpen * 10.5 : 0;
  const showTeeth = isSpeaking && mouthOpen > 0.22;
  const showTongue = isSpeaking && mouthOpen > 0.45;

  // Eye gaze & subtle eyebrow lift for lively expression
  const eyeOffsetY = isThinking ? -1.4 : isListening ? -0.4 : 0;
  const eyeOffsetX = isThinking ? 1.1 : 0;
  const browLift = isSpeaking ? -1.2 - mouthOpen * 1.4 : isListening ? -1.6 : isThinking ? -0.8 : 0;
  const headTiltClass =
    mood === 'listening'
      ? 'leticia-head-listen'
      : mood === 'thinking' || mood === 'connecting'
        ? 'leticia-head-think'
        : mood === 'speaking'
          ? 'leticia-head-speak'
          : 'leticia-head-idle';

  const ringColor =
    mood === 'speaking'
      ? 'rgba(15, 118, 110, 0.28)'
      : mood === 'listening'
        ? 'rgba(21, 128, 61, 0.26)'
        : mood === 'connecting'
          ? 'rgba(217, 119, 6, 0.24)'
          : mood === 'thinking'
            ? 'rgba(15, 118, 110, 0.20)'
            : 'rgba(15, 118, 110, 0.12)';

  const borderColor =
    mood === 'speaking'
      ? '#0F766E'
      : mood === 'listening'
        ? '#15803D'
        : mood === 'connecting'
          ? '#D97706'
          : '#CBD5E1';

  const ringScale =
    size === 'lg'
      ? isSpeaking
        ? 1 + clamped * 0.12
        : isListening
          ? 1 + clamped * 0.08
          : 1
      : 1;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${SIZE_MAP[size]} ${className}`}
      role="img"
      aria-label={MOOD_LABEL[mood]}
    >
      {/* Subtle voice-reactive outer aura for large companion stage */}
      {size === 'lg' && (
        <>
          <span
            aria-hidden="true"
            className={`absolute inset-0 rounded-full transition-transform duration-100 ${
              isListening || isThinking ? 'leticia-aura-breathe' : ''
            }`}
            style={{
              background: `radial-gradient(circle, ${ringColor} 0%, rgba(255,255,255,0) 72%)`,
              transform: `scale(${ringScale + 0.18})`,
            }}
          />
          <span
            aria-hidden="true"
            className="absolute -inset-1.5 rounded-full transition-all duration-150"
            style={{
              border: `2px solid ${ringColor}`,
              transform: `scale(${ringScale})`,
            }}
          />
        </>
      )}

      {/* Portrait Frame */}
      <div
        className={`relative w-full h-full rounded-full overflow-hidden shadow-md transition-colors duration-300 ${
          size === 'lg' ? 'border-4' : 'border-2'
        }`}
        style={{ borderColor }}
      >
        <svg
          viewBox="0 0 200 200"
          className="w-full h-full block"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            {/* Soft warm studio backdrop */}
            <radialGradient id={`${uid}-bg`} cx="50%" cy="38%" r="70%">
              <stop offset="0%" stopColor="#F0FDFA" />
              <stop offset="65%" stopColor="#DCFCE7" />
              <stop offset="100%" stopColor="#B8E6D9" />
            </radialGradient>

            {/* Warm radiant Ghanaian skin gradients */}
            <radialGradient id={`${uid}-skin`} cx="45%" cy="36%" r="68%">
              <stop offset="0%" stopColor="#A96A39" />
              <stop offset="55%" stopColor="#8C5127" />
              <stop offset="100%" stopColor="#6B3A18" />
            </radialGradient>

            <linearGradient id={`${uid}-neck`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#623415" />
              <stop offset="45%" stopColor="#7C4520" />
              <stop offset="100%" stopColor="#8D5127" />
            </linearGradient>

            <linearGradient id={`${uid}-hair`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#2B1F1B" />
              <stop offset="60%" stopColor="#1B1310" />
              <stop offset="100%" stopColor="#110B09" />
            </linearGradient>

            <linearGradient id={`${uid}-coat`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#E4EEEB" />
            </linearGradient>

            <linearGradient id={`${uid}-gold`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#F4C75C" />
              <stop offset="100%" stopColor="#B78323" />
            </linearGradient>

            <radialGradient id={`${uid}-cheek`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#C26450" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#C26450" stopOpacity="0" />
            </radialGradient>

            <clipPath id={`${uid}-mouth-clip`}>
              <ellipse cx="100" cy="116" rx={mouthWidth} ry={Math.max(1, mouthHeight)} />
            </clipPath>
          </defs>

          {/* Background */}
          <rect width="200" height="200" fill={`url(#${uid}-bg)`} />
          {/* Subtle decorative warmth arc */}
          <circle cx="100" cy="112" r="76" fill="#FFFFFF" fillOpacity="0.32" />

          {/* Shoulders, Teal Scrub Top, Crisp White Pharmacist Coat & Kente Trim */}
          <g className="leticia-torso">
            {/* Neck */}
            <path
              d="M84 128 L84 156 Q100 166 116 156 L116 128 Z"
              fill={`url(#${uid}-neck)`}
            />
            {/* Collarbone highlight */}
            <ellipse cx="100" cy="151" rx="14" ry="4" fill="#A96A39" fillOpacity="0.22" />

            {/* White lab coat base */}
            <path
              d="M24 205 C26 168 48 150 78 145 L100 176 L122 145 C152 150 174 168 176 205 Z"
              fill={`url(#${uid}-coat)`}
            />
            {/* Teal scrub shirt V-neck */}
            <path
              d="M78 146 Q100 156 122 146 L113 190 L100 205 L87 190 Z"
              fill="#0F766E"
            />
            {/* Inner collar shadow */}
            <path
              d="M82 149 Q100 160 118 149 L115 156 Q100 166 85 156 Z"
              fill="#0B5A54"
              fillOpacity="0.6"
            />

            {/* White coat lapels */}
            <path
              d="M78 145 L68 164 L85 170 L95 198 L77 182 Z"
              fill="#F8FBFA"
              stroke="#D2E0DC"
              strokeWidth="1"
            />
            <path
              d="M122 145 L132 164 L115 170 L105 198 L123 182 Z"
              fill="#F8FBFA"
              stroke="#D2E0DC"
              strokeWidth="1"
            />

            {/* Subtle Kente-inspired pocket strip on coat */}
            <g transform="translate(128, 174)">
              <rect x="0" y="0" width="24" height="5" rx="1" fill="#15803D" />
              <rect x="0" y="0" width="6" height="5" fill="#D9A441" />
              <rect x="9" y="0" width="3" height="5" fill="#D9A441" />
              <rect x="15" y="0" width="4" height="5" fill="#B45309" />
              <rect x="21" y="0" width="3" height="5" fill="#D9A441" />
              <rect x="0" y="5" width="24" height="14" rx="1.5" fill="#F1F6F4" stroke="#CBD7D3" strokeWidth="1" />
            </g>

            {/* Stethoscope draped neatly over shoulders */}
            <path
              d="M74 148 C66 164 68 178 72 194"
              fill="none"
              stroke="#334155"
              strokeWidth="4.2"
              strokeLinecap="round"
            />
            <path
              d="M126 148 C134 164 132 178 128 190"
              fill="none"
              stroke="#334155"
              strokeWidth="4.2"
              strokeLinecap="round"
            />
            <circle cx="72" cy="193" r="6" fill="#CBD5E1" stroke="#475569" strokeWidth="1.6" />
            <circle cx="72" cy="193" r="2.6" fill="#94A3B8" />
          </g>

          {/* Animated Head Group */}
          <g className={headTiltClass} style={{ transformOrigin: '100px 128px' }}>
            {/* Sculpted braided updo puff / crown bun */}
            <ellipse cx="100" cy="40" rx="28" ry="22" fill={`url(#${uid}-hair)`} />
            {/* Braid texture highlights on bun */}
            <path
              d="M78 38 Q92 22 108 26 M82 46 Q98 30 116 36 M90 50 Q104 38 122 44"
              fill="none"
              stroke="#3B2B25"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeOpacity="0.7"
            />

            {/* Kente-inspired braided headband / wrap */}
            <path
              d="M72 49 Q100 37 128 49 L126 57 Q100 45 74 57 Z"
              fill="#0F766E"
            />
            <path
              d="M78 51 L86 48 L88 53 L80 56 Z M94 46 L102 45 L102 51 L94 52 Z M110 47 L118 49 L116 55 L108 52 Z"
              fill="#D9A441"
            />
            <path
              d="M86 48 L94 46 L94 52 L88 53 Z M102 45 L110 47 L108 52 L102 51 Z"
              fill="#B45309"
            />

            {/* Hair framing back of head */}
            <path
              d="M61 88 C58 58 76 42 100 42 C124 42 142 58 139 88 C139 102 135 110 132 114 L68 114 C65 110 61 102 61 88 Z"
              fill={`url(#${uid}-hair)`}
            />

            {/* Ears & warm gold hoop earrings */}
            <ellipse cx="63" cy="97" rx="6.5" ry="9" fill="#7C4520" />
            <ellipse cx="63.5" cy="97" rx="3.4" ry="5" fill="#5E3114" fillOpacity="0.55" />
            <ellipse cx="137" cy="97" rx="6.5" ry="9" fill="#7C4520" />
            <ellipse cx="136.5" cy="97" rx="3.4" ry="5" fill="#5E3114" fillOpacity="0.55" />
            {/* Gold earrings */}
            <circle cx="62" cy="108" r="4.2" fill="none" stroke={`url(#${uid}-gold)`} strokeWidth="2.1" />
            <circle cx="138" cy="108" r="4.2" fill="none" stroke={`url(#${uid}-gold)`} strokeWidth="2.1" />

            {/* Face contour */}
            <path
              d="M65 88 C65 62 80 51 100 51 C120 51 135 62 135 88 C135 116 118 137 100 137 C82 137 65 116 65 88 Z"
              fill={`url(#${uid}-skin)`}
            />

            {/* Hairline curves / gentle natural baby-hair arcs */}
            <path
              d="M65 82 C68 62 81 53 100 53 C119 53 132 62 135 82 C131 70 120 61 100 61 C80 61 69 70 65 82 Z"
              fill={`url(#${uid}-hair)`}
            />
            <path
              d="M72 68 Q78 65 84 68 M116 68 Q122 65 128 68"
              fill="none"
              stroke="#1B1310"
              strokeWidth="1.2"
              strokeOpacity="0.4"
              strokeLinecap="round"
            />

            {/* Soft warm cheek blush */}
            <ellipse cx="78" cy="104" rx="10" ry="6.5" fill={`url(#${uid}-cheek)`} />
            <ellipse cx="122" cy="104" rx="10" ry="6.5" fill={`url(#${uid}-cheek)`} />

            {/* Subtle nose bridge & tip highlight */}
            <path
              d="M100 84 Q98 96 95.5 101 Q100 105 104.5 101"
              fill="none"
              stroke="#5A2E11"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeOpacity="0.52"
            />
            <ellipse cx="100" cy="99" rx="2.4" ry="3.2" fill="#C48450" fillOpacity="0.35" />

            {/* Expressive Eyebrows */}
            <g
              style={{
                transform: `translateY(${browLift}px)`,
                transition: 'transform 120ms ease-out',
              }}
            >
              <path
                d="M75 81 Q83 76 92 79.5"
                fill="none"
                stroke="#1F1512"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <path
                d="M108 79.5 Q117 76 125 81"
                fill="none"
                stroke="#1F1512"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </g>

            {/* Eyes with natural blinking & subtle gaze tracking */}
            <g>
              {blinking ? (
                <>
                  <path
                    d="M76 91 Q84 95 91.5 91"
                    fill="none"
                    stroke="#1B1310"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                  <path
                    d="M108.5 91 Q116 95 124 91"
                    fill="none"
                    stroke="#1B1310"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                </>
              ) : (
                <>
                  {/* Left eye */}
                  <ellipse cx="83.5" cy="90.5" rx="7.2" ry="5.6" fill="#FFFFFF" />
                  <circle cx={83.5 + eyeOffsetX} cy={90.8 + eyeOffsetY} r="4.1" fill="#2A1A12" />
                  <circle cx={83.5 + eyeOffsetX} cy={90.8 + eyeOffsetY} r="2.2" fill="#0F0907" />
                  <circle cx={85 + eyeOffsetX} cy={89.2 + eyeOffsetY} r="1.4" fill="#FFFFFF" />
                  {/* Warm upper lash line */}
                  <path
                    d="M75.5 89.5 Q83.5 83.2 91.5 89.5"
                    fill="none"
                    stroke="#1B1310"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />

                  {/* Right eye */}
                  <ellipse cx="116.5" cy="90.5" rx="7.2" ry="5.6" fill="#FFFFFF" />
                  <circle cx={116.5 + eyeOffsetX} cy={90.8 + eyeOffsetY} r="4.1" fill="#2A1A12" />
                  <circle cx={116.5 + eyeOffsetX} cy={90.8 + eyeOffsetY} r="2.2" fill="#0F0907" />
                  <circle cx={118 + eyeOffsetX} cy={89.2 + eyeOffsetY} r="1.4" fill="#FFFFFF" />
                  <path
                    d="M108.5 89.5 Q116.5 83.2 124.5 89.5"
                    fill="none"
                    stroke="#1B1310"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                </>
              )}
            </g>

            {/* Real-time Lip-Synced Mouth */}
            <g>
              {isSpeaking ? (
                <g>
                  {/* Outer warm lip ring */}
                  <ellipse
                    cx="100"
                    cy="116"
                    rx={mouthWidth + 2.6}
                    ry={Math.max(3.6, mouthHeight + 2.2)}
                    fill="#6E2F2C"
                  />
                  {/* Inner mouth cavity */}
                  <ellipse
                    cx="100"
                    cy="116"
                    rx={mouthWidth}
                    ry={Math.max(1.5, mouthHeight)}
                    fill="#3E1315"
                  />
                  {/* Clipped teeth & tongue */}
                  <g clipPath={`url(#${uid}-mouth-clip)`}>
                    {showTeeth && (
                      <rect
                        x={100 - mouthWidth}
                        y={116 - mouthHeight}
                        width={mouthWidth * 2}
                        height={Math.min(5.2, mouthHeight * 0.65)}
                        rx="2"
                        fill="#FFFFFF"
                      />
                    )}
                    {showTongue && (
                      <ellipse
                        cx="100"
                        cy={116 + mouthHeight * 0.78}
                        rx={mouthWidth * 0.65}
                        ry={mouthHeight * 0.45}
                        fill="#C85D63"
                      />
                    )}
                  </g>
                </g>
              ) : (
                /* Warm calm closed/gentle smile when idle, listening, or thinking */
                <g>
                  <path
                    d={
                      isListening
                        ? 'M86 114 Q100 123 114 114'
                        : isThinking
                          ? 'M89 115 Q100 118 111 114'
                          : 'M85 113 Q100 125 115 113'
                    }
                    fill="none"
                    stroke="#6B2D2A"
                    strokeWidth="4.2"
                    strokeLinecap="round"
                  />
                  <path
                    d={
                      isListening
                        ? 'M87 114.2 Q100 122 113 114.2'
                        : isThinking
                          ? 'M90 115 Q100 117.5 110 114.2'
                          : 'M86.5 113.5 Q100 123.5 113.5 113.5'
                    }
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth={isThinking ? 0 : 1.8}
                    strokeOpacity="0.88"
                    strokeLinecap="round"
                  />
                  {/* Soft lower lip gloss */}
                  <path
                    d="M92 121.5 Q100 124.5 108 121.5"
                    fill="none"
                    stroke="#B86B5D"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeOpacity="0.55"
                  />
                </g>
              )}
            </g>

            {/* Subtle forehead highlight */}
            <ellipse cx="96" cy="69" rx="14" ry="5" fill="#FFFFFF" fillOpacity="0.09" />
          </g>
        </svg>
      </div>
    </div>
  );
}
