/**
 * Single authoritative source for Builder Hall's two built-in offline starter
 * diagram SVGs. Shared identically by runtime rendering, asset validation,
 * standalone export, and standalone boot so SVG strings are never duplicated.
 */
import { safeImgSrc } from './sanitize.ts';

export const STARTER_DIAGRAM_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 440">
          <rect width="800" height="440" fill="#F3EDE2"/>
          <path d="M0 330 Q200 285 400 325 T800 310 L800 440 L0 440 Z" fill="#EAE3D5"/>
          <circle cx="150" cy="110" r="46" fill="#FF5500"/>
          <g stroke="#121212" stroke-width="3" fill="none">
            <rect x="115" y="210" width="170" height="90" rx="8" fill="#121212"/>
            <line x1="115" y1="240" x2="285" y2="240" stroke="#FF5500" stroke-width="2"/>
            <line x1="115" y1="270" x2="285" y2="270" stroke="#FF5500" stroke-width="2"/>
            <line x1="170" y1="210" x2="170" y2="300" stroke="#FF5500" stroke-width="2"/>
            <line x1="230" y1="210" x2="230" y2="300" stroke="#FF5500" stroke-width="2"/>
            <path d="M285 255 L370 255" stroke-dasharray="6 5" stroke="#FF5500" stroke-width="3"/>
            <rect x="370" y="195" width="120" height="120" rx="12" fill="#FBF7F0"/>
            <rect x="392" y="220" width="76" height="46" rx="4" fill="#FF5500"/>
            <path d="M490 255 L575 255" stroke-dasharray="6 5" stroke="#121212" stroke-width="3"/>
            <polygon points="575,215 650,155 725,215" fill="#FF5500"/>
            <rect x="590" y="215" width="120" height="100" fill="#FBF7F0"/>
            <rect x="632" y="255" width="36" height="60" fill="#121212"/>
          </g>
          <text x="200" y="328" text-anchor="middle" font-family="monospace" font-size="14" font-weight="bold" fill="#121212">SOLAR PANEL</text>
          <text x="430" y="336" text-anchor="middle" font-family="monospace" font-size="14" font-weight="bold" fill="#121212">BATTERY BANK</text>
          <text x="650" y="338" text-anchor="middle" font-family="monospace" font-size="14" font-weight="bold" fill="#121212">HOME GRID</text>
        </svg>`,
  );

export const STARTER_MEDIA_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450">
          <rect width="800" height="450" fill="#121212"/>
          <rect x="32" y="32" width="736" height="386" rx="18" fill="#FBF7F0" stroke="#FF5500" stroke-width="4"/>
          <circle cx="190" cy="220" r="88" fill="#FF5500" opacity="0.9"/>
          <rect x="260" y="140" width="220" height="160" rx="14" fill="#121212"/>
          <rect x="284" y="166" width="172" height="18" rx="4" fill="#FF5500"/>
          <rect x="284" y="200" width="136" height="12" rx="4" fill="#FBF7F0" opacity="0.8"/>
          <rect x="284" y="224" width="152" height="12" rx="4" fill="#FBF7F0" opacity="0.5"/>
          <polygon points="560,145 690,220 560,295" fill="#FF5500" stroke="#121212" stroke-width="4"/>
          <text x="400" y="378" text-anchor="middle" font-family="monospace" font-size="20" font-weight="bold" fill="#121212">DROP OR UPLOAD YOUR OWN IMAGE / VIDEO</text>
        </svg>`,
  );

export function isTrustedStarterSvg(raw: unknown): boolean {
  return raw === STARTER_DIAGRAM_SVG || raw === STARTER_MEDIA_SVG;
}

export function safeImgSrcOrStarter(raw: unknown): string {
  return isTrustedStarterSvg(raw) ? (raw as string) : safeImgSrc(raw);
}
