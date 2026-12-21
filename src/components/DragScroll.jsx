import React, { useEffect, useRef } from "react";

// A scroll area that can be pulled with the mouse (press and drag): the sheet / table moves left and right (and up and down) without
// reaching for the scroll bar at the bottom. Buttons, links and form fields keep working; a drag never counts as a click; touch screens keep their own scrolling.
//   axis = "x"    -> horizontal only      axis = "both" -> both directions
export default function DragScroll({ axis = "both", className = "", children, ...rest }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let s = null;
    const move = (e) => {
      if (!s) return;
      const dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (!s.moved) {
        if (Math.hypot(dx, dy) < 5) return;
        s.moved = true;
        el.classList.add("is-dragging");
        document.documentElement.classList.add("dragging-hand");   // the closed-hand cursor everywhere, even when the pointer leaves the sheet
        window.getSelection?.()?.removeAllRanges();
      }
      el.scrollLeft = s.left - dx;
      if (axis === "both") el.scrollTop = s.top - dy;
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      el.classList.remove("is-dragging");
      document.documentElement.classList.remove("dragging-hand");
      if (s?.moved) {                       // swallow the click that ends the drag
        const stop = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
        el.addEventListener("click", stop, { capture: true, once: true });
        setTimeout(() => el.removeEventListener("click", stop, true), 0);
      }
      s = null;
    };
    const down = (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      if (e.target.closest("input, select, textarea, [data-nodrag]")) return;   // a press on a button or link can still start a drag: a plain click on it keeps working (a drag never counts as a click)
      const can = el.scrollWidth > el.clientWidth + 1 || (axis === "both" && el.scrollHeight > el.clientHeight + 1);
      if (!can) return;
      s = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop, moved: false };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
    };
    el.addEventListener("pointerdown", down);
    return () => { el.removeEventListener("pointerdown", down); up(); };
  }, [axis]);
  return <div ref={ref} className={`drag-scroll ${className}`} {...rest}>{children}</div>;
}
