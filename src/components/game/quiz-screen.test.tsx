import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { QuizScreen } from "./quiz-screen";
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
  render(
    <QuizScreen title="Intervals" topicId="interval" make={() => EXERCISE} goal={5} />,
  );
  expect(screen.getByText(EXERCISE.prompt)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Major third/ }));
  expect(screen.getByText("True.")).toBeTruthy();
  expect(screen.getByText(/1\/1 · question/)).toBeTruthy();
});

it("marks a wrong pick with the correct answer", () => {
  useGameStore.getState().resetProgress();
  render(
    <QuizScreen title="Intervals" topicId="interval" make={() => EXERCISE} goal={5} />,
  );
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
