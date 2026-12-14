import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { CreationScreen } from "./creation-screen";
import { useGameStore } from "@/lib/game/store";
import { playTeachingPlan } from "@/lib/game/audio";

it("saves a learner's melody, restores it, and plays the saved pitches", async () => {
  useGameStore.getState().resetProgress();
  vi.clearAllMocks();
  const view = render(<CreationScreen chapter={0} />);
  fireEvent.change(screen.getByLabelText("Piece name"), { target: { value: "My first call" } });
  fireEvent.change(screen.getByLabelText("Creation note 2"), { target: { value: "72" } });
  fireEvent.click(screen.getByRole("button", { name: "Save piece" }));
  const saved = localStorage.getItem("harmony-knight-save")!;
  view.unmount();
  act(() => useGameStore.setState({ creations: [], creationDrafts: {} }));
  localStorage.setItem("harmony-knight-save", saved);
  await act(async () => {
    await useGameStore.persist.rehydrate();
  });
  render(<CreationScreen chapter={0} />);
  fireEvent.click(screen.getByRole("button", { name: "Play My first call" }));
  expect(vi.mocked(playTeachingPlan).mock.calls.at(-1)![0].events[1]!.notes).toEqual([72]);
  expect(useGameStore.getState().harmonyPoints).toBe(0);
});

it("opens the destination's autosaved revision without replacing either chapter's draft", () => {
  useGameStore.getState().resetProgress();
  const store = useGameStore.getState();
  store.editCreation(0, { title: "First theme" });
  store.saveCreation(0);
  store.editCreation(0, { title: "Revised theme", notes: [60, 72, 64, 67] });
  store.editCreation(2, { title: "Silent groove", rhythm: [[], []] });
  render(<CreationScreen chapter={2} />);
  fireEvent.click(screen.getByRole("link", { name: "Edit First theme" }));
  const state = useGameStore.getState();
  expect(state.creationDrafts[0]).toMatchObject({
    title: "Revised theme",
    notes: [60, 72, 64, 67],
  });
  expect(state.creationDrafts[2]?.title).toBe("Silent groove");
  expect(state.creations).toHaveLength(1);
});

it("preserves a different destination draft before loading the selected piece", () => {
  useGameStore.getState().resetProgress();
  const store = useGameStore.getState();
  store.editCreation(0, { title: "First theme" });
  store.saveCreation(0);
  store.newCreation(0);
  store.editCreation(0, { title: "Second theme" });
  render(<CreationScreen chapter={1} />);
  fireEvent.click(screen.getByRole("link", { name: "Edit First theme" }));
  expect(useGameStore.getState().creations.map((item) => item.title)).toEqual([
    "First theme",
    "Second theme",
  ]);
  expect(useGameStore.getState().creationDrafts[0]?.title).toBe("First theme");
});
