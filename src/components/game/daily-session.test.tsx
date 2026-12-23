import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useGameStore } from "@/lib/game/store";
import { planDaily, recallToday, transferToday } from "@/lib/game/daily";
import { freshUnitProgress } from "@/lib/game/learning";
import { freshCreation } from "@/lib/game/creations";
import { HomeScreen } from "./home-screen";
import { LanternComposer } from "./my-music";
import { LessonActivityPanel } from "./lesson-activity";
import { activityForUnit } from "@/lib/game/activity-catalog";

const state = useGameStore.getState;
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
beforeEach(() => {
  state().resetProgress();
  const earlier = new Date(Date.now() - 2 * 864e5).toISOString();
  useGameStore.setState({
    unitProgress: {
      "0-pitch": { ...freshUnitProgress(), step: 4, completedAt: earlier, nextReviewAt: earlier },
    },
  });
});

it("keeps a named ending apart from unfinished work and reuses it on a later day", async () => {
  state().editCreation(1, { title: "Unfinished" });
  const view = render(<LanternComposer />);
  click("End on D");
  fireEvent.change(screen.getByLabelText("Piece name"), { target: { value: "June" } });
  click("Keep my ending");
  expect(state().creationDrafts[1]!.title).toBe("Unfinished");
  expect(state().creations[0]!.notes).toEqual([60, 62, 64, 62]);
  expect(freshCreation(1).notes).toEqual([60, 62, 64, 60]);
  view.unmount();
  const earlier = state().unitProgress["0-pitch"]!.nextReviewAt!;
  useGameStore.setState({ creations: [{ ...state().creations[0]!, updatedAt: earlier }] });
  state().patchSettings({ muted: true });
  const home = render(<HomeScreen />);
  expect(within(screen.getByLabelText("My music")).getByText("June")).toBeTruthy();
  click("Start today’s session");
  const d = planDaily(state())!;
  expect(d.notes).toEqual([60, 62, 64, 62]);
  click("Continue with written notes");
  click(recallToday(d).answer);
  click("Continue with written notes");
  click("Pause session");
  act(() => state().patchSettings({ muted: false }));
  const saved = localStorage.getItem("harmony-knight-save")!;
  home.unmount();
  act(() => state().resetProgress());
  localStorage.setItem("harmony-knight-save", saved);
  await act(async () => {
    await useGameStore.persist.rehydrate();
  });
  render(<HomeScreen />);
  expect(screen.getByText("Where does the second note go?")).toBeTruthy();
  click(transferToday(d).answer);
  click("Finish without saving a piece");
  expect(state().journey).toMatchObject({
    sessions: 1,
    transferAttempts: 0,
    daily: { assisted: true, finished: true },
  });
  expect(state().unitProgress["0-pitch"]!.nextReviewAt).toBe(earlier);
  expect(screen.getByRole("link", { name: "Recall this idea" })).toBeTruthy();
});

it("offers an actual reading exercise for the reading goal", () => {
  render(<HomeScreen />);
  fireEvent.change(screen.getByLabelText("Practice goal"), { target: { value: "read" } });
  click("Start today’s session");
  const d = state().journey.daily!;
  click(recallToday(d).answer);
  expect(screen.getByRole("img", { name: /Treble clef/ })).toBeTruthy();
  click(transferToday(d).answer);
  expect(state().journey).toMatchObject({ transferCorrect: 1, transferAttempts: 1 });
});

it("keeps stopped or partial clips out of independent listening", () => {
  const id = "0-pitch";
  render(<LessonActivityPanel unitId={id} activity={activityForUnit(id)!} />);
  click("Hear the sounds");
  click("Stop sound");
  click("Higher");
  click("Check my answer");
  expect(state().journey).toMatchObject({ heard: 0, quiet: 1 });
  expect(state().conceptPractice[id]!.independent).toBe(0);
});

it("requires every clip of a comparison to finish independently", () => {
  vi.useFakeTimers();
  try {
    const id = "5-cadences";
    const activity = activityForUnit(id)!;
    const task = activity.tasks[0]!;
    if (task.kind !== "harmony-listening") throw Error("Expected a comparison");
    render(<LessonActivityPanel unitId={id} activity={activity} />);
    for (const clip of task.clips) {
      expect(screen.queryByText("Listening complete.")).toBeNull();
      click("Hear " + clip.label);
      act(() => vi.advanceTimersByTime(20000));
    }
    expect(screen.getByText("Listening complete.")).toBeTruthy();
    click(task.options[task.solution[0]![0]!]!);
    click("Check my answer");
    expect(state().journey.heardCorrect).toBe(1);
  } finally {
    vi.useRealTimers();
  }
});

it("requires both saved-tune clips, then scores a different sound pair on its own", () => {
  const earlier = state().unitProgress["0-pitch"]!.completedAt!;
  state().saveVariation(1, freshCreation(1));
  useGameStore.setState({ creations: [{ ...state().creations[0]!, updatedAt: earlier }] });
  vi.useFakeTimers();
  try {
    render(<HomeScreen />);
    click("Start today’s session");
    const daily = state().journey.daily!;
    const pick = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;
    const play = (label: string) => {
      click(label);
      act(() => vi.advanceTimersByTime(5000));
    };
    expect(pick("A").disabled).toBe(true);
    click("Play A");
    click("Stop");
    play("Play B");
    expect(pick("A").disabled).toBe(true);
    play("Play A");
    click(recallToday(daily).answer);
    expect(pick("Higher").disabled).toBe(true);
    play("Play new pair");
    click(transferToday(daily).answer);
    expect(state().journey).toMatchObject({
      earExamples: 1,
      earCorrect: 1,
      transferCorrect: 1,
      visualExamples: 0,
    });
  } finally {
    vi.useRealTimers();
  }
});
