import { Card } from "@/components/ui/card";
import { AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

interface StressIndicatorProps {
  load: number;
}

export const StressIndicator = ({ load }: StressIndicatorProps) => {
  const getStressLevel = () => {
    if (load === 0) return { level: "No Load", color: "text-muted-foreground", bg: "bg-muted" };
    if (load <= 5) return { level: "Safe", color: "text-stress-safe", bg: "bg-stress-safe/20" };
    if (load <= 10) return { level: "Moderate", color: "text-stress-moderate", bg: "bg-stress-moderate/20" };
    if (load <= 20) return { level: "Warning", color: "text-stress-warning", bg: "bg-stress-warning/20" };
    return { level: "Danger", color: "text-stress-danger", bg: "bg-stress-danger/20" };
  };

  const stress = getStressLevel();
  const percentage = Math.min((load / 50) * 100, 100);

  return (
    <Card className="p-6 bg-card border-border">
      <h3 className="text-lg font-semibold mb-4 text-foreground">Stress Analysis</h3>
      
      {/* Stress Level Badge */}
      <div className={cn("p-3 rounded-lg mb-4", stress.bg)}>
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-foreground">Status:</span>
          <span className={cn("text-sm font-bold", stress.color)}>{stress.level}</span>
        </div>
      </div>

      {/* Stress Bar */}
      <div className="space-y-2 mb-4">
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>0 kg</span>
          <span>50 kg</span>
        </div>
        <div className="h-3 bg-secondary rounded-full overflow-hidden">
          <div
            className={cn(
              "h-full transition-all duration-300",
              load === 0 && "bg-muted",
              load > 0 && load <= 5 && "bg-stress-safe",
              load > 5 && load <= 10 && "bg-stress-moderate",
              load > 10 && load <= 20 && "bg-stress-warning",
              load > 20 && "bg-stress-danger"
            )}
            style={{ width: `${percentage}%` }}
          />
        </div>
      </div>

      {/* Warning Message */}
      {load > 20 && (
        <div className="flex items-start gap-2 p-3 bg-stress-danger/10 border border-stress-danger/30 rounded-lg">
          <AlertTriangle className="h-4 w-4 text-stress-danger mt-0.5 flex-shrink-0" />
          <div className="text-xs text-foreground">
            <p className="font-semibold mb-1">Unsafe Load Detected</p>
            <p className="text-muted-foreground">
              Load exceeds recommended capacity. Structural failure may occur at screw points.
            </p>
          </div>
        </div>
      )}

      {/* Legend */}
      <div className="mt-4 pt-4 border-t border-border">
        <p className="text-xs font-semibold mb-2 text-foreground">Stress Legend</p>
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-sm bg-stress-safe" />
            <span className="text-xs text-muted-foreground">Safe (0-5 kg)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-sm bg-stress-moderate" />
            <span className="text-xs text-muted-foreground">Moderate (5-10 kg)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-sm bg-stress-warning" />
            <span className="text-xs text-muted-foreground">Warning (10-20 kg)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-sm bg-stress-danger" />
            <span className="text-xs text-muted-foreground">Danger (20+ kg)</span>
          </div>
        </div>
      </div>
    </Card>
  );
};
