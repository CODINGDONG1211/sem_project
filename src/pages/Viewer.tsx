import { useState, useEffect } from "react";
import { Canvas3D } from "@/components/Canvas3D";
import { ControlPanel } from "@/components/ControlPanel";
import { StepIndicator } from "@/components/StepIndicator";
import { StressIndicator } from "@/components/StressIndicator";
import { TorqueIndicator } from "@/components/TorqueIndicator";
import { ObjectCatalog } from "@/components/ObjectCatalog";
import { ViewModeControl } from "@/components/ViewModeControl";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Camera, Download, XCircle } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";

interface PlacedObject {
  id: string;
  type: string;
  weight: number;
  position: { x: number; y: number; z: number };
}

const Viewer = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const [furnitureType, setFurnitureType] = useState<'table' | 'nightstand' | 'bookcase'>('table');
  const [currentStep, setCurrentStep] = useState(1);
  const [load, setLoad] = useState(0);
  const [isARMode, setIsARMode] = useState(false);
  const [torque, setTorque] = useState(0);
  const [isPlacementMode, setIsPlacementMode] = useState(false);
  const [placedObjects, setPlacedObjects] = useState<PlacedObject[]>([]);
  const [currentObjectWeight, setCurrentObjectWeight] = useState(5);
  const [viewMode, setViewMode] = useState<"normal" | "exploded" | "isolated">("normal");
  const [selectedPart, setSelectedPart] = useState<string | null>(null);

  // Read furniture type from URL parameter
  useEffect(() => {
    const product = searchParams.get('product');
    if (product === 'nightstand') {
      setFurnitureType('nightstand');
    } else if (product === 'bookcase') {
      setFurnitureType('bookcase');
    } else {
      setFurnitureType('table');
    }
  }, [searchParams]);

  // Reset current step when furniture type changes or if step is out of bounds
  useEffect(() => {
    const maxSteps = furnitureType === 'nightstand' ? 8 : furnitureType === 'bookcase' ? 7 : 6;
    if (currentStep > maxSteps) {
      setCurrentStep(maxSteps);
    } else if (currentStep < 1) {
      setCurrentStep(1);
    }
  }, [furnitureType]);

  // Furniture-specific configuration
  const totalSteps = furnitureType === 'nightstand' ? 8 : furnitureType === 'bookcase' ? 7 : 6;
  const productName = furnitureType === 'nightstand' 
    ? 'IKEA LILLBERGET Nightstand' 
    : furnitureType === 'bookcase' 
    ? 'IKEA BILLY Bookcase' 
    : 'IKEA LACK Coffee Table';
  const productId = furnitureType === 'nightstand' 
    ? 'AA-2416660-3-100' 
    : furnitureType === 'bookcase' 
    ? 'AA-2294027-2-100' 
    : 'AA-472482-3';
  
  const availableParts = furnitureType === 'nightstand' 
    ? ["top_panel", "side_panel_left", "side_panel_right", "back_panel", "bottom_panel", "middle_shelf", "drawer_group"]
    : furnitureType === 'bookcase'
    ? ["top_panel", "bottom_panel", "side_panel_left", "side_panel_right", "back_panel", "shelf_1", "shelf_2", "shelf_3", "shelf_4", "shelf_5"]
    : ["tabletop", "leg1", "leg2", "leg3", "leg4", "shelf"];

  const handleNextStep = () => {
    if (currentStep < totalSteps) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handlePrevStep = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleARMode = () => {
    // Check if assembly is complete based on furniture type
    const requiredStep = furnitureType === 'nightstand' ? 8 : furnitureType === 'bookcase' ? 7 : 6;
    if (currentStep < requiredStep) {
      toast({
        title: "Complete Assembly First",
        description: `Please complete all assembly steps (step ${requiredStep}) before using AR mode.`,
        variant: "destructive",
      });
      return;
    }
    setIsARMode(true);
  };

  const handleARSessionEnd = () => {
    setIsARMode(false);
  };

  const handlePlaceObject = (type: string, weight: number) => {
    setIsPlacementMode(true);
    setCurrentObjectWeight(weight);
    toast({
      title: "Placement Mode Active",
      description: "Click on the table surface to place the object.",
    });
  };

  const handleObjectPlaced = (position: { x: number; y: number; z: number }) => {
    const newObject: PlacedObject = {
      id: `obj-${Date.now()}`,
      type: isPlacementMode ? "box" : "box",
      weight: currentObjectWeight,
      position,
    };
    setPlacedObjects([...placedObjects, newObject]);
    setIsPlacementMode(false);
  };

  const handleRemoveObject = (id: string) => {
    setPlacedObjects(placedObjects.filter((obj) => obj.id !== id));
  };

  const handleUpdateObjectWeight = (id: string, weight: number) => {
    setPlacedObjects(
      placedObjects.map((obj) =>
        obj.id === id ? { ...obj, weight } : obj
      )
    );
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => navigate("/")} disabled={isARMode}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div>
              <h1 className="text-xl font-bold text-foreground">{productName}</h1>
              <p className="text-sm text-muted-foreground">Model ID: {productId}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isARMode ? (
              <Button variant="destructive" size="sm" onClick={handleARSessionEnd}>
                <XCircle className="h-4 w-4 mr-2" />
                Exit AR
              </Button>
            ) : (
              <>
                <Button variant="outline" size="sm" onClick={handleARMode}>
                  <Camera className="h-4 w-4 mr-2" />
                  AR View
                </Button>
                <Button variant="outline" size="sm">
                  <Download className="h-4 w-4 mr-2" />
                  Export
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="container mx-auto px-4 py-6">
        {isARMode ? (
          <div className="w-full h-[calc(100vh-120px)]">
            <Canvas3D 
              currentStep={currentStep} 
              load={load} 
              isARMode={true}
              onARSessionEnd={handleARSessionEnd}
              furnitureType={furnitureType}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            {/* Left Sidebar - Controls */}
            <div className="lg:col-span-1 space-y-4">
              <StepIndicator
                currentStep={currentStep}
                totalSteps={totalSteps}
                onNext={handleNextStep}
                onPrev={handlePrevStep}
                furnitureType={furnitureType}
              />
              <TorqueIndicator torque={torque} isActive={torque > 0} />
              <ControlPanel
                load={load}
                onLoadChange={setLoad}
              />
              <ObjectCatalog
                placedObjects={placedObjects}
                onPlaceObject={handlePlaceObject}
                onRemoveObject={handleRemoveObject}
                onUpdateWeight={handleUpdateObjectWeight}
                isPlacementMode={isPlacementMode}
                currentWeight={currentObjectWeight}
                onWeightChange={setCurrentObjectWeight}
              />
              <ViewModeControl
                viewMode={viewMode}
                onViewModeChange={setViewMode}
                selectedPart={selectedPart}
                onPartSelect={setSelectedPart}
                availableParts={availableParts}
              />
              <StressIndicator 
                load={load + placedObjects.reduce((sum, obj) => sum + obj.weight, 0)} 
              />
            </div>

            {/* Main 3D Canvas */}
            <div className="lg:col-span-3">
              <Canvas3D 
                currentStep={currentStep} 
                load={load}
                isPlacementMode={isPlacementMode}
                onObjectPlaced={handleObjectPlaced}
                placedObjects={placedObjects}
                viewMode={viewMode}
                selectedPart={selectedPart}
                onTorqueUpdate={setTorque}
                furnitureType={furnitureType}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Viewer;
