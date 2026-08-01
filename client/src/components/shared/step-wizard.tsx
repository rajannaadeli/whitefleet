import { useEffect, useId, useState } from 'react';
import { Check, ChevronLeft, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface WizardStep {
  id: string;
  /** Short human-readable title shown in the step indicator */
  title: string;
  /** Optional subtitle shown below the main form title when this step is active */
  description?: string;
  /** Return false to block advancing to the next step */
  validate?: () => boolean | string; // false or error message string
}

interface StepWizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Title shown at the top of the sheet (stays constant across all steps) */
  title: string;
  steps: WizardStep[];
  /** Zero-based index of the current step */
  currentStep: number;
  onStepChange: (step: number) => void;
  /** Content for each step — index matches steps array */
  children: React.ReactNode[];
  /** Called when user submits the final step */
  onComplete: () => void;
  saving?: boolean;
  /** Label for the final submit button. Defaults to "Save" */
  saveLabel?: string;
  /**
   * If provided, form state is auto-saved to sessionStorage on every step change.
   * When the sheet re-opens with saved state, a "Continue where you left off?" banner appears.
   */
  draftKey?: string;
  /** Callback to restore draft — receives the parsed draft object */
  onRestoreDraft?: (draft: unknown) => void;
  /** Current form state to persist as draft */
  draftState?: unknown;
  /** Width of the sheet. 'default' = 50vw, 'wide' = 65vw */
  size?: 'default' | 'wide';
  /** If true, hides footer buttons (for read-only views) */
  readOnly?: boolean;
}

// ─── Step Indicator ───────────────────────────────────────────────────────────

function StepIndicator({
  steps,
  currentStep,
  onStepClick,
}: {
  steps: WizardStep[];
  currentStep: number;
  onStepClick: (index: number) => void;
}) {
  return (
    <div className="flex items-center gap-0 w-full">
      {steps.map((step, index) => {
        const isDone = index < currentStep;
        const isCurrent = index === currentStep;
        const isUpcoming = index > currentStep;

        return (
          <div key={step.id} className="flex items-center flex-1 min-w-0">
            {/* Step node */}
            <button
              type="button"
              onClick={() => isDone && onStepClick(index)}
              disabled={!isDone}
              className={cn(
                'flex items-center gap-2 group shrink-0',
                isDone && 'cursor-pointer',
                !isDone && 'cursor-default',
              )}
              aria-current={isCurrent ? 'step' : undefined}
            >
              {/* Circle */}
              <span
                className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold transition-all duration-200',
                  isDone && 'border-primary bg-primary text-primary-foreground',
                  isCurrent && 'border-primary bg-background text-primary ring-2 ring-primary/20',
                  isUpcoming && 'border-muted-foreground/30 bg-background text-muted-foreground/50',
                )}
              >
                {isDone ? <Check className="size-3.5" /> : index + 1}
              </span>

              {/* Label — only shown on tablet+ */}
              <span
                className={cn(
                  'hidden sm:block text-xs font-medium truncate transition-colors duration-200',
                  isCurrent && 'text-foreground',
                  isDone && 'text-primary group-hover:underline',
                  isUpcoming && 'text-muted-foreground/50',
                )}
              >
                {step.title}
              </span>
            </button>

            {/* Connector line */}
            {index < steps.length - 1 && (
              <div className="flex-1 mx-2 h-px transition-colors duration-200 bg-border">
                <div
                  className={cn(
                    'h-full transition-all duration-300',
                    isDone ? 'bg-primary w-full' : 'bg-transparent w-0',
                  )}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── Draft Banner ─────────────────────────────────────────────────────────────

function DraftBanner({
  onRestore,
  onDiscard,
}: {
  onRestore: () => void;
  onDiscard: () => void;
}) {
  return (
    <div className="mx-6 mt-4 flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5">
      <p className="text-xs text-amber-800 font-medium">
        You have an unsaved draft for this form.
      </p>
      <div className="flex gap-2 shrink-0">
        <Button
          size="sm"
          variant="outline"
          className="h-6 text-xs border-amber-300 hover:bg-amber-100"
          onClick={onDiscard}
        >
          Discard
        </Button>
        <Button
          size="sm"
          className="h-6 text-xs bg-amber-600 hover:bg-amber-700 text-white"
          onClick={onRestore}
        >
          Continue
        </Button>
      </div>
    </div>
  );
}

// ─── StepWizard ──────────────────────────────────────────────────────────────

export function StepWizard({
  open,
  onOpenChange,
  title,
  steps,
  currentStep,
  onStepChange,
  children,
  onComplete,
  saving = false,
  saveLabel = 'Save',
  draftKey,
  onRestoreDraft,
  draftState,
  size = 'default',
  readOnly = false,
}: StepWizardProps) {
  const [validationError, setValidationError] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [hasDraft, setHasDraft] = useState(false);
  const titleId = useId();

  const widthClass = size === 'wide' ? 'sm:max-w-[65vw]' : 'sm:max-w-[50vw]';
  const isLastStep = currentStep === steps.length - 1;
  const activeStep = steps[currentStep];

  // ── Draft management ──────────────────────────────────────────────────────

  // Check for existing draft on open
  useEffect(() => {
    if (!open || !draftKey) return;
    const saved = sessionStorage.getItem(draftKey);
    if (saved) {
      setHasDraft(true);
    }
  }, [open, draftKey]);

  // Save draft whenever draftState changes
  useEffect(() => {
    if (!draftKey || !open) return;
    if (draftState !== undefined) {
      sessionStorage.setItem(draftKey, JSON.stringify(draftState));
    }
  }, [draftKey, draftState, open]);

  const handleRestoreDraft = () => {
    if (!draftKey || !onRestoreDraft) return;
    try {
      const saved = sessionStorage.getItem(draftKey);
      if (saved) onRestoreDraft(JSON.parse(saved));
    } catch {}
    setHasDraft(false);
  };

  const handleDiscardDraft = () => {
    if (draftKey) sessionStorage.removeItem(draftKey);
    setHasDraft(false);
  };

  // ── Navigation ────────────────────────────────────────────────────────────

  const triggerShake = () => {
    setShake(true);
    setTimeout(() => setShake(false), 500);
  };

  const handleNext = () => {
    setValidationError(null);
    if (activeStep.validate) {
      const result = activeStep.validate();
      if (result === false) {
        triggerShake();
        setValidationError('Please fill in the required fields to continue.');
        return;
      }
      if (typeof result === 'string') {
        triggerShake();
        setValidationError(result);
        return;
      }
    }
    if (isLastStep) {
      onComplete();
    } else {
      onStepChange(currentStep + 1);
    }
  };

  const handleBack = () => {
    setValidationError(null);
    onStepChange(currentStep - 1);
  };

  const handleOpenChange = (v: boolean) => {
    if (!v && draftKey) {
      // Keep draft alive when closing — user can continue later
    }
    onOpenChange(v);
  };

  // ── Children ──────────────────────────────────────────────────────────────

  const childArray = Array.isArray(children) ? children : [children];

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        side="right"
        className={cn(
          'flex flex-col gap-0 p-0 max-w-full min-w-1/2',
          widthClass,
        )}
      >
        {/* ── Header ── */}
        <SheetHeader className="px-6 pt-6 pb-4 border-b shrink-0 space-y-4">
          <div>
            <SheetTitle id={titleId} className="text-lg">
              {title}
            </SheetTitle>
            {activeStep?.description && (
              <SheetDescription className="text-sm text-muted-foreground mt-1">
                {activeStep.description}
              </SheetDescription>
            )}
          </div>

          {/* Step indicator */}
          <StepIndicator
            steps={steps}
            currentStep={currentStep}
            onStepClick={onStepChange}
          />
        </SheetHeader>

        {/* ── Draft restore banner ── */}
        {hasDraft && onRestoreDraft && (
          <DraftBanner
            onRestore={handleRestoreDraft}
            onDiscard={handleDiscardDraft}
          />
        )}

        {/* ── Step content ── */}
        <div
          className={cn(
            'flex-1 overflow-y-auto px-6 py-5 transition-all duration-150',
            shake && 'animate-shake',
          )}
          key={currentStep} // remount content on step change for clean focus
        >
          {/* Validation error */}
          {validationError && (
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/8 px-3.5 py-2.5">
              <span className="size-1.5 rounded-full bg-destructive shrink-0" />
              <p className="text-sm text-destructive font-medium">{validationError}</p>
            </div>
          )}

          {/* Current step's content */}
          {childArray[currentStep]}
        </div>

        {/* ── Footer ── */}
        {!readOnly && (
          <SheetFooter className="px-6 py-4 border-t shrink-0 flex flex-row items-center justify-between gap-3">
            {/* Back button */}
            <Button
              variant="ghost"
              onClick={handleBack}
              disabled={currentStep === 0 || saving}
              className={cn(
                'gap-1.5',
                currentStep === 0 && 'invisible',
              )}
            >
              <ChevronLeft className="size-4" />
              Back
            </Button>

            {/* Step count hint (mobile) */}
            <span className="text-xs text-muted-foreground hidden xs:block">
              Step {currentStep + 1} of {steps.length}
            </span>

            {/* Next / Submit button */}
            <Button
              onClick={handleNext}
              disabled={saving}
              className="min-w-[110px]"
            >
              {saving && <Loader2 className="mr-2 size-4 animate-spin" />}
              {saving
                ? 'Saving…'
                : isLastStep
                ? saveLabel
                : 'Continue →'}
            </Button>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
