import React from 'react';

interface PixelBeeProps {
  size?: number;
  sleeping?: boolean;
  className?: string;
}

/**
 * Handcrafted 18x14 pixel-art honeybee mascot with flapping wings.
 */
export const PixelBee: React.FC<PixelBeeProps> = ({
  size = 76,
  sleeping = false,
  className = '',
}) => {
  return (
    <div className={`pixel-bee-wrap ${className}`}>
      {sleeping && (
        <div className="pixel-zzz" aria-hidden="true">
          <span>z</span>
          <span>z</span>
          <span>Z</span>
        </div>
      )}
      <svg
        width={size}
        height={Math.round(size * 0.78)}
        viewBox="0 0 18 14"
        shapeRendering="crispEdges"
        className="pixel-bee-svg"
        aria-hidden="true"
      >
        {/* Flapping wings */}
        <g className="bee-wings">
          <rect x="6" y="1" width="3" height="3" fill="#ecfdf5" fillOpacity="0.92" />
          <rect x="5" y="2" width="1" height="2" fill="#a7f3d0" fillOpacity="0.85" />
          <rect x="9" y="0" width="3" height="3" fill="#ffffff" fillOpacity="0.92" />
          <rect x="12" y="1" width="1" height="2" fill="#a7f3d0" fillOpacity="0.85" />
        </g>

        {/* Stinger */}
        <rect x="15" y="7" width="2" height="1" fill="#1e1b2e" />
        <rect x="14" y="6" width="1" height="3" fill="#1e1b2e" />

        {/* Golden honey body */}
        <rect x="4" y="4" width="9" height="1" fill="#1e1b2e" />
        <rect x="3" y="5" width="11" height="5" fill="#fbbf24" />
        <rect x="4" y="10" width="9" height="1" fill="#d97706" />
        <rect x="4" y="11" width="9" height="1" fill="#1e1b2e" />
        <rect x="2" y="6" width="1" height="3" fill="#1e1b2e" />

        {/* Top highlight */}
        <rect x="4" y="5" width="9" height="1" fill="#fef08a" />

        {/* Stripes */}
        <rect x="7" y="5" width="2" height="6" fill="#1e1b2e" />
        <rect x="11" y="5" width="2" height="6" fill="#1e1b2e" />

        {/* Face */}
        <rect x="4" y="6" width="1" height="2" fill="#0f172a" />
        <rect x="4" y="6" width="1" height="1" fill="#ffffff" />
        <rect x="5" y="8" width="1" height="1" fill="#f472b6" />
        <rect x="3" y="3" width="1" height="2" fill="#1e1b2e" />
        <rect x="2" y="2" width="1" height="1" fill="#fbbf24" />
      </svg>
      <div className="pixel-bee-shadow" />
    </div>
  );
};

/**
 * Full-bleed Sunlit Wildflower Garden (above grass) -> Deep Twilight Soil & Roots (below)
 * for the NECTAR — The Daily Bee landing screen.
 */
export const PixelGardenLandingScene: React.FC = () => {
  return (
    <div className="garden-landing-scene" aria-hidden="true">
      {/* Upper Sunlit Sky & Wildflower Meadow */}
      <div className="garden-sky">
        <div className="pixel-sun" />

        {/* Drifting Pixel Clouds */}
        <svg className="pixel-cloud cloud-1" viewBox="0 0 28 10" shapeRendering="crispEdges">
          <rect x="6" y="2" width="12" height="2" fill="#ffffff" fillOpacity="0.9" />
          <rect x="3" y="4" width="20" height="3" fill="#ffffff" fillOpacity="0.94" />
          <rect x="1" y="7" width="26" height="2" fill="#fef9c3" fillOpacity="0.82" />
        </svg>

        <svg className="pixel-cloud cloud-2" viewBox="0 0 24 9" shapeRendering="crispEdges">
          <rect x="7" y="1" width="9" height="2" fill="#ffffff" fillOpacity="0.88" />
          <rect x="3" y="3" width="17" height="3" fill="#ffffff" fillOpacity="0.92" />
          <rect x="1" y="6" width="22" height="2" fill="#fef9c3" fillOpacity="0.8" />
        </svg>

        <svg className="pixel-cloud cloud-3" viewBox="0 0 20 8" shapeRendering="crispEdges">
          <rect x="5" y="1" width="8" height="2" fill="#ffffff" fillOpacity="0.78" />
          <rect x="2" y="3" width="15" height="3" fill="#ffffff" fillOpacity="0.85" />
        </svg>

        {/* Ambient Tiny Buzzing Garden Bees in the Sky */}
        <div className="ambient-bee bee-a">
          <PixelBee size={26} />
        </div>
        <div className="ambient-bee bee-b">
          <PixelBee size={22} />
        </div>

        {/* Distant Rolling Pixel Hedge Line */}
        <div className="garden-distant-hedge" />

        {/* Foreground Pixel Flowers & Wooden Beehive along the Grass Horizon */}
        <svg
          className="garden-flora-strip"
          viewBox="0 0 320 56"
          preserveAspectRatio="xMidYMax slice"
          shapeRendering="crispEdges"
        >
          {/* Rolling leafy bush silhouettes */}
          <rect x="0" y="38" width="320" height="18" fill="#14532d" />
          <rect x="0" y="42" width="320" height="14" fill="#166534" />
          <rect x="8" y="32" width="24" height="8" fill="#15803d" />
          <rect x="26" y="34" width="18" height="8" fill="#166534" />
          <rect x="268" y="30" width="32" height="10" fill="#15803d" />
          <rect x="292" y="34" width="28" height="8" fill="#14532d" />

          {/* Wooden Garden Beehive Box on Left */}
          <rect x="44" y="24" width="22" height="22" fill="#78350f" />
          <rect x="42" y="22" width="26" height="4" fill="#92400e" />
          <rect x="46" y="27" width="18" height="4" fill="#b45309" />
          <rect x="46" y="33" width="18" height="4" fill="#b45309" />
          <rect x="46" y="39" width="18" height="4" fill="#b45309" />
          <rect x="52" y="34" width="6" height="4" fill="#1c1917" />
          <rect x="53" y="35" width="4" height="2" fill="#fbbf24" />
          {/* Little flower beside hive */}
          <rect x="72" y="36" width="2" height="12" fill="#22c55e" />
          <rect x="70" y="32" width="6" height="5" fill="#f472b6" />
          <rect x="72" y="34" width="2" height="2" fill="#fef08a" />

          {/* Tall Pixel Sunflower (left-mid) */}
          <rect x="104" y="26" width="2" height="24" fill="#22c55e" />
          <rect x="100" y="36" width="4" height="2" fill="#4ade80" />
          <rect x="106" y="32" width="4" height="2" fill="#4ade80" />
          <rect x="100" y="16" width="10" height="10" fill="#fbbf24" />
          <rect x="98" y="18" width="14" height="6" fill="#fde047" />
          <rect x="102" y="18" width="6" height="6" fill="#78350f" />

          {/* Lavender & Blossom Pink Tulips (center-left) */}
          <rect x="132" y="35" width="2" height="15" fill="#22c55e" />
          <rect x="130" y="30" width="6" height="5" fill="#f472b6" />
          <rect x="131" y="28" width="2" height="2" fill="#fbcfe8" />
          <rect x="134" y="28" width="2" height="2" fill="#fbcfe8" />

          <rect x="148" y="33" width="2" height="17" fill="#16a34a" />
          <rect x="147" y="26" width="4" height="8" fill="#c084fc" />
          <rect x="148" y="24" width="2" height="2" fill="#e9d5ff" />

          {/* Right-side Blossom Cluster */}
          <rect x="208" y="34" width="2" height="16" fill="#22c55e" />
          <rect x="206" y="29" width="6" height="5" fill="#f472b6" />
          <rect x="208" y="31" width="2" height="2" fill="#fef08a" />

          <rect x="224" y="28" width="2" height="22" fill="#22c55e" />
          <rect x="220" y="38" width="4" height="2" fill="#4ade80" />
          <rect x="220" y="18" width="10" height="10" fill="#fbbf24" />
          <rect x="218" y="20" width="14" height="6" fill="#fde047" />
          <rect x="222" y="20" width="6" height="6" fill="#78350f" />

          <rect x="248" y="34" width="2" height="16" fill="#16a34a" />
          <rect x="246" y="28" width="6" height="6" fill="#6ee7b7" />
          <rect x="248" y="30" width="2" height="2" fill="#ffffff" />

          <rect x="278" y="32" width="2" height="18" fill="#22c55e" />
          <rect x="276" y="27" width="6" height="5" fill="#f472b6" />
          <rect x="278" y="29" width="2" height="2" fill="#fef08a" />

          {/* Crisp Grass Top Rim */}
          <rect x="0" y="48" width="320" height="8" fill="#15803d" />
          <rect x="0" y="51" width="320" height="5" fill="#0f3d26" />
        </svg>
      </div>

      {/* Grass-to-Soil Pixel Horizon */}
      <div className="garden-soil-rim" />

      {/* Lower Deep Twilight Garden Soil & Glowing Honey-Roots */}
      <div className="garden-underground">
        <div className="depth-ruler">
          <span>T1</span>
          <span>T2</span>
          <span>T3</span>
          <span>T4</span>
          <span>T5</span>
        </div>

        {/* Subtle glowing pollen motes in the twilight earth */}
        <span className="pollen-mote m1" />
        <span className="pollen-mote m2" />
        <span className="pollen-mote m3" />
        <span className="pollen-mote m4" />

        <div className="floating-pollen-bee">
          <PixelBee size={52} />
        </div>
      </div>
    </div>
  );
};

/**
 * Full-bleed Moonlit Firefly Garden Clearing framed by pixel hedges, vines & night flowers
 * for NECTAR — HIVE PARTY multiplayer hub!
 */
export const PixelMoonlitGardenBackdrop: React.FC = () => {
  return (
    <div className="moonlit-garden-backdrop" aria-hidden="true">
      {/* Soft moonbeam clearing glow */}
      <div className="moonbeam-clearing" />

      {/* Left & Right Pixel Hedge / Vine Framing */}
      <svg
        className="hedge-frame-left"
        viewBox="0 0 40 160"
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
      >
        <rect x="0" y="0" width="14" height="160" fill="#071a14" />
        <rect x="14" y="10" width="8" height="36" fill="#0b291f" />
        <rect x="14" y="64" width="10" height="44" fill="#0b291f" />
        <rect x="14" y="120" width="12" height="40" fill="#0b291f" />
        <rect x="22" y="18" width="6" height="14" fill="#134e3a" />
        <rect x="24" y="76" width="6" height="18" fill="#134e3a" />
        <rect x="26" y="132" width="6" height="28" fill="#134e3a" />
        {/* Glowing night blossoms */}
        <rect x="16" y="24" width="4" height="4" fill="#f472b6" />
        <rect x="17" y="25" width="2" height="2" fill="#fef08a" />
        <rect x="18" y="84" width="4" height="4" fill="#fbbf24" />
        <rect x="16" y="140" width="4" height="4" fill="#6ee7b7" />
      </svg>

      <svg
        className="hedge-frame-right"
        viewBox="0 0 40 160"
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
      >
        <rect x="26" y="0" width="14" height="160" fill="#071a14" />
        <rect x="18" y="14" width="8" height="40" fill="#0b291f" />
        <rect x="16" y="70" width="10" height="42" fill="#0b291f" />
        <rect x="14" y="122" width="12" height="38" fill="#0b291f" />
        <rect x="12" y="26" width="6" height="14" fill="#134e3a" />
        <rect x="10" y="82" width="6" height="16" fill="#134e3a" />
        <rect x="8" y="134" width="6" height="26" fill="#134e3a" />
        {/* Glowing night blossoms */}
        <rect x="20" y="30" width="4" height="4" fill="#fbbf24" />
        <rect x="18" y="90" width="4" height="4" fill="#f472b6" />
        <rect x="19" y="91" width="2" height="2" fill="#fef08a" />
        <rect x="18" y="142" width="4" height="4" fill="#6ee7b7" />
      </svg>

      {/* Bottom Moonlit Flowerbed Rim */}
      <svg
        className="hedge-frame-bottom"
        viewBox="0 0 320 26"
        preserveAspectRatio="xMidYMax slice"
        shapeRendering="crispEdges"
      >
        <rect x="0" y="16" width="320" height="10" fill="#071a14" />
        <rect x="0" y="12" width="48" height="6" fill="#0b291f" />
        <rect x="74" y="13" width="42" height="5" fill="#0b291f" />
        <rect x="142" y="12" width="52" height="6" fill="#0b291f" />
        <rect x="224" y="13" width="44" height="5" fill="#0b291f" />
        <rect x="280" y="11" width="40" height="7" fill="#0b291f" />
        {/* Night blossoms */}
        <rect x="24" y="8" width="4" height="4" fill="#f472b6" />
        <rect x="92" y="9" width="4" height="4" fill="#fbbf24" />
        <rect x="164" y="8" width="4" height="4" fill="#6ee7b7" />
        <rect x="242" y="9" width="4" height="4" fill="#f472b6" />
        <rect x="296" y="7" width="4" height="4" fill="#fbbf24" />
      </svg>

      {/* Twinkling Pixel Fireflies */}
      <span className="firefly f1" />
      <span className="firefly f2" />
      <span className="firefly f3" />
      <span className="firefly f4" />
      <span className="firefly f5" />
      <span className="firefly f6" />
    </div>
  );
};
