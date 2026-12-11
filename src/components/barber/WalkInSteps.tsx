import { WALK_IN_STEPS, type WalkInStepKey } from "@/lib/barber/walk-in";

type WalkInStepsProps = {
  current: WalkInStepKey;
};

export function WalkInSteps({ current }: WalkInStepsProps) {
  const currentIndex = WALK_IN_STEPS.findIndex((step) => step.key === current);

  return (
    <ol aria-label="خطوات الحجز المباشر" className="grid grid-cols-3 gap-2 text-sm">
      {WALK_IN_STEPS.map((step, index) => {
        const isCurrent = index === currentIndex;
        const isDone = index < currentIndex;
        let stateClass = "border-line bg-surface-raised text-muted";

        if (isCurrent) {
          stateClass = "border-brand bg-brand text-brand-contrast";
        } else if (isDone) {
          stateClass = "border-line bg-brand-soft text-ink";
        }

        return (
          <li
            key={step.key}
            aria-current={isCurrent ? "step" : undefined}
            className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border px-2 font-medium ${stateClass}`}
          >
            <span aria-hidden="true">{index + 1}</span>
            <span>{step.label}</span>
          </li>
        );
      })}
    </ol>
  );
}