import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, Check } from "lucide-react";
import { cn } from "@/lib/utils";

interface StepIndicatorProps {
  currentStep: number;
  totalSteps: number;
  onNext: () => void;
  onPrev: () => void;
  furnitureType?: 'table' | 'nightstand' | 'bookcase';
}

const tableAssemblySteps = [
  "Prepare Components",
  "Attach Leg 1",
  "Attach Leg 2",
  "Attach Legs 3 & 4",
  "Install Lower Shelf",
  "Final Assembly",
];

const nightstandAssemblySteps = [
  "Preparation",
  "Attach Bottom Panel",
  "Attach Top Panel",
  "Install Back Panel",
  "Install Middle Shelf",
  "Assemble Drawer",
  "Install Drawer",
  "Final Assembly",
];

const bookcaseAssemblySteps = [
  "Preparation",
  "Insert Dowels",
  "Connect Side Panels",
  "Secure Back Panel",
  "Install Shelf Pegs",
  "Add Shelves",
  "Final Assembly",
];

export const StepIndicator = ({ currentStep, totalSteps, onNext, onPrev, furnitureType = 'table' }: StepIndicatorProps) => {
  const assemblySteps = furnitureType === 'nightstand' 
    ? nightstandAssemblySteps 
    : furnitureType === 'bookcase' 
    ? bookcaseAssemblySteps 
    : tableAssemblySteps;
  return (
    <Card className="p-6 bg-card border-border">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-foreground">Assembly Progress</h3>
        <span className="text-sm text-muted-foreground">
          {currentStep}/{totalSteps}
        </span>
      </div>

      {/* Steps List */}
      <div className="space-y-2 mb-6">
        {assemblySteps.map((step, index) => {
          const stepNumber = index + 1;
          const isCompleted = stepNumber < currentStep;
          const isCurrent = stepNumber === currentStep;
          
          return (
            <div
              key={stepNumber}
              className={cn(
                "flex items-center gap-3 p-3 rounded-lg transition-all",
                isCurrent && "bg-primary/10 border border-primary",
                isCompleted && "bg-muted/50",
                !isCurrent && !isCompleted && "bg-secondary/30"
              )}
            >
              <div
                className={cn(
                  "flex items-center justify-center w-6 h-6 rounded-full text-xs font-semibold transition-all",
                  isCurrent && "bg-primary text-primary-foreground",
                  isCompleted && "bg-stress-safe text-background",
                  !isCurrent && !isCompleted && "bg-muted text-muted-foreground"
                )}
              >
                {isCompleted ? <Check className="h-3 w-3" /> : stepNumber}
              </div>
              <span
                className={cn(
                  "text-sm transition-all",
                  isCurrent && "font-semibold text-foreground",
                  isCompleted && "text-muted-foreground line-through",
                  !isCurrent && !isCompleted && "text-muted-foreground"
                )}
              >
                {step}
              </span>
            </div>
          );
        })}
      </div>

      {/* Navigation Buttons */}
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={onPrev}
          disabled={currentStep === 1}
          className="flex-1"
        >
          <ChevronLeft className="h-4 w-4 mr-1" />
          Previous
        </Button>
        <Button
          variant="default"
          size="sm"
          onClick={onNext}
          disabled={currentStep === totalSteps}
          className="flex-1"
        >
          Next
          <ChevronRight className="h-4 w-4 ml-1" />
        </Button>
      </div>
    </Card>
  );
};
