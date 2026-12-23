import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { QuizScreen } from "./quiz-screen";
import { playMidiSequence } from "@/lib/game/audio";
import { scaleExercise } from "@/lib/game/exercises";
import type { Exercise } from "@/lib/game/exercises";
import { useGameStore } from "@/lib/game/store";
import * as studySession from "@/lib/game/study-session";
import { CircleScreen } from "./circle-screen";

const EXERCISE: Exercise = {
  type: "interval-name",
  prompt: "Which interval is C up to E?",
  notes: [60, 64],
  correctAnswer: "Major third",
  options: ["Major third", "Minor third", "Perfect fourth"],
  playback: "sequence",
  explain: "C to E spans four semitones: a major third.",
};

it("grades a picked answer and updates the session score", () => {
  useGameStore.getState().resetProgress();
  render(<QuizScreen title="Intervals" topicId="interval" make={() => EXERCISE} goal={5} />);
  expect(screen.getByText(EXERCISE.prompt)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Major third/ }));
  expect(screen.getByText("True.")).toBeTruthy();
  expect(screen.getByText(/1\/1 · question/)).toBeTruthy();
});

it("marks a wrong pick with the correct answer", () => {
  useGameStore.getState().resetProgress();
  render(<QuizScreen title="Intervals" topicId="interval" make={() => EXERCISE} goal={5} />);
  fireEvent.click(screen.getByRole("button", { name: /Minor third/ }));
  expect(screen.getByText("It was Major third.")).toBeTruthy();
  expect(screen.getByText(/0\/1 · question/)).toBeTruthy();
});

it("credits each grade-7 Circle answer to the topic of that question", () => {
  useGameStore.getState().resetProgress();
  useGameStore.setState({ gradeLevel: 7 });
  let draw = 0.75;
  vi.spyOn(studySession, "sessionRng").mockReturnValue(() => draw);
  render(<CircleScreen />);
  fireEvent.click(screen.getByRole("button", { name: "Quiz keys & neighbours" }));
  expect(screen.getByText(/Which major key/)).toBeTruthy();
  const firstAnswer = () => screen.getByRole("button", { name: /^1/ });
  fireEvent.click(firstAnswer());
  expect(useGameStore.getState().mastery.keys?.attempts).toBe(1);
  expect(useGameStore.getState().mastery.modulation).toBeUndefined();
  draw = 0.25;
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  expect(screen.getByText(/Which key is a close neighbour/)).toBeTruthy();
  fireEvent.click(firstAnswer());
  expect(useGameStore.getState().mastery.keys?.attempts).toBe(1);
  expect(useGameStore.getState().mastery.modulation?.attempts).toBe(1);
});

it("counts independent listening only after a full example in that question", () => {
  useGameStore.getState().resetProgress();
  vi.useFakeTimers();
  render(<QuizScreen title="Intervals" topicId="intervals" make={() => EXERCISE} />);
  const answer = () => fireEvent.click(screen.getByRole("button", { name: /Major third/ }));
  const button = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  button("Hear example");
  button("Stop sound");
  vi.advanceTimersByTime(1400);
  answer();
  expect(useGameStore.getState().mastery.intervals).toBeUndefined();
  button("Continue");
  button("Hear example");
  vi.advanceTimersByTime(1400);
  answer();
  expect(useGameStore.getState().mastery.intervals?.attempts).toBe(1);
  button("Continue");
  answer();
  expect(useGameStore.getState().mastery.intervals?.attempts).toBe(1);
});

it("avoids grade and point changes for a higher study", () => {
  useGameStore.getState().resetProgress();
  render(
    <QuizScreen
      title="Intervals"
      studyRoute="/interval"
      topicId="intervals"
      make={() => EXERCISE}
    />,
  );
  expect(screen.getByText(/Unranked practice/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Major third/ }));
  expect(useGameStore.getState().harmonyPoints).toBe(0);
  expect(useGameStore.getState().recentAtGrade).toEqual([]);
});

it("saves missed scale degrees and compares the chosen pitch to its correction", () => {
  useGameStore.getState().resetProgress();
  useGameStore.setState({ gradeLevel: 3 });
  const { unmount } = render(
    <QuizScreen title="Scales" topicId="scales" make={() => scaleExercise(3, () => 0.22)} />,
  );
  fireEvent.click(screen.getByRole("button", { name: /^\dB#/ }));
  expect(useGameStore.getState().journey.scaleMiss).toEqual({ tonic: "G", degree: 2 });
  fireEvent.click(screen.getByRole("button", { name: /Hear my version/ }));
  expect(vi.mocked(playMidiSequence).mock.calls.at(-1)?.[0][2]).toBe(72);
  fireEvent.click(screen.getByRole("button", { name: /Hear correction/ }));
  expect(vi.mocked(playMidiSequence).mock.calls.at(-1)?.[0][2]).toBe(71);
  unmount();
  render(
    <QuizScreen
      title="Scales"
      topicId="scales"
      make={() => scaleExercise(3, () => 0, useGameStore.getState().journey.scaleMiss)}
    />,
  );
  expect(screen.getByText(/Try the same step in a new key/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /^\dE$/ }));
  expect(useGameStore.getState().journey.scaleMiss).toBeUndefined();
});
