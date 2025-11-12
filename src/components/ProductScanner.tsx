import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Barcode, Search, Scan } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

interface ProductScannerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const ProductScanner = ({ open, onOpenChange }: ProductScannerProps) => {
  const navigate = useNavigate();
  const [productId, setProductId] = useState("");
  const [scanMode, setScanMode] = useState<"manual" | "camera">("manual");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!productId.trim()) {
      toast.error("Please enter a product ID or barcode");
      return;
    }

    // Simulate product lookup
    if (productId.toLowerCase().includes("lack") || productId === "AA-472482-3") {
      toast.success("Product found: IKEA LACK Coffee Table");
      onOpenChange(false);
      navigate("/viewer?product=table");
    } else if (productId.toLowerCase().includes("lillberget") || 
               productId.toLowerCase().includes("nightstand") || 
               productId.toLowerCase().includes("bedside") || 
               productId === "AA-2416660-3-100") {
      toast.success("Product found: IKEA LILLBERGET Nightstand");
      onOpenChange(false);
      navigate("/viewer?product=nightstand");
    } else if (productId.toLowerCase().includes("billy") || 
               productId.toLowerCase().includes("bookcase") || 
               productId.toLowerCase().includes("bookshelf") || 
               productId === "AA-2294027-2-100") {
      toast.success("Product found: IKEA BILLY Bookcase");
      onOpenChange(false);
      navigate("/viewer?product=bookcase");
    } else {
      toast.error("Product not found. Try 'LACK', 'LILLBERGET', 'BILLY', or their product IDs");
    }
  };

  const handleCameraScan = () => {
    toast.info("Camera scanning feature coming soon!");
    // TODO: Implement camera barcode scanning with a library like @zxing/browser
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Barcode className="h-5 w-5 text-primary" />
            Load Product
          </DialogTitle>
          <DialogDescription>
            Enter product ID or scan barcode to load 3D assembly model
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Mode Toggle */}
          <div className="flex gap-2">
            <Button
              type="button"
              variant={scanMode === "manual" ? "default" : "outline"}
              className="flex-1"
              onClick={() => setScanMode("manual")}
            >
              <Search className="h-4 w-4 mr-2" />
              Manual Entry
            </Button>
            <Button
              type="button"
              variant={scanMode === "camera" ? "default" : "outline"}
              className="flex-1"
              onClick={() => setScanMode("camera")}
            >
              <Scan className="h-4 w-4 mr-2" />
              Scan Barcode
            </Button>
          </div>

          {scanMode === "manual" ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="productId">Product ID / Barcode</Label>
                <Input
                  id="productId"
                  placeholder="e.g., AA-472482-3, LACK, LILLBERGET, or BILLY"
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="font-mono"
                />
              </div>

              <Button type="submit" className="w-full">
                Load Product
              </Button>
            </form>
          ) : (
            <Card className="p-8 bg-muted/30 border-dashed">
              <div className="flex flex-col items-center gap-4 text-center">
                <div className="p-4 bg-primary/10 rounded-full">
                  <Scan className="h-8 w-8 text-primary" />
                </div>
                <p className="text-sm text-muted-foreground">
                  Position barcode within camera view
                </p>
                <Button onClick={handleCameraScan}>
                  Activate Camera
                </Button>
              </div>
            </Card>
          )}

          {/* Sample Products */}
          <div className="pt-4 border-t">
            <p className="text-xs text-muted-foreground mb-2">Sample products:</p>
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => setProductId("AA-472482-3")}
                className="text-xs text-primary hover:underline block"
              >
                IKEA LACK Coffee Table (AA-472482-3)
              </button>
              <button
                type="button"
                onClick={() => setProductId("AA-2416660-3-100")}
                className="text-xs text-primary hover:underline block"
              >
                IKEA LILLBERGET Nightstand (AA-2416660-3-100)
              </button>
              <button
                type="button"
                onClick={() => setProductId("AA-2294027-2-100")}
                className="text-xs text-primary hover:underline block"
              >
                IKEA BILLY Bookcase (AA-2294027-2-100)
              </button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
