/**
 * Illustration of Майски хробак (a cockchafer) for the intro screen: our own cartoon,
 * matching the in-game sprite — dark head and neck plate, fan antennae, ribbed brown wing
 * covers, white zigzag belly, pointed tail — climbing up from a line towards a heart.
 */
export default function BugIllustration({ size = 260 }: { size?: number }) {
  const fan = [-62, -44, -26, -8, 10, 28];
  return (
    <svg
      className="bug-illustration"
      width={size}
      height={size}
      viewBox="0 0 240 260"
      role="img"
      aria-label="Майски хробак, a cockchafer, climbing up"
    >
      <defs>
        <radialGradient id="mh-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#5fd4a8" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#5fd4a8" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="mh-shell" cx="32%" cy="22%" r="85%">
          <stop offset="0%" stopColor="#e39258" />
          <stop offset="45%" stopColor="#b35a2a" />
          <stop offset="100%" stopColor="#6e2f14" />
        </radialGradient>
        <radialGradient id="mh-head" cx="60%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#4a3528" />
          <stop offset="70%" stopColor="#231812" />
        </radialGradient>
      </defs>

      <circle cx="120" cy="140" r="118" fill="url(#mh-glow)" />

      {/* The partner waiting up top. */}
      <path
        d="M206 44 c-6-10-20-4-14 6 l14 12 l14-12 c6-10-8-16-14-6 z"
        fill="#ff7aa2"
        opacity="0.9"
      />
      <path d="M190 74 q6 -6 4 -14" stroke="#ff7aa2" strokeWidth="2" fill="none" opacity="0.5" />

      {/* Line he's climbing from. */}
      <rect x="10" y="252" width="220" height="8" rx="1" fill="#2f9b78" />
      <rect x="10" y="252" width="220" height="2" fill="#5fd4a8" />

      {/* Hind and middle legs (behind the body). */}
      <g stroke="#231812" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="M92 222 L80 242 L66 250" />
        <path d="M122 228 L126 244 L140 250" />
      </g>

      {/* Pointed tail. */}
      <path d="M74 196 L46 224 L84 220 Z" fill="#7a3517" />

      {/* Back antenna (behind the head). */}
      <g transform="translate(166 30)">
        <path d="M-10 18 L0 0" stroke="#231812" strokeWidth="3" strokeLinecap="round" />
        {fan.map((angle) => (
          <ellipse
            key={angle}
            cx="0"
            cy="-11"
            rx="3"
            ry="11"
            transform={`rotate(${angle})`}
            fill="#9c5f26"
          />
        ))}
      </g>

      {/* Wing covers with ribs and seam. */}
      <path
        d="M70 124 Q72 110 92 110 L148 110 Q170 110 170 132 L166 196 Q162 230 120 232 Q76 230 70 196 Z"
        fill="url(#mh-shell)"
        stroke="#5a2510"
        strokeWidth="2"
      />
      <g stroke="#f0a36d" strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.45">
        <path d="M88 120 Q84 170 92 220" />
        <path d="M103 116 Q100 170 106 228" />
        <path d="M137 116 Q140 170 134 228" />
        <path d="M152 120 Q157 170 150 220" />
      </g>
      <path d="M120 112 L120 231" stroke="#5a2510" strokeWidth="3" />
      <ellipse cx="94" cy="132" rx="10" ry="6" fill="#ffd2ad" opacity="0.35" />

      {/* White zigzag along the belly. */}
      <rect x="74" y="224" width="92" height="12" rx="5" fill="#231812" />
      <path
        d="M78 226 l5 8 l5-8 l5 8 l5-8 l5 8 l5-8 l5 8 l5-8 l5 8 l5-8 l5 8 l5-8 l5 8 l5-8 l5 8 l5-8"
        fill="none"
        stroke="#f4efe4"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />

      {/* Neck plate with fine hairs. */}
      <rect x="84" y="84" width="84" height="34" rx="16" fill="#2b1d14" />
      <g fill="#5a463a">
        {[
          [98, 96],
          [110, 104],
          [124, 94],
          [138, 106],
          [150, 96],
          [104, 110],
          [144, 112],
          [130, 100],
        ].map(([cx, cy]) => (
          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="1.6" />
        ))}
      </g>

      {/* Head and eye. */}
      <ellipse cx="148" cy="70" rx="30" ry="25" fill="url(#mh-head)" />
      <circle cx="160" cy="63" r="9" fill="#f4efe4" />
      <circle cx="163" cy="63" r="4.5" fill="#111" />
      <circle cx="165" cy="60.5" r="1.6" fill="#fff" />
      <path
        d="M172 78 q6 2 8 6"
        stroke="#4a3528"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />

      {/* Front antenna: stalk and the fan of leaves. */}
      <g transform="translate(184 26)">
        <path d="M-14 22 L0 0" stroke="#231812" strokeWidth="3.5" strokeLinecap="round" />
        {fan.map((angle) => (
          <ellipse
            key={angle}
            cx="0"
            cy="-12"
            rx="3.4"
            ry="12"
            transform={`rotate(${angle})`}
            fill="#c9813a"
            stroke="#8a5220"
            strokeWidth="1"
          />
        ))}
      </g>

      {/* Front legs, reaching up to climb. */}
      <g stroke="#231812" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="M164 140 L190 124 L198 102" />
        <path d="M198 102 l6 -4 M198 102 l-2 -7" strokeWidth="3" />
        <path d="M166 172 L192 178 L200 168" />
      </g>
    </svg>
  );
}
