
"use client";

import { useEffect, useRef, useState } from "react";

const scenes = [
  {
    id: "business-planning",
    video: "/home-videos-optimized/business-planning.mp4",
    label: "BUSINESS PLANNING & OPPORTUNITIES",
  },
  {
    id: "team-collaboration",
    video: "/home-videos-optimized/team-collaboration.mp4",
    label: "CLIENTS & FREELANCERS",
  },
  {
    id: "project-execution",
    video: "/home-videos-optimized/project-execution.mp4",
    label: "PROJECTS & PROFESSIONAL SKILLS",
  },
  {
    id: "partnerships",
    video: "/home-videos-optimized/partnerships.mp4",
    label: "BUILDING SUCCESSFUL PARTNERSHIPS",
  },
];

const CROSSFADE_DURATION = 2200;

export default function HomeCinematicBackground() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [previousIndex, setPreviousIndex] = useState<number | null>(null);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  const activeVideoRef = useRef<HTMLVideoElement>(null);

  const activeScene = scenes[activeIndex];
  const nextScene = scenes[(activeIndex + 1) % scenes.length];

  // Pause and resume the actual video playback.
  useEffect(() => {
    const video = activeVideoRef.current;

    if (!video) return;

    if (isPaused) {
      video.pause();
    } else {
      video.play().catch(() => {
        // Browser autoplay restrictions may prevent playback.
      });
    }
  }, [isPaused, activeIndex]);

  // Remove the outgoing video after the crossfade.
  useEffect(() => {
    if (!isTransitioning) return;

    const timer = window.setTimeout(() => {
      setIsTransitioning(false);
      setPreviousIndex(null);
    }, CROSSFADE_DURATION);

    return () => window.clearTimeout(timer);
  }, [isTransitioning]);

  // Move to the next video only when the current one finishes.
  const handleVideoEnded = () => {
    if (isTransitioning) return;

    setPreviousIndex(activeIndex);
    setActiveIndex((current) => (current + 1) % scenes.length);
    setIsTransitioning(true);
  };

  return (
    <div className="home-cinematic-background">

      {previousIndex !== null && isTransitioning && (
        <video
          key={`previous-${scenes[previousIndex].id}`}
          className="home-cinematic-video home-cinematic-leaving"
          src={scenes[previousIndex].video}
          autoPlay
          muted
          playsInline
          preload="auto"
          aria-hidden="true"
        />
      )}

      <video
        ref={activeVideoRef}
        key={`current-${activeScene.id}`}
        className={`home-cinematic-video ${
          isTransitioning
            ? "home-cinematic-entering"
            : "home-cinematic-current"
        }`}
        src={activeScene.video}
        autoPlay
        muted
        playsInline
        preload="auto"
        onEnded={handleVideoEnded}
        aria-hidden="true"
      />

      <video
        key={`preload-${nextScene.id}`}
        className="home-cinematic-preloader"
        src={nextScene.video}
        muted
        playsInline
        preload="auto"
        aria-hidden="true"
      />

      <div className="home-cinematic-overlay" />

      <div className="home-cinematic-category">
        <span className="home-cinematic-pulse" />

        <span key={activeScene.id} className="home-cinematic-label">
          {activeScene.label}
        </span>

        <button
          type="button"
          className="home-cinematic-pause"
          onClick={() => setIsPaused((paused) => !paused)}
          aria-label={
            isPaused ? "Resume background scenes" : "Pause background scenes"
          }
          title={
            isPaused ? "Resume background scenes" : "Pause background scenes"
          }
        >
          {isPaused ? "▶" : "Ⅱ"}
        </button>
      </div>
    </div>
  );
}
