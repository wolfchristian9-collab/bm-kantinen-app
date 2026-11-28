import type { JSX, SVGAttributes } from 'preact';

/** Schlanke Inline-SVG-Icons (keine externen Assets, offline verfügbar). */
type P = SVGAttributes<SVGSVGElement>;

const base = (children: JSX.Element | JSX.Element[], props: P) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width={2}
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
    {...props}
  >
    {children}
  </svg>
);

export const IconBook = (p: P) =>
  base(
    [<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />, <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />],
    p,
  );
export const IconCalendar = (p: P) =>
  base(
    [
      <rect x="3" y="4" width="18" height="18" rx="2" />,
      <path d="M16 2v4M8 2v4M3 10h18" />,
      <path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01" />,
    ],
    p,
  );
export const IconCart = (p: P) =>
  base(
    [
      <circle cx="9" cy="21" r="1" />,
      <circle cx="20" cy="21" r="1" />,
      <path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6" />,
    ],
    p,
  );
export const IconSettings = (p: P) =>
  base(
    [
      <circle cx="12" cy="12" r="3" />,
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />,
    ],
    p,
  );
export const IconPlus = (p: P) => base(<path d="M12 5v14M5 12h14" />, p);
export const IconMinus = (p: P) => base(<path d="M5 12h14" />, p);
export const IconSearch = (p: P) => base([<circle cx="11" cy="11" r="7" />, <path d="M21 21l-4.3-4.3" />], p);
export const IconChevronRight = (p: P) => base(<path d="M9 18l6-6-6-6" />, p);
export const IconChevronLeft = (p: P) => base(<path d="M15 18l-6-6 6-6" />, p);
export const IconChevronUp = (p: P) => base(<path d="M18 15l-6-6-6 6" />, p);
export const IconChevronDown = (p: P) => base(<path d="M6 9l6 6 6-6" />, p);
export const IconClose = (p: P) => base(<path d="M18 6L6 18M6 6l12 12" />, p);
export const IconCheck = (p: P) => base(<path d="M20 6L9 17l-5-5" />, { 'stroke-width': 3, ...p });
export const IconTrash = (p: P) =>
  base([<path d="M3 6h18" />, <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />, <path d="M10 11v6M14 11v6M9 6V4h6v2" />], p);
export const IconEdit = (p: P) =>
  base([<path d="M12 20h9" />, <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />], p);
export const IconCopy = (p: P) =>
  base([<rect x="9" y="9" width="13" height="13" rx="2" />, <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />], p);
export const IconShare = (p: P) =>
  base([<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />, <path d="M16 6l-4-4-4 4" />, <path d="M12 2v13" />], p);
export const IconDoc = (p: P) =>
  base(
    [<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />, <path d="M14 2v6h6M8 13h8M8 17h8M8 9h2" />],
    p,
  );
export const IconCamera = (p: P) =>
  base(
    [<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />, <circle cx="12" cy="13" r="4" />],
    p,
  );
export const IconDish = (p: P) =>
  base([<path d="M3 14h18" />, <path d="M5 14a7 7 0 0 0 14 0" />, <path d="M12 7v2M9 4.5c0 1 1 1.5 1 2.5M14 4.5c0 1 1 1.5 1 2.5" />], p);
export const IconUsers = (p: P) =>
  base(
    [
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />,
      <circle cx="9" cy="7" r="4" />,
      <path d="M23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" />,
    ],
    p,
  );
export const IconClock = (p: P) => base([<circle cx="12" cy="12" r="10" />, <path d="M12 6v6l4 2" />], p);
export const IconPlay = (p: P) => base(<path d="M6 4l14 8-14 8z" />, p);
export const IconMore = (p: P) =>
  base([<circle cx="5" cy="12" r="1" />, <circle cx="12" cy="12" r="1" />, <circle cx="19" cy="12" r="1" />], { 'stroke-width': 3, ...p });
export const IconMove = (p: P) => base([<path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20" />], p);
export const IconWarning = (p: P) =>
  base([<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />, <path d="M12 9v4M12 17h.01" />], p);
export const IconInfo = (p: P) => base([<circle cx="12" cy="12" r="10" />, <path d="M12 16v-4M12 8h.01" />], p);
export const IconDownload = (p: P) =>
  base([<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />, <path d="M7 10l5 5 5-5M12 15V3" />], p);
export const IconUpload = (p: P) =>
  base([<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />, <path d="M17 8l-5-5-5 5M12 3v12" />], p);
export const IconList = (p: P) => base(<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />, p);
export const IconGrid = (p: P) =>
  base(
    [
      <rect x="3" y="3" width="7" height="7" rx="1" />,
      <rect x="14" y="3" width="7" height="7" rx="1" />,
      <rect x="3" y="14" width="7" height="7" rx="1" />,
      <rect x="14" y="14" width="7" height="7" rx="1" />,
    ],
    p,
  );
export const IconBox = (p: P) =>
  base(
    [<path d="M21 16V8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.7z" />, <path d="M3.3 7L12 12l8.7-5M12 22V12" />],
    p,
  );
export const IconStar = (p: P) =>
  base(<path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" />, p);
export const IconCheckCircle = (p: P) => base([<circle cx="12" cy="12" r="10" />, <path d="M8 12.5l2.7 2.7L16.5 9.5" />], p);
export const IconHistory = (p: P) => base([<path d="M3 12a9 9 0 1 0 3-6.7L3 8" />, <path d="M3 3v5h5M12 7v5l3 2" />], p);
export const IconChecklist = (p: P) =>
  base([<path d="M10 6h11M10 12h11M10 18h11" />, <path d="M3 6l1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17" />], p);
