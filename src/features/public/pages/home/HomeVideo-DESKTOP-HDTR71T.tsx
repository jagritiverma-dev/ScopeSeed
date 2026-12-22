import { useEffect, useRef } from "react";
import heroVideo from "../../../../../images/Hero.mp4";

import heroPoster from "../../../../../images/Hero-poster.jpg";

import { HomeReveal } from "./HomeReveal";

type Connection = EventTarget & { saveData?: boolean };

export function HomeVideo() {
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection = (navigator as Navigator & { connection?: Connection })
      .connection;
    let visible = false;
    let manuallyPaused = false;
    let initialAutoplay = true;
    let resumeAfterPause = false;
    let automaticPauses = 0;
    let disposed = false;
    video.defaultPlaybackRate = 1.5;
    video.playbackRate = 1.5;
    video.preservesPitch = true;
    video.muted = true;
    const pauseAutomatically = () => {
      if (!video.paused) {
        resumeAfterPause = true;
        automaticPauses += 1;
        video.pause();
      }
    };
    const update = () => {
      if (
        !visible ||
        document.hidden ||
        motion.matches ||
        connection?.saveData
      ) {
        pauseAutomatically();
      } else if (
        !manuallyPaused &&
        (initialAutoplay || resumeAfterPause) &&
        video.muted &&
        video.paused
      ) {
        initialAutoplay = false;
        resumeAfterPause = false;
        void video
          .play()
          .then(() => {
            if (disposed || !visible || document.hidden) pauseAutomatically();
          })
          .catch(() => {
            /* Native controls remain available if autoplay is blocked. */
          });
      }
    };
    const onPause = () => {
      if (automaticPauses) automaticPauses -= 1;
      else {
        manuallyPaused = true;
        resumeAfterPause = false;
        initialAutoplay = false;
      }
    };
    const onPlay = () => {
      manuallyPaused = false;
      initialAutoplay = false;
    };
    video.addEventListener("pause", onPause);
    video.addEventListener("play", onPlay);
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting && entry.intersectionRatio >= 0.5;
        update();
      },
      { threshold: [0, 0.5] },
    );
    observer.observe(video);
    document.addEventListener("visibilitychange", update);
    motion.addEventListener("change", update);
    connection?.addEventListener("change", update);
    return () => {
      disposed = true;
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
      motion.removeEventListener("change", update);
      connection?.removeEventListener("change", update);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("play", onPlay);
      video.pause();
    };
  }, []);
  return (
    <section className="home-video" aria-labelledby="home-video-title">
      <HomeReveal>
        <div className="home-video-player">
          <video
            ref={videoRef}
            src={heroVideo}
            poster={heroPoster}
            width={1920}
            height={1080}
            controls
            loop
            playsInline
            muted
            preload="metadata"
            aria-label="See why clarity matters"
          >
            Your browser does not support video.{" "}
            <a href={heroVideo}>Open the video</a>.
          </video>
        </div>
      </HomeReveal>
      <HomeReveal delay={100}>
        <div className="home-video-copy">
          <span className="eyebrow">The real problem</span>
          <h2 id="home-video-title">When expectations don't match.</h2>
          <p>
            A simple misunderstanding can lead to rework, missed deadlines and
            endless revisions.
          </p>
          <ul
            className="home-problem-tags"
            aria-label="Common project problems"
          >
            <li>Unclear requirements</li>
            <li>Scope creep</li>
            <li>Repeated revisions</li>
          </ul>
          <p className="home-video-takeaway">
            ScopeSeed helps you clarify before you build.
          </p>
        </div>
      </HomeReveal>
    </section>
  );
}
