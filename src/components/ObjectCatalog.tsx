import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import { Box, Laptop, BookOpen, Trash2 } from "lucide-react";

interface PlacedObject {
  id: string;
  type: string;
  weight: number;
  position: { x: number; y: number; z: number };
}

interface ObjectCatalogProps {
  placedObjects: PlacedObject[];
  onPlaceObject: (type: string, weight: number) => void;
  onRemoveObject: (id: string) => void;
  onUpdateWeight: (id: string, weight: number) => void;
  isPlacementMode: boolean;
  currentWeight: number;
  onWeightChange: (weight: number) => void;
}

const objectTypes = [
  { type: "box", label: "Box", icon: Box, defaultWeight: 5 },
  { type: "laptop", label: "Laptop", icon: Laptop, defaultWeight: 2 },
  { type: "book", label: "Book", icon: BookOpen, defaultWeight: 1 },
];

export const ObjectCatalog = ({
  placedObjects,
  onPlaceObject,
  onRemoveObject,
  onUpdateWeight,
  isPlacementMode,
  currentWeight,
  onWeightChange,
}: ObjectCatalogProps) => {
  return (
    <Card className="p-4 bg-card border-border">
      <h3 className="text-sm font-semibold text-foreground mb-3">Object Placement</h3>
      
      {isPlacementMode ? (
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">
            Click on table surface to place object
          </p>
          
          <div>
            <Label className="text-xs text-muted-foreground mb-2">
              Weight: {currentWeight} kg
            </Label>
            <Slider
              value={[currentWeight]}
              onValueChange={(value) => onWeightChange(value[0])}
              min={1}
              max={50}
              step={1}
              className="mt-2"
            />
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 mb-4">
            {objectTypes.map(({ type, label, icon: Icon, defaultWeight }) => (
              <Button
                key={type}
                variant="outline"
                size="sm"
                className="flex flex-col items-center gap-1 h-auto py-3"
                onClick={() => {
                  onWeightChange(defaultWeight);
                  onPlaceObject(type, defaultWeight);
                }}
              >
                <Icon className="h-4 w-4" />
                <span className="text-xs">{label}</span>
              </Button>
            ))}
          </div>

          {placedObjects.length > 0 && (
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">Placed Objects</Label>
              {placedObjects.map((obj) => (
                <div
                  key={obj.id}
                  className="flex items-center justify-between p-2 bg-muted/50 rounded"
                >
                  <div className="flex-1">
                    <p className="text-xs font-medium text-foreground capitalize">
                      {obj.type}
                    </p>
                    <Slider
                      value={[obj.weight]}
                      onValueChange={(value) => onUpdateWeight(obj.id, value[0])}
                      min={1}
                      max={50}
                      step={1}
                      className="mt-1"
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      {obj.weight} kg
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="ml-2 h-8 w-8"
                    onClick={() => onRemoveObject(obj.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </Card>
  );
};
