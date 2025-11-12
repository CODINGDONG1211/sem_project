import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useNavigate } from "react-router-dom";
import { Box, Hammer, Camera, Zap, CheckCircle2, Barcode } from "lucide-react";
import { ProductScanner } from "@/components/ProductScanner";
import { useState } from "react";

const Index = () => {
  const navigate = useNavigate();
  const [scannerOpen, setScannerOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-border">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/10 via-background to-accent/10" />
        <div className="container mx-auto px-4 py-24 relative">
          <div className="max-w-4xl mx-auto text-center space-y-6">
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-primary/10 border border-primary/20 rounded-full mb-4">
              <Zap className="h-4 w-4 text-primary" />
              <span className="text-sm font-medium text-primary">Web-Based 3D Assembly System</span>
            </div>
            
            <h1 className="text-5xl md:text-6xl font-bold tracking-tight text-foreground">
              Interactive 3D Assembly
              <br />
              <span className="bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
                & Simulation Platform
              </span>
            </h1>
            
            <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
              Visualize furniture assembly with step-by-step 3D guidance, real-time stress simulation, 
              and camera-based AR placement. Built for engineers, designers, and DIY enthusiasts.
            </p>
            
            <div className="flex flex-col sm:flex-row gap-4 justify-center pt-4">
              <Button size="lg" onClick={() => setScannerOpen(true)} className="text-lg">
                <Barcode className="mr-2 h-5 w-5" />
                Load Product
              </Button>
              <Button size="lg" variant="outline" className="text-lg" onClick={() => navigate("/viewer")}>
                View Demo
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-20">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-bold text-foreground mb-4">
              Powerful Features
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Advanced 3D visualization and physics simulation for accurate assembly guidance
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            <FeatureCard
              icon={<Box className="h-6 w-6" />}
              title="3D Visualization"
              description="Interactive Three.js-powered 3D models with zoom, rotate, and exploded views for detailed inspection."
            />
            <FeatureCard
              icon={<Hammer className="h-6 w-6" />}
              title="Assembly Animation"
              description="Step-by-step animated guidance showing screw insertion, torque application, and component placement."
            />
            <FeatureCard
              icon={<Camera className="h-6 w-6" />}
              title="AR Placement"
              description="Overlay assembled models in your real environment using camera-based augmented reality."
            />
            <FeatureCard
              icon={<CheckCircle2 className="h-6 w-6" />}
              title="Stress Simulation"
              description="Real-time physics-based stress analysis with color-coded heatmaps showing load distribution."
            />
            <FeatureCard
              icon={<Zap className="h-6 w-6" />}
              title="Load Testing"
              description="Simulate weight placement and torque application to verify structural integrity."
            />
            <FeatureCard
              icon={<Box className="h-6 w-6" />}
              title="Export Reports"
              description="Generate detailed assembly and simulation reports for documentation and analysis."
            />
          </div>
        </div>
      </section>

      {/* Demo Section */}
      <section className="py-20 bg-card/30 border-y border-border">
        <div className="container mx-auto px-4">
          <div className="max-w-4xl mx-auto text-center space-y-6">
            <h2 className="text-3xl md:text-4xl font-bold text-foreground">
              Experience It Now
            </h2>
            <p className="text-lg text-muted-foreground">
              Try the interactive demo with the IKEA LACK Coffee Table assembly
            </p>
            
            <Card className="p-8 bg-card border-border">
              <div className="grid md:grid-cols-2 gap-8 items-center">
                <div className="text-left space-y-4">
                  <h3 className="text-2xl font-bold text-foreground">IKEA LACK Coffee Table</h3>
                  <p className="text-muted-foreground">Model ID: AA-472482-3</p>
                  
                  <ul className="space-y-2">
                    <li className="flex items-center gap-2 text-sm text-foreground">
                      <CheckCircle2 className="h-4 w-4 text-stress-safe" />
                      6-step assembly process
                    </li>
                    <li className="flex items-center gap-2 text-sm text-foreground">
                      <CheckCircle2 className="h-4 w-4 text-stress-safe" />
                      Real-time stress visualization
                    </li>
                    <li className="flex items-center gap-2 text-sm text-foreground">
                      <CheckCircle2 className="h-4 w-4 text-stress-safe" />
                      Screw torque simulation
                    </li>
                    <li className="flex items-center gap-2 text-sm text-foreground">
                      <CheckCircle2 className="h-4 w-4 text-stress-safe" />
                      Load capacity testing
                    </li>
                  </ul>
                  
                  <div className="flex gap-2">
                    <Button size="lg" onClick={() => setScannerOpen(true)} className="flex-1 md:flex-initial">
                      <Barcode className="mr-2 h-5 w-5" />
                      Load Product
                    </Button>
                    <Button size="lg" variant="outline" onClick={() => navigate("/viewer")} className="flex-1 md:flex-initial">
                      View Demo
                    </Button>
                  </div>
                </div>
                
                <div className="bg-gradient-to-br from-primary/20 to-accent/20 rounded-lg p-8 flex items-center justify-center min-h-[300px]">
                  <Box className="h-32 w-32 text-primary/40" />
                </div>
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* Technical Specs */}
      <section className="py-20">
        <div className="container mx-auto px-4">
          <div className="max-w-4xl mx-auto">
            <h2 className="text-3xl md:text-4xl font-bold text-center text-foreground mb-12">
              Technical Specifications
            </h2>
            
            <div className="grid md:grid-cols-2 gap-6">
              <Card className="p-6 bg-card border-border">
                <h3 className="text-lg font-semibold text-foreground mb-4">3D Engine</h3>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li>• Three.js WebGL Rendering</li>
                  <li>• 30-60 FPS Performance</li>
                  <li>• GLTF/GLB Model Support</li>
                  <li>• Real-time Shadows & Lighting</li>
                </ul>
              </Card>

              <Card className="p-6 bg-card border-border">
                <h3 className="text-lg font-semibold text-foreground mb-4">Physics Simulation</h3>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li>• Ammo.js Physics Engine</li>
                  <li>• ±5% Accuracy</li>
                  <li>• Load: 0-50kg</li>
                  <li>• Torque: 1-15Nm</li>
                </ul>
              </Card>

              <Card className="p-6 bg-card border-border">
                <h3 className="text-lg font-semibold text-foreground mb-4">AR Features</h3>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li>• WebXR / AR.js Support</li>
                  <li>• Camera-based Overlay</li>
                  <li>• Surface Detection</li>
                  <li>• Real-time Scaling</li>
                </ul>
              </Card>

              <Card className="p-6 bg-card border-border">
                <h3 className="text-lg font-semibold text-foreground mb-4">Compatibility</h3>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li>• Chrome, Firefox, Safari, Edge</li>
                  <li>• WebGL 2.0+ Required</li>
                  <li>• Desktop & Mobile</li>
                  <li>• No Headset Needed</li>
                </ul>
              </Card>
            </div>
          </div>
        </div>
      </section>

      <ProductScanner open={scannerOpen} onOpenChange={setScannerOpen} />
    </div>
  );
};

interface FeatureCardProps {
  icon: React.ReactNode;
  title: string;
  description: string;
}

const FeatureCard = ({ icon, title, description }: FeatureCardProps) => {
  return (
    <Card className="p-6 bg-card border-border hover:border-primary/50 transition-colors">
      <div className="flex items-start gap-4">
        <div className="p-3 bg-primary/10 rounded-lg text-primary">
          {icon}
        </div>
        <div className="flex-1">
          <h3 className="text-lg font-semibold text-foreground mb-2">{title}</h3>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
      </div>
    </Card>
  );
};

export default Index;
