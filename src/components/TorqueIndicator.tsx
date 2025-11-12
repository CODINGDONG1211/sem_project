import { Card } from "@/components/ui/card";
import { Gauge } from "lucide-react";

interface TorqueIndicatorProps {
  torque: number;
  isActive: boolean;
}

export const TorqueIndicator = ({ torque, isActive }: TorqueIndicatorProps) => {
  const maxTorque = 15;
  const percentage = (torque / maxTorque) * 100;
  
  let statusColor = "text-green-500";
  let bgColor = "bg-green-500/20";
  
  if (torque > 10) {
    statusColor = "text-red-500";
    bgColor = "bg-red-500/20";
  } else if (torque > 7) {
    statusColor = "text-yellow-500";
    bgColor = "bg-yellow-500/20";
  }

  if (!isActive) return null;

  return (
    <Card className="p-4 bg-card/90 backdrop-blur-sm border-border">
      <div className="flex items-center gap-3 mb-3">
        <Gauge className={`h-5 w-5 ${statusColor}`} />
        <div>
          <p className="text-sm font-semibold text-foreground">Screw Torque</p>
          <p className="text-xs text-muted-foreground">Real-time resistance</p>
        </div>
      </div>
      
      <div className="space-y-2">
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Current</span>
          <span className={`font-bold ${statusColor}`}>{torque.toFixed(1)} Nm</span>
        </div>
        
        <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
          <div 
            className={`h-full ${bgColor} transition-all duration-300`}
            style={{ width: `${percentage}%` }}
          />
        </div>
        
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>0 Nm</span>
          <span>{maxTorque} Nm</span>
        </div>
      </div>
    </Card>
  );
};
