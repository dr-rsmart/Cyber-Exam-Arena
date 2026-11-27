import React, { useId } from 'react';

interface GameLogoProps {
  className?: string;
  ariaLabel?: string;
}

/**
 * Official Harmonic Core Icosahedron Emblem & Icon for The Quadratic City.
 * Renders the faceted ice-turquoise icosahedron enclosed inside its concentric silver-ice wireframe cage.
 */
export const GameLogo: React.FC<GameLogoProps> = ({
  className = 'w-16 h-16',
  ariaLabel = 'The Quadratic City emblem',
}) => {
  const uid = useId();
  const specId = `core-spec-${uid}`;
  const glowId = `core-glow-${uid}`;

  return (
    <svg
      viewBox="0 0 96 96"
      fill="none"
      className={className}
      role="img"
      aria-label={ariaLabel}
    >
      <defs>
        <radialGradient id={specId} cx="52%" cy="84%" r="48%">
          <stop offset="0%" stopColor="#ecfcfb" />
          <stop offset="36%" stopColor="#addfda" />
          <stop offset="100%" stopColor="#98cfcb" />
        </radialGradient>
        <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#62d8d1" stopOpacity="0.26" />
          <stop offset="100%" stopColor="#07182a" stopOpacity="0" />
        </radialGradient>
      </defs>

      <circle cx="48" cy="48" r="46" fill={`url(#${glowId})`} />

      {/* Rear wireframe icosahedron struts */}
      <g stroke="#9bb8c7" strokeWidth="1.05" strokeOpacity="0.36" strokeLinejoin="round">
        <line x1="49" y1="6" x2="34" y2="38" />
        <line x1="49" y1="6" x2="67" y2="39" />
        <line x1="10" y1="26" x2="34" y2="38" />
        <line x1="86" y1="29" x2="67" y2="39" />
        <line x1="34" y1="38" x2="67" y2="39" />
        <line x1="34" y1="38" x2="12" y2="68" />
        <line x1="67" y1="39" x2="84" y2="70" />
        <line x1="34" y1="38" x2="47" y2="90" />
        <line x1="67" y1="39" x2="47" y2="90" />
      </g>

      {/* Inner faceted ice-turquoise solid icosahedron */}
      <g stroke="#c4ece8" strokeWidth="0.55" strokeOpacity="0.48" strokeLinejoin="round">
        <polygon points="49,15 18,31 46,26" fill="#addfda" />
        <polygon points="49,15 46,26 78,34" fill="#9fd5d0" />
        <polygon points="18,31 20,64 28,61" fill="#8bc5c0" />
        <polygon points="18,31 28,61 46,26" fill="#9ed4cf" />
        <polygon points="46,26 28,61 66,63" fill={`url(#${specId})`} />
        <polygon points="46,26 66,63 78,34" fill="#95ceca" />
        <polygon points="78,34 66,63 76,66" fill="#82bdb8" />
        <polygon points="20,64 47,82 28,61" fill="#7fbab5" />
        <polygon points="28,61 47,82 66,63" fill="#8dc7c2" />
        <polygon points="66,63 47,82 76,66" fill="#76b1ad" />
      </g>

      {/* Outer concentric silver-ice wireframe icosahedron cage */}
      <g
        stroke="#d6e8f2"
        strokeWidth="1.35"
        strokeOpacity="0.85"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <polygon points="49,6 86,29 84,70 47,90 12,68 10,26" />
        <line x1="49" y1="6" x2="46" y2="23" />
        <line x1="10" y1="26" x2="46" y2="23" />
        <line x1="86" y1="29" x2="46" y2="23" />
        <line x1="10" y1="26" x2="23" y2="63" />
        <line x1="46" y1="23" x2="23" y2="63" />
        <line x1="46" y1="23" x2="70" y2="65" />
        <line x1="86" y1="29" x2="70" y2="65" />
        <line x1="23" y1="63" x2="70" y2="65" />
        <line x1="12" y1="68" x2="23" y2="63" />
        <line x1="84" y1="70" x2="70" y2="65" />
        <line x1="47" y1="90" x2="23" y2="63" />
        <line x1="47" y1="90" x2="70" y2="65" />
      </g>
    </svg>
  );
};
