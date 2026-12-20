
"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  videos: string[];
  label: string;
};

export default function PageCinematicBackground({
  videos,
  label,
}: Props) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [previousIndex, setPreviousIndex] = useState<number | null>(null);
  const activeIndexRef = useRef(0);

  useEffect(() => {
    if (videos.length < 2) return;

    const interval = window.setInterval(() => {
      const current = activeIndexRef.current;
      const next = (current + 1) % videos.length;

      setPreviousIndex(current);
      setActiveIndex(next);
      activeIndexRef.current = next;
    }, 12000);

    return () => window.clearInterval(interval);
  }, [videos.length]);

  useEffect(() => {
    if (previousIndex === null) return;

    const timer = window.setTimeout(() => {
      setPreviousIndex(null);
    }, 2300);

    return () => window.clearTimeout(timer);
  }, [previousIndex]);

  if (videos.length === 0) return null;

  return (
    <div className="page-cinematic-background" aria-hidden="true">
      {previousIndex !== null && (
        <video
          key={`previous-${previousIndex}`}
          className="page-cinematic-video page-cinematic-leaving"
          src={videos[previousIndex]}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
        />
      )}

      <video
        key={`active-${activeIndex}`}
        className="page-cinematic-video page-cinematic-active"
        src={videos[activeIndex]}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
      />

      <div className="page-cinematic-overlay" />

      <span className="page-cinematic-label">
        {label}
      </span>
    </div>
  );
}
