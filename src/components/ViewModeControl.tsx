import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Layers, Eye, Grid3x3 } from "lucide-react";

interface ViewModeControlProps {
  viewMode: "normal" | "exploded" | "isolated";
  onViewModeChange: (mode: "normal" | "exploded" | "isolated") => void;
  selectedPart: string | null;
  onPartSelect: (part: string | null) => void;
  availableParts: string[];
}

export const ViewModeControl = ({
  viewMode,
  onViewModeChange,
  selectedPart,
  onPartSelect,
  availableParts,
}: ViewModeControlProps) => {
  return (
    <Card className="p-4 bg-card border-border">
      <h3 className="text-sm font-semibold text-foreground mb-3">View Mode</h3>
      
      <div className="space-y-2 mb-4">
        <Button
          variant={viewMode === "normal" ? "default" : "outline"}
          size="sm"
          className="w-full justify-start"
          onClick={() => onViewModeChange("normal")}
        >
          <Grid3x3 className="h-4 w-4 mr-2" />
          Normal View
        </Button>
        
        <Button
          variant={viewMode === "exploded" ? "default" : "outline"}
          size="sm"
          className="w-full justify-start"
          onClick={() => onViewModeChange("exploded")}
        >
          <Layers className="h-4 w-4 mr-2" />
          Exploded View
        </Button>
        
        <Button
          variant={viewMode === "isolated" ? "default" : "outline"}
          size="sm"
          className="w-full justify-start"
          onClick={() => onViewModeChange("isolated")}
        >
          <Eye className="h-4 w-4 mr-2" />
          Isolated View
        </Button>
      </div>

      {viewMode === "isolated" && (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground mb-2">Select Part</p>
          {availableParts.map((part) => (
            <Button
              key={part}
              variant={selectedPart === part ? "default" : "outline"}
              size="sm"
              className="w-full justify-start text-xs"
              onClick={() => onPartSelect(part === selectedPart ? null : part)}
            >
              {part}
            </Button>
          ))}
        </div>
      )}
    </Card>
  );
};
