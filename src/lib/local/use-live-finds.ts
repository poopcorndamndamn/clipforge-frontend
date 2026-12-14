"use client";

import { type RefObject, useEffect, useState } from "react";
import { type FrameFinds, bootFrameDetector } from "./faces";

export type LiveStatus = "off" | "loading" | "on" | "unavailable";

/**
 * While `enabled`, keeps looking at the video's current picture (people, faces, things) and returns what it found, so the editor
 * can draw boxes on it. It looks again as soon as the last look is done, after a seek, and when playback starts; it stops while the
 * tab is hidden and when switched off, and then frees both models.
 */
export function useLiveFinds(video: RefObject<HTMLVideoElement | null>, enabled: boolean): { finds: FrameFinds | null; status: LiveStatus } {
  const [finds, setFinds] = useState<FrameFinds | null>(null);
  const [status, setStatus] = useState<LiveStatus>("off");

  useEffect(() => {
    if (!enabled) {
      setStatus("off");
      setFinds(null);
      return;
    }
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let detector: Awaited<ReturnType<typeof bootFrameDetector>> | null = null;
    let looking = false;
    setStatus("loading");

    const loop = async () => {
      const v = video.current;
      if (!alive || !detector || !v || looking) return;
      if (document.hidden || v.readyState < 2) {
        timer = setTimeout(() => void loop(), 600);
        return;
      }
      looking = true;
      try {
        const out = await detector.look(v);
        if (alive) setFinds(out);
      } catch (e) {
        if (alive) console.warn("Live detection stopped:", e);
        if (alive) setStatus("unavailable");
        alive = false;
        return;
      } finally {
        looking = false;
      }
      if (alive) timer = setTimeout(() => void loop(), 150);
    };
    const kick = () => {
      clearTimeout(timer);
      void loop();
    };

    void bootFrameDetector().then(
      (d) => {
        if (!alive) return d.dispose();
        detector = d;
        setStatus("on");
        const v = video.current;
        v?.addEventListener("seeked", kick);
        v?.addEventListener("loadeddata", kick);
        void loop();
      },
      (e: unknown) => {
        console.warn("Live detection unavailable:", e);
        if (alive) setStatus("unavailable");
      },
    );

    const el = video.current;
    return () => {
      alive = false;
      clearTimeout(timer);
      el?.removeEventListener("seeked", kick);
      el?.removeEventListener("loadeddata", kick);
      detector?.dispose();
      setFinds(null);
    };
  }, [enabled, video]);

  return { finds, status };
}
