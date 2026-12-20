import React from 'react';

export interface EmblemPos {
  xPct: number; // % of preview card width
  yPct: number; // % of preview card height
}

/** Circular Ring + 6-pointed Shatkona (षट्कोण) + Open Book Logo SVG */
export function ShatkonaBookLogo({
  schoolName,
  subtitle,
  size = 110,
  idSuffix = 'logo',
}: {
  schoolName: string;
  subtitle: string;
  size?: number;
  idSuffix?: string;
}) {
  const topArcId = `shatkona-top-${idSuffix}`;
  const botArcId = `shatkona-bot-${idSuffix}`;
  const shortName = schoolName.slice(0, 42);
  const shortSub = subtitle.slice(0, 34);

  return (
    <svg
      viewBox="0 0 200 200"
      width={size}
      height={size}
      className="select-none pointer-events-none"
      aria-label="Shatkona Book School Logo"
    >
      <defs>
        <path id={topArcId} d="M 26,100 A 74,74 0 1,1 174,100" />
        <path id={botArcId} d="M 176,100 A 76,76 0 0,1 24,100" />
      </defs>

      {/* Outer circular ring */}
      <circle cx="100" cy="100" r="95" fill="#ffffff" stroke="#0f2744" strokeWidth="4" />
      <circle cx="100" cy="100" r="87" fill="none" stroke="#9f1239" strokeWidth="1.5" strokeDasharray="3 2" />
      <circle cx="100" cy="100" r="62" fill="#f8fafc" stroke="#0f2744" strokeWidth="2.5" />

      {/* Curved School Name along top ring */}
      <text
        fill="#0f2744"
        fontSize={shortName.length > 26 ? '10' : '11.5'}
        fontWeight="700"
        className="font-devanagari"
      >
        <textPath href={`#${topArcId}`} startOffset="50%" textAnchor="middle">
          {shortName}
        </textPath>
      </text>

      {/* Curved Address / Subtitle along bottom ring */}
      <text fill="#9f1239" fontSize="9.5" fontWeight="600" className="font-devanagari">
        <textPath href={`#${botArcId}`} startOffset="50%" textAnchor="middle">
          {shortSub}
        </textPath>
      </text>

      {/* Side decorative dots */}
      <circle cx="23" cy="100" r="2.5" fill="#9f1239" />
      <circle cx="177" cy="100" r="2.5" fill="#9f1239" />

      {/* Shatkona (षट्कोण - two interlocking triangles) */}
      <polygon
        points="100,44 148,128 52,128"
        fill="none"
        stroke="#0f2744"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <polygon
        points="100,156 148,72 52,72"
        fill="none"
        stroke="#9f1239"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />

      {/* Open Book centered inside the Shatkona */}
      <g transform="translate(100, 100)">
        <path
          d="M -24,-10 Q -12,-16 0,-10 Q 12,-16 24,-10 L 24,12 Q 12,6 0,12 Q -12,6 -24,12 Z"
          fill="#fef3c7"
          stroke="#0f2744"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <line x1="0" y1="-10" x2="0" y2="12" stroke="#0f2744" strokeWidth="2.2" />
        <line x1="-18" y1="-4" x2="-5" y2="-4" stroke="#9f1239" strokeWidth="1.4" />
        <line x1="-18" y1="2" x2="-5" y2="2" stroke="#9f1239" strokeWidth="1.4" />
        <line x1="5" y1="-4" x2="18" y2="-4" stroke="#9f1239" strokeWidth="1.4" />
        <line x1="5" y1="2" x2="18" y2="2" stroke="#9f1239" strokeWidth="1.4" />
        {/* Rays above book */}
        <line x1="0" y1="-18" x2="0" y2="-23" stroke="#d97706" strokeWidth="2" strokeLinecap="round" />
        <line x1="-8" y1="-16" x2="-12" y2="-20" stroke="#d97706" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="8" y1="-16" x2="12" y2="-20" stroke="#d97706" strokeWidth="1.8" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/** Official Round School Stamp (छाप) SVG */
export function SchoolOfficialStamp({
  schoolName,
  address,
  iemis,
  inkColor = '#1d4ed8',
  size = 112,
  idSuffix = 'stamp',
}: {
  schoolName: string;
  address: string;
  iemis: string;
  inkColor?: string;
  size?: number;
  idSuffix?: string;
}) {
  const topArcId = `stamp-top-${idSuffix}`;
  const botArcId = `stamp-bot-${idSuffix}`;
  const shortName = schoolName.slice(0, 42);
  const shortAddr = address.slice(0, 36);

  return (
    <svg
      viewBox="0 0 200 200"
      width={size}
      height={size}
      className="select-none pointer-events-none opacity-85"
      aria-label="Official School Stamp"
    >
      <defs>
        <path id={topArcId} d="M 27,100 A 73,73 0 1,1 173,100" />
        <path id={botArcId} d="M 176,100 A 76,76 0 0,1 24,100" />
      </defs>

      {/* Outer stamp double borders */}
      <circle cx="100" cy="100" r="95" fill="none" stroke={inkColor} strokeWidth="4.5" />
      <circle cx="100" cy="100" r="89" fill="none" stroke={inkColor} strokeWidth="1.6" />
      <circle cx="100" cy="100" r="61" fill="none" stroke={inkColor} strokeWidth="2.2" />

      {/* Curved School Name */}
      <text
        fill={inkColor}
        fontSize={shortName.length > 26 ? '10' : '11.5'}
        fontWeight="700"
        className="font-devanagari"
      >
        <textPath href={`#${topArcId}`} startOffset="50%" textAnchor="middle">
          {shortName}
        </textPath>
      </text>

      {/* Curved Address */}
      <text fill={inkColor} fontSize="9.5" fontWeight="600" className="font-devanagari">
        <textPath href={`#${botArcId}`} startOffset="50%" textAnchor="middle">
          {shortAddr}
        </textPath>
      </text>

      {/* Side stars */}
      <text x="20" y="104" fill={inkColor} fontSize="11" fontWeight="bold" textAnchor="middle">★</text>
      <text x="180" y="104" fill={inkColor} fontSize="11" fontWeight="bold" textAnchor="middle">★</text>

      {/* Center Shatkona + Seal label */}
      <polygon
        points="100,56 122,94 78,94"
        fill="none"
        stroke={inkColor}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <polygon
        points="100,104 122,66 78,66"
        fill="none"
        stroke={inkColor}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <text x="100" y="122" fill={inkColor} fontSize="10.5" fontWeight="800" textAnchor="middle" className="font-devanagari">
        विद्यालय छाप
      </text>
      <text x="100" y="135" fill={inkColor} fontSize="8" fontWeight="700" textAnchor="middle" fontFamily="monospace">
        {iemis ? `IEMIS: ${iemis}` : 'OFFICIAL SEAL'}
      </text>
    </svg>
  );
}

/** Official Head Teacher Designation Seal SVG (प्रधानाध्यापक छाप) */
export function HeadTeacherSeal({
  headName,
  schoolName,
  inkColor = '#1d4ed8',
  width = 160,
}: {
  headName: string;
  schoolName: string;
  inkColor?: string;
  width?: number;
}) {
  const height = Math.round(width * 0.48);
  const shortHead = (headName || 'Head Teacher').slice(0, 26);
  const shortSchool = (schoolName || 'School').slice(0, 32);

  return (
    <svg
      viewBox="0 0 220 105"
      width={width}
      height={height}
      className="select-none pointer-events-none opacity-85"
      aria-label="Head Teacher Official Seal"
    >
      <rect x="4" y="4" width="212" height="97" rx="8" fill="none" stroke={inkColor} strokeWidth="3.5" />
      <rect x="9" y="9" width="202" height="87" rx="5" fill="none" stroke={inkColor} strokeWidth="1.2" strokeDasharray="4 2" />
      <text x="110" y="34" textAnchor="middle" fill={inkColor} fontSize="14.5" fontWeight="800" className="font-devanagari">
        प्रधानाध्यापक
      </text>
      <line x1="28" y1="42" x2="192" y2="42" stroke={inkColor} strokeWidth="1.3" />
      <text x="110" y="61" textAnchor="middle" fill={inkColor} fontSize="13" fontWeight="700" className="font-devanagari">
        {shortHead}
      </text>
      <text x="110" y="79" textAnchor="middle" fill={inkColor} fontSize="9.5" fontWeight="600" className="font-devanagari">
        {shortSchool}
      </text>
      <text x="110" y="92" textAnchor="middle" fill={inkColor} fontSize="7.5" fontWeight="700" fontFamily="monospace">
        HEAD TEACHER
      </text>
    </svg>
  );
}
