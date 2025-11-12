import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Weight } from "lucide-react";

interface ControlPanelProps {
  load: number;
  onLoadChange: (value: number) => void;
}

export const ControlPanel = ({ load, onLoadChange }: ControlPanelProps) => {
  return (
    <Card className="p-6 bg-card border-border">
      <h3 className="text-lg font-semibold mb-4 text-foreground">Simulation Controls</h3>
      
      <div className="space-y-6">
        {/* Load Control */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label className="flex items-center gap-2 text-foreground">
              <Weight className="h-4 w-4 text-primary" />
              Load (kg)
            </Label>
            <span className="text-sm font-mono text-muted-foreground">{load} kg</span>
          </div>
          <Slider
            value={[load]}
            onValueChange={(values) => onLoadChange(values[0])}
            min={0}
            max={50}
            step={1}
            className="w-full"
          />
          <p className="text-xs text-muted-foreground">
            Simulate weight on the table surface
          </p>
        </div>
      </div>
    </Card>
  );
};
