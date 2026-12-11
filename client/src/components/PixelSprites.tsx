import React from 'react';
import { PIXEL_AVATARS, type AvatarDef } from '../../../shared/types';

interface PixelAvatarProps {
  avatarId: string;
  size?: number;
  locked?: boolean;
}

export function isAvatarUnlocked(
  def: AvatarDef,
  ctx: { bestDailyStreak: number; wins: number; elo: number },
): boolean {
  if (def.unlockType === 'free') return true;
  if (def.unlockType === 'streak') return ctx.bestDailyStreak >= def.unlockValue;
  if (def.unlockType === 'wins') return ctx.wins >= def.unlockValue;
  if (def.unlockType === 'elo') return ctx.elo >= def.unlockValue;
  return false;
}

/**
 * Renders one of NECTAR's 10 custom 16x16 pixel-art Bee & Garden sprites.
 * Supports dark silhouette mode (`locked={true}`) for prestige unlocks!
 */
export const PixelAvatar: React.FC<PixelAvatarProps> = ({
  avatarId,
  size = 34,
  locked = false,
}) => {
  const known = PIXEL_AVATARS.some((a) => a.id === avatarId);
  if (!known) {
    // Graceful fallback for any legacy emoji avatar
    return (
      <span
        style={{
          fontSize: Math.round(size * 0.72),
          lineHeight: 1,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: size,
          height: size,
        }}
      >
        {avatarId}
      </span>
    );
  }

  const filter = locked ? 'brightness(0) opacity(0.35)' : undefined;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      style={{ imageRendering: 'pixelated', filter, display: 'block' }}
      aria-hidden="true"
    >
      {avatarId === 'worker' && (
        <>
          <rect x="5" y="2" width="3" height="3" fill="#ecfdf5" />
          <rect x="8" y="1" width="3" height="3" fill="#ffffff" />
          <rect x="3" y="5" width="9" height="1" fill="#1e1b2e" />
          <rect x="2" y="6" width="11" height="5" fill="#fbbf24" />
          <rect x="3" y="6" width="9" height="1" fill="#fef08a" />
          <rect x="3" y="11" width="9" height="1" fill="#1e1b2e" />
          <rect x="6" y="6" width="2" height="5" fill="#1e1b2e" />
          <rect x="10" y="6" width="2" height="5" fill="#1e1b2e" />
          <rect x="13" y="8" width="2" height="1" fill="#1e1b2e" />
          <rect x="3" y="7" width="1" height="2" fill="#0f172a" />
          <rect x="4" y="9" width="1" height="1" fill="#f472b6" />
        </>
      )}

      {avatarId === 'bumble' && (
        <>
          <rect x="6" y="1" width="4" height="3" fill="#e0f2fe" />
          <rect x="3" y="4" width="10" height="8" fill="#f59e0b" />
          <rect x="2" y="5" width="12" height="6" fill="#fbbf24" />
          <rect x="4" y="4" width="8" height="2" fill="#fef3c7" />
          <rect x="6" y="5" width="2" height="7" fill="#292524" />
          <rect x="10" y="5" width="2" height="7" fill="#292524" />
          <rect x="3" y="7" width="1" height="2" fill="#0f172a" />
          <rect x="4" y="9" width="1" height="1" fill="#fb7185" />
          <rect x="4" y="12" width="8" height="1" fill="#292524" />
        </>
      )}

      {avatarId === 'monarch' && (
        <>
          {/* Left & Right Orange Wings */}
          <rect x="1" y="3" width="5" height="5" fill="#f97316" />
          <rect x="10" y="3" width="5" height="5" fill="#f97316" />
          <rect x="2" y="8" width="4" height="4" fill="#fb923c" />
          <rect x="10" y="8" width="4" height="4" fill="#fb923c" />
          {/* Black wing borders + white dots */}
          <rect x="1" y="3" width="5" height="1" fill="#1c1917" />
          <rect x="10" y="3" width="5" height="1" fill="#1c1917" />
          <rect x="1" y="4" width="1" height="4" fill="#1c1917" />
          <rect x="14" y="4" width="1" height="4" fill="#1c1917" />
          <rect x="2" y="4" width="1" height="1" fill="#ffffff" />
          <rect x="13" y="4" width="1" height="1" fill="#ffffff" />
          {/* Center Body & Antennae */}
          <rect x="7" y="4" width="2" height="8" fill="#1c1917" />
          <rect x="6" y="2" width="1" height="2" fill="#1c1917" />
          <rect x="9" y="2" width="1" height="2" fill="#1c1917" />
        </>
      )}

      {avatarId === 'orchid' && (
        <>
          <rect x="5" y="2" width="3" height="3" fill="#d1fae5" />
          <rect x="8" y="1" width="3" height="3" fill="#a7f3d0" />
          <rect x="2" y="6" width="11" height="5" fill="#10b981" />
          <rect x="3" y="5" width="9" height="1" fill="#064e3b" />
          <rect x="3" y="6" width="9" height="1" fill="#6ee7b7" />
          <rect x="6" y="6" width="2" height="5" fill="#065f46" />
          <rect x="10" y="6" width="2" height="5" fill="#065f46" />
          <rect x="3" y="11" width="9" height="1" fill="#064e3b" />
          <rect x="3" y="7" width="1" height="2" fill="#ffffff" />
          <rect x="13" y="8" width="2" height="1" fill="#064e3b" />
        </>
      )}

      {avatarId === 'carpenter' && (
        <>
          <rect x="5" y="2" width="4" height="3" fill="#ddd6fe" />
          <rect x="9" y="1" width="3" height="3" fill="#c4b5fd" />
          <rect x="2" y="5" width="11" height="6" fill="#4c1d95" />
          <rect x="3" y="5" width="9" height="2" fill="#7c3aed" />
          <rect x="6" y="6" width="2" height="5" fill="#1e1b4b" />
          <rect x="10" y="6" width="2" height="5" fill="#1e1b4b" />
          <rect x="3" y="7" width="1" height="2" fill="#fde047" />
          <rect x="13" y="8" width="2" height="1" fill="#1e1b4b" />
        </>
      )}

      {avatarId === 'firefly' && (
        <>
          <rect x="5" y="2" width="4" height="3" fill="#e2e8f0" fillOpacity="0.8" />
          <rect x="2" y="6" width="6" height="5" fill="#334155" />
          <rect x="8" y="6" width="5" height="5" fill="#fde047" />
          <rect x="9" y="7" width="3" height="3" fill="#ffffff" />
          <rect x="12" y="7" width="2" height="3" fill="#fbbf24" />
          <rect x="3" y="7" width="1" height="2" fill="#6ee7b7" />
          <rect x="3" y="4" width="1" height="2" fill="#94a3b8" />
        </>
      )}

      {avatarId === 'hornet' && (
        <>
          <rect x="5" y="1" width="4" height="3" fill="#fecdd3" />
          <rect x="9" y="1" width="3" height="3" fill="#fda4af" />
          <rect x="2" y="5" width="11" height="6" fill="#e11d48" />
          <rect x="3" y="5" width="9" height="1" fill="#fb7185" />
          <rect x="6" y="5" width="2" height="6" fill="#18181b" />
          <rect x="10" y="5" width="2" height="6" fill="#18181b" />
          <rect x="13" y="7" width="3" height="2" fill="#18181b" />
          <rect x="3" y="6" width="2" height="2" fill="#fef08a" />
        </>
      )}

      {avatarId === 'goldwing' && (
        <>
          <rect x="4" y="1" width="4" height="4" fill="#fde047" />
          <rect x="8" y="0" width="4" height="4" fill="#fef08a" />
          <rect x="2" y="6" width="11" height="5" fill="#f59e0b" />
          <rect x="3" y="6" width="9" height="2" fill="#fef08a" />
          <rect x="6" y="6" width="2" height="5" fill="#78350f" />
          <rect x="10" y="6" width="2" height="5" fill="#78350f" />
          <rect x="3" y="7" width="1" height="2" fill="#ffffff" />
          <rect x="13" y="8" width="2" height="1" fill="#78350f" />
        </>
      )}

      {avatarId === 'royal' && (
        <>
          {/* Blossom Crown */}
          <rect x="4" y="2" width="2" height="2" fill="#f472b6" />
          <rect x="7" y="1" width="2" height="3" fill="#fbbf24" />
          <rect x="10" y="2" width="2" height="2" fill="#f472b6" />
          {/* Body */}
          <rect x="2" y="5" width="11" height="6" fill="#f472b6" />
          <rect x="3" y="5" width="9" height="1" fill="#fbcfe8" />
          <rect x="6" y="5" width="2" height="6" fill="#4a044e" />
          <rect x="10" y="5" width="2" height="6" fill="#4a044e" />
          <rect x="3" y="7" width="1" height="2" fill="#ffffff" />
          <rect x="13" y="8" width="2" height="1" fill="#4a044e" />
        </>
      )}

      {avatarId === 'queen' && (
        <>
          {/* Gold & Diamond Crown */}
          <rect x="4" y="1" width="1" height="3" fill="#fbbf24" />
          <rect x="7" y="0" width="2" height="4" fill="#fbbf24" />
          <rect x="11" y="1" width="1" height="3" fill="#fbbf24" />
          <rect x="4" y="3" width="8" height="2" fill="#fbbf24" />
          <rect x="7" y="2" width="2" height="1" fill="#6ee7b7" />
          {/* Royal Gold Body */}
          <rect x="2" y="5" width="11" height="6" fill="#fbbf24" />
          <rect x="3" y="5" width="9" height="2" fill="#fef08a" />
          <rect x="6" y="5" width="2" height="6" fill="#1e1b2e" />
          <rect x="10" y="5" width="2" height="6" fill="#1e1b2e" />
          <rect x="3" y="7" width="1" height="2" fill="#0f172a" />
          <rect x="4" y="9" width="1" height="1" fill="#f472b6" />
          <rect x="13" y="8" width="2" height="1" fill="#1e1b2e" />
        </>
      )}
    </svg>
  );
};
