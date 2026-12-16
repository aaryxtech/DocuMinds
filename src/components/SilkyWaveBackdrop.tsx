import React from 'react';

export function SilkyWaveBackdrop() {
  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Base radiant white-to-ice canvas */}
      <div className="absolute inset-0 bg-gradient-to-br from-white via-[#F6F9FF] to-[#E6EEFF] dark:from-[#090F1E] dark:via-[#0D162B] dark:to-[#111E3A]" />

      {/* Soft ambient light blooms */}
      <div
        className="absolute -top-32 left-1/4 h-[520px] w-[720px] rounded-full opacity-90 blur-3xl dark:opacity-20"
        style={{
          background:
            'radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(236,243,255,0.5) 60%, transparent 100%)',
        }}
      />

      {/* Sweeping silky 3D satin wave SVG */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full dark:opacity-35"
        fill="none"
      >
        <defs>
          <linearGradient id="waveBack" x1="150" y1="880" x2="1380" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E6EEFF" stopOpacity="0.9" />
            <stop offset="48%" stopColor="#C9DAFF" stopOpacity="0.85" />
            <stop offset="85%" stopColor="#DBE7FF" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#F5F8FF" stopOpacity="0.95" />
          </linearGradient>

          <linearGradient id="waveMid" x1="260" y1="900" x2="1440" y2="180" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#DCE8FF" stopOpacity="0.75" />
            <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.96" />
            <stop offset="72%" stopColor="#CBDBFF" stopOpacity="0.82" />
            <stop offset="100%" stopColor="#BFD3FF" stopOpacity="0.88" />
          </linearGradient>

          <linearGradient id="waveFold" x1="720" y1="900" x2="1440" y2="220" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F8FAFF" stopOpacity="0.95" />
            <stop offset="42%" stopColor="#D1E0FF" stopOpacity="0.85" />
            <stop offset="75%" stopColor="#B8CEFF" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#EBF2FF" stopOpacity="0.95" />
          </linearGradient>

          <linearGradient id="waveHighlight" x1="880" y1="220" x2="1440" y2="850" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#E4ECFF" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#C7D8FC" stopOpacity="0.85" />
          </linearGradient>

          <linearGradient id="waveLeftCrest" x1="0" y1="620" x2="560" y2="880" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
            <stop offset="55%" stopColor="#E5EEFF" stopOpacity="0.75" />
            <stop offset="100%" stopColor="#CEDEFF" stopOpacity="0.7" />
          </linearGradient>

          <filter id="silkyBlur" x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur stdDeviation="22" />
          </filter>
        </defs>

        {/* Soft bottom-left undulating satin ribbon */}
        <path
          d="M-60 490 C130 350, 290 360, 440 480 C590 600, 790 650, 1020 500 C1190 390, 1340 240, 1500 220 L1500 940 L-60 940 Z"
          fill="url(#waveBack)"
        />

        {/* Deep right-side sweeping wave crest */}
        <path
          d="M-40 650 C140 530, 320 560, 520 670 C740 790, 920 640, 1040 420 C1160 200, 1310 150, 1500 185 L1500 940 L-40 940 Z"
          fill="url(#waveMid)"
          filter="url(#silkyBlur)"
          opacity="0.9"
        />

        {/* Crisp upper-right translucent pearl ridge */}
        <path
          d="M840 940 C930 740, 1020 490, 1140 310 C1250 150, 1380 120, 1500 165 L1500 940 Z"
          fill="url(#waveFold)"
          opacity="0.9"
        />

        {/* Luminous white crest highlight sweeping up to top-right */}
        <path
          d="M660 940 C790 770, 960 660, 1120 470 C1250 315, 1370 215, 1500 245 L1500 940 Z"
          fill="url(#waveHighlight)"
          opacity="0.82"
        />

        {/* Bottom-left soft lavender-white fold */}
        <path
          d="M-60 430 C95 360, 230 430, 360 560 C490 690, 660 760, 860 710 C1020 670, 1180 570, 1500 640 L1500 940 L-60 940 Z"
          fill="url(#waveLeftCrest)"
          opacity="0.88"
        />

        {/* Soft white foreground sheen at bottom-right */}
        <path
          d="M860 940 C1020 820, 1190 740, 1500 790 L1500 940 Z"
          fill="#F4F7FF"
          opacity="0.85"
        />
      </svg>
    </div>
  );
}

export function SidebarMiniWave() {
  return (
    <svg
      viewBox="0 0 180 60"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-10 w-full select-none dark:opacity-30"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="miniWaveGrad" x1="0" y1="60" x2="180" y2="10" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EFF4FF" stopOpacity="0.6" />
          <stop offset="55%" stopColor="#C8D9FF" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#B8CEFF" stopOpacity="0.9" />
        </linearGradient>
      </defs>
      <path
        d="M0 42 C35 28, 65 44, 102 32 C135 21, 158 10, 180 14 L180 60 L0 60 Z"
        fill="url(#miniWaveGrad)"
      />
      <path
        d="M0 50 C48 40, 85 52, 128 38 C154 30, 168 24, 180 28 L180 60 L0 60 Z"
        fill="#FFFFFF"
        fillOpacity="0.55"
      />
    </svg>
  );
}
