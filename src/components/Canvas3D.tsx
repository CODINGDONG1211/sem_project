import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, ZoomIn, ZoomOut, RotateCw, RotateCcw, RotateCcw as Reset, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface PlacedObject {
  id: string;
  type: string;
  weight: number;
  position: { x: number; y: number; z: number };
  mesh?: THREE.Mesh;
}

interface Canvas3DProps {
  currentStep: number;
  load: number;
  isARMode?: boolean;
  onARSessionEnd?: () => void;
  isPlacementMode?: boolean;
  onObjectPlaced?: (position: { x: number; y: number; z: number }) => void;
  placedObjects?: PlacedObject[];
  viewMode?: "normal" | "exploded" | "isolated";
  selectedPart?: string | null;
  onTorqueUpdate?: (torque: number) => void;
  furnitureType?: 'table' | 'nightstand' | 'bookcase';
}

export const Canvas3D = ({ 
  currentStep, 
  load, 
  isARMode = false, 
  onARSessionEnd,
  isPlacementMode = false,
  onObjectPlaced,
  placedObjects = [],
  viewMode = "normal",
  selectedPart = null,
  onTorqueUpdate,
  furnitureType = 'table',
}: Canvas3DProps) => {
  const canvasRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const screwsRef = useRef<THREE.Group[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const raycasterRef = useRef<THREE.Raycaster>(new THREE.Raycaster());
  const mouseRef = useRef<THREE.Vector2>(new THREE.Vector2());
  const placedObjectMeshesRef = useRef<THREE.Group[]>([]);
  const placementMarkerRef = useRef<THREE.Mesh | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const screwSoundRef = useRef<OscillatorNode | null>(null);
  const isPlacementModeRef = useRef(isPlacementMode);
  const onObjectPlacedRef = useRef(onObjectPlaced);
  
  // AR-specific refs
  const arSessionRef = useRef<any>(null);
  const hitTestSourceRef = useRef<any>(null);
  const reticleRef = useRef<THREE.Mesh | null>(null);
  const arPlacedRef = useRef(false);
  const tableGroupRef = useRef<THREE.Group | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoStreamRef = useRef<MediaStream | null>(null);
  const videoTextureRef = useRef<THREE.VideoTexture | null>(null);
  const isCameraARModeRef = useRef(false);
  
  // AR interaction state
  const isDraggingRef = useRef(false);
  const lastTouchPosRef = useRef<{ x: number; y: number } | null>(null);
  const lastPinchDistanceRef = useRef<number | null>(null);
  const furnitureScaleRef = useRef(1.0);
  const furnitureRotationRef = useRef(0);

  useEffect(() => {
    if (!canvasRef.current) return;

    // Scene setup
    const scene = new THREE.Scene();
    if (!isARMode) {
      scene.background = new THREE.Color(0x1a1f2e);
      scene.fog = new THREE.Fog(0x1a1f2e, 10, 50);
    }
    sceneRef.current = scene;

    // Camera setup
    const camera = new THREE.PerspectiveCamera(
      60,
      canvasRef.current.clientWidth / canvasRef.current.clientHeight,
      0.1,
      1000
    );
    camera.position.set(4, 3, 4);
    cameraRef.current = camera;

    // Renderer setup
    const renderer = new THREE.WebGLRenderer({ 
      antialias: true,
      alpha: isARMode 
    });
    renderer.setSize(canvasRef.current.clientWidth, canvasRef.current.clientHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    
    if (isARMode) {
      renderer.xr.enabled = true;
    }
    
    canvasRef.current.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Controls setup (only for non-AR mode)
    let controls: OrbitControls | null = null;
    if (!isARMode) {
      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.05;
      controls.minDistance = 2;
      controls.maxDistance = 15;
      controlsRef.current = controls;
    }

    // Lighting setup
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(5, 10, 5);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    scene.add(directionalLight);

    const fillLight = new THREE.DirectionalLight(0x4FC3F7, 0.3);
    fillLight.position.set(-5, 5, -5);
    scene.add(fillLight);

    // Grid helper (only in non-AR mode)
    if (!isARMode) {
      const gridHelper = new THREE.GridHelper(10, 10, 0x3B82F6, 0x2C3E50);
      scene.add(gridHelper);
    }

    // AR Reticle for placement
    if (isARMode) {
      const reticleGeometry = new THREE.RingGeometry(0.15, 0.2, 32).rotateX(-Math.PI / 2);
      const reticleMaterial = new THREE.MeshBasicMaterial({ color: 0x00ff00 });
      const reticle = new THREE.Mesh(reticleGeometry, reticleMaterial);
      reticle.matrixAutoUpdate = false;
      reticle.visible = false;
      scene.add(reticle);
      reticleRef.current = reticle;
    }

    // Create furniture group
    const furnitureGroup = new THREE.Group();
    if (isARMode) {
      furnitureGroup.visible = false; // Hide until placed
    }
    scene.add(furnitureGroup);
    tableGroupRef.current = furnitureGroup;

    // Create furniture based on type
    if (furnitureType === 'nightstand') {
      createNightstand(scene, screwsRef, furnitureGroup);
      // Initialize assembly step to show correct parts
      updateNightstandAssemblyStep(scene, currentStep, screwsRef, furnitureGroup);
    } else if (furnitureType === 'bookcase') {
      createBillyBookcase(scene, screwsRef, furnitureGroup);
      // Initialize assembly step to show correct parts
      updateBookcaseAssemblyStep(scene, currentStep, screwsRef, furnitureGroup);
    } else {
      createSimpleTable(scene, screwsRef, furnitureGroup);
      // Initialize assembly step to show correct parts
      updateAssemblyStep(scene, currentStep, screwsRef, furnitureGroup);
    }

    // Create placement marker (bright and larger for visibility)
    const markerGeometry = new THREE.RingGeometry(0.15, 0.2, 32);
    const markerMaterial = new THREE.MeshBasicMaterial({ 
      color: 0x00ff00, 
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthTest: false // Always render on top
    });
    const marker = new THREE.Mesh(markerGeometry, markerMaterial);
    marker.rotation.x = -Math.PI / 2;
    marker.visible = false;
    marker.renderOrder = 999; // Render last
    scene.add(marker);
    placementMarkerRef.current = marker;
    
    console.log('Placement marker created:', marker);

    // Initialize audio context
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }

    setIsLoading(false);

    // Touch/Mouse handlers for camera AR
    const handleTouchStart = (event: TouchEvent) => {
      if (!isCameraARModeRef.current || !tableGroupRef.current) return;
      event.preventDefault();
      
      if (event.touches.length === 1) {
        // Single touch - start dragging
        isDraggingRef.current = true;
        lastTouchPosRef.current = {
          x: event.touches[0].clientX,
          y: event.touches[0].clientY,
        };
      } else if (event.touches.length === 2) {
        // Two touches - pinch/rotate
        isDraggingRef.current = false;
        const touch1 = event.touches[0];
        const touch2 = event.touches[1];
        const distance = Math.hypot(
          touch2.clientX - touch1.clientX,
          touch2.clientY - touch1.clientY
        );
        lastPinchDistanceRef.current = distance;
      }
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (!isCameraARModeRef.current || !tableGroupRef.current) return;
      event.preventDefault();

      if (event.touches.length === 1 && isDraggingRef.current && lastTouchPosRef.current) {
        // Single touch drag - move furniture
        const deltaX = (event.touches[0].clientX - lastTouchPosRef.current.x) * 0.01;
        const deltaY = (event.touches[0].clientY - lastTouchPosRef.current.y) * 0.01;
        
        tableGroupRef.current.position.x += deltaX;
        tableGroupRef.current.position.z -= deltaY; // Invert Y for natural movement
        
        lastTouchPosRef.current = {
          x: event.touches[0].clientX,
          y: event.touches[0].clientY,
        };
      } else if (event.touches.length === 2 && lastPinchDistanceRef.current !== null) {
        // Two touch pinch - scale
        const touch1 = event.touches[0];
        const touch2 = event.touches[1];
        const distance = Math.hypot(
          touch2.clientX - touch1.clientX,
          touch2.clientY - touch1.clientY
        );
        
        const scaleDelta = (distance - lastPinchDistanceRef.current) * 0.01;
        furnitureScaleRef.current = Math.max(0.5, Math.min(2.0, furnitureScaleRef.current + scaleDelta));
        tableGroupRef.current.scale.set(
          furnitureScaleRef.current,
          furnitureScaleRef.current,
          furnitureScaleRef.current
        );
        
        lastPinchDistanceRef.current = distance;
      }
    };

    const handleTouchEnd = (event: TouchEvent) => {
      if (!isCameraARModeRef.current) return;
      event.preventDefault();
      
      if (event.touches.length === 0) {
        isDraggingRef.current = false;
        lastTouchPosRef.current = null;
        lastPinchDistanceRef.current = null;
      }
    };

    // Mouse handlers for desktop camera AR
    const handleMouseDown = (event: MouseEvent) => {
      if (!isCameraARModeRef.current || !tableGroupRef.current) return;
      
      if (event.button === 0) { // Left click
        isDraggingRef.current = true;
        lastTouchPosRef.current = {
          x: event.clientX,
          y: event.clientY,
        };
      }
    };

    const handleMouseMoveAR = (event: MouseEvent) => {
      if (!isCameraARModeRef.current || !tableGroupRef.current || !isDraggingRef.current || !lastTouchPosRef.current) return;
      
      const deltaX = (event.clientX - lastTouchPosRef.current.x) * 0.01;
      const deltaY = (event.clientY - lastTouchPosRef.current.y) * 0.01;
      
      tableGroupRef.current.position.x += deltaX;
      tableGroupRef.current.position.z -= deltaY;
      
      lastTouchPosRef.current = {
        x: event.clientX,
        y: event.clientY,
      };
    };

    const handleMouseUp = () => {
      if (!isCameraARModeRef.current) return;
      isDraggingRef.current = false;
      lastTouchPosRef.current = null;
    };

    const handleWheel = (event: WheelEvent) => {
      if (!isCameraARModeRef.current || !tableGroupRef.current) return;
      event.preventDefault();
      
      const scaleDelta = -event.deltaY * 0.001;
      furnitureScaleRef.current = Math.max(0.5, Math.min(2.0, furnitureScaleRef.current + scaleDelta));
      tableGroupRef.current.scale.set(
        furnitureScaleRef.current,
        furnitureScaleRef.current,
        furnitureScaleRef.current
      );
    };

    // Click handler for AR and object placement
    const onClick = (event: MouseEvent) => {
      if (isARMode) {
        // AR placement logic
        if (reticleRef.current && reticleRef.current.visible && !arPlacedRef.current && tableGroupRef.current) {
          tableGroupRef.current.position.setFromMatrixPosition(reticleRef.current.matrix);
          tableGroupRef.current.visible = true;
          arPlacedRef.current = true;
          
          toast({
            title: "Model Placed",
            description: "Table placed in your environment. Move around to view it.",
          });
        }
      } else if (isPlacementModeRef.current && onObjectPlacedRef.current && !isARMode) {
        // Object placement logic
        const rect = renderer.domElement.getBoundingClientRect();
        mouseRef.current.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        mouseRef.current.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        raycasterRef.current.setFromCamera(mouseRef.current, camera);
        
        // Only raycast against visible furniture parts (tabletop/top_panel and shelf/middle_shelf/shelf_1-5)
        const visibleParts: THREE.Object3D[] = [];
        tableGroupRef.current!.children.forEach((child) => {
          if (child.visible) {
            if (child.name === 'tabletop' || child.name === 'shelf' || child.name === 'top_panel' || child.name === 'middle_shelf') {
              visibleParts.push(child);
            } else if (child.name === 'shelf_group' && furnitureType === 'bookcase') {
              // For bookcase, add all visible shelves from shelf_group
              (child as THREE.Group).children.forEach((shelf) => {
                if (shelf.visible && shelf.name.startsWith('shelf_')) {
                  visibleParts.push(shelf);
                }
              });
            }
          }
        });
        
        console.log('Placement click - visible parts:', visibleParts.length, visibleParts.map(p => p.name));
        
        const intersects = raycasterRef.current.intersectObjects(visibleParts, false);
        
        console.log('Intersects found:', intersects.length);

        if (intersects.length > 0) {
          const point = intersects[0].point;
          console.log('Object placed at:', point);
          onObjectPlacedRef.current({ x: point.x, y: point.y, z: point.z });
          
          toast({
            title: "Object Placed",
            description: "Click again to place another object or adjust weight.",
          });
        } else {
          toast({
            title: "No Surface Found",
            description: "Please click on the table surface.",
            variant: "destructive",
          });
        }
      }
    };

    // Mouse move handler for placement marker
    const onMouseMove = (event: MouseEvent) => {
      console.log('Mouse move event fired! isPlacementMode:', isPlacementModeRef.current, 'isARMode:', isARMode);
      
      if (isPlacementModeRef.current && !isARMode && placementMarkerRef.current) {
        console.log('Inside placement mode block');
        const rect = renderer.domElement.getBoundingClientRect();
        mouseRef.current.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        mouseRef.current.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        raycasterRef.current.setFromCamera(mouseRef.current, camera);
        
        // Only raycast against visible furniture surfaces
        const visibleParts: THREE.Object3D[] = [];
        tableGroupRef.current!.children.forEach((child) => {
          if (child.visible) {
            if (child.name === 'tabletop' || child.name === 'shelf' || child.name === 'top_panel' || child.name === 'middle_shelf') {
              visibleParts.push(child);
            } else if (child.name === 'shelf_group' && furnitureType === 'bookcase') {
              // For bookcase, add all visible shelves from shelf_group
              (child as THREE.Group).children.forEach((shelf) => {
                if (shelf.visible && shelf.name.startsWith('shelf_')) {
                  visibleParts.push(shelf);
                }
              });
            }
          }
        });
        
        console.log('Visible parts for raycasting:', visibleParts.length, visibleParts.map(p => p.name));
        
        const intersects = raycasterRef.current.intersectObjects(visibleParts, false);
        
        console.log('Intersects found:', intersects.length);

        if (intersects.length > 0) {
          const point = intersects[0].point;
          placementMarkerRef.current.position.set(point.x, point.y + 0.01, point.z);
          placementMarkerRef.current.visible = true;
          console.log('✅ Marker visible at:', point);
        } else {
          placementMarkerRef.current.visible = false;
          console.log('❌ No intersects - marker hidden');
        }
      } else {
        console.log('Not in placement mode or marker missing:', {
          isPlacementMode: isPlacementModeRef.current,
          isARMode,
          hasMarker: !!placementMarkerRef.current
        });
        if (placementMarkerRef.current) {
        placementMarkerRef.current.visible = false;
        }
      }
    };

    // Handler to start video on user interaction (required for some mobile browsers)
    const handleUserInteractionForVideo = () => {
      if (isCameraARModeRef.current && videoRef.current && videoRef.current.paused) {
        videoRef.current.play().catch((err) => {
          console.log('Video play on user interaction failed:', err);
        });
      }
    };

    renderer.domElement.addEventListener('click', onClick);
    renderer.domElement.addEventListener('mousemove', onMouseMove);
    
    // Add camera AR event listeners
    renderer.domElement.addEventListener('touchstart', (e) => {
      handleUserInteractionForVideo();
      handleTouchStart(e);
    }, { passive: false });
    renderer.domElement.addEventListener('touchmove', handleTouchMove, { passive: false });
    renderer.domElement.addEventListener('touchend', handleTouchEnd, { passive: false });
    renderer.domElement.addEventListener('mousedown', (e) => {
      handleUserInteractionForVideo();
      handleMouseDown(e);
    });
    renderer.domElement.addEventListener('mousemove', handleMouseMoveAR);
    renderer.domElement.addEventListener('mouseup', handleMouseUp);
    renderer.domElement.addEventListener('wheel', handleWheel, { passive: false });

    // Animation loop
    const animate = () => {
      if (isARMode && renderer.xr.isPresenting) {
        const frame = renderer.xr.getFrame();
        if (frame && hitTestSourceRef.current && reticleRef.current) {
          const referenceSpace = renderer.xr.getReferenceSpace();
          const hitTestResults = frame.getHitTestResults(hitTestSourceRef.current);
          
          if (hitTestResults.length > 0 && !arPlacedRef.current) {
            const hit = hitTestResults[0];
            const pose = hit.getPose(referenceSpace);
            
            if (pose) {
              reticleRef.current.visible = true;
              reticleRef.current.matrix.fromArray(pose.transform.matrix);
            }
          }
        }
      }
      
      if (controls) {
        controls.update();
      }
      
      // Animate screws/cam locks rotation and insertion
      screwsRef.current.forEach((screwGroup) => {
        const screw = screwGroup.getObjectByName("screw") as THREE.Mesh;
        const screwShaft = screwGroup.getObjectByName("screwShaft") as THREE.Mesh;
        const screwGlowLight = screwGroup.getObjectByName("screwGlowLight") as THREE.PointLight;
        const camLock = screwGroup.getObjectByName("camLock") as THREE.Mesh;
        const camGlowLight = screwGroup.getObjectByName("camGlowLight") as THREE.PointLight;
        
        // Handle regular screws (table/nightstand)
        if (screw && screwGroup.userData.animating) {
          // Activate glow during animation
          const screwMaterial = screw.material as THREE.MeshStandardMaterial;
          screwMaterial.emissiveIntensity = 0.8; // Bright cyan glow
          
          if (screwShaft) {
            const shaftMaterial = screwShaft.material as THREE.MeshStandardMaterial;
            shaftMaterial.emissiveIntensity = 0.8; // Bright cyan glow
          }
          
          if (screwGlowLight) {
            screwGlowLight.intensity = 2; // Bright point light
          }
          
          // Rotate screw head
          screw.rotation.z += 0.1;
          if (screwShaft) {
            screwShaft.rotation.z += 0.1;
          }
          
          // Depth animation - move entire group downward
          if (!screwGroup.userData.insertionComplete) {
            const maxDepth = 0.08; // Increased from 0.04 for more pronounced insertion
            const insertionSpeed = 0.002;
            
            screwGroup.userData.insertionDepth = screwGroup.userData.insertionDepth || 0;
            screwGroup.userData.insertionDepth += insertionSpeed;
            
            // Move entire screw group downward
            const initialY = screwGroup.userData.initialY;
            const finalY = screwGroup.userData.finalY;
            const progress = Math.min(screwGroup.userData.insertionDepth / maxDepth, 1);
            screwGroup.position.y = initialY - (initialY - finalY) * progress;
            
            // Scale shaft to show it disappearing into the tabletop
            if (screwShaft) {
              // Shaft starts to "disappear" as it enters the surface
              const shaftVisibilityThreshold = 0.03; // When shaft starts to clip
              if (screwGroup.userData.insertionDepth > shaftVisibilityThreshold) {
                const clipProgress = (screwGroup.userData.insertionDepth - shaftVisibilityThreshold) / (maxDepth - shaftVisibilityThreshold);
                // Scale down the shaft in Y-axis as it enters
                screwShaft.scale.y = Math.max(0.2, 1 - clipProgress * 0.7);
                screwShaft.position.y = -0.045 + clipProgress * 0.02; // Adjust position as it scales
              }
            }
            
            // Calculate torque based on insertion depth
            const torque = (screwGroup.userData.insertionDepth / maxDepth) * 12;
            
            if (onTorqueUpdate) {
              onTorqueUpdate(Math.min(torque, 12));
            }
            
            // Play screw sound
            if (!screwSoundRef.current && audioContextRef.current && audioContextRef.current.state !== 'closed') {
              try {
              screwSoundRef.current = audioContextRef.current.createOscillator();
              const gainNode = audioContextRef.current.createGain();
              screwSoundRef.current.connect(gainNode);
              gainNode.connect(audioContextRef.current.destination);
              screwSoundRef.current.frequency.value = 100;
              gainNode.gain.value = 0.05;
              screwSoundRef.current.start();
              } catch (err) {
                console.warn('Audio node creation error:', err);
              }
            }
            
            if (screwGroup.userData.insertionDepth >= maxDepth) {
              screwGroup.userData.insertionComplete = true;
              screwGroup.userData.animating = false;
              screwGroup.position.y = finalY; // Ensure final position is exact
              
              // Fade out glow when complete
              const screwMaterial = screw.material as THREE.MeshStandardMaterial;
              screwMaterial.emissiveIntensity = 0;
              
              if (screwShaft) {
                const shaftMaterial = screwShaft.material as THREE.MeshStandardMaterial;
                shaftMaterial.emissiveIntensity = 0;
              }
              
              if (screwGlowLight) {
                screwGlowLight.intensity = 0;
              }
              
              if (screwSoundRef.current) {
                screwSoundRef.current.stop();
                screwSoundRef.current = null;
              }
              
              if (onTorqueUpdate) {
                onTorqueUpdate(0);
              }
            }
          }
        } else {
          // Ensure glow is off when not animating
          if (screw && !screwGroup.userData.animating) {
            const screwMaterial = screw.material as THREE.MeshStandardMaterial;
            if (screwMaterial.emissiveIntensity > 0) {
              screwMaterial.emissiveIntensity = 0;
            }
            
            if (screwShaft) {
              const shaftMaterial = screwShaft.material as THREE.MeshStandardMaterial;
              if (shaftMaterial.emissiveIntensity > 0) {
                shaftMaterial.emissiveIntensity = 0;
              }
            }
            
            if (screwGlowLight && screwGlowLight.intensity > 0) {
              screwGlowLight.intensity = 0;
            }
          }
        }
        
        // Handle cam locks (bookcase)
        if (camLock && screwGroup.userData.animating) {
          // Activate glow during animation
          const camMaterial = camLock.material as THREE.MeshStandardMaterial;
          camMaterial.emissiveIntensity = 0.8; // Bright cyan glow
          
          if (camGlowLight) {
            camGlowLight.intensity = 2; // Bright point light
          }
          
          // Rotate cam lock (180° rotation to lock)
          if (!screwGroup.userData.insertionComplete) {
            const maxRotation = Math.PI; // 180 degrees
            const rotationSpeed = 0.05;
            
            screwGroup.userData.camRotation = screwGroup.userData.camRotation || 0;
            screwGroup.userData.camRotation += rotationSpeed;
            
            // Rotate cam lock around its axis (it's already rotated 90° on X, so rotate on Y for visual effect)
            camLock.rotation.y = Math.min(screwGroup.userData.camRotation, maxRotation);
            
            // Depth animation - move entire group downward
            const maxDepth = 0.08;
            const insertionSpeed = 0.002;
            
            screwGroup.userData.insertionDepth = screwGroup.userData.insertionDepth || 0;
            screwGroup.userData.insertionDepth += insertionSpeed;
            
            // Move entire cam lock group downward
            const initialY = screwGroup.userData.initialY;
            const finalY = screwGroup.userData.finalY;
            const progress = Math.min(screwGroup.userData.insertionDepth / maxDepth, 1);
            screwGroup.position.y = initialY - (initialY - finalY) * progress;
            
            // Calculate torque based on insertion depth
            const torque = (screwGroup.userData.insertionDepth / maxDepth) * 12;
            
            if (onTorqueUpdate) {
              onTorqueUpdate(Math.min(torque, 12));
            }
            
            if (screwGroup.userData.insertionDepth >= maxDepth && screwGroup.userData.camRotation >= maxRotation) {
              screwGroup.userData.insertionComplete = true;
              screwGroup.userData.animating = false;
              screwGroup.position.y = finalY;
              camLock.rotation.y = maxRotation;
              
              // Fade out glow when complete
              camMaterial.emissiveIntensity = 0;
              
              if (camGlowLight) {
                camGlowLight.intensity = 0;
              }
              
              if (onTorqueUpdate) {
                onTorqueUpdate(0);
              }
            }
          }
        } else {
          // Ensure glow is off when not animating
          if (camLock && !screwGroup.userData.animating) {
            const camMaterial = camLock.material as THREE.MeshStandardMaterial;
            if (camMaterial.emissiveIntensity > 0) {
              camMaterial.emissiveIntensity = 0;
            }
            
            if (camGlowLight && camGlowLight.intensity > 0) {
              camGlowLight.intensity = 0;
            }
          }
        }
      });
      
      // Animate drawer slide-in for nightstand (Step 7)
      if (furnitureType === 'nightstand' && tableGroupRef.current) {
        const drawerGroup = tableGroupRef.current.getObjectByName("drawer_group") as THREE.Group;
        if (drawerGroup && drawerGroup.userData.slideIn) {
          const totalHeight = 0.94;
          const depth = 0.76;
          const targetZ = depth / 2; // Final position (fully inserted)
          const startZ = 1.0; // Starting position (pulled out)
          
          // Initialize slide animation
          if (drawerGroup.userData.slideProgress === undefined) {
            drawerGroup.userData.slideProgress = 0;
          }
          
          // Animate slide
          if (drawerGroup.userData.slideProgress < 1) {
            drawerGroup.userData.slideProgress += 0.01; // Slide speed
            const progress = Math.min(drawerGroup.userData.slideProgress, 1);
            
            // Smooth easing (ease-in-out)
            const eased = progress < 0.5 
              ? 2 * progress * progress 
              : 1 - Math.pow(-2 * progress + 2, 2) / 2;
            
            drawerGroup.position.z = startZ - (startZ - targetZ) * eased;
            
            // Complete animation
            if (progress >= 1) {
              drawerGroup.position.set(0, totalHeight * 0.65, targetZ);
              drawerGroup.userData.slideIn = false;
              drawerGroup.userData.slideProgress = 1;
            }
          }
        }
      }
      
      // Animate shelf slide-in for bookcase (Step 6)
      if (furnitureType === 'bookcase' && tableGroupRef.current) {
        const shelfGroup = tableGroupRef.current.getObjectByName("shelf_group") as THREE.Group;
        if (shelfGroup) {
          shelfGroup.children.forEach((shelf) => {
            if (shelf.userData.slideIn) {
              // Initialize slide animation
              if (shelf.userData.slideProgress === undefined) {
                shelf.userData.slideProgress = 0;
                shelf.userData.startX = shelf.position.x - 0.5; // Start from outside
              }
              
              // Animate slide
              if (shelf.userData.slideProgress < 1) {
                shelf.userData.slideProgress += 0.015; // Slide speed
                const progress = Math.min(shelf.userData.slideProgress, 1);
                
                // Smooth easing (ease-in-out)
                const eased = progress < 0.5 
                  ? 2 * progress * progress 
                  : 1 - Math.pow(-2 * progress + 2, 2) / 2;
                
                const startX = shelf.userData.startX || -0.5;
                shelf.position.x = startX + (0 - startX) * eased;
                
                // Complete animation
                if (progress >= 1) {
                  shelf.position.x = 0;
                  shelf.userData.slideIn = false;
                  shelf.userData.slideProgress = 1;
                }
              }
            }
          });
        }
      }
      
      // Update video texture if using camera AR
      if (isCameraARModeRef.current && videoTextureRef.current) {
        videoTextureRef.current.needsUpdate = true;
      }
      
      renderer.render(scene, camera);
    };
    
    if (isARMode) {
      renderer.setAnimationLoop(animate);
    } else {
      const runAnimation = () => {
        animationFrameRef.current = requestAnimationFrame(runAnimation);
        animate();
      };
      runAnimation();
    }

    // Handle window resize
    const handleResize = () => {
      if (!canvasRef.current || !camera || !renderer) return;
      camera.aspect = canvasRef.current.clientWidth / canvasRef.current.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(canvasRef.current.clientWidth, canvasRef.current.clientHeight);
    };
    window.addEventListener("resize", handleResize);

    // Start AR session
    if (isARMode && 'xr' in navigator) {
      (navigator as any).xr.isSessionSupported('immersive-ar').then((supported: boolean) => {
        if (supported) {
          (navigator as any).xr.requestSession('immersive-ar', {
            requiredFeatures: ['hit-test'],
          }).then((session: any) => {
            arSessionRef.current = session;
            renderer.xr.setSession(session);
            
            session.requestReferenceSpace('viewer').then((refSpace: any) => {
              session.requestHitTestSource({ space: refSpace }).then((source: any) => {
                hitTestSourceRef.current = source;
              });
            });

            session.addEventListener('end', () => {
              arSessionRef.current = null;
              hitTestSourceRef.current = null;
              arPlacedRef.current = false;
              if (onARSessionEnd) {
                onARSessionEnd();
              }
            });

            toast({
              title: "AR Mode Active",
              description: "Point your camera at a flat surface to place the table.",
            });
          }).catch((error: any) => {
            console.error('AR session failed:', error);
            toast({
              title: "AR Not Available",
              description: "WebXR AR is not supported on this device.",
              variant: "destructive",
            });
            if (onARSessionEnd) {
              onARSessionEnd();
            }
          });
        } else {
          // Fallback to camera-based AR
          console.log('WebXR not supported, trying camera fallback');
          initializeCameraAR(scene, renderer, furnitureGroup, videoRef, videoStreamRef, videoTextureRef, isCameraARModeRef, arPlacedRef, furnitureScaleRef, furnitureRotationRef, toast);
        }
      }).catch((error: any) => {
        console.error('WebXR check failed, trying camera fallback:', error);
        // Fallback to camera-based AR
        initializeCameraAR(scene, renderer, furnitureGroup, videoRef, videoStreamRef, videoTextureRef, isCameraARModeRef, arPlacedRef, furnitureScaleRef, furnitureRotationRef, toast);
      });
    } else if (isARMode) {
      // No WebXR support at all, try camera fallback directly
      console.log('No WebXR support, trying camera fallback');
      initializeCameraAR(scene, renderer, furnitureGroup, videoRef, videoStreamRef, videoTextureRef, isCameraARModeRef, arPlacedRef, furnitureScaleRef, furnitureRotationRef, toast);
    }

    // Cleanup
    return () => {
      window.removeEventListener("resize", handleResize);
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      
      renderer.domElement.removeEventListener('click', onClick);
      renderer.domElement.removeEventListener('mousemove', onMouseMove);
      
      // Remove camera AR event listeners
      renderer.domElement.removeEventListener('touchstart', handleTouchStart);
      renderer.domElement.removeEventListener('touchmove', handleTouchMove);
      renderer.domElement.removeEventListener('touchend', handleTouchEnd);
      renderer.domElement.removeEventListener('mousedown', handleMouseDown);
      renderer.domElement.removeEventListener('mousemove', handleMouseMoveAR);
      renderer.domElement.removeEventListener('mouseup', handleMouseUp);
      renderer.domElement.removeEventListener('wheel', handleWheel);
      
      // Clean up camera stream
      if (videoStreamRef.current) {
        videoStreamRef.current.getTracks().forEach(track => track.stop());
        videoStreamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
        videoRef.current = null;
      }
      if (videoTextureRef.current) {
        videoTextureRef.current.dispose();
        videoTextureRef.current = null;
      }
      isCameraARModeRef.current = false;
      
      if (isARMode && arSessionRef.current) {
        arSessionRef.current.end();
      }
      
      // Close audio context only if it exists and is not already closed
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch((err) => console.warn('AudioContext close error:', err));
        audioContextRef.current = null;
      }
      
      renderer.dispose();
      if (canvasRef.current?.contains(renderer.domElement)) {
        canvasRef.current.removeChild(renderer.domElement);
      }
    };
  }, [isARMode, furnitureType, currentStep]);

  // Update scene based on assembly step
  useEffect(() => {
    if (!sceneRef.current || !tableGroupRef.current) return;
    if (furnitureType === 'nightstand') {
      updateNightstandAssemblyStep(sceneRef.current, currentStep, screwsRef, tableGroupRef.current);
    } else if (furnitureType === 'bookcase') {
      updateBookcaseAssemblyStep(sceneRef.current, currentStep, screwsRef, tableGroupRef.current);
    } else {
    updateAssemblyStep(sceneRef.current, currentStep, screwsRef, tableGroupRef.current);
    }
  }, [currentStep, furnitureType]);

  // Update stress visualization based on load and placed objects
  useEffect(() => {
    if (!sceneRef.current) {
      console.log('Stress update skipped - no scene');
      return;
    }
    const totalLoad = load + placedObjects.reduce((sum, obj) => sum + obj.weight, 0);
    console.log('Calling updateStressVisualization - load:', totalLoad, 'objects:', placedObjects.length, 'furnitureGroup:', tableGroupRef.current ? 'present' : 'missing');
    updateStressVisualization(sceneRef.current, totalLoad, screwsRef, placedObjects, tableGroupRef.current || undefined);
  }, [load, placedObjects]);

  // Update placed objects
  useEffect(() => {
    if (!sceneRef.current || !tableGroupRef.current) return;
    updatePlacedObjects(sceneRef.current, placedObjects, placedObjectMeshesRef);
  }, [placedObjects]);

  // Update view mode
  useEffect(() => {
    if (!tableGroupRef.current) return;
    updateViewMode(tableGroupRef.current, viewMode, selectedPart, cameraRef.current, controlsRef.current);
  }, [viewMode, selectedPart]);
  
  // Update refs when props change
  useEffect(() => {
    isPlacementModeRef.current = isPlacementMode;
    onObjectPlacedRef.current = onObjectPlaced;
    console.log('Placement mode changed:', isPlacementMode);
    console.log('Placement marker ref:', placementMarkerRef.current);
  }, [isPlacementMode, onObjectPlaced]);

  // AR control handlers
  const handleScaleUp = () => {
    if (!tableGroupRef.current) return;
    furnitureScaleRef.current = Math.min(2.0, furnitureScaleRef.current + 0.1);
    tableGroupRef.current.scale.set(
      furnitureScaleRef.current,
      furnitureScaleRef.current,
      furnitureScaleRef.current
    );
  };

  const handleScaleDown = () => {
    if (!tableGroupRef.current) return;
    furnitureScaleRef.current = Math.max(0.5, furnitureScaleRef.current - 0.1);
    tableGroupRef.current.scale.set(
      furnitureScaleRef.current,
      furnitureScaleRef.current,
      furnitureScaleRef.current
    );
  };

  const handleRotateLeft = () => {
    if (!tableGroupRef.current) return;
    furnitureRotationRef.current -= Math.PI / 8;
    tableGroupRef.current.rotation.y = furnitureRotationRef.current;
  };

  const handleRotateRight = () => {
    if (!tableGroupRef.current) return;
    furnitureRotationRef.current += Math.PI / 8;
    tableGroupRef.current.rotation.y = furnitureRotationRef.current;
  };

  const handleResetPosition = () => {
    if (!tableGroupRef.current) return;
    tableGroupRef.current.position.set(0, 0, -2);
    tableGroupRef.current.scale.set(1, 1, 1);
    tableGroupRef.current.rotation.y = 0;
    furnitureScaleRef.current = 1.0;
    furnitureRotationRef.current = 0;
  };

  return (
    <Card className="relative w-full h-[600px] lg:h-[700px] overflow-hidden bg-card border-border">
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/80 backdrop-blur-sm z-10">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Loading 3D Model...</p>
          </div>
        </div>
      )}
      <div ref={canvasRef} className="w-full h-full" />
      
      {/* AR Controls Overlay */}
      {isARMode && isCameraARModeRef.current && (
        <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 bg-card/90 backdrop-blur-sm border border-border rounded-lg px-4 py-3 flex gap-2 z-10">
          <Button
            variant="outline"
            size="sm"
            onClick={handleScaleDown}
            className="flex items-center gap-1"
            title="Scale Down"
          >
            <ZoomOut className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleScaleUp}
            className="flex items-center gap-1"
            title="Scale Up"
          >
            <ZoomIn className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleRotateLeft}
            className="flex items-center gap-1"
            title="Rotate Left"
          >
            <RotateCcw className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleRotateRight}
            className="flex items-center gap-1"
            title="Rotate Right"
          >
            <RotateCw className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleResetPosition}
            className="flex items-center gap-1"
            title="Reset Position"
          >
            <Reset className="h-4 w-4" />
          </Button>
          {onARSessionEnd && (
            <Button
              variant="destructive"
              size="sm"
              onClick={onARSessionEnd}
              className="flex items-center gap-1"
              title="Exit AR"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      )}
      
      {/* Info Overlay */}
      <div className="absolute top-4 left-4 bg-card/90 backdrop-blur-sm border border-border rounded-lg px-4 py-2 pointer-events-none">
        <p className="text-xs text-muted-foreground">3D Assembly View</p>
        <p className="text-sm font-medium text-foreground">Step {currentStep}/{furnitureType === 'nightstand' ? 8 : furnitureType === 'bookcase' ? 7 : 6}</p>
      </div>
      
      {/* Legend Overlay */}
      <div className="absolute bottom-4 left-4 bg-card/90 backdrop-blur-sm border border-border rounded-lg px-4 py-3 pointer-events-none">
        <p className="text-xs font-semibold text-foreground mb-2">Joint Stress</p>
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-[#4CAF50]" />
            <span className="text-xs text-muted-foreground">Safe</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-[#FFEB3B]" />
            <span className="text-xs text-muted-foreground">Moderate</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-[#FF9800]" />
            <span className="text-xs text-muted-foreground">Warning</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-[#FF5722]" />
            <span className="text-xs text-muted-foreground">Danger</span>
          </div>
        </div>
      </div>
    </Card>
  );
};

function createSimpleTable(scene: THREE.Scene, screwsRef: React.MutableRefObject<THREE.Group[]>, tableGroup: THREE.Group) {
  const tabletopHeight = 1.5;
  const legHeight = 1.4;
  
  // Tabletop
  const topGeometry = new THREE.BoxGeometry(2, 0.1, 1.2);
  const topMaterial = new THREE.MeshStandardMaterial({ 
    color: 0x2C1810,
    roughness: 0.7,
    metalness: 0.1
  });
  const tabletop = new THREE.Mesh(topGeometry, topMaterial);
  tabletop.position.y = tabletopHeight;
  tabletop.castShadow = true;
  tabletop.receiveShadow = true;
  tabletop.name = "tabletop";
  tabletop.visible = false; // Hidden by default, shown by assembly step
  tableGroup.add(tabletop);

  // Legs with proper connection (no gaps)
  const legGeometry = new THREE.BoxGeometry(0.1, legHeight, 0.1);

  const legPositions = [
    [-0.9, legHeight / 2, -0.5],
    [0.9, legHeight / 2, -0.5],
    [-0.9, legHeight / 2, 0.5],
    [0.9, legHeight / 2, 0.5],
  ];

  legPositions.forEach((pos, index) => {
    // Create a unique material for each leg so they can be highlighted independently
    const legMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x3E2723,
      roughness: 0.8,
      metalness: 0.1
    });
    
    const leg = new THREE.Mesh(legGeometry, legMaterial);
    leg.position.set(pos[0], pos[1], pos[2]);
    leg.castShadow = true;
    leg.receiveShadow = true;
    leg.name = `leg${index + 1}`;
    leg.visible = false; // Hidden by default, shown by assembly step
    tableGroup.add(leg);
  });

  // Lower shelf
  const shelfGeometry = new THREE.BoxGeometry(1.8, 0.08, 1);
  const shelfMaterial = new THREE.MeshStandardMaterial({ 
    color: 0x2C1810,
    roughness: 0.7,
    metalness: 0.1
  });
  const shelf = new THREE.Mesh(shelfGeometry, shelfMaterial);
  shelf.position.y = 0.3;
  shelf.castShadow = true;
  shelf.receiveShadow = true;
  shelf.name = "shelf";
  shelf.visible = false; // Hidden by default, shown by assembly step
  tableGroup.add(shelf);

  // Create screw assemblies with joint stress indicators at each leg connection
  const screwPositions = [
    [-0.9, tabletopHeight - 0.05, -0.5],
    [0.9, tabletopHeight - 0.05, -0.5],
    [-0.9, tabletopHeight - 0.05, 0.5],
    [0.9, tabletopHeight - 0.05, 0.5],
  ];

  screwsRef.current = [];

  // Create holes/depressions in tabletop for screws
  screwPositions.forEach((pos, idx) => {
    // Visible hole marker - bright yellow ring for visibility
    const outerRingGeometry = new THREE.RingGeometry(0.035, 0.045, 32);
    const outerRingMaterial = new THREE.MeshStandardMaterial({ 
      color: 0xFFEB3B, // Bright yellow for visibility
      emissive: 0xFFEB3B,
      emissiveIntensity: 0.3,
      roughness: 0.5,
      metalness: 0.2,
      side: THREE.DoubleSide
    });
    const outerRing = new THREE.Mesh(outerRingGeometry, outerRingMaterial);
    outerRing.position.set(pos[0], tabletopHeight + 0.052, pos[2]);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.name = `holeOuter${idx + 1}`;
    tableGroup.add(outerRing);
    
    // Dark hole ring (depression)
    const holeGeometry = new THREE.RingGeometry(0.025, 0.035, 32);
    const holeMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x1a1410,
      roughness: 0.9,
      metalness: 0.0,
      side: THREE.DoubleSide
    });
    const hole = new THREE.Mesh(holeGeometry, holeMaterial);
    hole.position.set(pos[0], tabletopHeight + 0.052, pos[2]);
    hole.rotation.x = -Math.PI / 2;
    hole.name = `hole${idx + 1}`;
    tableGroup.add(hole);
    
    // Inner black circle for depth effect
    const innerGeometry = new THREE.CircleGeometry(0.025, 32);
    const innerMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x000000,
      roughness: 1.0,
      metalness: 0.0
    });
    const innerCircle = new THREE.Mesh(innerGeometry, innerMaterial);
    innerCircle.position.set(pos[0], tabletopHeight + 0.051, pos[2]);
    innerCircle.rotation.x = -Math.PI / 2;
    innerCircle.name = `holeInner${idx + 1}`;
    tableGroup.add(innerCircle);
  });

  screwPositions.forEach((pos, index) => {
    const screwGroup = new THREE.Group();
    screwGroup.name = `screwGroup${index + 1}`;
    
    // Start screw above the surface (will be lowered during animation)
    const initialHeight = 0.06; // Height above final resting position
    screwGroup.position.set(pos[0], pos[1] + initialHeight, pos[2]);
    screwGroup.userData.initialY = pos[1] + initialHeight;
    screwGroup.userData.finalY = pos[1];
    screwGroup.userData.insertionDepth = 0;
    
    // Screw head (visible part) with glow capability
    const screwHeadGeometry = new THREE.CylinderGeometry(0.025, 0.025, 0.01, 16);
    const screwMaterial = new THREE.MeshStandardMaterial({ 
      color: 0xC0C0C0,
      emissive: 0x4FC3F7, // Cyan glow
      emissiveIntensity: 0, // Start at 0, will increase during animation
      metalness: 0.9,
      roughness: 0.2
    });
    const screwHead = new THREE.Mesh(screwHeadGeometry, screwMaterial);
    screwHead.name = "screw";
    screwGroup.add(screwHead);
    
    // Screw shaft (extends downward into tabletop) with glow
    const shaftLength = 0.08;
    const screwShaftGeometry = new THREE.CylinderGeometry(0.015, 0.013, shaftLength, 16);
    const shaftMaterial = new THREE.MeshStandardMaterial({ 
      color: 0xC0C0C0,
      emissive: 0x4FC3F7, // Cyan glow
      emissiveIntensity: 0, // Start at 0, will increase during animation
      metalness: 0.9,
      roughness: 0.2
    });
    const screwShaft = new THREE.Mesh(screwShaftGeometry, shaftMaterial);
    screwShaft.position.y = -shaftLength / 2 - 0.005; // Position below head
    screwShaft.name = "screwShaft";
    screwGroup.add(screwShaft);
    
    // Add point light for screw glow effect (activated during animation)
    const screwGlowLight = new THREE.PointLight(0x4FC3F7, 0, 0.5);
    screwGlowLight.name = "screwGlowLight";
    screwGlowLight.position.y = 0;
    screwGroup.add(screwGlowLight);
    
    // Cross slot on screw head
    const slotGeometry1 = new THREE.BoxGeometry(0.03, 0.002, 0.005);
    const slotGeometry2 = new THREE.BoxGeometry(0.005, 0.002, 0.03);
    const slotMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x666666,
      metalness: 0.8,
      roughness: 0.3
    });
    const slot1 = new THREE.Mesh(slotGeometry1, slotMaterial);
    const slot2 = new THREE.Mesh(slotGeometry2, slotMaterial);
    slot1.position.y = 0.006;
    slot2.position.y = 0.006;
    screwGroup.add(slot1, slot2);

    // Joint stress indicator (glowing sphere at connection point)
    const stressGeometry = new THREE.SphereGeometry(0.04, 16, 16);
    const stressMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x4CAF50,
      emissive: 0x4CAF50,
      emissiveIntensity: 0.3,
      transparent: true,
      opacity: 0.6
    });
    const stressIndicator = new THREE.Mesh(stressGeometry, stressMaterial);
    stressIndicator.name = "stressIndicator";
    stressIndicator.position.y = 0;
    screwGroup.add(stressIndicator);

    // Add point light for stress glow effect
    const stressLight = new THREE.PointLight(0x4CAF50, 0.5, 0.3);
    stressLight.name = "stressLight";
    stressLight.position.y = 0;
    screwGroup.add(stressLight);
    
    screwGroup.userData.animating = false;
    screwGroup.visible = false;
    
    screwsRef.current.push(screwGroup);
    tableGroup.add(screwGroup);
  });
}

function createNightstand(scene: THREE.Scene, screwsRef: React.MutableRefObject<THREE.Group[]>, furnitureGroup: THREE.Group) {
  // Nightstand dimensions (scaled to match table scale: 1 unit = ~50cm)
  const totalHeight = 0.94; // 47cm
  const width = 0.8; // 40cm
  const depth = 0.76; // 38cm
  const panelThickness = 0.03; // 1.5cm
  
  // White/light gray materials for LILLBERGET
  const whiteMaterial = new THREE.MeshStandardMaterial({
    color: 0xF5F5F5,
    roughness: 0.6,
    metalness: 0.05
  });
  
  const sidePanelMaterial = new THREE.MeshStandardMaterial({
    color: 0xEEEEEE,
    roughness: 0.6,
    metalness: 0.05
  });
  
  // 1. Top Panel
  const topGeometry = new THREE.BoxGeometry(width, panelThickness, depth);
  const topPanel = new THREE.Mesh(topGeometry, whiteMaterial.clone());
  topPanel.position.set(0, totalHeight - panelThickness/2, 0);
  topPanel.castShadow = true;
  topPanel.receiveShadow = true;
  topPanel.name = "top_panel";
  topPanel.visible = false;
  furnitureGroup.add(topPanel);
  
  // 2. Side Panels (Left & Right) - Height: 35cm
  const sideHeight = 0.7; // 35cm scaled
  const sideGeometry = new THREE.BoxGeometry(0.04, sideHeight, depth);
  
  const sideLeft = new THREE.Mesh(sideGeometry, sidePanelMaterial.clone());
  sideLeft.position.set(-width/2 + 0.02, sideHeight/2 + 0.12, 0);
  sideLeft.castShadow = true;
  sideLeft.receiveShadow = true;
  sideLeft.name = "side_panel_left";
  sideLeft.visible = false;
  furnitureGroup.add(sideLeft);
  
  const sideRight = new THREE.Mesh(sideGeometry, sidePanelMaterial.clone());
  sideRight.position.set(width/2 - 0.02, sideHeight/2 + 0.12, 0);
  sideRight.castShadow = true;
  sideRight.receiveShadow = true;
  sideRight.name = "side_panel_right";
  sideRight.visible = false;
  furnitureGroup.add(sideRight);
  
  // 3. Back Panel
  const backGeometry = new THREE.BoxGeometry(width - 0.08, sideHeight, 0.02);
  const backPanel = new THREE.Mesh(backGeometry, whiteMaterial.clone());
  backPanel.position.set(0, sideHeight/2 + 0.12, -depth/2 + 0.01);
  backPanel.castShadow = true;
  backPanel.receiveShadow = true;
  backPanel.name = "back_panel";
  backPanel.visible = false;
  furnitureGroup.add(backPanel);
  
  // 4. Bottom Panel
  const bottomGeometry = new THREE.BoxGeometry(width, panelThickness, depth);
  const bottomPanel = new THREE.Mesh(bottomGeometry, whiteMaterial.clone());
  bottomPanel.position.set(0, 0.12 + panelThickness/2, 0);
  bottomPanel.castShadow = true;
  bottomPanel.receiveShadow = true;
  bottomPanel.name = "bottom_panel";
  bottomPanel.visible = false;
  furnitureGroup.add(bottomPanel);
  
  // 5. Middle Shelf
  const shelfGeometry = new THREE.BoxGeometry(width - 0.08, panelThickness, depth - 0.06);
  const middleShelf = new THREE.Mesh(shelfGeometry, whiteMaterial.clone());
  middleShelf.position.set(0, totalHeight * 0.45, 0);
  middleShelf.castShadow = true;
  middleShelf.receiveShadow = true;
  middleShelf.name = "middle_shelf";
  middleShelf.visible = false;
  furnitureGroup.add(middleShelf);
  
  // 6-10. Drawer Components
  const drawerHeight = 0.24; // 12cm scaled
  const drawerDepth = 0.60; // 30cm scaled
  const drawerWidth = 0.64; // 32cm scaled
  
  const drawerGroup = new THREE.Group();
  drawerGroup.name = "drawer_group";
  drawerGroup.position.set(0, totalHeight * 0.65, depth/2);
  drawerGroup.visible = false;
  
  // 6. Drawer Front
  const drawerFrontGeometry = new THREE.BoxGeometry(drawerWidth, drawerHeight, 0.03);
  const drawerFrontMaterial = new THREE.MeshStandardMaterial({
    color: 0xF8F8F8,
    roughness: 0.5,
    metalness: 0.05
  });
  const drawerFront = new THREE.Mesh(drawerFrontGeometry, drawerFrontMaterial);
  drawerFront.position.z = 0;
  drawerFront.castShadow = true;
  drawerFront.name = "drawer_front";
  drawerGroup.add(drawerFront);
  
  // 7-8. Drawer Sides
  const drawerSideGeometry = new THREE.BoxGeometry(0.02, 0.20, drawerDepth);
  const drawerSideMaterial = new THREE.MeshStandardMaterial({
    color: 0xEEEEEE,
    roughness: 0.7,
    metalness: 0.05
  });
  
  const drawerSideLeft = new THREE.Mesh(drawerSideGeometry, drawerSideMaterial.clone());
  drawerSideLeft.position.set(-drawerWidth/2 + 0.01, 0, -drawerDepth/2);
  drawerSideLeft.name = "drawer_side_left";
  drawerGroup.add(drawerSideLeft);
  
  const drawerSideRight = new THREE.Mesh(drawerSideGeometry, drawerSideMaterial.clone());
  drawerSideRight.position.set(drawerWidth/2 - 0.01, 0, -drawerDepth/2);
  drawerSideRight.name = "drawer_side_right";
  drawerGroup.add(drawerSideRight);
  
  // 9. Drawer Back
  const drawerBackGeometry = new THREE.BoxGeometry(drawerWidth - 0.04, 0.20, 0.03);
  const drawerBack = new THREE.Mesh(drawerBackGeometry, drawerSideMaterial.clone());
  drawerBack.position.set(0, 0, -drawerDepth + 0.015);
  drawerBack.name = "drawer_back";
  drawerGroup.add(drawerBack);
  
  // 10. Drawer Base
  const drawerBaseGeometry = new THREE.BoxGeometry(drawerWidth - 0.04, 0.01, drawerDepth);
  const drawerBase = new THREE.Mesh(drawerBaseGeometry, drawerSideMaterial.clone());
  drawerBase.position.set(0, -0.095, -drawerDepth/2);
  drawerBase.name = "drawer_base";
  drawerGroup.add(drawerBase);
  
  // 11. Knob
  const knobGeometry = new THREE.CylinderGeometry(0.024, 0.024, 0.04, 16);
  const knobMaterial = new THREE.MeshStandardMaterial({
    color: 0xC0C0C0,
    metalness: 0.8,
    roughness: 0.3
  });
  const knob = new THREE.Mesh(knobGeometry, knobMaterial);
  knob.rotation.z = Math.PI / 2;
  knob.position.set(0, 0, 0.04);
  knob.name = "knob";
  drawerGroup.add(knob);
  
  furnitureGroup.add(drawerGroup);
  
  // Create screw/joint assemblies (8 joints - 4 top corners, 4 bottom corners)
  const jointPositions = [
    // Top corners
    [-width/2 + 0.04, totalHeight - 0.04, -depth/2 + 0.04],
    [width/2 - 0.04, totalHeight - 0.04, -depth/2 + 0.04],
    [-width/2 + 0.04, totalHeight - 0.04, depth/2 - 0.04],
    [width/2 - 0.04, totalHeight - 0.04, depth/2 - 0.04],
    // Bottom corners
    [-width/2 + 0.04, 0.15, -depth/2 + 0.04],
    [width/2 - 0.04, 0.15, -depth/2 + 0.04],
    [-width/2 + 0.04, 0.15, depth/2 - 0.04],
    [width/2 - 0.04, 0.15, depth/2 - 0.04],
  ];
  
  screwsRef.current = [];
  
  jointPositions.forEach((pos, index) => {
    const screwGroup = new THREE.Group();
    screwGroup.name = `screwGroup${index + 1}`;
    
    const initialHeight = 0.06;
    screwGroup.position.set(pos[0], pos[1] + initialHeight, pos[2]);
    screwGroup.userData.initialY = pos[1] + initialHeight;
    screwGroup.userData.finalY = pos[1];
    screwGroup.userData.insertionDepth = 0;
    
    // Screw head with glow capability
    const screwHeadGeometry = new THREE.CylinderGeometry(0.025, 0.025, 0.01, 16);
    const screwMaterial = new THREE.MeshStandardMaterial({ 
      color: 0xC0C0C0,
      emissive: 0x4FC3F7,
      emissiveIntensity: 0,
      metalness: 0.9,
      roughness: 0.2
    });
    const screwHead = new THREE.Mesh(screwHeadGeometry, screwMaterial);
    screwHead.name = "screw";
    screwGroup.add(screwHead);
    
    // Screw shaft
    const shaftLength = 0.08;
    const screwShaftGeometry = new THREE.CylinderGeometry(0.015, 0.013, shaftLength, 16);
    const shaftMaterial = new THREE.MeshStandardMaterial({ 
      color: 0xC0C0C0,
      emissive: 0x4FC3F7,
      emissiveIntensity: 0,
      metalness: 0.9,
      roughness: 0.2
    });
    const screwShaft = new THREE.Mesh(screwShaftGeometry, shaftMaterial);
    screwShaft.position.y = -shaftLength / 2 - 0.005;
    screwShaft.name = "screwShaft";
    screwGroup.add(screwShaft);
    
    // Screw glow light
    const screwGlowLight = new THREE.PointLight(0x4FC3F7, 0, 0.5);
    screwGlowLight.name = "screwGlowLight";
    screwGlowLight.position.y = 0;
    screwGroup.add(screwGlowLight);
    
    // Cross slot
    const slotGeometry1 = new THREE.BoxGeometry(0.03, 0.002, 0.005);
    const slotGeometry2 = new THREE.BoxGeometry(0.005, 0.002, 0.03);
    const slotMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x666666,
      metalness: 0.8,
      roughness: 0.3
    });
    const slot1 = new THREE.Mesh(slotGeometry1, slotMaterial);
    const slot2 = new THREE.Mesh(slotGeometry2, slotMaterial);
    slot1.position.y = 0.006;
    slot2.position.y = 0.006;
    screwGroup.add(slot1, slot2);
    
    // Joint stress indicator
    const stressGeometry = new THREE.SphereGeometry(0.04, 16, 16);
    const stressMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x4CAF50,
      emissive: 0x4CAF50,
      emissiveIntensity: 0.3,
      transparent: true,
      opacity: 0.6
    });
    const stressIndicator = new THREE.Mesh(stressGeometry, stressMaterial);
    stressIndicator.name = "stressIndicator";
    stressIndicator.position.y = 0;
    screwGroup.add(stressIndicator);
    
    // Stress glow light
    const stressLight = new THREE.PointLight(0x4CAF50, 0.5, 0.3);
    stressLight.name = "stressLight";
    stressLight.position.y = 0;
    screwGroup.add(stressLight);
    
    screwGroup.userData.animating = false;
    screwGroup.visible = false;
    
    screwsRef.current.push(screwGroup);
    furnitureGroup.add(screwGroup);
  });
}

function createBillyBookcase(scene: THREE.Scene, screwsRef: React.MutableRefObject<THREE.Group[]>, furnitureGroup: THREE.Group) {
  // BILLY Bookcase dimensions (scaled to match table scale: 1 unit = ~50cm)
  const totalHeight = 4.04; // 202cm
  const width = 1.6; // 80cm
  const depth = 0.56; // 28cm
  const panelThickness = 0.04; // 2cm
  
  // White matte material for BILLY
  const whiteMaterial = new THREE.MeshStandardMaterial({
    color: 0xF8F8F8,
    roughness: 0.7,
    metalness: 0.05
  });
  
  // 1. Top Panel
  const topGeometry = new THREE.BoxGeometry(width, panelThickness, depth);
  const topPanel = new THREE.Mesh(topGeometry, whiteMaterial.clone());
  topPanel.position.set(0, totalHeight - panelThickness/2, 0);
  topPanel.castShadow = true;
  topPanel.receiveShadow = true;
  topPanel.name = "top_panel";
  topPanel.visible = false;
  furnitureGroup.add(topPanel);
  
  // 2. Bottom Panel
  const bottomGeometry = new THREE.BoxGeometry(width, panelThickness, depth);
  const bottomPanel = new THREE.Mesh(bottomGeometry, whiteMaterial.clone());
  bottomPanel.position.set(0, panelThickness/2, 0);
  bottomPanel.castShadow = true;
  bottomPanel.receiveShadow = true;
  bottomPanel.name = "bottom_panel";
  bottomPanel.visible = false;
  furnitureGroup.add(bottomPanel);
  
  // 3. Side Panels (Left & Right) - Height: 202cm
  const sideHeight = totalHeight - panelThickness;
  const sideGeometry = new THREE.BoxGeometry(0.04, sideHeight, depth);
  
  const sideLeft = new THREE.Mesh(sideGeometry, whiteMaterial.clone());
  sideLeft.position.set(-width/2 + 0.02, sideHeight/2 + panelThickness, 0);
  sideLeft.castShadow = true;
  sideLeft.receiveShadow = true;
  sideLeft.name = "side_panel_left";
  sideLeft.visible = false;
  furnitureGroup.add(sideLeft);
  
  const sideRight = new THREE.Mesh(sideGeometry, whiteMaterial.clone());
  sideRight.position.set(width/2 - 0.02, sideHeight/2 + panelThickness, 0);
  sideRight.castShadow = true;
  sideRight.receiveShadow = true;
  sideRight.name = "side_panel_right";
  sideRight.visible = false;
  furnitureGroup.add(sideRight);
  
  // 4. Back Panel
  const backGeometry = new THREE.BoxGeometry(width - 0.08, sideHeight, 0.01);
  const backPanel = new THREE.Mesh(backGeometry, whiteMaterial.clone());
  backPanel.position.set(0, sideHeight/2 + panelThickness, -depth/2 + 0.005);
  backPanel.castShadow = true;
  backPanel.receiveShadow = true;
  backPanel.name = "back_panel";
  backPanel.visible = false;
  furnitureGroup.add(backPanel);
  
  // 5-9. Adjustable Shelves (5 shelves)
  const shelfWidth = width - 0.08;
  const shelfDepth = depth - 0.04;
  const shelfGeometry = new THREE.BoxGeometry(shelfWidth, panelThickness, shelfDepth);
  
  const shelfGroup = new THREE.Group();
  shelfGroup.name = "shelf_group";
  
  // Create 5 shelves at evenly spaced heights
  const shelfPositions = [
    totalHeight * 0.2,  // Shelf 1
    totalHeight * 0.35, // Shelf 2
    totalHeight * 0.5,  // Shelf 3
    totalHeight * 0.65, // Shelf 4
    totalHeight * 0.8,  // Shelf 5
  ];
  
  shelfPositions.forEach((yPos, index) => {
    const shelf = new THREE.Mesh(shelfGeometry, whiteMaterial.clone());
    shelf.position.set(0, yPos, 0);
    shelf.castShadow = true;
    shelf.receiveShadow = true;
    shelf.name = `shelf_${index + 1}`;
    shelf.visible = false;
    shelfGroup.add(shelf);
  });
  
  furnitureGroup.add(shelfGroup);
  
  // Create cam-lock connectors (6 joints: 4 bottom corners + 2 top corners)
  const jointPositions = [
    // Bottom corners
    [-width/2 + 0.04, panelThickness + 0.02, -depth/2 + 0.04],
    [width/2 - 0.04, panelThickness + 0.02, -depth/2 + 0.04],
    [-width/2 + 0.04, panelThickness + 0.02, depth/2 - 0.04],
    [width/2 - 0.04, panelThickness + 0.02, depth/2 - 0.04],
    // Top corners
    [-width/2 + 0.04, totalHeight - panelThickness - 0.02, -depth/2 + 0.04],
    [width/2 - 0.04, totalHeight - panelThickness - 0.02, -depth/2 + 0.04],
  ];
  
  screwsRef.current = [];
  
  // Create shelf pin/peg indicators (2 per shelf × 5 shelves = 10 pins)
  // These represent the small metal/plastic pins that support shelves in IKEA BILLY
  shelfPositions.forEach((yPos, shelfIndex) => {
    // Left side pin
    const leftPinGroup = new THREE.Group();
    leftPinGroup.name = `shelfPin_left_${shelfIndex + 1}`;
    leftPinGroup.position.set(-width/2 + 0.02, yPos, 0);
    
    // Small cylindrical pin
    const pinGeometry = new THREE.CylinderGeometry(0.008, 0.008, 0.015, 12);
    const pinMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x888888,
      metalness: 0.7,
      roughness: 0.3
    });
    const pin = new THREE.Mesh(pinGeometry, pinMaterial);
    pin.rotation.z = Math.PI / 2;
    pin.position.x = 0.01; // Slightly protruding from side panel
    leftPinGroup.add(pin);
    
    // Stress indicator for shelf pin
    const pinStressGeometry = new THREE.SphereGeometry(0.02, 12, 12);
    const pinStressMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x4CAF50,
      emissive: 0x4CAF50,
      emissiveIntensity: 0.3,
      transparent: true,
      opacity: 0.6
    });
    const pinStressIndicator = new THREE.Mesh(pinStressGeometry, pinStressMaterial);
    pinStressIndicator.name = "stressIndicator";
    pinStressIndicator.position.set(0.01, 0, 0);
    leftPinGroup.add(pinStressIndicator);
    
    // Stress glow light for shelf pin
    const pinStressLight = new THREE.PointLight(0x4CAF50, 0.5, 0.3);
    pinStressLight.name = "stressLight";
    pinStressLight.position.set(0.01, 0, 0);
    leftPinGroup.add(pinStressLight);
    
    leftPinGroup.visible = false;
    leftPinGroup.userData.isShelfPin = true;
    leftPinGroup.userData.shelfIndex = shelfIndex;
    furnitureGroup.add(leftPinGroup);
    
    // Right side pin
    const rightPinGroup = new THREE.Group();
    rightPinGroup.name = `shelfPin_right_${shelfIndex + 1}`;
    rightPinGroup.position.set(width/2 - 0.02, yPos, 0);
    
    const rightPin = new THREE.Mesh(pinGeometry, pinMaterial.clone());
    rightPin.rotation.z = Math.PI / 2;
    rightPin.position.x = -0.01; // Slightly protruding from side panel
    rightPinGroup.add(rightPin);
    
    const rightPinStressIndicator = new THREE.Mesh(pinStressGeometry, pinStressMaterial.clone());
    rightPinStressIndicator.name = "stressIndicator";
    rightPinStressIndicator.position.set(-0.01, 0, 0);
    rightPinGroup.add(rightPinStressIndicator);
    
    // Stress glow light for shelf pin
    const rightPinStressLight = new THREE.PointLight(0x4CAF50, 0.5, 0.3);
    rightPinStressLight.name = "stressLight";
    rightPinStressLight.position.set(-0.01, 0, 0);
    rightPinGroup.add(rightPinStressLight);
    
    rightPinGroup.visible = false;
    rightPinGroup.userData.isShelfPin = true;
    rightPinGroup.userData.shelfIndex = shelfIndex;
    furnitureGroup.add(rightPinGroup);
  });
  
  jointPositions.forEach((pos, index) => {
    const camLockGroup = new THREE.Group();
    camLockGroup.name = `camLockGroup${index + 1}`;
    
    const initialHeight = 0.06;
    camLockGroup.position.set(pos[0], pos[1] + initialHeight, pos[2]);
    camLockGroup.userData.initialY = pos[1] + initialHeight;
    camLockGroup.userData.finalY = pos[1];
    camLockGroup.userData.insertionDepth = 0;
    
    // Cam lock body (circular)
    const camBodyGeometry = new THREE.CylinderGeometry(0.03, 0.03, 0.015, 16);
    const camMaterial = new THREE.MeshStandardMaterial({ 
      color: 0xC0C0C0,
      emissive: 0x4FC3F7,
      emissiveIntensity: 0,
      metalness: 0.9,
      roughness: 0.2
    });
    const camBody = new THREE.Mesh(camBodyGeometry, camMaterial);
    camBody.name = "camLock";
    camBody.rotation.x = Math.PI / 2;
    camLockGroup.add(camBody);
    
    // Cam lock indicator (shows rotation state)
    const indicatorGeometry = new THREE.BoxGeometry(0.01, 0.01, 0.02);
    const indicatorMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x666666,
      metalness: 0.8,
      roughness: 0.3
    });
    const indicator = new THREE.Mesh(indicatorGeometry, indicatorMaterial);
    indicator.position.z = 0.01;
    camLockGroup.add(indicator);
    
    // Cam lock glow light
    const camGlowLight = new THREE.PointLight(0x4FC3F7, 0, 0.5);
    camGlowLight.name = "camGlowLight";
    camGlowLight.position.y = 0;
    camLockGroup.add(camGlowLight);
    
    // Joint stress indicator
    const stressGeometry = new THREE.SphereGeometry(0.04, 16, 16);
    const stressMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x4CAF50,
      emissive: 0x4CAF50,
      emissiveIntensity: 0.3,
      transparent: true,
      opacity: 0.6
    });
    const stressIndicator = new THREE.Mesh(stressGeometry, stressMaterial);
    stressIndicator.name = "stressIndicator";
    stressIndicator.position.y = 0;
    camLockGroup.add(stressIndicator);
    
    // Stress glow light
    const stressLight = new THREE.PointLight(0x4CAF50, 0.5, 0.3);
    stressLight.name = "stressLight";
    stressLight.position.y = 0;
    camLockGroup.add(stressLight);
    
    camLockGroup.userData.animating = false;
    camLockGroup.visible = false;
    
    screwsRef.current.push(camLockGroup);
    furnitureGroup.add(camLockGroup);
  });
}

function updateAssemblyStep(
  scene: THREE.Scene, 
  step: number, 
  screwsRef: React.MutableRefObject<THREE.Group[]>,
  tableGroup: THREE.Group
) {
  const parts = {
    tabletop: tableGroup.getObjectByName("tabletop"),
    leg1: tableGroup.getObjectByName("leg1"),
    leg2: tableGroup.getObjectByName("leg2"),
    leg3: tableGroup.getObjectByName("leg3"),
    leg4: tableGroup.getObjectByName("leg4"),
    shelf: tableGroup.getObjectByName("shelf"),
  };

  // Stop all screw animations and reset insertion state
  screwsRef.current.forEach((group) => {
    group.userData.animating = false;
    group.userData.insertionComplete = false;
    group.userData.insertionDepth = 0;
    
    // Reset screw group position to initial elevated position
    if (group.userData.initialY !== undefined) {
      group.position.y = group.userData.initialY;
    }
    
    // Reset shaft scale and position
    const screwShaft = group.getObjectByName("screwShaft") as THREE.Mesh;
    if (screwShaft) {
      screwShaft.scale.y = 1;
      screwShaft.position.y = -0.045; // Original shaft position
    }
    
    // Reset glow effects
    const screw = group.getObjectByName("screw") as THREE.Mesh;
    if (screw) {
      const material = screw.material as THREE.MeshStandardMaterial;
      material.emissiveIntensity = 0;
    }
    
    if (screwShaft) {
      const material = screwShaft.material as THREE.MeshStandardMaterial;
      material.emissiveIntensity = 0;
    }
    
    const screwGlowLight = group.getObjectByName("screwGlowLight") as THREE.PointLight;
    if (screwGlowLight) {
      screwGlowLight.intensity = 0;
    }
  });

  // Reset all parts to invisible first
  if (parts.tabletop) parts.tabletop.visible = false;
      if (parts.leg1) parts.leg1.visible = false;
      if (parts.leg2) parts.leg2.visible = false;
      if (parts.leg3) parts.leg3.visible = false;
      if (parts.leg4) parts.leg4.visible = false;
      if (parts.shelf) parts.shelf.visible = false;
      screwsRef.current.forEach((group) => group.visible = false);

  // Animate parts based on step
  switch (step) {
    case 1:
      // Show only tabletop
      if (parts.tabletop) parts.tabletop.visible = true;
      break;
      
    case 2:
      // Show tabletop + first leg with screw animation
      if (parts.tabletop) parts.tabletop.visible = true;
      if (parts.leg1) parts.leg1.visible = true;
      if (screwsRef.current[0]) {
        screwsRef.current[0].visible = true;
        screwsRef.current[0].userData.animating = true;
      }
      break;
      
    case 3:
      // Show tabletop + leg1 + leg2 with screw animation
      if (parts.tabletop) parts.tabletop.visible = true;
      if (parts.leg1) parts.leg1.visible = true;
      if (parts.leg2) parts.leg2.visible = true;
      if (screwsRef.current[0]) screwsRef.current[0].visible = true;
      if (screwsRef.current[1]) {
        screwsRef.current[1].visible = true;
        screwsRef.current[1].userData.animating = true;
      }
      break;
      
    case 4:
      // Show tabletop + all 4 legs with screw animations for legs 3 & 4
      if (parts.tabletop) parts.tabletop.visible = true;
      if (parts.leg1) parts.leg1.visible = true;
      if (parts.leg2) parts.leg2.visible = true;
      if (parts.leg3) parts.leg3.visible = true;
      if (parts.leg4) parts.leg4.visible = true;
      if (screwsRef.current[0]) screwsRef.current[0].visible = true;
      if (screwsRef.current[1]) screwsRef.current[1].visible = true;
      if (screwsRef.current[2]) {
        screwsRef.current[2].visible = true;
        screwsRef.current[2].userData.animating = true;
      }
      if (screwsRef.current[3]) {
        screwsRef.current[3].visible = true;
        screwsRef.current[3].userData.animating = true;
      }
      break;
      
    case 5:
      // Show everything including shelf
      if (parts.tabletop) parts.tabletop.visible = true;
      if (parts.leg1) parts.leg1.visible = true;
      if (parts.leg2) parts.leg2.visible = true;
      if (parts.leg3) parts.leg3.visible = true;
      if (parts.leg4) parts.leg4.visible = true;
      if (parts.shelf) parts.shelf.visible = true;
      screwsRef.current.forEach((group) => {
        group.visible = true;
        group.userData.animating = false;
      });
      break;
      
    case 6:
      // Complete assembly - all parts visible, no animations
      if (parts.tabletop) parts.tabletop.visible = true;
      if (parts.leg1) parts.leg1.visible = true;
      if (parts.leg2) parts.leg2.visible = true;
      if (parts.leg3) parts.leg3.visible = true;
      if (parts.leg4) parts.leg4.visible = true;
      if (parts.shelf) parts.shelf.visible = true;
      screwsRef.current.forEach((group) => {
        group.visible = true;
        group.userData.animating = false;
      });
      break;
  }
}

function updateNightstandAssemblyStep(
  scene: THREE.Scene,
  step: number,
  screwsRef: React.MutableRefObject<THREE.Group[]>,
  furnitureGroup: THREE.Group
) {
  const parts = {
    topPanel: furnitureGroup.getObjectByName("top_panel"),
    sideLeft: furnitureGroup.getObjectByName("side_panel_left"),
    sideRight: furnitureGroup.getObjectByName("side_panel_right"),
    backPanel: furnitureGroup.getObjectByName("back_panel"),
    bottomPanel: furnitureGroup.getObjectByName("bottom_panel"),
    middleShelf: furnitureGroup.getObjectByName("middle_shelf"),
    drawerGroup: furnitureGroup.getObjectByName("drawer_group"),
  };

  // Stop all screw animations and reset insertion state
  screwsRef.current.forEach((group) => {
    group.userData.animating = false;
    group.userData.insertionComplete = false;
    group.userData.insertionDepth = 0;
    
    // Reset screw group position to initial elevated position
    if (group.userData.initialY !== undefined) {
      group.position.y = group.userData.initialY;
    }
    
    // Reset shaft scale and position
    const screwShaft = group.getObjectByName("screwShaft") as THREE.Mesh;
    if (screwShaft) {
      screwShaft.scale.y = 1;
      screwShaft.position.y = -0.045;
    }
    
    // Reset glow effects
    const screw = group.getObjectByName("screw") as THREE.Mesh;
    if (screw) {
      const material = screw.material as THREE.MeshStandardMaterial;
      material.emissiveIntensity = 0;
    }
    
    if (screwShaft) {
      const material = screwShaft.material as THREE.MeshStandardMaterial;
      material.emissiveIntensity = 0;
    }
    
    const screwGlowLight = group.getObjectByName("screwGlowLight") as THREE.PointLight;
    if (screwGlowLight) {
      screwGlowLight.intensity = 0;
    }
  });

  // Reset all parts to invisible first
  if (parts.topPanel) parts.topPanel.visible = false;
  if (parts.sideLeft) parts.sideLeft.visible = false;
  if (parts.sideRight) parts.sideRight.visible = false;
  if (parts.backPanel) parts.backPanel.visible = false;
  if (parts.bottomPanel) parts.bottomPanel.visible = false;
  if (parts.middleShelf) parts.middleShelf.visible = false;
  if (parts.drawerGroup) {
    parts.drawerGroup.visible = false;
    // Reset drawer animation state
    parts.drawerGroup.userData.slideIn = false;
    parts.drawerGroup.userData.slideProgress = 0;
  }
  screwsRef.current.forEach((group) => group.visible = false);

  // Animate parts based on step (8 steps for nightstand)
  switch (step) {
    case 1:
      // Preparation - Show all components laid out (just side panels to start)
      if (parts.sideLeft) parts.sideLeft.visible = true;
      if (parts.sideRight) parts.sideRight.visible = true;
      break;
      
    case 2:
      // Side Panel Assembly - Attach bottom panel
      if (parts.sideLeft) parts.sideLeft.visible = true;
      if (parts.sideRight) parts.sideRight.visible = true;
      if (parts.bottomPanel) parts.bottomPanel.visible = true;
      // Animate bottom screws (indices 4-7 for bottom corners)
      if (screwsRef.current[4]) {
        screwsRef.current[4].visible = true;
        screwsRef.current[4].userData.animating = true;
      }
      if (screwsRef.current[5]) {
        screwsRef.current[5].visible = true;
        screwsRef.current[5].userData.animating = true;
      }
      if (screwsRef.current[6]) {
        screwsRef.current[6].visible = true;
        screwsRef.current[6].userData.animating = true;
      }
      if (screwsRef.current[7]) {
        screwsRef.current[7].visible = true;
        screwsRef.current[7].userData.animating = true;
      }
      break;
      
    case 3:
      // Bottom & Top Attachment - Add top panel
      if (parts.sideLeft) parts.sideLeft.visible = true;
      if (parts.sideRight) parts.sideRight.visible = true;
      if (parts.bottomPanel) parts.bottomPanel.visible = true;
      if (parts.topPanel) parts.topPanel.visible = true;
      // Show bottom screws (completed)
      if (screwsRef.current[4]) screwsRef.current[4].visible = true;
      if (screwsRef.current[5]) screwsRef.current[5].visible = true;
      if (screwsRef.current[6]) screwsRef.current[6].visible = true;
      if (screwsRef.current[7]) screwsRef.current[7].visible = true;
      // Animate top screws (indices 0-3 for top corners)
      if (screwsRef.current[0]) {
        screwsRef.current[0].visible = true;
        screwsRef.current[0].userData.animating = true;
      }
      if (screwsRef.current[1]) {
        screwsRef.current[1].visible = true;
        screwsRef.current[1].userData.animating = true;
      }
      if (screwsRef.current[2]) {
        screwsRef.current[2].visible = true;
        screwsRef.current[2].userData.animating = true;
      }
      if (screwsRef.current[3]) {
        screwsRef.current[3].visible = true;
        screwsRef.current[3].userData.animating = true;
      }
      break;
      
    case 4:
      // Back Panel Installation
      if (parts.sideLeft) parts.sideLeft.visible = true;
      if (parts.sideRight) parts.sideRight.visible = true;
      if (parts.bottomPanel) parts.bottomPanel.visible = true;
      if (parts.topPanel) parts.topPanel.visible = true;
      if (parts.backPanel) parts.backPanel.visible = true;
      // All screws visible, no animations
      screwsRef.current.forEach((group) => {
        group.visible = true;
        group.userData.animating = false;
      });
      break;
      
    case 5:
      // Shelf Installation
      if (parts.sideLeft) parts.sideLeft.visible = true;
      if (parts.sideRight) parts.sideRight.visible = true;
      if (parts.bottomPanel) parts.bottomPanel.visible = true;
      if (parts.topPanel) parts.topPanel.visible = true;
      if (parts.backPanel) parts.backPanel.visible = true;
      if (parts.middleShelf) parts.middleShelf.visible = true;
      screwsRef.current.forEach((group) => {
        group.visible = true;
        group.userData.animating = false;
      });
      break;
      
    case 6:
      // Drawer Assembly (build drawer off to the side conceptually)
      if (parts.sideLeft) parts.sideLeft.visible = true;
      if (parts.sideRight) parts.sideRight.visible = true;
      if (parts.bottomPanel) parts.bottomPanel.visible = true;
      if (parts.topPanel) parts.topPanel.visible = true;
      if (parts.backPanel) parts.backPanel.visible = true;
      if (parts.middleShelf) parts.middleShelf.visible = true;
      if (parts.drawerGroup) {
        parts.drawerGroup.visible = true;
        // Position drawer outside the body for assembly view
        parts.drawerGroup.position.z = 1.0; // Pulled out position (scaled)
      }
      screwsRef.current.forEach((group) => {
        group.visible = true;
        group.userData.animating = false;
      });
      break;
      
    case 7:
      // Drawer Installation - slide drawer in (animation will be handled separately)
      if (parts.sideLeft) parts.sideLeft.visible = true;
      if (parts.sideRight) parts.sideRight.visible = true;
      if (parts.bottomPanel) parts.bottomPanel.visible = true;
      if (parts.topPanel) parts.topPanel.visible = true;
      if (parts.backPanel) parts.backPanel.visible = true;
      if (parts.middleShelf) parts.middleShelf.visible = true;
      if (parts.drawerGroup) {
        parts.drawerGroup.visible = true;
        // Mark drawer for slide animation
        parts.drawerGroup.userData.slideIn = true;
      }
      screwsRef.current.forEach((group) => {
        group.visible = true;
        group.userData.animating = false;
      });
      break;
      
    case 8:
      // Final Assembly - everything complete
      if (parts.sideLeft) parts.sideLeft.visible = true;
      if (parts.sideRight) parts.sideRight.visible = true;
      if (parts.bottomPanel) parts.bottomPanel.visible = true;
      if (parts.topPanel) parts.topPanel.visible = true;
      if (parts.backPanel) parts.backPanel.visible = true;
      if (parts.middleShelf) parts.middleShelf.visible = true;
      if (parts.drawerGroup) {
        parts.drawerGroup.visible = true;
        const totalHeight = 0.94;
        const depth = 0.76;
        parts.drawerGroup.position.set(0, totalHeight * 0.65, depth/2); // Fully inserted
        parts.drawerGroup.userData.slideIn = false;
      }
      screwsRef.current.forEach((group) => {
        group.visible = true;
        group.userData.animating = false;
      });
      break;
  }
}

function updateBookcaseAssemblyStep(
  scene: THREE.Scene,
  step: number,
  screwsRef: React.MutableRefObject<THREE.Group[]>,
  furnitureGroup: THREE.Group
) {
  const parts = {
    topPanel: furnitureGroup.getObjectByName("top_panel"),
    bottomPanel: furnitureGroup.getObjectByName("bottom_panel"),
    sideLeft: furnitureGroup.getObjectByName("side_panel_left"),
    sideRight: furnitureGroup.getObjectByName("side_panel_right"),
    backPanel: furnitureGroup.getObjectByName("back_panel"),
    shelfGroup: furnitureGroup.getObjectByName("shelf_group"),
  };

  // Stop all cam lock animations and reset insertion state
  screwsRef.current.forEach((group) => {
    group.userData.animating = false;
    group.userData.insertionComplete = false;
    group.userData.insertionDepth = 0;
    group.userData.camRotation = 0;
    
    // Reset cam lock group position to initial elevated position
    if (group.userData.initialY !== undefined) {
      group.position.y = group.userData.initialY;
    }
    
    // Reset glow effects and rotation
    const camLock = group.getObjectByName("camLock") as THREE.Mesh;
    if (camLock) {
      const material = camLock.material as THREE.MeshStandardMaterial;
      material.emissiveIntensity = 0;
      camLock.rotation.y = 0; // Reset rotation
    }
    
    const camGlowLight = group.getObjectByName("camGlowLight") as THREE.PointLight;
    if (camGlowLight) {
      camGlowLight.intensity = 0;
    }
  });

  // Reset all parts to invisible first
  if (parts.topPanel) parts.topPanel.visible = false;
  if (parts.bottomPanel) parts.bottomPanel.visible = false;
  if (parts.sideLeft) parts.sideLeft.visible = false;
  if (parts.sideRight) parts.sideRight.visible = false;
  if (parts.backPanel) parts.backPanel.visible = false;
  if (parts.shelfGroup) {
    parts.shelfGroup.children.forEach((shelf) => {
      shelf.visible = false;
      shelf.userData.slideIn = false;
      shelf.userData.slideProgress = 0;
    });
  }
  screwsRef.current.forEach((group) => group.visible = false);
  // Hide all shelf pins
  furnitureGroup.children.forEach((child) => {
    if (child.userData.isShelfPin) {
      child.visible = false;
    }
  });

  // Animate parts based on step (7 steps for bookcase)
  switch (step) {
    case 1:
      // Preparation - Show only side panels laid out (not assembled)
      if (parts.sideLeft) parts.sideLeft.visible = true;
      if (parts.sideRight) parts.sideRight.visible = true;
      break;
      
    case 2:
      // Insert Dowels - Show side panels with dowel positions highlighted
      if (parts.sideLeft) parts.sideLeft.visible = true;
      if (parts.sideRight) parts.sideRight.visible = true;
      if (parts.bottomPanel) parts.bottomPanel.visible = true;
      if (parts.topPanel) parts.topPanel.visible = true;
      // Dowels are represented by cam lock positions - show them as ready
      // Bottom cam locks (indices 0-3) represent dowel positions
      if (screwsRef.current[0]) screwsRef.current[0].visible = true;
      if (screwsRef.current[1]) screwsRef.current[1].visible = true;
      if (screwsRef.current[2]) screwsRef.current[2].visible = true;
      if (screwsRef.current[3]) screwsRef.current[3].visible = true;
      break;
      
    case 3:
      // Connect Side Panels - Attach sides to bottom and top with cam locks
      if (parts.sideLeft) parts.sideLeft.visible = true;
      if (parts.sideRight) parts.sideRight.visible = true;
      if (parts.bottomPanel) parts.bottomPanel.visible = true;
      if (parts.topPanel) parts.topPanel.visible = true;
      // Animate bottom cam locks (indices 0-3 for bottom corners)
      if (screwsRef.current[0]) {
        screwsRef.current[0].visible = true;
        screwsRef.current[0].userData.animating = true;
      }
      if (screwsRef.current[1]) {
        screwsRef.current[1].visible = true;
        screwsRef.current[1].userData.animating = true;
      }
      if (screwsRef.current[2]) {
        screwsRef.current[2].visible = true;
        screwsRef.current[2].userData.animating = true;
      }
      if (screwsRef.current[3]) {
        screwsRef.current[3].visible = true;
        screwsRef.current[3].userData.animating = true;
      }
      // Animate top cam locks (indices 4-5 for top corners)
      if (screwsRef.current[4]) {
        screwsRef.current[4].visible = true;
        screwsRef.current[4].userData.animating = true;
      }
      if (screwsRef.current[5]) {
        screwsRef.current[5].visible = true;
        screwsRef.current[5].userData.animating = true;
      }
      break;
      
    case 4:
      // Secure Back Panel - Install back panel
      if (parts.sideLeft) parts.sideLeft.visible = true;
      if (parts.sideRight) parts.sideRight.visible = true;
      if (parts.bottomPanel) parts.bottomPanel.visible = true;
      if (parts.topPanel) parts.topPanel.visible = true;
      if (parts.backPanel) parts.backPanel.visible = true;
      // All cam locks visible, no animations
      screwsRef.current.forEach((group) => {
        group.visible = true;
        group.userData.animating = false;
      });
      break;
      
    case 5:
      // Install Shelf Pegs - Show shelf pin positions
      if (parts.sideLeft) parts.sideLeft.visible = true;
      if (parts.sideRight) parts.sideRight.visible = true;
      if (parts.bottomPanel) parts.bottomPanel.visible = true;
      if (parts.topPanel) parts.topPanel.visible = true;
      if (parts.backPanel) parts.backPanel.visible = true;
      screwsRef.current.forEach((group) => {
        group.visible = true;
        group.userData.animating = false;
      });
      // Show shelf pins (they'll be visible when shelves are added)
      furnitureGroup.children.forEach((child) => {
        if (child.userData.isShelfPin) {
          child.visible = true;
        }
      });
      break;
      
    case 6:
      // Add Shelves - Place shelves sequentially
      if (parts.sideLeft) parts.sideLeft.visible = true;
      if (parts.sideRight) parts.sideRight.visible = true;
      if (parts.bottomPanel) parts.bottomPanel.visible = true;
      if (parts.topPanel) parts.topPanel.visible = true;
      if (parts.backPanel) parts.backPanel.visible = true;
      if (parts.shelfGroup) {
        // Show all shelves and mark for slide-in animation
        parts.shelfGroup.children.forEach((shelf, index) => {
          shelf.visible = true;
          shelf.userData.slideIn = true;
        });
      }
      screwsRef.current.forEach((group) => {
        group.visible = true;
        group.userData.animating = false;
      });
      // Show shelf pins when shelves are installed
      furnitureGroup.children.forEach((child) => {
        if (child.userData.isShelfPin) {
          child.visible = true;
        }
      });
      break;
      
    case 7:
      // Final Assembly - Everything complete
      if (parts.sideLeft) parts.sideLeft.visible = true;
      if (parts.sideRight) parts.sideRight.visible = true;
      if (parts.bottomPanel) parts.bottomPanel.visible = true;
      if (parts.topPanel) parts.topPanel.visible = true;
      if (parts.backPanel) parts.backPanel.visible = true;
      if (parts.shelfGroup) {
        parts.shelfGroup.children.forEach((shelf) => {
          shelf.visible = true;
          shelf.userData.slideIn = false;
          shelf.userData.slideProgress = 1;
        });
      }
      screwsRef.current.forEach((group) => {
        group.visible = true;
        group.userData.animating = false;
      });
      // Show all shelf pins
      furnitureGroup.children.forEach((child) => {
        if (child.userData.isShelfPin) {
          child.visible = true;
        }
      });
      break;
  }
}

function initializeCameraAR(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  furnitureGroup: THREE.Group,
  videoRef: React.MutableRefObject<HTMLVideoElement | null>,
  videoStreamRef: React.MutableRefObject<MediaStream | null>,
  videoTextureRef: React.MutableRefObject<THREE.VideoTexture | null>,
  isCameraARModeRef: React.MutableRefObject<boolean>,
  arPlacedRef: React.MutableRefObject<boolean>,
  furnitureScaleRef: React.MutableRefObject<number>,
  furnitureRotationRef: React.MutableRefObject<number>,
  toast: any
) {
  // Check if mediaDevices is available
  if (!('mediaDevices' in navigator) || !navigator.mediaDevices.getUserMedia) {
    toast({
      title: "Camera Not Available",
      description: "Your browser doesn't support camera access. Please use a modern browser.",
      variant: "destructive",
    });
    return;
  }

  // Request camera access with mobile-friendly constraints
  const videoConstraints: MediaStreamConstraints = {
    video: {
      facingMode: 'environment', // Prefer back camera on mobile
      width: { ideal: 1280, max: 1920 },
      height: { ideal: 720, max: 1080 },
      // Mobile-specific constraints
      aspectRatio: { ideal: 16/9 },
    },
  };

  navigator.mediaDevices.getUserMedia(videoConstraints)
    .then((stream) => {
      videoStreamRef.current = stream;
      isCameraARModeRef.current = true;

      // Create video element with mobile-friendly attributes
      const video = document.createElement('video');
      video.srcObject = stream;
      video.setAttribute('playsinline', 'true');
      video.setAttribute('webkit-playsinline', 'true');
      video.setAttribute('muted', 'true'); // Required for autoplay on mobile
      video.muted = true; // Also set programmatically
      video.playsInline = true; // Modern API
      video.autoplay = true;
      video.loop = false;
      
      videoRef.current = video;

      // Wait for video metadata to load before playing
      const handleVideoReady = () => {
        console.log('Video metadata loaded, creating texture...');
        
        // Create video texture after metadata is loaded
        const videoTexture = new THREE.VideoTexture(video);
        videoTexture.minFilter = THREE.LinearFilter;
        videoTexture.magFilter = THREE.LinearFilter;
        videoTexture.format = THREE.RGBAFormat;
        videoTextureRef.current = videoTexture;

        // Set as scene background
        scene.background = videoTexture;
        console.log('Video texture set as scene background');

        // Make furniture visible and position it
        furnitureGroup.visible = true;
        furnitureGroup.position.set(0, 0, -2); // Position in front of camera
        furnitureGroup.scale.set(1, 1, 1);
        furnitureScaleRef.current = 1.0;
        furnitureRotationRef.current = 0;
        arPlacedRef.current = true;

        // Play video - this should work now that it's muted
        video.play().then(() => {
          console.log('Video started playing successfully');
          console.log('Video state:', {
            paused: video.paused,
            readyState: video.readyState,
            videoWidth: video.videoWidth,
            videoHeight: video.videoHeight
          });
          toast({
            title: "Camera AR Mode Active",
            description: "Drag to move, pinch to scale, or use controls to adjust the furniture.",
          });
        }).catch((playError) => {
          console.error('Video play failed:', playError);
          console.log('Video will start on user interaction');
          toast({
            title: "Camera AR Mode Active",
            description: "Camera is active. Tap the screen to start the video feed.",
            variant: "default",
          });
        });
      };

      video.addEventListener('loadedmetadata', handleVideoReady, { once: true });
      video.addEventListener('canplay', () => {
        console.log('Video can play');
        if (video.paused) {
          video.play().catch((err) => {
            console.log('Video play on canplay failed (will try on user interaction):', err);
          });
        }
      }, { once: true });

      // Also try to play immediately (for browsers that support it)
      video.play().catch((err) => {
        console.log('Initial play attempt failed (expected on some browsers):', err);
        // The loadedmetadata event will handle the actual play
      });
    })
    .catch((error: any) => {
      console.error('Camera access failed:', error);
      let errorMessage = "Could not access camera.";
      
      if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
        errorMessage = "Camera permission denied. Please allow camera access and try again.";
      } else if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
        errorMessage = "No camera found. Please connect a camera and try again.";
      } else if (error.name === 'NotReadableError' || error.name === 'TrackStartError') {
        errorMessage = "Camera is already in use by another application.";
      }

      toast({
        title: "Camera Access Failed",
        description: errorMessage,
        variant: "destructive",
      });
    });
}

function findShelfIndex(objectY: number, shelfPositions: { y: number; index: number }[]): number | null {
  const tolerance = 0.25; // Increased tolerance for object placement (shelf thickness + object height)
  for (const shelf of shelfPositions) {
    const distance = Math.abs(objectY - shelf.y);
    if (distance < tolerance) {
      return shelf.index;
    }
  }
  return null; // Object not on any shelf (might be on top panel)
}

function updateStressVisualization(
  scene: THREE.Scene, 
  load: number,
  screwsRef: React.MutableRefObject<THREE.Group[]>,
  placedObjects: PlacedObject[],
  furnitureGroup?: THREE.Group
) {
  console.log('Updating stress visualization - Load:', load, 'Objects:', placedObjects.length, 'FurnitureGroup:', furnitureGroup ? 'present' : 'missing');
  
  // Process screws/cam locks
  // For bookcase, get shelf positions to exclude objects on shelves from cam lock stress
  let shelfPositionsForCamLocks: { y: number; index: number }[] = [];
  let topPanelYForCamLocks: number | null = null;
  let hasObjectsOnShelves = false;
  if (furnitureGroup) {
    const shelfGroup = furnitureGroup.getObjectByName("shelf_group") as THREE.Group;
    if (shelfGroup) {
      shelfGroup.children.forEach((shelf, idx) => {
        if (shelf.name.startsWith('shelf_')) {
          shelfPositionsForCamLocks.push({ y: shelf.position.y, index: idx });
        }
      });
    }
    const topPanel = furnitureGroup.getObjectByName("top_panel");
    topPanelYForCamLocks = topPanel ? topPanel.position.y : null;
    
    // Check if any objects are on shelves
    if (shelfPositionsForCamLocks.length > 0) {
      hasObjectsOnShelves = placedObjects.some(obj => {
        const objectShelfIndex = findShelfIndex(obj.position.y, shelfPositionsForCamLocks);
        return objectShelfIndex !== null;
      });
    }
  }
  
  screwsRef.current.forEach((screwGroup, index) => {
    const stressIndicator = screwGroup.getObjectByName("stressIndicator") as THREE.Mesh;
    const stressLight = screwGroup.getObjectByName("stressLight") as THREE.PointLight;
    
    if (!stressIndicator || !stressLight) {
      console.warn('Missing stress indicator for screw', index);
      return;
    }
    
    // Calculate distance-based stress from placed objects
    // For bookcase: exclude objects on shelves from cam lock stress (they only affect shelf pins)
    let objectStress = 0;
    placedObjects.forEach((obj) => {
      // For bookcase, exclude objects on shelves from cam lock stress
      if (furnitureGroup && shelfPositionsForCamLocks.length > 0) {
        const objectShelfIndex = findShelfIndex(obj.position.y, shelfPositionsForCamLocks);
        // Skip objects that are on shelves - they should only affect shelf pins
        if (objectShelfIndex !== null) {
          return; // Object is on a shelf, skip cam lock processing
        }
        // For bookcase, only process objects on top panel for cam locks
        // (Objects on bottom panel shouldn't affect cam locks in bookcase)
        if (topPanelYForCamLocks !== null) {
          const topPanelTolerance = 0.2;
          if (Math.abs(obj.position.y - topPanelYForCamLocks) > topPanelTolerance) {
            return; // Not on top panel, skip
          }
        }
      }
      // For table/nightstand, process all objects (no shelf filtering needed)
      
      const distance = Math.sqrt(
        Math.pow(screwGroup.position.x - obj.position.x, 2) +
        Math.pow(screwGroup.position.z - obj.position.z, 2)
      );
      const maxDistance = 2;
      const distanceFactor = Math.max(0, 1 - distance / maxDistance);
      objectStress += obj.weight * distanceFactor * 0.5;
    });
    
    // For bookcase: reduce base load effect on cam locks when objects are on shelves
    // This makes shelf pins more prominent
    let effectiveLoad = load;
    if (furnitureGroup && hasObjectsOnShelves) {
      // Reduce base load to 20% when objects are on shelves (shelf pins take priority)
      effectiveLoad = load * 0.2;
    }
    
    const totalStress = effectiveLoad + objectStress;
    console.log(`Screw ${index} - Total stress: ${totalStress.toFixed(2)} kg (load: ${load}, objects: ${objectStress.toFixed(2)})`);
    
    let color = 0x4CAF50; // Green - safe
    let intensity = 0.3;
    
    if (totalStress > 20) {
      color = 0xFF5722; // Red - danger
      intensity = 0.8;
    } else if (totalStress > 10) {
      color = 0xFF9800; // Orange - warning
      intensity = 0.6;
    } else if (totalStress > 5) {
      color = 0xFFEB3B; // Yellow - moderate
      intensity = 0.5;
    }

    const material = stressIndicator.material as THREE.MeshStandardMaterial;
    material.color.setHex(color);
    material.emissive.setHex(color);
    material.emissiveIntensity = totalStress > 0 ? intensity : 0.3;
    material.opacity = totalStress > 0 ? 0.8 : 0.6;
    
    stressLight.color.setHex(color);
    stressLight.intensity = totalStress > 0 ? intensity : 0.5;
  });
  
  // Process shelf pins (for bookcase)
  if (furnitureGroup) {
    console.log('Processing shelf pins - furnitureGroup found');
    // Get shelf positions from furniture group
    const shelfGroup = furnitureGroup.getObjectByName("shelf_group") as THREE.Group;
    console.log('Shelf group:', shelfGroup ? 'found' : 'missing');
    const shelfPositions: { y: number; index: number }[] = [];
    if (shelfGroup) {
      shelfGroup.children.forEach((shelf, idx) => {
        if (shelf.name.startsWith('shelf_')) {
          shelfPositions.push({ y: shelf.position.y, index: idx });
        }
      });
    }
    
    console.log('Shelf positions:', shelfPositions);
    console.log('Placed objects:', placedObjects.map(obj => ({ y: obj.position.y, weight: obj.weight })));
    
    // Count shelf pins
    let totalShelfPins = 0;
    furnitureGroup.children.forEach((child) => {
      if (child.userData.isShelfPin) {
        totalShelfPins++;
      }
    });
    console.log('Total shelf pins in furnitureGroup:', totalShelfPins);
    
    // Get top panel position to exclude objects on top panel from shelf pin stress
    const topPanel = furnitureGroup.getObjectByName("top_panel");
    const topPanelY = topPanel ? topPanel.position.y : null;
    const topPanelTolerance = 0.2;
    
    let visibleShelfPins = 0;
    furnitureGroup.children.forEach((child) => {
      if (child.userData.isShelfPin && child.visible) {
        visibleShelfPins++;
        const stressIndicator = child.getObjectByName("stressIndicator") as THREE.Mesh;
        if (!stressIndicator) {
          console.warn('Shelf pin missing stress indicator:', child.name);
          return;
        }
        
        const pinShelfIndex = child.userData.shelfIndex;
        
        // Calculate distance-based stress from placed objects
        // Only process objects on the same shelf as this pin
        let objectStress = 0;
        placedObjects.forEach((obj) => {
          // Skip objects on top panel - they only affect cam locks
          if (topPanelY && Math.abs(obj.position.y - topPanelY) < topPanelTolerance) {
            return;
          }
          
          // Find which shelf this object is on
          const objectShelfIndex = findShelfIndex(obj.position.y, shelfPositions);
          
          // Only affect pins of the same shelf
          if (objectShelfIndex !== null && objectShelfIndex === pinShelfIndex) {
            // Calculate horizontal distance from pin
            const horizontalDistance = Math.sqrt(
              Math.pow(child.position.x - obj.position.x, 2) +
              Math.pow(child.position.z - obj.position.z, 2)
            );
            // Bookcase width is 1.6, pins are at ±0.78, so max distance from pin to far edge is ~1.56
            // Use 1.2 to ensure objects anywhere on shelf affect both pins
            const maxDistance = 1.2;
            const distanceFactor = Math.max(0, 1 - horizontalDistance / maxDistance);
            // Increase stress contribution for shelf pins to make them more prominent
            // Use 0.7 instead of 0.5 to make shelf pins show more stress than cam locks
            const stressContribution = obj.weight * distanceFactor * 0.7;
            objectStress += stressContribution;
            console.log(`Shelf pin ${child.name} (shelf ${pinShelfIndex}) - horizontal dist: ${horizontalDistance.toFixed(3)}, distanceFactor: ${distanceFactor.toFixed(3)}, stress contribution: ${stressContribution.toFixed(2)}, total: ${objectStress.toFixed(2)} from object at y=${obj.position.y.toFixed(3)}, obj pos: (${obj.position.x.toFixed(3)}, ${obj.position.z.toFixed(3)}), pin pos: (${child.position.x.toFixed(3)}, ${child.position.z.toFixed(3)})`);
          }
        });
        
        // Shelf pins only get stress from objects on them, no base load
        // This ensures only the shelf with objects shows stress
        const totalStress = objectStress;
        let color = 0x4CAF50; // Green - safe
        let intensity = 0.2;
        
        // Lower thresholds for shelf pins to make them more sensitive and prominent
        if (totalStress > 8) {
          color = 0xFF5722; // Red - danger
          intensity = 0.9;
        } else if (totalStress > 4) {
          color = 0xFF9800; // Orange - warning
          intensity = 0.7;
        } else if (totalStress > 1.5) {
          color = 0xFFEB3B; // Yellow - moderate
          intensity = 0.6;
        } else if (totalStress > 0) {
          // Even small stress should be visible - make it brighter green
          color = 0x66BB6A; // Brighter green
          intensity = 0.5;
        }
        
        console.log(`Shelf pin ${child.name} (shelf ${pinShelfIndex}) - total stress: ${totalStress.toFixed(2)}, color: ${color.toString(16)}`);
        
        const material = stressIndicator.material as THREE.MeshStandardMaterial;
        material.color.setHex(color);
        material.emissive.setHex(color);
        material.emissiveIntensity = totalStress > 0 ? intensity : 0.2;
        material.opacity = totalStress > 0 ? 0.8 : 0.5;
        
        // Update glow light if it exists
        const stressLight = child.getObjectByName("stressLight") as THREE.PointLight;
        if (stressLight) {
          stressLight.color.setHex(color);
          stressLight.intensity = totalStress > 0 ? intensity : 0.3;
        } else {
          console.warn('Shelf pin missing stress light:', child.name);
        }
      }
    });
    console.log(`Visible shelf pins: ${visibleShelfPins}`);
  }
}

function updatePlacedObjects(
  scene: THREE.Scene,
  placedObjects: PlacedObject[],
  placedObjectMeshesRef: React.MutableRefObject<THREE.Group[]>
) {
  // Remove old meshes
  placedObjectMeshesRef.current.forEach((mesh) => {
    scene.remove(mesh);
  });
  placedObjectMeshesRef.current = [];

  // Add new meshes
  placedObjects.forEach((obj) => {
    const group = new THREE.Group();
    let geometry: THREE.BufferGeometry;
    
    switch (obj.type) {
      case "laptop":
        geometry = new THREE.BoxGeometry(0.3, 0.02, 0.4);
        break;
      case "book":
        geometry = new THREE.BoxGeometry(0.2, 0.03, 0.25);
        break;
      case "box":
      default:
        geometry = new THREE.BoxGeometry(0.25, 0.25, 0.25);
    }
    
    const material = new THREE.MeshStandardMaterial({
      color: 0x4FC3F7,
      roughness: 0.6,
      metalness: 0.2,
    });
    
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(obj.position.x, obj.position.y + 0.15, obj.position.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    
    group.add(mesh);
    scene.add(group);
    placedObjectMeshesRef.current.push(group);
  });
}

function updateViewMode(
  tableGroup: THREE.Group,
  viewMode: "normal" | "exploded" | "isolated",
  selectedPart: string | null,
  camera: THREE.PerspectiveCamera | null,
  controls: OrbitControls | null
) {
  const parts = {
    tabletop: tableGroup.getObjectByName("tabletop"),
    leg1: tableGroup.getObjectByName("leg1"),
    leg2: tableGroup.getObjectByName("leg2"),
    leg3: tableGroup.getObjectByName("leg3"),
    leg4: tableGroup.getObjectByName("leg4"),
    shelf: tableGroup.getObjectByName("shelf"),
  };

  // Reset all parts
  Object.entries(parts).forEach(([name, part]) => {
    if (!part) return;
    
    const material = (part as THREE.Mesh).material as THREE.MeshStandardMaterial;
    material.transparent = false;
    material.opacity = 1;
    material.emissive.setHex(0x000000);
    material.emissiveIntensity = 0;
  });

  if (viewMode === "exploded") {
    // Explode parts outward
    if (parts.tabletop) parts.tabletop.position.y = 2.0;
    if (parts.leg1) parts.leg1.position.set(-1.2, 0.7, -0.7);
    if (parts.leg2) parts.leg2.position.set(1.2, 0.7, -0.7);
    if (parts.leg3) parts.leg3.position.set(-1.2, 0.7, 0.7);
    if (parts.leg4) parts.leg4.position.set(1.2, 0.7, 0.7);
    if (parts.shelf) parts.shelf.position.y = 0.1;
  } else if (viewMode === "isolated") {
    // Reset positions first
    if (parts.tabletop) parts.tabletop.position.y = 1.5;
    if (parts.leg1) parts.leg1.position.set(-0.9, 0.7, -0.5);
    if (parts.leg2) parts.leg2.position.set(0.9, 0.7, -0.5);
    if (parts.leg3) parts.leg3.position.set(-0.9, 0.7, 0.5);
    if (parts.leg4) parts.leg4.position.set(0.9, 0.7, 0.5);
    if (parts.shelf) parts.shelf.position.y = 0.3;

    // Show only selected part
    Object.entries(parts).forEach(([name, part]) => {
      if (!part) return;
      
      const material = (part as THREE.Mesh).material as THREE.MeshStandardMaterial;
      if (selectedPart && name === selectedPart) {
        material.emissive.setHex(0x4FC3F7);
        material.emissiveIntensity = 0.3;
      } else if (selectedPart) {
        material.transparent = true;
        material.opacity = 0.2;
      }
    });

    // Auto-focus camera on selected part
    if (selectedPart && camera && controls) {
      const part = parts[selectedPart as keyof typeof parts];
      if (part) {
        const box = new THREE.Box3().setFromObject(part);
        const center = box.getCenter(new THREE.Vector3());
        controls.target.copy(center);
        controls.update();
      }
    }
  } else {
    // Normal view - reset positions
    if (parts.tabletop) parts.tabletop.position.y = 1.5;
    if (parts.leg1) parts.leg1.position.set(-0.9, 0.7, -0.5);
    if (parts.leg2) parts.leg2.position.set(0.9, 0.7, -0.5);
    if (parts.leg3) parts.leg3.position.set(-0.9, 0.7, 0.5);
    if (parts.leg4) parts.leg4.position.set(0.9, 0.7, 0.5);
    if (parts.shelf) parts.shelf.position.y = 0.3;
  }
}
