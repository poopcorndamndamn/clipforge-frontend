"use client";

import { useEffect, useRef } from "react";
import { watchForHelper } from "./helper-setup";

/** While `active`, keeps looking for the helper and calls the latest `onFound` once it answers. Stops on unmount too. */
export function useHelperWatch(active: boolean, onFound: () => void): void {
  const latest = useRef(onFound);
  useEffect(() => {
    latest.current = onFound;
  });
  useEffect(() => {
    if (!active) return;
    return watchForHelper(() => latest.current());
  }, [active]);
}
