import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import {
  makeProgressBackup,
  readProgressBackup,
  restoreProgressBackup,
} from "@/lib/game/progress-backup";
import { SAVE_KEY } from "@/lib/game/save-storage";
import { useGameStore } from "@/lib/game/store";
import { GameProvider } from "./provider";

function savedProgress() {
  return JSON.parse(localStorage.getItem(SAVE_KEY)!);
}

it("reads other tabs' latest progress before a visibility refresh can save", () => {
  useGameStore.getState().resetProgress();
  render(<GameProvider>Hall</GameProvider>);
  const latest = savedProgress();
  latest.state.harmonyPoints = 87;
  localStorage.setItem(SAVE_KEY, JSON.stringify(latest));
  fireEvent(document, new Event("visibilitychange"));
  expect(useGameStore.getState().harmonyPoints).toBe(87);
  expect(savedProgress().state.harmonyPoints).toBe(87);

  latest.state.harmonyPoints = 91;
  localStorage.setItem(SAVE_KEY, JSON.stringify(latest));
  const write = vi.spyOn(Storage.prototype, "setItem");
  fireEvent(window, new StorageEvent("storage", { key: SAVE_KEY }));
  expect(useGameStore.getState().harmonyPoints).toBe(91);
  expect(write).not.toHaveBeenCalled();
});

it.each(["{", JSON.stringify({ state: { heatmap: { 60: { attempts: "broken" } } } })])(
  "opens the hall and protects an unreadable original until a confirmed restore",
  (damaged) => {
    useGameStore.getState().resetProgress();
    const backup = readProgressBackup(makeProgressBackup());
    localStorage.setItem(SAVE_KEY, damaged);
    render(<GameProvider>Hall</GameProvider>);
    expect(screen.getByText("Hall")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("could not be read");
    act(() => useGameStore.getState().editCreation(0, { title: "Temporary melody" }));
    fireEvent(document, new Event("visibilitychange"));
    expect(useGameStore.getState().creationDrafts[0]?.title).toBe("Temporary melody");
    expect(localStorage.getItem(SAVE_KEY)).toBe(damaged);
    act(() => restoreProgressBackup(backup));
    act(() => useGameStore.getState().editCreation(1, { title: "Recovered" }));
    expect(savedProgress().state.creationDrafts[1].title).toBe("Recovered");
    expect(screen.queryByRole("status")).toBeNull();
  },
);

it("keeps the session usable when the browser denies local storage access", () => {
  useGameStore.getState().resetProgress();
  const denied = vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
    throw new DOMException("Denied", "SecurityError");
  });
  try {
    render(<GameProvider>Hall</GameProvider>);
    expect(screen.getByText("Hall")).toBeTruthy();
    act(() => useGameStore.getState().editCreation(0, { title: "Session only" }));
    expect(useGameStore.getState().creationDrafts[0]?.title).toBe("Session only");
    expect(screen.getByRole("status").textContent).toContain("stays in this tab");
  } finally {
    denied.mockRestore();
  }
});
