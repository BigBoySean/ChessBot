import type { ReactNode } from 'react';

export type IconName =
  | 'first'
  | 'prev'
  | 'next'
  | 'last'
  | 'undo'
  | 'redo'
  | 'flip'
  | 'plus'
  | 'flag'
  | 'draw'
  | 'copy'
  | 'download'
  | 'upload'
  | 'sound-on'
  | 'sound-off'
  | 'sliders'
  | 'hash'
  | 'pawn'
  | 'play'
  | 'pause';

const PATHS: Record<IconName, ReactNode> = {
  first: (
    <>
      <path d="M11 17l-5-5 5-5" />
      <path d="M18 17l-5-5 5-5" />
    </>
  ),
  prev: <path d="M15 18l-6-6 6-6" />,
  next: <path d="M9 18l6-6-6-6" />,
  last: (
    <>
      <path d="M13 17l5-5-5-5" />
      <path d="M6 17l5-5-5-5" />
    </>
  ),
  undo: (
    <>
      <path d="M3 7v6h6" />
      <path d="M3.5 13a9 9 0 1 0 2.1-9.4L3 7" />
    </>
  ),
  redo: (
    <>
      <path d="M21 7v6h-6" />
      <path d="M20.5 13a9 9 0 1 1-2.1-9.4L21 7" />
    </>
  ),
  flip: (
    <>
      <path d="M17 2l4 4-4 4" />
      <path d="M3 11V9a4 4 0 0 1 4-4h14" />
      <path d="M7 22l-4-4 4-4" />
      <path d="M21 13v2a4 4 0 0 1-4 4H3" />
    </>
  ),
  plus: (
    <>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </>
  ),
  flag: (
    <>
      <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
      <path d="M4 22v-7" />
    </>
  ),
  draw: (
    <>
      <path d="M5 9h14" />
      <path d="M5 15h14" />
    </>
  ),
  copy: (
    <>
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </>
  ),
  download: (
    <>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <path d="M7 10l5 5 5-5" />
      <path d="M12 15V3" />
    </>
  ),
  upload: (
    <>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <path d="M17 8l-5-5-5 5" />
      <path d="M12 3v12" />
    </>
  ),
  'sound-on': (
    <>
      <path d="M11 5L6 9H2v6h4l5 4z" />
      <path d="M19 5a10 10 0 0 1 0 14" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
    </>
  ),
  'sound-off': (
    <>
      <path d="M11 5L6 9H2v6h4l5 4z" />
      <path d="M22 9l-6 6" />
      <path d="M16 9l6 6" />
    </>
  ),
  sliders: (
    <>
      <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3" />
      <path d="M1 14h6M9 8h6M17 16h6" />
    </>
  ),
  hash: (
    <>
      <path d="M4 9h16M4 15h16M10 3L8 21M16 3l-2 18" />
    </>
  ),
  pawn: (
    <path d="M12 3a3 3 0 0 0-1.7 5.5C8.9 9.3 8 10.8 8 12.5c0 1 .4 1.9 1 2.5-.9 1-1.5 2.4-1.5 4V20h9v-1c0-1.6-.6-3-1.5-4 .6-.6 1-1.5 1-2.5 0-1.7-.9-3.2-2.3-4A3 3 0 0 0 12 3z" />
  ),
  play: <path d="M8 5v14l11-7z" fill="currentColor" stroke="none" />,
  pause: (
    <>
      <rect x="6" y="5" width="4" height="14" fill="currentColor" stroke="none" />
      <rect x="14" y="5" width="4" height="14" fill="currentColor" stroke="none" />
    </>
  ),
};

interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
}

export function Icon({ name, size = 18, className }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}
