import { useState, useEffect, useRef, useCallback } from "react";

interface UseAvailableTableHeightOptions {
  rowHeight?: number;
  headerHeight?: number;
  footerHeight?: number;
  paginationHeight?: number;
  minRows?: number;
  maxRows?: number;
  defaultRows?: number;
  buffer?: number;
}

/**
 * Tracks the available vertical space for desktop session tables while keeping
 * the default rows-per-page aligned cleanly at 10 (and preserving user selection).
 */
export function useAvailableTableHeight({
  minRows = 5,
  maxRows = 20,
  defaultRows = 10,
  buffer = 24,
}: UseAvailableTableHeightOptions = {}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [pageSize, setPageSizeState] = useState<number>(defaultRows);
  const [tableHeight, setTableHeight] = useState<number | null>(null);

  const calculateLayout = useCallback(() => {
    if (!containerRef.current || typeof window === "undefined") return;
    const rect = containerRef.current.getBoundingClientRect();
    const available = Math.max(260, Math.floor(window.innerHeight - rect.top - buffer));
    setTableHeight(available);
  }, [buffer]);

  const setPageSize = useCallback(
    (nextSize: number) => {
      const clamped = Math.max(minRows, Math.min(maxRows, nextSize));
      setPageSizeState(clamped);
    },
    [minRows, maxRows]
  );

  useEffect(() => {
    calculateLayout();

    const observer = new ResizeObserver(() => {
      calculateLayout();
    });

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    window.addEventListener("resize", calculateLayout);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", calculateLayout);
    };
  }, [calculateLayout]);

  return {
    containerRef,
    pageSize,
    setPageSize,
    tableHeight,
  };
}
