import { RadicalIllustrationKey } from '../../data/radicalsData';

interface RadicalIllustrationProps {
  illustrationKey: RadicalIllustrationKey;
  className?: string;
}

/**
 * Clean ink-and-cinnabar editorial SVG visuals illustrating each radical's core semantic cue.
 * Designed to pair directly with the radical glyph in both Explore and Drill views.
 */
export function RadicalIllustration({
  illustrationKey,
  className = 'w-14 h-14',
}: RadicalIllustrationProps) {
  const ink = 'stroke-[#1C1917] dark:stroke-[#F5F2EB]';
  const accent = 'stroke-[#B91C1C] dark:stroke-[#EF4444]';
  const softFill = 'fill-[#B91C1C]/12 dark:fill-[#EF4444]/15';
  const jade = 'stroke-[#15803D] dark:stroke-[#4ADE80]';
  const jadeFill = 'fill-[#15803D]/14 dark:fill-[#4ADE80]/16';
  const water = 'stroke-[#0369A1] dark:stroke-[#38BDF8]';
  const waterFill = 'fill-[#0369A1]/14 dark:fill-[#38BDF8]/18';
  const amber = 'stroke-[#B45309] dark:stroke-[#FBBF24]';
  const amberFill = 'fill-[#D97706]/14 dark:fill-[#FBBF24]/18';

  return (
    <svg
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {illustrationKey === 'person' && (
        <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.8">
          <circle cx="40" cy="20" r="8.5" className={`${ink} ${softFill}`} />
          <path d="M40 29v19" className={ink} />
          <path d="M26 39l14-6 14 6" className={accent} />
          <path d="M40 48L29 66" className={ink} />
          <path d="M40 48l11 18" className={ink} />
        </g>
      )}

      {illustrationKey === 'water' && (
        <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.6">
          <path
            d="M27 16c-5 7-7 11-7 14a7 7 0 0 0 14 0c0-3-2-7-7-14Z"
            className={`${water} ${waterFill}`}
          />
          <path
            d="M52 24c-4.5 6.5-6.5 10-6.5 13a6.5 6.5 0 0 0 13 0c0-3-2-6.5-6.5-13Z"
            className={`${water} ${waterFill}`}
          />
          <path
            d="M14 55c5-4 10-4 15 0s10 4 15 0 10-4 15 0 7 2 8 1"
            className={water}
          />
          <path
            d="M18 64c4.5-3.5 9-3.5 13.5 0s9 3.5 13.5 0 9-3.5 13.5 0"
            className={ink}
            strokeOpacity="0.65"
          />
        </g>
      )}

      {illustrationKey === 'mouth' && (
        <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.8">
          <path
            d="M17 40c5-11 14-15 23-15s18 4 23 15c-5 11-14 15-23 15S22 51 17 40Z"
            className={`${accent} ${softFill}`}
          />
          <path d="M24 40c5 3 11 4 16 4s11-1 16-4" className={ink} />
          <path d="M59 23c3-2 6-2 8-1" className={ink} strokeWidth="2.2" />
          <path d="M62 31c3 0 6 1 8 2" className={ink} strokeWidth="2.2" />
        </g>
      )}

      {illustrationKey === 'grass' && (
        <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.8">
          <path d="M16 62h48" className={ink} />
          <path d="M31 62V35" className={jade} />
          <path
            d="M31 44c-9-2-14-9-13-18 8 1 13 7 13 18Z"
            className={`${jade} ${jadeFill}`}
          />
          <path d="M49 62V28" className={jade} />
          <path
            d="M49 38c9-2 14-9 13-18-8 1-13 7-13 18Z"
            className={`${jade} ${jadeFill}`}
          />
          <path d="M40 62V43" className={jade} strokeOpacity="0.7" />
        </g>
      )}

      {illustrationKey === 'speech' && (
        <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.6">
          <path
            d="M18 22h44a6 6 0 0 1 6 6v24a6 6 0 0 1-6 6H36l-12 9v-9h-6a6 6 0 0 1-6-6V28a6 6 0 0 1 6-6Z"
            className={`${ink} ${softFill}`}
          />
          <path d="M26 35h28" className={accent} />
          <path d="M26 44h19" className={ink} />
        </g>
      )}

      {illustrationKey === 'woman' && (
        <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.6">
          <circle cx="40" cy="21" r="8.5" className={`${ink} ${softFill}`} />
          <path d="M31 20c0-7 18-7 18 0" className={accent} />
          <path d="M48 16c3 1 5 4 4 8" className={accent} />
          <path
            d="M27 62l7-26h12l7 26H27Z"
            className={`${ink} ${softFill}`}
          />
          <path d="M34 36c3 3 9 3 12 0" className={accent} />
        </g>
      )}

      {illustrationKey === 'wood' && (
        <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.8">
          <path d="M40 64V32" className={ink} />
          <path d="M26 64h28" className={ink} strokeOpacity="0.55" />
          <circle cx="40" cy="28" r="14" className={`${jade} ${jadeFill}`} />
          <path d="M40 45l-10-8" className={ink} />
          <path d="M40 41l10-8" className={ink} />
        </g>
      )}

      {illustrationKey === 'sun' && (
        <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.6">
          <circle cx="40" cy="40" r="14" className={`${amber} ${amberFill}`} />
          <path d="M40 14v6M40 60v6M14 40h6M60 40h6" className={amber} />
          <path d="M22 22l4.5 4.5M53.5 53.5L58 58M58 22l-4.5 4.5M26.5 53.5L22 58" className={amber} />
        </g>
      )}

      {illustrationKey === 'moon' && (
        <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.6">
          <path
            d="M49 18a22 22 0 1 0 13 38 17 17 0 0 1-13-38Z"
            className={`${amber} ${amberFill}`}
          />
          <path d="M55 24l1.5 3.5L60 29l-3.5 1.5L55 34l-1.5-3.5L50 29l3.5-1.5L55 24Z" className={ink} strokeWidth="2" />
        </g>
      )}

      {illustrationKey === 'heart' && (
        <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.8">
          <path
            d="M40 63S18 49.5 18 33a12.5 12.5 0 0 1 22-8 12.5 12.5 0 0 1 22 8c0 16.5-22 30-22 30Z"
            className={`${accent} ${softFill}`}
          />
          <path d="M26 39h7l3.5-7 5 13 3.5-6h8" className={ink} strokeWidth="2.2" />
        </g>
      )}

      {illustrationKey === 'hand' && (
        <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.6">
          <path
            d="M27 42V24a3.5 3.5 0 0 1 7 0v13M34 37V19a3.5 3.5 0 0 1 7 0v18M41 37V21a3.5 3.5 0 0 1 7 0v17M48 38V26a3.5 3.5 0 0 1 7 0v20c0 11-7 18-17 18-8.5 0-15-5.5-17-14l-3-10a3.5 3.5 0 0 1 6.5-2.5L27 42Z"
            className={`${ink} ${softFill}`}
          />
        </g>
      )}

      {illustrationKey === 'walk-road' && (
        <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.8">
          <path
            d="M20 64c4-14 14-14 20-24s6-18 14-24"
            className={ink}
          />
          <path
            d="M36 64c4-12 12-13 18-22s7-15 11-22"
            className={ink}
            strokeOpacity="0.45"
          />
          <circle cx="56" cy="21" r="6" className={`${accent} ${softFill}`} />
          <path d="M29 52l3-4M40 40l3-4" className={accent} />
        </g>
      )}

      {illustrationKey === 'roof' && (
        <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.8">
          <path d="M13 39L40 17l27 22" className={accent} />
          <path
            d="M22 36v26h36V36"
            className={`${ink} ${softFill}`}
          />
          <path d="M35 62V46h10v16" className={ink} />
        </g>
      )}

      {illustrationKey === 'food' && (
        <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.6">
          <path
            d="M17 42h46c-1 13-10 21-23 21S18 55 17 42Z"
            className={`${ink} ${softFill}`}
          />
          <path d="M22 42c3-8 10-12 18-12s15 4 18 12" className={accent} />
          <path d="M31 23c-1-3 1-5 0-8M40 21c-1-3 1-5 0-8M49 23c-1-3 1-5 0-8" className={ink} strokeOpacity="0.65" />
        </g>
      )}

      {illustrationKey === 'eye' && (
        <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.8">
          <path
            d="M13 40c7-12 17-17 27-17s20 5 27 17c-7 12-17 17-27 17S20 52 13 40Z"
            className={`${ink} ${softFill}`}
          />
          <circle cx="40" cy="40" r="9.5" className={accent} />
          <circle cx="40" cy="40" r="3.5" className="fill-[#1C1917] dark:fill-[#F5F2EB]" />
        </g>
      )}

      {illustrationKey === 'vehicle' && (
        <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.6">
          <path
            d="M16 48V37l7-12h28l8 12v11H16Z"
            className={`${ink} ${softFill}`}
          />
          <path d="M24 37h31" className={accent} />
          <circle cx="27" cy="52" r="6.5" className={`${ink} fill-[#F9F6F0] dark:fill-[#1A1816]`} />
          <circle cx="53" cy="52" r="6.5" className={`${ink} fill-[#F9F6F0] dark:fill-[#1A1816]`} />
        </g>
      )}

      {illustrationKey === 'gate' && (
        <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.8">
          <path d="M16 20h48" className={accent} />
          <path d="M21 20v44h16V29" className={`${ink} ${softFill}`} />
          <path d="M59 20v44H43V29" className={`${ink} ${softFill}`} />
          <circle cx="33" cy="44" r="1.8" className="fill-[#B91C1C] dark:fill-[#EF4444]" />
          <circle cx="47" cy="44" r="1.8" className="fill-[#B91C1C] dark:fill-[#EF4444]" />
        </g>
      )}

      {illustrationKey === 'rain' && (
        <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.6">
          <path
            d="M24 44h34a10 10 0 0 0 1-20 14 14 0 0 0-27-3A11 11 0 0 0 24 44Z"
            className={`${ink} ${waterFill}`}
          />
          <path d="M27 52l-3 9M39 52l-3 11M51 52l-3 9" className={water} />
        </g>
      )}

      {illustrationKey === 'shell' && (
        <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.6">
          <path
            d="M40 16c14 0 23 11 23 24 0 12-9 23-23 23S17 52 17 40c0-13 9-24 23-24Z"
            className={`${amber} ${amberFill}`}
          />
          <path d="M40 16v47" className={ink} />
          <path d="M25 32h30M23 44h34" className={ink} strokeOpacity="0.65" />
        </g>
      )}

      {illustrationKey === 'stride' && (
        <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.8">
          <circle cx="45" cy="19" r="6.5" className={`${ink} ${softFill}`} />
          <path d="M43 26l-4 17" className={ink} />
          <path d="M27 36l15-6 13 6" className={accent} />
          <path d="M39 43l-12 18" className={ink} />
          <path d="M39 43l12 8 6 11" className={accent} />
          <path d="M18 64h44" className={ink} strokeOpacity="0.4" />
        </g>
      )}
    </svg>
  );
}
