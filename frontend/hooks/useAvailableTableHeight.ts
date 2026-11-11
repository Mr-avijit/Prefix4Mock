"use client";

import { useState, useEffect, useRef, useCallback } from "react";

interface UseAvailableTableHeightOptions {
  rowHeight?: number; // Average row height in px (default 48px)
  headerHeight?: number; // Table header row height in px (default 34px)
  footerHeight?: number; // Pagination footer height in px (default 40px)
  minRows?: number; // Minimum page size (default 5)
  maxRows?: number; // Maximum page size (default 15)
  buffer?: number; // Bottom spacing/breathing room in px (default 28px)
}

export function useAvailableTableHeight({
  rowHeight = 48,
  headerHeight = 34,
  footerHeight = 40,
  minRows = 5,
  maxRows = 15,
  buffer = 28,
}: UseAvailableTableHeightOptions = {}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pageSize, setPageSize] = useState<number>(10);
  const [tableHeight, setTableHeight] = useState<number | undefined>(undefined);
  const isManualRef = useRef<boolean>(false);

  const calculatePageSize = useCallback(() => {
    if (!containerRef.current || typeof window === "undefined") return;

    const rect = containerRef.current.getBoundingClientRect();
    const windowHeight = window.innerHeight;
    const scrollY = window.scrollY || 0;
    const offsetTop = rect.top + scrollY;

    // Available space from table top to bottom of screen (absolute viewport constraint)
    const availableVerticalSpace = windowHeight - offsetTop - buffer;

    // Remaining space for row body after header and pagination footer
    const bodyHeight = availableVerticalSpace - headerHeight - footerHeight;

    if (bodyHeight > 0) {
      const calculatedRows = Math.floor(bodyHeight / rowHeight);
      const clampedRows = Math.min(maxRows, Math.max(minRows, calculatedRows));
      if (!isManualRef.current) {
        setPageSize(clampedRows);
      }

      // Exact table height calculation to keep pagination pinned cleanly
      const effectiveRows = isManualRef.current ? pageSize : clampedRows;
      const exactHeight = headerHeight + effectiveRows * rowHeight + footerHeight;
      setTableHeight(exactHeight);
    } else {
      if (!isManualRef.current) {
        setPageSize(minRows);
      }
      setTableHeight(headerHeight + minRows * rowHeight + footerHeight);
    }
  }, [rowHeight, headerHeight, footerHeight, minRows, maxRows, buffer, pageSize]);

  const handleManualPageSizeChange = useCallback((newSize: number) => {
    isManualRef.current = true;
    setPageSize(newSize);
  }, []);

  useEffect(() => {
    calculatePageSize();

    // ResizeObserver tracks container layout and window resize
    const observer = new ResizeObserver(() => {
      calculatePageSize();
    });

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    const onResize = () => {
      isManualRef.current = false; // Reset manual override on window resize to ensure zero scroll
      calculatePageSize();
    };

    window.addEventListener("resize", onResize);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", onResize);
    };
  }, [calculatePageSize]);

  return {
    containerRef,
    pageSize,
    tableHeight,
    setPageSize: handleManualPageSizeChange,
    recalculate: calculatePageSize,
  };
}
