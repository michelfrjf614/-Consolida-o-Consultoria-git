/* Ícones SVG do módulo Consultor, copiados da V6_23. */
const nav = { width: 20, height: 20, viewBox: "0 0 20 20", fill: "none", stroke: "currentColor", strokeWidth: 1.5, "aria-hidden": true } as const;

export const NAV_ICON: Record<string, React.ReactElement> = {
  inicio: (
    <svg {...nav}>
      <path d="M3.5 9 10 3.5 16.5 9v7a1 1 0 0 1-1 1h-3.5v-4.5h-4V17H4.5a1 1 0 0 1-1-1z" strokeLinejoin="round" />
    </svg>
  ),
  nova: (
    <svg {...nav}>
      <circle cx="10" cy="10" r="7" />
      <path d="M10 6.8v6.4M6.8 10h6.4" strokeLinecap="round" />
    </svg>
  ),
  casos: (
    <svg {...nav}>
      <path d="M2.8 6V15a1.2 1.2 0 0 0 1.2 1.2h12A1.2 1.2 0 0 0 17.2 15V7.6a1.2 1.2 0 0 0-1.2-1.2H9.8L8.2 4.4H4A1.2 1.2 0 0 0 2.8 5.6" strokeLinejoin="round" />
    </svg>
  ),
  caso: (
    <svg {...nav}>
      <circle cx="10" cy="7.2" r="3" />
      <path d="M4.5 16.5a5.5 5.5 0 0 1 11 0" strokeLinecap="round" />
    </svg>
  ),
  guias: (
    <svg {...nav}>
      <path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H16v11.5H5.5A1.5 1.5 0 0 0 4 16zM4 16a1.5 1.5 0 0 0 1.5 1.5H16" strokeLinejoin="round" />
    </svg>
  ),
  automacoes: (
    <svg {...nav}>
      <path d="M11 2.8 4.8 11h4.6l-.8 6.2L15 9h-4.6z" strokeLinejoin="round" />
    </svg>
  ),
};

export const IcHelp = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
    <circle cx="10" cy="10" r="7.5" />
    <path d="M7.9 7.6a2.2 2.2 0 1 1 3 2.1c-.6.3-.9.8-.9 1.4v.3" strokeLinecap="round" />
    <circle cx="10" cy="14" r=".6" fill="currentColor" />
  </svg>
);

export const XpLogo = () => (
  <svg viewBox="0 0 40 40" aria-hidden="true">
    <rect width="40" height="40" rx="8" fill="#111" />
    <text x="39" y="36" textAnchor="end" fontFamily="Arial Black,Arial,Helvetica,sans-serif" fontWeight="900" fontSize="19" letterSpacing="-1.5" fill="#fff">
      XP
    </text>
  </svg>
);

export const IcStar = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <path d="m8 1.8 1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
  </svg>
);

export const IcSearch = ({ s = 16 }: { s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
    <circle cx="7" cy="7" r="5" />
    <path d="m11 11 3.5 3.5" strokeLinecap="round" />
  </svg>
);

export const IcBurger = () => (
  <svg width="18" height="18" viewBox="0 0 18 18">
    <path d="M2 4h14M2 9h14M2 14h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const IcChevron = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6">
    <path d="m2.5 4.5 3.5 3.5 3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const IcBell = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5">
    <path d="M4.5 12.5V8a4.5 4.5 0 0 1 9 0v4.5l1.2 1.5H3.3z" strokeLinejoin="round" />
    <path d="M7.3 15.5a1.8 1.8 0 0 0 3.4 0" strokeLinecap="round" />
  </svg>
);

export const IcChat = () => (
  <svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.7">
    <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h9A2.5 2.5 0 0 1 18 5.5v7a2.5 2.5 0 0 1-2.5 2.5H9l-4 3.5V15a2.5 2.5 0 0 1-1-2z" strokeLinejoin="round" />
  </svg>
);

export const IcDoc = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
    <rect x="3" y="2" width="10" height="12" rx="2" />
    <path d="M5.5 6h5M5.5 9h5" strokeLinecap="round" />
  </svg>
);
