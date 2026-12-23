import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function base({ size = 20, ...props }: IconProps): SVGProps<SVGSVGElement> {
  return {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    ...props,
  };
}

export const Icons = {
  origami: (p: IconProps) => <svg {...base(p)} fill="none" stroke="none"><path d="m2 4 10 6v11L2 15Z" fill="currentColor"/><path d="m12 10 10-6v11l-10 6Z" fill="currentColor" opacity=".75"/><path d="m2 4 10 6-6 4Z" fill="#fff" opacity=".24"/></svg>,
  sun: (p: IconProps) => <svg {...base(p)}><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/></svg>,
  moon: (p: IconProps) => <svg {...base(p)}><path d="M20 14a8 8 0 0 1-10-10 8.5 8.5 0 1 0 10 10Z"/></svg>,
  rotate: (p: IconProps) => <svg {...base(p)}><path d="M4 10a8 8 0 1 1 1 7M4 4v6h6" /></svg>,
  numbers: (p: IconProps) => <svg {...base(p)}><path d="m9 3-2 18M17 3l-2 18M3 9h18M2 15h18" /></svg>,
  watermark: (p: IconProps) => <svg {...base(p)}><path d="M12 3c-2 4-7 8-7 12a7 7 0 0 0 14 0c0-4-5-8-7-12Z" /><path d="m8 15 3 3 5-6" /></svg>,
  crop: (p: IconProps) => <svg {...base(p)}><path d="M6 3v15h15M3 6h15v15" /></svg>,
  table: (p: IconProps) => <svg {...base(p)}><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18M9 9v11M15 9v11"/></svg>,
  presentation: (p: IconProps) => <svg {...base(p)}><path d="M3 4h18M5 4v12h14V4M12 16v5M8 21l4-5 4 5M8 8h8M8 11h5"/></svg>,
  text: (p: IconProps) => <svg {...base(p)}><path d="M4 5h16M12 5v15M8 20h8M4 8V5M20 8V5"/></svg>,
  code: (p: IconProps) => <svg {...base(p)}><path d="m8 6-6 6 6 6M16 6l6 6-6 6M14 3l-4 18"/></svg>,
  lock: (p: IconProps) => <svg {...base(p)}><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg>,
  unlock: (p: IconProps) => <svg {...base(p)}><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 7-3M12 14v3"/></svg>,
  redact: (p: IconProps) => <svg {...base(p)}><path d="M4 5h16M4 19h16"/><rect x="3" y="9" width="18" height="6" fill="currentColor" stroke="none"/></svg>,
  compare: (p: IconProps) => <svg {...base(p)}><path d="M12 3v18M8 6H3v12h5M16 6h5v12h-5M6 10h2M16 14h2"/></svg>,
  scan: (p: IconProps) => <svg {...base(p)}><path d="M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5M2 12h20M8 7h8M8 17h8"/></svg>,
  repair: (p: IconProps) => <svg {...base(p)}><path d="m14 6 4 4M4 20l9-9a5 5 0 0 0 7-6l-4 4-3-3 4-4a5 5 0 0 0-6 7l-9 9z"/></svg>,
  layers: (p: IconProps) => <svg {...base(p)}><path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/></svg>,
  form: (p: IconProps) => <svg {...base(p)}><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 12h3M8 17h3M15 11v2M15 16v2"/></svg>,
  star: (p: IconProps) => <svg {...base(p)}><path d="m12 3 2.8 5.6 6.2.9-4.5 4.4 1.1 6.1-5.6-2.9L6.4 20l1.1-6.1L3 9.5l6.2-.9z"/></svg>,
  settings: (p: IconProps) => <svg {...base(p)}><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3" fill="var(--bg-elevated)"/><circle cx="15" cy="17" r="3" fill="var(--bg-elevated)"/></svg>,
  download: (p: IconProps) => <svg {...base(p)}><path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/></svg>,
  alert: (p: IconProps) => <svg {...base(p)}><circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/></svg>,
  plus: (p: IconProps) => <svg {...base(p)}><path d="M12 5v14M5 12h14"/></svg>,
  home: (p: IconProps) => (
    <svg {...base(p)}>
      <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z" />
    </svg>
  ),
  merge: (p: IconProps) => (
    <svg {...base(p)}>
      <rect x="3" y="6" width="8" height="12" rx="1.5" />
      <rect x="13" y="6" width="8" height="12" rx="1.5" />
    </svg>
  ),
  split: (p: IconProps) => (
    <svg {...base(p)}>
      <circle cx="6" cy="7" r="2.2" />
      <circle cx="6" cy="17" r="2.2" />
      <path d="M8 7h4a4 4 0 0 1 4 4v2a4 4 0 0 1-4 4H8" />
      <path d="M15 12h5M17.5 9.5 20 12l-2.5 2.5" />
    </svg>
  ),
  compress: (p: IconProps) => (
    <svg {...base(p)}>
      <path d="M8 4h8M8 20h8M5 9l3-3 3 3M8 6v6M19 15l-3 3-3-3M16 18v-6" />
    </svg>
  ),
  word: (p: IconProps) => (
    <svg {...base(p)}>
      <path d="M5 6.5 8.2 18h1.7l2.1-7.2L14.1 18h1.7L19 6.5" />
    </svg>
  ),
  image: (p: IconProps) => (
    <svg {...base(p)}>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <circle cx="8.5" cy="9.5" r="1.4" />
      <path d="m4 16 4.5-4 3.2 3.2L15 12l5 5" />
    </svg>
  ),
  sign: (p: IconProps) => (
    <svg {...base(p)}>
      <path d="M4 17.5c2.2-4 3.4-6.2 4.2-6.2 1.6 0 .4 6.2 2.4 6.2 1.3 0 1.8-3 3-5.2.8 1.6 2 3.6 3.6 3.6 1.2 0 2-.9 2.8-2.4" />
      <path d="M14 5.5 16.5 8 20 4" />
    </svg>
  ),
  edit: (p: IconProps) => (
    <svg {...base(p)}>
      <path d="M13.5 6.5 17.5 10.5 8 20H4v-4z" />
      <path d="M12 8 16 12" />
    </svg>
  ),
  organize: (p: IconProps) => (
    <svg {...base(p)}>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </svg>
  ),
  clock: (p: IconProps) => (
    <svg {...base(p)}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v4.5l3 2" />
    </svg>
  ),
  cloud: (p: IconProps) => (
    <svg {...base(p)}>
      <path d="M7 17.5h10a3.5 3.5 0 0 0 .4-7 5 5 0 0 0-9.6-1.2A3.5 3.5 0 0 0 7 17.5z" />
    </svg>
  ),
  users: (p: IconProps) => (
    <svg {...base(p)}>
      <circle cx="9" cy="9" r="3" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
      <circle cx="17" cy="9.5" r="2.2" />
      <path d="M16 14.2a4.5 4.5 0 0 1 4.5 4.3" />
    </svg>
  ),
  search: (p: IconProps) => (
    <svg {...base(p)}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </svg>
  ),
  bell: (p: IconProps) => (
    <svg {...base(p)}>
      <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" />
      <path d="M10 18.5a2 2 0 0 0 4 0" />
    </svg>
  ),
  bolt: (p: IconProps) => (
    <svg {...base(p)}>
      <path d="M13 3 5 13h6l-1 8 8-11h-6z" />
    </svg>
  ),
  upload: (p: IconProps) => (
    <svg {...base(p)}>
      <path d="M12 16V6" />
      <path d="m8 9 4-4 4 4" />
      <path d="M5 19h14" />
    </svg>
  ),
  arrow: (p: IconProps) => (
    <svg {...base(p)}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  ),
  chevron: (p: IconProps) => (
    <svg {...base(p)}>
      <path d="m9 6 6 6-6 6" />
    </svg>
  ),
  check: (p: IconProps) => (
    <svg {...base(p)}>
      <circle cx="12" cy="12" r="8" />
      <path d="m8.5 12 2.5 2.5 4.5-5" />
    </svg>
  ),
  file: (p: IconProps) => (
    <svg {...base(p)}>
      <path d="M7 3.5h7l5 5V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z" />
      <path d="M14 3.5V9h5" />
    </svg>
  ),
  folder: (p: IconProps) => (
    <svg {...base(p)}>
      <path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2h8a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5z" />
    </svg>
  ),
  crown: (p: IconProps) => (
    <svg {...base(p)}>
      <path d="m3.5 16 2-9 4 4 2.5-5 2.5 5 4-4 2 9z" />
      <path d="M5 19h14" />
    </svg>
  ),
  chat: (p: IconProps) => (
    <svg {...base(p)}>
      <path d="M5 16.5 3.5 20 8 18a8 8 0 1 0-3-1.5z" />
    </svg>
  ),
  close: (p: IconProps) => (
    <svg {...base(p)}>
      <path d="m7 7 10 10M17 7 7 17" />
    </svg>
  ),
  more: (p: IconProps) => (
    <svg {...base(p)}>
      <circle cx="6" cy="12" r="1" fill="currentColor" />
      <circle cx="12" cy="12" r="1" fill="currentColor" />
      <circle cx="18" cy="12" r="1" fill="currentColor" />
    </svg>
  ),
  spinner: (p: IconProps) => (
    <svg {...base(p)}>
      <path d="M12 4a8 8 0 1 1-7.5 5" />
    </svg>
  ),
};

export type IconName = keyof typeof Icons;
