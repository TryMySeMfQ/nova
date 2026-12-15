"use client";

import rough from "roughjs";
import { useEffect, useRef, useState } from "react";

type RoughBoxProps = {
  children: React.ReactNode;
  /** Keeps the same hand-drawn wobble across re-renders of the same card. */
  seed: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  roughness?: number;
  rotate?: number;
  className?: string;
  style?: React.CSSProperties;
};

/**
 * Draws a hand-drawn (Excalidraw-style) rectangle behind its children, sized to match the
 * rendered content via ResizeObserver. Only used on the tasks workspace board: an explicit,
 * scoped exception to the calm "trabalho" register (D-99), not the Nova design system.
 */
export function RoughBox({
  children,
  seed,
  fill = "#FFFFFF",
  stroke = "#101326",
  strokeWidth = 1.75,
  roughness = 2,
  rotate = 0,
  className,
  style,
}: RoughBoxProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (box) setSize({ width: box.width, height: box.height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || size.width < 4 || size.height < 4) return;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const rc = rough.svg(svg);
    const pad = strokeWidth + 1;
    const node = rc.rectangle(pad, pad, size.width - pad * 2, size.height - pad * 2, {
      stroke,
      strokeWidth,
      roughness,
      fill,
      fillStyle: "solid",
      seed,
    });
    svg.appendChild(node);
  }, [size, stroke, fill, strokeWidth, roughness, seed]);

  return (
    <div
      ref={wrapperRef}
      className={className}
      style={{ position: "relative", transform: rotate ? `rotate(${rotate}deg)` : undefined, ...style }}
    >
      <svg
        ref={svgRef}
        width={size.width}
        height={size.height}
        aria-hidden="true"
        style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "visible" }}
      />
      <div style={{ position: "relative" }}>{children}</div>
    </div>
  );
}
