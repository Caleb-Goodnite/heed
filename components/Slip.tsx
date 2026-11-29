"use client";
import { useEffect, useRef } from "react";

/** A slip of paper that slides over the page. Native <dialog> for focus trapping and Esc. */
export function Slip({ label, onClose, top, children }: { label: string; onClose: () => void; top?: boolean; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal(); // no close() on cleanup: it would fire onClose; unmounting removes the dialog anyway
  }, []);
  return (
    <dialog
      ref={ref}
      className={`slip${top ? " top" : ""}`}
      aria-label={label}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="slip-in">{children}</div>
    </dialog>
  );
}
