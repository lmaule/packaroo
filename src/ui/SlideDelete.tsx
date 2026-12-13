import type { ReactNode } from "react";

/**
 * A row whose Delete button slides in from the right on hover or keyboard focus.
 * The button is always in the DOM (so it stays reachable by keyboard and screen readers).
 */
export function SlideDelete({ label, onDelete, children, className = "" }: { label: string; onDelete: () => void; children: ReactNode; className?: string }) {
  return (
    <div className={`group/slide relative overflow-hidden rounded-lg bg-inherit ${className}`}>
      <div className="bg-inherit transition-transform duration-200 ease-out motion-reduce:transition-none group-hover/slide:-translate-x-[76px] group-focus-within/slide:-translate-x-[76px]">
        {children}
      </div>
      <button type="button" aria-label={label} onClick={onDelete} tabIndex={0}
        className="absolute inset-y-0 right-0 w-[76px] translate-x-full rounded-r-lg bg-[#b42318] text-[13px] font-bold text-white transition-transform duration-200 ease-out motion-reduce:transition-none group-hover/slide:translate-x-0 group-focus-within/slide:translate-x-0 focus-visible:translate-x-0">
        Delete
      </button>
    </div>
  );
}
