import { createFileRoute } from "@tanstack/react-router";
import { QuizScreen } from "@/components/game/quiz-screen";
import { scaleExercise } from "@/lib/game/exercises";
import { useGameStore } from "@/lib/game/store";

export const Route = createFileRoute("/scale")({
  component: ScaleRoute,
});

function ScaleRoute() {
  const grade = useGameStore((s) => s.gradeLevel);
  return (
    <QuizScreen
      studyRoute="/scale"
      title="Scales"
      topicId="scales"
      make={(rng) => scaleExercise(grade, rng, useGameStore.getState().journey.scaleMiss)}
      seedKey="scales"
      intro="Fill the gap in the major scale. Use one of each letter and place half steps between 3–4 and 7–8. Play the scale to check its shape."
      lessonLevel={3}
    />
  );
}
