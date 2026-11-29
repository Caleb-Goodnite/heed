const base = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

export const SearchIcon = () => (
  <svg viewBox="0 0 24 24" {...base}><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 20 20" /></svg>
);
export const SettingsIcon = () => (
  <svg viewBox="0 0 24 24" {...base}><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></svg>
);
export const PlusIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" {...base} strokeWidth={2}><path d="M12 5v14M5 12h14" /></svg>
);
