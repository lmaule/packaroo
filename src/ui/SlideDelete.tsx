import { useState } from "react";
import type { ReactNode } from "react";

/**
 * A row whose Delete button slides in from the right when the pointer is over the row's
 * right-hand edge (or the button has keyboard focus). The rest of the row stays interactive.
 * The button is always in the DOM, so it stays reachable by keyboard and screen readers.
 */
export function SlideDelete({ label, onDelete, children, className = "" }: { label: string; onDelete: () => void; children: ReactNode; className?: string }) {
  const [edge, setEdge] = useState(false);
  const [focus, setFocus] = useState(false);
  const open = edge || focus;
  return (
    <div className={`relative overflow-hidden rounded-lg bg-inherit ${className}`}>
      <div className={`bg-inherit transition-transform duration-200 ease-out motion-reduce:transition-none ${open ? "-translate-x-[76px]" : ""}`}>
        {children}
      </div>
      {/* Hover zone: a narrow strip that widens to the button's width once open. */}
      <div className={`absolute inset-y-0 right-0 ${open ? "w-[76px]" : "w-10"}`} onMouseEnter={() => setEdge(true)} onMouseLeave={() => setEdge(false)}>
        <button type="button" aria-label={label} onClick={onDelete} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
          className={`h-full w-[76px] rounded-r-lg bg-[#b42318] text-[13px] font-bold text-white transition-transform duration-200 ease-out motion-reduce:transition-none ${open ? "" : "translate-x-full"}`}>
          Delete
        </button>
      </div>
    </div>
  );
}
