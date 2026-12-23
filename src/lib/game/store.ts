import { create } from "zustand";
import { persist } from "zustand/middleware";
import { createProgressStorage, SAVE_KEY } from "./save-storage.ts";
import { validateData } from "./save-schema.ts";
import {
  BROKEN_BLADE_LENGTH,
  FEVER_THRESHOLD,
  GRADE_THRESHOLDS,
  MAX_GRADE,
  levelFor,
  topicCountsForGrade,
  type AppRoute,
} from "./curriculum.ts";
import { limitNoteInterval, newSRItem, type SRItem } from "./sr.ts";
import { clearPhraseProgress } from "./phrase-storage.ts";
import { recordNoteAttempt, weakNotesFor, type NoteHistory } from "./review.ts";
import { unitById } from "./course.ts";
import { activityForUnit } from "./activity-catalog.ts";
import {
  reviewActivity,
  recordConcept,
  type PracticalReview,
  type ConceptPractice,
} from "./practical-review.ts";
import {
  CHAPTER_CREATIONS,
  freshCreation,
  validCreation,
  matchesPiece,
  hasCreationSound,
  type CreationDraft,
  type SavedCreation,
} from "./creations.ts";
import {
  activityComplete,
  updateActivity,
  type ActivityAction,
  type ActivityProgress,
} from "./activities.ts";
import {
  advanceUnit,
  answerUnit,
  freshUnitProgress,
  startReviewProgress,
  servedChecks,
  localDayKey,
  type UnitProgress,
} from "./learning.ts";

import { journeySchema, practise, type Goal, type Journey, type Daily } from "./journey.ts";

export type QuestMode = "practice" | "realtime" | "duel" | "recovery" | "study";

export type Quest = {
  id: string;
  title: string;
  mode: QuestMode;
  targetCount: number;
  progressCount: number;
  rewardHarmonyPoints: number;
  claimed: boolean;
};

export type SkillMastery = {
  topicId: string;
  attempts: number;
  correct: number;
  totalResponseMs: number;
  bestConfidence: number;
  recentCorrect: boolean[];
};

export type Settings = {
  focusMode: boolean;
  highContrast: boolean;
  reducedMotion: boolean;
  sessionMinutes: number;
  masterVolume: number;
  muted: boolean;
};

export type HeatCell = NoteHistory;

type GameState = {
  hydrated: boolean;
  journey: Journey;
  recordUnrankedPractice: () => void;
  recordScaleMiss: (miss: Journey["scaleMiss"]) => void;
  chooseGoal: (goal: Goal) => void;
  saveDaily: (daily: Daily, independentResult?: boolean) => void;
  saveVariation: (chapter: number, draft: CreationDraft) => boolean;
  onboardingDone: boolean;
  confidence: number;
  currentStreak: number;
  bestStreak: number;
  totalNotesPlayed: number;
  totalCorrectNotes: number;
  /** Rolling window of recent answers on this grade's own topics. */
  recentAtGrade: boolean[];
  gradeTopicCorrect: Record<string, number>;
  lessonsRead: number[];
  unitProgress: Record<string, UnitProgress>;
  activityProgress: Record<string, ActivityProgress>;
  practicalReviews: Record<string, PracticalReview>;
  conceptPractice: Record<string, ConceptPractice>;
  creationDrafts: Record<number, CreationDraft>;
  creations: SavedCreation[];
  activeUnitId: string | null;
  learningDays: string[];
  lastActiveAt: string;
  inBrokenBladeRecovery: boolean;
  gradeLevel: number;
  duelWins: number;
  duelIntroSeen: boolean;
  harmonyPoints: number;
  weakNotesMidi: number[];
  questsDay: string;
  quests: Quest[];
  mastery: Record<string, SkillMastery>;
  srItems: Record<string, SRItem>;
  heatmap: Record<number, HeatCell>;
  settings: Settings;
  hydrateDay: () => void;
  completeOnboarding: () => void;
  markDuelIntroSeen: () => void;
  markLessonRead: (level: number) => void;
  openUnit: (id: string) => void;
  answerLearningUnit: (id: string, answer: string) => void;
  advanceLearningUnit: (id: string) => void;
  revisitUnit: (id: string, review?: boolean) => void;
  useLearningHint: (id: string) => void;
  updateLearningActivity: (id: string, action: ActivityAction) => void;
  editCreation: (chapter: number, patch: Partial<CreationDraft>) => void;
  saveCreation: (chapter: number) => boolean;
  loadCreation: (id: string) => boolean;
  newCreation: (chapter: number) => void;
  setConfidence: (value: number) => void;
  patchSettings: (patch: Partial<Settings>) => void;
  updateSRItem: (item: SRItem) => void;
  ensureSRPool: (midis: number[], grade: number) => SRItem[];
  recordPractice: (args: {
    midi: number;
    correct: boolean;
    responseMs: number;
    topicId: string;
    /** Only note-reading should colour the pitch heatmap. */
    trackHeat?: boolean;
    sessionGrade?: number;
    guided?: boolean;
    evidence?: "rhythm-naming" | "rhythm-tapping";
  }) => { points: number; fever: boolean; leveledUp: boolean; newGrade: number };
  finishRecoveryIfDone: (sessionCorrect: number) => void;
  recordRealtime: (hit: boolean) => GradeOutcome;
  recordDuel: (valid: boolean, points: number, guided?: boolean) => GradeOutcome;
  winDuel: () => void;
  claimQuest: (id: string) => void;
  recordHeat: (midi: number, correct: boolean) => void;
  resetProgress: () => void;
};

export type GradeOutcome = { leveledUp: boolean; newGrade: number };

function dayKey(d = new Date()) {
  return localDayKey(d);
}

const studyTitle = "Answer 8 study questions correctly";
function defaultQuests(grade = 0): Quest[] {
  const level = levelFor(grade);
  const study: Quest[] =
    level.route === "/practice" || level.route === "/realtime" || level.route === "/duel"
      ? []
      : [
          {
            id: "daily-study-8",
            title: studyTitle,
            mode: "study",
            targetCount: 8,
            progressCount: 0,
            rewardHarmonyPoints: 25,
            claimed: false,
          },
        ];
  return [
    ...study,
    {
      id: "daily-read-5",
      title: "Read 5 notes",
      mode: "practice",
      targetCount: 5,
      progressCount: 0,
      rewardHarmonyPoints: 20,
      claimed: false,
    },
    {
      id: "daily-hit-6",
      title: "Strike 6 notes",
      mode: "realtime",
      targetCount: 6,
      progressCount: 0,
      rewardHarmonyPoints: 20,
      claimed: false,
    },
    {
      id: "daily-duel-1",
      title: "Blend 3 tones in a duel",
      mode: "duel",
      targetCount: 3,
      progressCount: 0,
      rewardHarmonyPoints: 25,
      claimed: false,
    },
  ];
}

function emptyMastery(topicId: string): SkillMastery {
  return {
    topicId,
    attempts: 0,
    correct: 0,
    totalResponseMs: 0,
    bestConfidence: 0,
    recentCorrect: [],
  };
}

/**
 * Judge the rolling window of answers on this grade's topics. Returns the new
 * window and whether the knight advanced.
 */
const requiredSkills: Record<number, Record<string, number>> = {
  1: { "new-notes": 3, "bass-f": 1 },
  2: { "rhythm-naming": 3, "rhythm-tapping": 3 },
  3: { keys: 3, scales: 3 },
  4: { intervals: 3, triads: 3 },
};
function missingSkills(grade: number, evidence: Record<string, number> = {}) {
  return Object.entries(requiredSkills[grade] ?? {})
    .filter(([topic, count]) => (evidence[topic] ?? 0) < count)
    .map(([topic]) => topic);
}
function judgeGrade(
  s: { gradeLevel: number; recentAtGrade: boolean[]; gradeTopicCorrect?: Record<string, number> },
  topicId: string,
  correct: boolean,
  extra: string[] = [],
  eligible = true,
): {
  recentAtGrade: boolean[];
  gradeTopicCorrect: Record<string, number>;
  gradeLevel: number;
  leveledUp: boolean;
} {
  const evidence = { ...(s.gradeTopicCorrect ?? {}) };
  if (!eligible || !topicCountsForGrade(topicId, s.gradeLevel)) {
    return {
      gradeTopicCorrect: evidence,
      recentAtGrade: s.recentAtGrade,
      gradeLevel: s.gradeLevel,
      leveledUp: false,
    };
  }
  if (correct)
    for (const topic of [topicId, ...extra])
      evidence[topic] = Math.min(3, (evidence[topic] ?? 0) + 1);
  const covered = !missingSkills(s.gradeLevel, evidence).length;
  const threshold = GRADE_THRESHOLDS[s.gradeLevel];
  const window = threshold?.minSessionAttempts ?? 20;
  const recent = [...(s.recentAtGrade ?? []), correct].slice(-window);
  if (
    threshold &&
    covered &&
    s.gradeLevel < MAX_GRADE &&
    recent.length >= threshold.minSessionAttempts &&
    recent.filter(Boolean).length / recent.length >= threshold.minSessionAccuracy
  ) {
    return {
      gradeTopicCorrect: {},
      recentAtGrade: [],
      gradeLevel: s.gradeLevel + 1,
      leveledUp: true,
    };
  }
  return {
    gradeTopicCorrect: evidence,
    recentAtGrade: recent,
    gradeLevel: s.gradeLevel,
    leveledUp: false,
  };
}

function bumpQuest(quests: Quest[], mode: QuestMode, amount = 1): Quest[] {
  return quests.map((q) =>
    q.mode === mode && !q.claimed
      ? { ...q, progressCount: Math.min(q.targetCount, q.progressCount + amount) }
      : q,
  );
}

const initial = {
  hydrated: false,
  journey: journeySchema.parse(undefined),
  onboardingDone: false,
  confidence: 0.15,
  currentStreak: 0,
  bestStreak: 0,
  totalNotesPlayed: 0,
  totalCorrectNotes: 0,
  recentAtGrade: [] as boolean[],
  gradeTopicCorrect: {} as Record<string, number>,
  lessonsRead: [] as number[],
  unitProgress: {} as Record<string, UnitProgress>,
  activityProgress: {} as Record<string, ActivityProgress>,
  practicalReviews: {} as Record<string, PracticalReview>,
  conceptPractice: {} as Record<string, ConceptPractice>,
  creationDrafts: {} as Record<number, CreationDraft>,
  creations: [] as SavedCreation[],
  activeUnitId: null as string | null,
  learningDays: [] as string[],
  lastActiveAt: new Date().toISOString(),
  inBrokenBladeRecovery: false,
  gradeLevel: 0,
  duelWins: 0,
  duelIntroSeen: false,
  harmonyPoints: 0,
  weakNotesMidi: [] as number[],
  questsDay: dayKey(),
  quests: defaultQuests(0),
  mastery: {} as Record<string, SkillMastery>,
  srItems: {} as Record<string, SRItem>,
  heatmap: {} as Record<number, HeatCell>,
  settings: {
    focusMode: true,
    highContrast: false,
    reducedMotion: false,
    sessionMinutes: 3,
    masterVolume: 0.8,
    muted: false,
  } satisfies Settings,
};

export type GameSave = Omit<typeof initial, "hydrated">;

function migrateSave(persisted: unknown) {
  const saved = persisted as Partial<GameSave> | undefined;
  return {
    ...initial,
    ...saved,
    settings: { ...initial.settings, ...saved?.settings },
    unitProgress: saved?.unitProgress ?? {},
    gradeTopicCorrect: saved?.gradeTopicCorrect ?? {},
    activityProgress: saved?.activityProgress ?? {},
    practicalReviews: saved?.practicalReviews ?? {},
    conceptPractice: saved?.conceptPractice ?? {},
    creationDrafts: saved?.creationDrafts ?? {},
    creations: saved?.creations ?? [],
    learningDays: saved?.learningDays ?? [],
    activeUnitId: saved?.activeUnitId ?? null,
    srItems: Object.fromEntries(
      Object.entries(saved?.srItems ?? {}).map(([id, item]) => [id, limitNoteInterval(item)]),
    ),
  };
}

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      ...initial,
      hydrateDay: () => {
        const now = new Date();
        const today = dayKey(now);
        set({
          hydrated: true,
          // Returning after a break never creates a debt or changes earned progress.
          inBrokenBladeRecovery: false,
          quests:
            get().questsDay === today
              ? get().quests.map((q) => (q.mode === "study" ? { ...q, title: studyTitle } : q))
              : defaultQuests(get().gradeLevel),
          questsDay: today,
          weakNotesMidi: weakNotesFor(get().heatmap),
        });
      },
      recordUnrankedPractice: () => set({ journey: practise(get().journey) }),
      recordScaleMiss: (scaleMiss) => set({ journey: practise({ ...get().journey, scaleMiss }) }),
      chooseGoal: (goal) => set({ journey: { ...get().journey, goal } }),
      saveDaily: (daily, independentResult) => {
        const j = get().journey;
        if (daily.day !== localDayKey() || (j.daily?.day === daily.day && j.daily.finished)) return;
        const audio = daily.goal === "ear" || daily.goal === "course";
        const noAudio =
          audio && (daily.visual || get().settings.muted || !get().settings.masterVolume);
        const attempt =
          !daily.assisted &&
          !noAudio &&
          independentResult !== undefined &&
          !(j.daily?.day === daily.day && j.daily.transfer);
        const newTransfer = Boolean(
          daily.transfer && (j.daily?.day !== daily.day || !j.daily?.transfer),
        );
        const audioCheck = newTransfer && audio && attempt;
        const delay = j.pitchDay ? (Date.parse(daily.day) - Date.parse(j.pitchDay)) / 864e5 : 0;
        const delayedPitch = audio && newTransfer && delay >= 1 && delay <= 7;
        const updated: Journey = {
          ...j,
          daily,
          delayedPitch:
            j.delayedPitch ??
            (delayedPitch
              ? {
                  day: delay,
                  mode: audioCheck ? "audio" : "visual",
                  correct: audioCheck ? independentResult : undefined,
                }
              : undefined),
          earExamples: j.earExamples + Number(audioCheck),
          earCorrect: j.earCorrect + Number(audioCheck && independentResult),
          visualExamples: j.visualExamples + Number(newTransfer && audio && !attempt),
          sessions: j.sessions + Number(Boolean(daily.finished)),
          transferAttempts: j.transferAttempts + Number(attempt),
          transferCorrect: j.transferCorrect + Number(attempt && independentResult),
        };
        set({
          journey:
            daily.recall || daily.transfer || daily.finished
              ? practise(updated, new Date(), newTransfer)
              : updated,
        });
      },
      completeOnboarding: () => set({ onboardingDone: true }),
      markDuelIntroSeen: () => set({ duelIntroSeen: true }),
      openUnit: (id) => {
        if (!unitById(id)) return;
        const s = get();
        set({
          activeUnitId: id,
          journey:
            id === "0-pitch" && !s.journey.pitchDay && !s.unitProgress[id]?.completedAt
              ? { ...s.journey, pitchDay: localDayKey() }
              : s.journey,
          unitProgress: { ...s.unitProgress, [id]: s.unitProgress[id] ?? freshUnitProgress() },
        });
      },
      answerLearningUnit: (id, answer) => {
        const unit = unitById(id);
        const p = get().unitProgress[id];
        if (!unit || !p) return;
        const next = answerUnit(unit, p, answer);
        if (next === p) return;
        set({
          journey: practise(get().journey),
          unitProgress: { ...get().unitProgress, [id]: next },
          lastActiveAt: new Date().toISOString(),
        });
      },
      advanceLearningUnit: (id) => {
        const unit = unitById(id);
        const s = get();
        const p = s.unitProgress[id];
        if (!unit || !p) return;
        const review = p.reviewing ? s.practicalReviews[id] : undefined;
        const activity = review
          ? reviewActivity(id, review.round, review.version ?? 1)
          : activityForUnit(id);
        if (
          p.step === 1 &&
          activity &&
          !activityComplete(activity, review?.progress ?? s.activityProgress[id])
        )
          return;
        const next = advanceUnit(unit, p);
        if (next === p) return;
        const finished = next.step === 4;
        const today = localDayKey();
        const due = finished && next.reviewCount > p.reviewCount;
        const independent =
          due && !p.assisted && servedChecks(unit, p).every((q, i) => q.answer === p.answers[i]);
        set({
          journey: finished
            ? practise({
                ...s.journey,
                reviews: s.journey.reviews + Number(due),
                recalled: s.journey.recalled + Number(independent),
              })
            : s.journey,
          unitProgress: { ...s.unitProgress, [id]: next },
          practicalReviews:
            finished && review
              ? {
                  ...s.practicalReviews,
                  [id]: { ...review, completedAt: new Date().toISOString() },
                }
              : s.practicalReviews,
          harmonyPoints: s.harmonyPoints + (finished && !p.completedAt ? 25 : 0),
          learningDays:
            finished && !s.learningDays.includes(today)
              ? [...s.learningDays, today].slice(-366)
              : s.learningDays,
          lastActiveAt: new Date().toISOString(),
        });
      },
      revisitUnit: (id, review = false) => {
        const s = get();
        const p = s.unitProgress[id];
        if (!unitById(id) || !p?.completedAt) return;
        if (review && p.reviewing && p.step < 4) return;
        const previous = s.practicalReviews[id];
        const practical =
          review && activityForUnit(id)
            ? previous && !previous.completedAt
              ? previous
              : {
                  version: 2 as const,
                  round: ((previous?.round ?? -1) + 1) % 1000001,
                  progress: { index: 0, tasks: {} },
                  completedAt: null,
                }
            : undefined;
        const usedHelp =
          practical &&
          Object.values(practical.progress.tasks).some(
            (t) => t.assisted || t.firstCorrect === false,
          );
        set({
          activeUnitId: id,
          practicalReviews: practical
            ? { ...s.practicalReviews, [id]: practical }
            : s.practicalReviews,
          unitProgress: {
            ...s.unitProgress,
            [id]: startReviewProgress(p, review, Boolean(usedHelp), Boolean(practical)),
          },
        });
      },
      useLearningHint: (id) => {
        const s = get();
        const p = s.unitProgress[id];
        if (p && !p.assisted)
          set({ unitProgress: { ...s.unitProgress, [id]: { ...p, assisted: true } } });
      },
      updateLearningActivity: (id, action) => {
        const s = get();
        const review = s.unitProgress[id]?.reviewing ? s.practicalReviews[id] : undefined;
        const activity = review
          ? reviewActivity(id, review.round, review.version ?? 1)
          : activityForUnit(id);
        if (!activity) return;
        const previous = review?.progress ?? s.activityProgress[id];
        if (action.type === "check" && (s.settings.muted || !s.settings.masterVolume))
          action = { ...action, listeningMode: "silent" };
        const next = updateActivity(activity, previous, action);
        if (next === previous) return;
        const task = activity.tasks[next.index]!;
        const firstCheck =
          action.type === "check" &&
          !previous?.tasks[task.id]?.checks &&
          next.tasks[task.id]?.checks === 1;
        const result = next.tasks[task.id];
        const played = result?.listeningMode === "played" && !result.assisted;
        set({
          journey: firstCheck
            ? practise(
                {
                  ...s.journey,
                  heard: s.journey.heard + Number(played),
                  heardCorrect: s.journey.heardCorrect + Number(played && result.firstCorrect),
                  quiet: s.journey.quiet + Number(result?.listeningMode === "silent"),
                  guided: s.journey.guided + Number(Boolean(result?.assisted)),
                },
                new Date(),
                true,
              )
            : s.journey,
          activityProgress: review ? s.activityProgress : { ...s.activityProgress, [id]: next },
          practicalReviews: review
            ? { ...s.practicalReviews, [id]: { ...review, progress: next } }
            : s.practicalReviews,
          conceptPractice: firstCheck
            ? {
                ...s.conceptPractice,
                [id]: recordConcept(
                  s.conceptPractice[id],
                  next.tasks[task.id]!.firstCorrect === true,
                ),
              }
            : s.conceptPractice,
          lastActiveAt: new Date().toISOString(),
        });
        if (
          action.type === "reveal" ||
          action.type === "hint" ||
          action.type === "support" ||
          (firstCheck && (result?.assisted || (review && !result?.firstCorrect)))
        )
          get().useLearningHint(id);
      },
      markLessonRead: (level) =>
        set({
          lessonsRead: get().lessonsRead.includes(level)
            ? get().lessonsRead
            : [...get().lessonsRead, level],
        }),
      editCreation: (chapter, patch) => {
        if (!CHAPTER_CREATIONS[chapter]) return;
        const draft = { ...(get().creationDrafts[chapter] ?? freshCreation(chapter)), ...patch };
        if (!validCreation(chapter, draft)) return;
        set({ creationDrafts: { ...get().creationDrafts, [chapter]: draft } });
      },
      saveVariation: (chapter, draft) => {
        const s = get();
        if (
          !validCreation(chapter, draft) ||
          !hasCreationSound(chapter, draft) ||
          s.creations.length >= 200
        )
          return false;
        const id = `piece-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
        const creation = {
          ...draft,
          title: draft.title.trim() || CHAPTER_CREATIONS[chapter]!.title,
          id,
          savedId: id,
          chapter,
          updatedAt: new Date().toISOString(),
        };
        set({ journey: practise(s.journey), creations: [...s.creations, creation] });
        return true;
      },
      saveCreation: (chapter) => {
        const s = get(),
          draft =
            s.creationDrafts[chapter] ??
            (CHAPTER_CREATIONS[chapter] ? freshCreation(chapter) : undefined);
        if (!draft || !validCreation(chapter, draft) || !hasCreationSound(chapter, draft))
          return false;
        if (s.creations.length >= 200 && !s.creations.some((c) => c.id === draft.savedId))
          return false;
        const id =
          s.creations.find((c) => c.id === draft.savedId && c.chapter === chapter)?.id ??
          `piece-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
        const creation = {
          ...draft,
          title: draft.title.trim() || CHAPTER_CREATIONS[chapter]!.title,
          savedId: id,
          id,
          chapter,
          updatedAt: new Date().toISOString(),
        };
        set({
          journey: practise(s.journey),
          creations: [...s.creations.filter((c) => c.id !== id), creation],
          creationDrafts: { ...s.creationDrafts, [chapter]: creation },
        });
        return true;
      },
      loadCreation: (id) => {
        const saved = get().creations.find((c) => c.id === id);
        if (!saved) return false;
        const draft = get().creationDrafts[saved.chapter];
        if (draft?.savedId === id) return true;
        // Only this chapter's draft will be displaced. Preserve any work in it first.
        if (
          draft &&
          !matchesPiece(
            draft,
            get().creations.find((c) => c.id === draft.savedId) ?? freshCreation(saved.chapter),
          ) &&
          !get().saveVariation(saved.chapter, draft)
        )
          return false;
        set({
          creationDrafts: {
            ...get().creationDrafts,
            [saved.chapter]: { ...saved, savedId: saved.id },
          },
        });
        return true;
      },
      newCreation: (chapter) => {
        if (CHAPTER_CREATIONS[chapter])
          set({ creationDrafts: { ...get().creationDrafts, [chapter]: freshCreation(chapter) } });
      },
      setConfidence: (value) => set({ confidence: Math.max(0, Math.min(1, value)) }),
      patchSettings: (patch) => set({ settings: { ...get().settings, ...patch } }),
      updateSRItem: (item) => set({ srItems: { ...get().srItems, [item.id]: item } }),
      ensureSRPool: (midis, grade) => {
        const items = { ...get().srItems };
        const result: SRItem[] = [];
        for (const midi of midis) {
          const id = `note_${midi}`;
          items[id] ??= newSRItem(id, "note-reading", grade);
          result.push(items[id]!);
        }
        set({ srItems: items });
        return result;
      },
      recordPractice: ({
        midi,
        correct,
        responseMs,
        topicId,
        trackHeat = true,
        guided = false,
        sessionGrade,
        evidence,
      }) => {
        const s = get();
        const streak = correct ? s.currentStreak + 1 : 0;
        const fever = streak >= FEVER_THRESHOLD;
        const points = correct ? Math.round(10 * (fever ? 2 : 1)) : 0;
        const mastery = s.mastery[topicId] ?? emptyMastery(topicId);
        const recent = [...mastery.recentCorrect, correct].slice(-10);
        const nextMastery: SkillMastery = {
          ...mastery,
          attempts: mastery.attempts + 1,
          correct: mastery.correct + (correct ? 1 : 0),
          totalResponseMs: mastery.totalResponseMs + responseMs,
          bestConfidence: Math.max(mastery.bestConfidence, s.confidence),
          recentCorrect: recent,
        };
        const heat = s.heatmap[midi] ?? { attempts: 0, correct: 0 };
        const totalNotes = s.totalNotesPlayed + 1;
        const totalCorrect = s.totalCorrectNotes + (correct ? 1 : 0);
        const { recentAtGrade, gradeTopicCorrect, gradeLevel, leveledUp } = judgeGrade(
          s,
          topicId,
          correct,
          topicId === "note-reading-c4-b4" &&
            s.gradeLevel === 1 &&
            [53, 62, 65, 69, 71].includes(midi)
            ? midi === 53
              ? ["new-notes", "bass-f"]
              : ["new-notes"]
            : topicId === "rhythm" && evidence
              ? [evidence]
              : [],
          !guided && (sessionGrade === undefined || sessionGrade === s.gradeLevel),
        );
        const isNoteReading = topicId === "note-reading-c4-b4";
        const heatmap =
          !guided && trackHeat && isNoteReading
            ? { ...s.heatmap, [midi]: recordNoteAttempt(heat, correct) }
            : s.heatmap;
        const questMode: QuestMode = s.inBrokenBladeRecovery
          ? "recovery"
          : isNoteReading
            ? "practice"
            : "study";

        set({
          journey: practise({ ...s.journey, guided: s.journey.guided + Number(guided) }),
          currentStreak: streak,
          bestStreak: Math.max(s.bestStreak, streak),
          totalNotesPlayed: totalNotes,
          totalCorrectNotes: totalCorrect,
          recentAtGrade,
          gradeTopicCorrect,
          lastActiveAt: new Date().toISOString(),
          harmonyPoints: s.harmonyPoints + points,
          mastery: guided ? s.mastery : { ...s.mastery, [topicId]: nextMastery },
          heatmap,
          weakNotesMidi: weakNotesFor(heatmap),
          quests: correct ? bumpQuest(s.quests, questMode) : s.quests,
          gradeLevel,
        });
        return { points, fever, leveledUp, newGrade: gradeLevel };
      },
      finishRecoveryIfDone: (sessionCorrect) => {
        if (!get().inBrokenBladeRecovery) return;
        if (sessionCorrect >= BROKEN_BLADE_LENGTH) {
          set({ inBrokenBladeRecovery: false, currentStreak: 1 });
        }
      },
      recordRealtime: (hit) => {
        const s = get();
        const judged = judgeGrade(s, "realtime", hit);
        set({
          journey: practise(s.journey),
          lastActiveAt: new Date().toISOString(),
          currentStreak: hit ? s.currentStreak + 1 : 0,
          bestStreak: hit ? Math.max(s.bestStreak, s.currentStreak + 1) : s.bestStreak,
          harmonyPoints: s.harmonyPoints + (hit ? 8 : 0),
          quests: hit ? bumpQuest(s.quests, "realtime") : s.quests,
          recentAtGrade: judged.recentAtGrade,
          gradeTopicCorrect: judged.gradeTopicCorrect,
          gradeLevel: judged.gradeLevel,
        });
        return { leveledUp: judged.leveledUp, newGrade: judged.gradeLevel };
      },
      recordDuel: (valid, points, guided = false) => {
        const s = get();
        const judged = judgeGrade(s, "duel", valid, [], !guided);
        set({
          journey: practise({ ...s.journey, guided: s.journey.guided + Number(guided) }),
          lastActiveAt: new Date().toISOString(),
          harmonyPoints: s.harmonyPoints + points,
          quests: valid ? bumpQuest(s.quests, "duel") : s.quests,
          recentAtGrade: judged.recentAtGrade,
          gradeTopicCorrect: judged.gradeTopicCorrect,
          gradeLevel: judged.gradeLevel,
        });
        return { leveledUp: judged.leveledUp, newGrade: judged.gradeLevel };
      },
      winDuel: () =>
        set({
          duelWins: get().duelWins + 1,
          harmonyPoints: get().harmonyPoints + 40,
        }),
      claimQuest: (id) => {
        const quests = get().quests.map((q) => {
          if (q.id !== id || q.claimed || q.progressCount < q.targetCount) return q;
          return { ...q, claimed: true };
        });
        const claimed = get().quests.find((q) => q.id === id);
        const already = claimed?.claimed;
        const complete = claimed && claimed.progressCount >= claimed.targetCount;
        set({
          quests,
          harmonyPoints:
            !already && complete
              ? get().harmonyPoints + (claimed.rewardHarmonyPoints ?? 0)
              : get().harmonyPoints,
        });
      },
      recordHeat: (midi, correct) => {
        const heat = get().heatmap[midi] ?? { attempts: 0, correct: 0 };
        set({
          heatmap: {
            ...get().heatmap,
            [midi]: {
              attempts: heat.attempts + 1,
              correct: heat.correct + (correct ? 1 : 0),
            },
          },
        });
      },
      resetProgress: () => {
        set({
          ...initial,
          hydrated: true,
          onboardingDone: true,
          lastActiveAt: new Date().toISOString(),
          questsDay: dayKey(),
          quests: defaultQuests(0),
        });
        if (typeof window !== "undefined") clearPhraseProgress(window.localStorage);
      },
    }),
    {
      name: SAVE_KEY,
      storage: createProgressStorage((data) => validateData(migrateSave(data))),
      skipHydration: true,
      merge: (persisted, current) => ({
        ...current,
        ...migrateSave(persisted),
        hydrated: current.hydrated,
      }),
      partialize: (s) => {
        // Persist only the declared data fields, never actions or unknown imported keys.
        return Object.fromEntries(
          Object.keys(initial)
            .filter((key) => key !== "hydrated")
            .map((key) => [key, s[key as keyof GameState]]),
        ) as GameSave;
      },
    },
  ),
);

export function questRoute(mode: QuestMode, grade = 0): AppRoute {
  if (mode === "duel") return "/duel";
  if (mode === "realtime") return "/realtime";
  if (mode === "study") {
    const route = levelFor(grade).route;
    return route === "/practice" || route === "/duel" || route === "/realtime" ? "/sensory" : route;
  }
  return "/practice";
}

export type GradeProgress = {
  grade: number;
  answered: number;
  needed: number;
  accuracy: number;
  neededAccuracy: number;
  /** Correct answers still required if every remaining answer is right. */
  remaining: number;
  maxed: boolean;
  missingTopics: string[];
};

/** How close the knight is to the next grade, for the hall and summaries. */
export function gradeProgress(s: {
  gradeLevel: number;
  recentAtGrade: boolean[];
  gradeTopicCorrect?: Record<string, number>;
}): GradeProgress {
  const threshold = GRADE_THRESHOLDS[s.gradeLevel];
  const recent = s.recentAtGrade ?? [];
  if (!threshold || s.gradeLevel >= MAX_GRADE) {
    return {
      grade: s.gradeLevel,
      answered: recent.length,
      needed: 0,
      accuracy: 1,
      neededAccuracy: 1,
      remaining: 0,
      maxed: true,
      missingTopics: [],
    };
  }
  const correct = recent.filter(Boolean).length;
  const needed = threshold.minSessionAttempts;
  const accuracy = recent.length ? correct / recent.length : 0;
  const remaining = Math.max(0, Math.ceil(needed * threshold.minSessionAccuracy) - correct);
  return {
    grade: s.gradeLevel,
    answered: recent.length,
    needed,
    accuracy,
    neededAccuracy: threshold.minSessionAccuracy,
    remaining,
    maxed: false,
    missingTopics: missingSkills(s.gradeLevel, s.gradeTopicCorrect),
  };
}
