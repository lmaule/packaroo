import type { PackingIcon as IconName } from "../domain/extras";

const PATHS: Record<IconName, React.ReactNode> = {
  clothing: <path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z" />,
  toiletries: <path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z" />,
  essentials: (<><rect x="2" y="5" width="20" height="14" rx="2" /><circle cx="8" cy="12" r="2" /><path d="M14 10h4M14 14h4" /></>),
  electronics: <path d="M13 2 3 14h9l-1 8 10-12h-9z" />,
  health: (<><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M12 11v5M9.5 13.5h5M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /></>),
  extras: <path d="M6 8a6 6 0 0 1 12 0v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2zM9 22v-6h6v6" />,
  beach: <path d="M12 2v20M3 12a9 9 0 0 1 18 0zM8 22h8" />,
  outdoors: <path d="m3 20 6-11 4 7 3-4 5 8zM17 6a1.5 1.5 0 1 0 0 .01" />,
};

/** Decorative line icon for a packing category; the category name next to it carries the meaning. */
export function PackingIcon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}
