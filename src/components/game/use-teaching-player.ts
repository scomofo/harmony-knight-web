import { useCallback, useEffect, useRef, useState } from "react";
import { playTeachingPlan } from "@/lib/game/audio";
import { activeTeachingStep, type TeachingPlan } from "@/lib/game/teaching-playback";
import { useGameStore } from "@/lib/game/store";

let stopOther: (() => void) | undefined;
export function useTeachingPlayer() {
  const muted = useGameStore((s) => s.settings.muted || s.settings.masterVolume === 0);
  const [speed, setSpeed] = useState(1);
  const [state, setState] = useState<{ plan: TeachingPlan; index: number; label: string } | null>(
    null,
  );
  const [error, setError] = useState(false);
  const handle = useRef<ReturnType<typeof playTeachingPlan> | null>(null);
  const frame = useRef<number | null>(null);
  const stop = useCallback(() => {
    if (handle.current) stopOther = undefined;
    handle.current?.stop();
    handle.current = null;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    setState(null);
  }, []);
  useEffect(() => {
    const hidden = () => {
      if (document.visibilityState === "hidden") stop();
    };
    document.addEventListener("visibilitychange", hidden);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      stop();
    };
  }, [stop]);
  useEffect(() => {
    if (muted) stop();
  }, [muted, stop]);
  const play = (plan: TeachingPlan, label: string, onComplete?: () => void) => {
    stop();
    setError(false);
    if (muted) return;
    try {
      stopOther?.();
      const playback = playTeachingPlan(plan, speed);
      handle.current = playback;
      stopOther = stop;
      setState({ plan, index: activeTeachingStep(plan, 0), label });
      const tick = () => {
        if (handle.current !== playback) return;
        const elapsed = playback.elapsed();
        if (elapsed >= plan.duration) {
          const complete = playback.canConfirm();
          stop();
          if (document.visibilityState !== "hidden" && complete) onComplete?.();
          return;
        }
        const index = activeTeachingStep(plan, elapsed);
        setState((old) => (old && old.index !== index ? { ...old, index } : old));
        frame.current = requestAnimationFrame(tick);
      };
      frame.current = requestAnimationFrame(tick);
    } catch {
      stop();
      setError(true);
    }
  };
  return {
    play,
    stop,
    state,
    error,
    speed,
    muted,
    setSpeed: (value: number) => {
      stop();
      setSpeed(value);
    },
  };
}
export type TeachingPlayer = ReturnType<typeof useTeachingPlayer>;
