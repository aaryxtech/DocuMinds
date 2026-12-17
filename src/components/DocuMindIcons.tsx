import React, { useEffect, useState } from 'react';

const DOCUMIND_LOGO_SRC =
  '/assets/aistudio/WhatsApp_Image_2026-12-16_at_6.42.41_PM_c6743f28.jpeg';

let cachedTransparentLogoUrl: string | null = null;
let pendingLogoPromise: Promise<string> | null = null;

function getTransparentLogoUrl(): Promise<string> {
  if (cachedTransparentLogoUrl) {
    return Promise.resolve(cachedTransparentLogoUrl);
  }
  if (pendingLogoPromise) {
    return pendingLogoPromise;
  }

  pendingLogoPromise = new Promise<string>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(DOCUMIND_LOGO_SRC);
          return;
        }

        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;

        let minX = w;
        let minY = h;
        let maxX = 0;
        let maxY = 0;

        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];

            // Remove white/near-white background smoothly using red-channel separation
            if (r >= 242 && g >= 240 && b >= 240) {
              data[idx + 3] = 0;
              continue;
            }

            const a = Math.min(1, Math.max(0, (244 - r) / 210));
            if (a < 0.04) {
              data[idx + 3] = 0;
              continue;
            }

            if (a < 1) {
              data[idx] = Math.min(255, Math.max(0, Math.round((r - 255 * (1 - a)) / a)));
              data[idx + 1] = Math.min(255, Math.max(0, Math.round((g - 255 * (1 - a)) / a)));
              data[idx + 2] = Math.min(255, Math.max(0, Math.round((b - 255 * (1 - a)) / a)));
            }
            data[idx + 3] = Math.round(a * 255);

            if (a > 0.08) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }

        ctx.putImageData(imgData, 0, 0);

        if (maxX <= minX || maxY <= minY) {
          resolve(DOCUMIND_LOGO_SRC);
          return;
        }

        const pad = 4;
        const sx = Math.max(0, minX - pad);
        const sy = Math.max(0, minY - pad);
        const sw = Math.min(w - sx, maxX - minX + 1 + pad * 2);
        const sh = Math.min(h - sy, maxY - minY + 1 + pad * 2);

        const size = Math.max(sw, sh);
        const outCanvas = document.createElement('canvas');
        outCanvas.width = size;
        outCanvas.height = size;
        const outCtx = outCanvas.getContext('2d');
        if (!outCtx) {
          resolve(DOCUMIND_LOGO_SRC);
          return;
        }

        const dx = Math.round((size - sw) / 2);
        const dy = Math.round((size - sh) / 2);
        outCtx.drawImage(canvas, sx, sy, sw, sh, dx, dy, sw, sh);

        cachedTransparentLogoUrl = outCanvas.toDataURL('image/png');
        resolve(cachedTransparentLogoUrl);
      } catch {
        resolve(DOCUMIND_LOGO_SRC);
      }
    };
    img.onerror = () => resolve(DOCUMIND_LOGO_SRC);
    img.src = DOCUMIND_LOGO_SRC;
  });

  return pendingLogoPromise;
}

function useTransparentDocuMindLogo(): string | null {
  const [logoSrc, setLogoSrc] = useState<string | null>(cachedTransparentLogoUrl);

  useEffect(() => {
    let active = true;
    if (!cachedTransparentLogoUrl) {
      void getTransparentLogoUrl().then((url) => {
        if (active) setLogoSrc(url);
      });
    }
    return () => {
      active = false;
    };
  }, []);

  return logoSrc;
}

export function SidebarBrandMark({ className = 'w-7 h-7' }: { className?: string }) {
  const transparentSrc = useTransparentDocuMindLogo();

  return (
    <span className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden ${className}`}>
      {transparentSrc ? (
        <img
          src={transparentSrc}
          alt="DocuMinds logo"
          referrerPolicy="no-referrer"
          className="h-full w-full object-contain select-none pointer-events-none dark:brightness-125"
        />
      ) : (
        <img
          src={DOCUMIND_LOGO_SRC}
          alt="DocuMinds logo"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover mix-blend-multiply select-none pointer-events-none"
          style={{
            transform: 'scale(2.95) translateY(6.5%)',
            transformOrigin: 'center center',
          }}
        />
      )}
    </span>
  );
}

export function HeroDocSparkleIcon({ className = 'w-16 h-16' }: { className?: string }) {
  const transparentSrc = useTransparentDocuMindLogo();

  return (
    <div className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden ${className}`}>
      {transparentSrc ? (
        <img
          src={transparentSrc}
          alt="DocuMinds logo"
          referrerPolicy="no-referrer"
          className="h-full w-full object-contain select-none pointer-events-none dark:brightness-125"
        />
      ) : (
        <img
          src={DOCUMIND_LOGO_SRC}
          alt="DocuMinds logo"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover mix-blend-multiply select-none pointer-events-none"
          style={{
            transform: 'scale(2.95) translateY(6.5%)',
            transformOrigin: 'center center',
          }}
        />
      )}
    </div>
  );
}

export function CloudUploadBlueIcon({ className = 'w-11 h-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 38" fill="none" className={className} aria-hidden="true">
      <path
        d="M15.5 29.5H12.2C7.67 29.5 4 25.92 4 21.5C4 17.51 7.01 14.2 10.91 13.6C12.28 7.82 17.48 3.5 23.7 3.5C30.82 3.5 36.6 9.15 36.8 16.18C40.89 16.82 44 20.32 44 24.55C44 27.3 41.78 29.5 39 29.5H32.5"
        stroke="#1D6BFF"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M24 34V18.5M24 18.5L18.5 24M24 18.5L29.5 24"
        stroke="#1D6BFF"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PromptChatIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M5.5 4.5H18.5C19.88 4.5 21 5.62 21 7V15C21 16.38 19.88 17.5 18.5 17.5H9.5L5.2 20.6C4.85 20.85 4.35 20.6 4.35 20.17V17.4C3.55 17.05 3 16.25 3 15.3V7C3 5.62 4.12 4.5 5.5 4.5Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <circle cx="8.5" cy="11" r="1" fill="currentColor" />
      <circle cx="12" cy="11" r="1" fill="currentColor" />
      <circle cx="15.5" cy="11" r="1" fill="currentColor" />
    </svg>
  );
}

export function SparkleAccentIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M10 2C10.55 6.1 13.9 9.45 18 10C13.9 10.55 10.55 13.9 10 18C9.45 13.9 6.1 10.55 2 10C6.1 9.45 9.45 6.1 10 2Z"
        stroke="#2563EB"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function HalfMoonThemeIcon({ className = 'w-[18px] h-[18px]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.9" />
      <path d="M12 3.5A8.5 8.5 0 0 1 12 20.5V3.5Z" fill="currentColor" />
    </svg>
  );
}

export function ExtractDocIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <rect x="4" y="2.5" width="12" height="15" rx="2" stroke="#1D6BFF" strokeWidth="1.7" />
      <path d="M7 7H13" stroke="#1D6BFF" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M7 10.5H13" stroke="#1D6BFF" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M7 14H10.5" stroke="#1D6BFF" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

export function InsightsBarsIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path d="M5 15V10.5" stroke="#1D6BFF" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M10 15V5.5" stroke="#1D6BFF" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M15 15V8" stroke="#1D6BFF" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
}

export function AaryaAvatar({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="avatarBg" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E2E8F0" />
          <stop offset="100%" stopColor="#CBD5E1" />
        </linearGradient>
      </defs>
      <circle cx="20" cy="20" r="20" fill="url(#avatarBg)" />
      {/* Hair back */}
      <path
        d="M11 22C11 14 14.5 9.5 20 9.5C25.5 9.5 29 14 29 22V32H11V22Z"
        fill="#1E1B18"
      />
      {/* Neck & shoulders */}
      <path
        d="M8.5 37C10.2 31.8 14.6 29 20 29C25.4 29 29.8 31.8 31.5 37"
        fill="#334155"
      />
      <rect x="17.5" y="25" width="5" height="6" rx="2.5" fill="#D8A48F" />
      {/* Face */}
      <ellipse cx="20" cy="19.5" rx="6.2" ry="7.4" fill="#E3B39E" />
      {/* Hair front parting */}
      <path
        d="M13.5 18.5C13.5 13 16.5 10.5 20 10.5C23.5 10.5 26.5 13 26.5 18.5C25 15.2 22.8 14 20 14C17.2 14 15 15.2 13.5 18.5Z"
        fill="#1E1B18"
      />
      {/* Subtle facial features */}
      <circle cx="17.6" cy="19.2" r="0.8" fill="#1E1B18" />
      <circle cx="22.4" cy="19.2" r="0.8" fill="#1E1B18" />
      <path
        d="M17.8 22.5C18.5 23.4 21.5 23.4 22.2 22.5"
        stroke="#9A5B4B"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}
