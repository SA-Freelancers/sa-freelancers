
"use client";

import { useEffect, useState } from "react";

const heroScenes = [
  {
    id: "freelancer",
    video: "/videos-optimized/freelancer.mp4",
    tag: "FREELANCERS",
  },
  {
    id: "cad-engineering",
    video: "/videos-optimized/cad-engineering.mp4",
    tag: "CAD DESIGNERS & DRAUGHTSMEN",
  },
  {
    id: "graphic-design",
    video: "/videos-optimized/graphic-design.mp4",
    tag: "GRAPHIC DESIGNERS",
  },
  {
    id: "collaboration",
    video: "/videos-optimized/collaboration.mp4",
    tag: "CLIENT COLLABORATION",
  },
];

const SCENE_DURATION = 10000;
const CROSSFADE_DURATION = 2200;

export default function MarketplaceHero() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [previousIndex, setPreviousIndex] = useState<number | null>(null);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  const activeScene = heroScenes[activeIndex];
  const preloadScene = heroScenes[(activeIndex + 1) % heroScenes.length];

  useEffect(() => {
    if (isPaused) return;

    let finishTransitionTimer: number | undefined;

    const sceneTimer = window.setTimeout(() => {
      setPreviousIndex(activeIndex);
      setActiveIndex((activeIndex + 1) % heroScenes.length);
      setIsTransitioning(true);

      finishTransitionTimer = window.setTimeout(() => {
        setIsTransitioning(false);
        setPreviousIndex(null);
      }, CROSSFADE_DURATION);
    }, SCENE_DURATION);

    return () => {
      window.clearTimeout(sceneTimer);
      if (finishTransitionTimer) {
        window.clearTimeout(finishTransitionTimer);
      }
    };
  }, [activeIndex, isPaused]);

  return (
    <section
      className="search-hero dark-card marketplace-hero marketplace-video-hero marketplace-cinematic-hero"
      aria-label="Freelance Hub SA marketplace"
    >
      <div className="marketplace-cinematic-background" aria-hidden="true">
        {previousIndex !== null && isTransitioning && (
          <video
            key={`previous-${heroScenes[previousIndex].id}`}
            className="marketplace-cinematic-video marketplace-video-leaving"
            src={heroScenes[previousIndex].video}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
          />
        )}

        <video
          key={`current-${activeScene.id}`}
          className={`marketplace-cinematic-video ${
            isTransitioning
              ? "marketplace-video-entering"
              : "marketplace-video-current"
          }`}
          src={activeScene.video}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
        />

        <video
          key={`preload-${preloadScene.id}`}
          className="marketplace-video-preloader"
          src={preloadScene.video}
          muted
          playsInline
          preload="auto"
          aria-hidden="true"
        />

        <div className="marketplace-cinematic-overlay" />
        <div className="marketplace-cinematic-glow" />
      </div>

      <div className="marketplace-cinematic-copy">
        <div className="marketplace-eyebrow">
          <i />
          FREELANCE HUB SA · OPPORTUNITIES THAT MOVE YOU FORWARD
        </div>

        <h1>
          Find work that
          <span>moves you forward.</span>
        </h1>

        <p>
          Connect with clients, discover meaningful projects and turn your
          skills into real opportunities on a marketplace built for freelancers.
        </p>

        <div className="marketplace-hero-points">
          <span>✓ Fresh opportunities</span>
          <span>✓ South African marketplace</span>
          <span>✓ Built for freelancers</span>
        </div>
      </div>

      <div className="marketplace-cinematic-side">
        <div className="marketplace-cinematic-tag">
          <span className="marketplace-cinematic-pulse" />
          <span
            key={activeScene.id}
            className="marketplace-cinematic-tag-label"
            aria-live="polite"
          >
            {activeScene.tag}
          </span>
        </div>

        <button
          type="button"
          className="marketplace-cinematic-pause"
          onClick={() => setIsPaused((paused) => !paused)}
          aria-label={
            isPaused
              ? "Resume background scenes"
              : "Pause background scenes"
          }
          title={isPaused ? "Resume background scenes" : "Pause background scenes"}
        >
          {isPaused ? "▶" : "Ⅱ"}
        </button>
      </div>
    </section>
  );
}