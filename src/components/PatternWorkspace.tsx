/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useMemo, ChangeEvent } from "react";
import {
  Upload,
  Download,
  Grid,
  Trash2,
  ZoomIn,
  ZoomOut,
  Paintbrush,
  Eraser,
  Pipette,
  PaintBucket,
  Layers,
  Search,
  Check,
  RotateCcw,
  Sliders,
  Sparkles,
  Info,
  Calendar,
  Layers3,
  MousePointer,
  Printer,
  ChevronDown,
  Eye,
  EyeOff
} from "lucide-react";

import { BeadSize, MeltStyle, BeadColor, GridConfig, GridTool } from "../types";
import { PERLER_PALETTE, findNearestBeadColor, hexToRgb, rgbToHex } from "../colors";
import { PRESET_TEMPLATES, TemplatePattern } from "../templates";

// Physical dimensions based on bead diameter
const BEAD_DIAMETERS = {
  [BeadSize.MINI]: 2.5,   // in mm
  [BeadSize.CLASSIC]: 5.0, // in mm
  [BeadSize.BIG]: 10.0      // in mm
};

export default function PatternWorkspace() {
  // --- GENERAL STATE ---
  const [activeTab, setActiveTab] = useState<"preset" | "upload">("preset");
  const [gridConfig, setGridConfig] = useState<GridConfig>({
    sizeMode: "standard",
    boardsX: 1,
    boardsY: 1,
    customWidth: 29,
    customHeight: 29
  });
  
  const [beadSize, setBeadSize] = useState<BeadSize>(BeadSize.CLASSIC);
  const [meltStyle, setMeltStyle] = useState<MeltStyle>(MeltStyle.REALISTIC_BEAD);
  
  // Grid state values compiled as simple dictionary coordinate mappings: "x,y" -> colorId
  const [gridData, setGridData] = useState<Record<string, string>>({});
  
  // Custom user Inventory / palette filter checkboxes
  const [enabledPaletteIds, setEnabledPaletteIds] = useState<Set<string>>(
    () => new Set(PERLER_PALETTE.map(c => c.id))
  );

  // Active Tool state
  const [activeTool, setActiveTool] = useState<GridTool>("draw");
  const [selectedColor, setSelectedColor] = useState<BeadColor>(PERLER_PALETTE.find(c => c.id === "red") || PERLER_PALETTE[0]);
  
  // Active Color Solo/Highlight feature - focus only on placing one specific bead color at a time
  const [soloColorId, setSoloColorId] = useState<string | null>(null);
  
  // Track completed bead checklist in assembler side-panel
  const [completedColors, setCompletedColors] = useState<Set<string>>(new Set());

  // Palette Search Input
  const [paletteSearch, setPaletteSearch] = useState("");
  const [paletteCategoryFilter, setPaletteCategoryFilter] = useState<string>("All");

  // Drag and hover coordinate displays
  const [hoveredCoords, setHoveredCoords] = useState<{ x: number; y: number } | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);

  // Loaded Source image references
  const [sourceImage, setSourceImage] = useState<HTMLImageElement | null>(null);
  const [imageFileName, setImageFileName] = useState<string>("");
  const [imageTuning, setImageTuning] = useState({
    brightness: 100,
    contrast: 100,
    saturation: 100,
    dither: false
  });

  // Zoom scale state for interactive canvas
  const [zoomScale, setZoomScale] = useState<number>(1);
  
  // Grid visualization toggles
  const [showBeadBorders, setShowBeadBorders] = useState(true);
  const [showPegboardBorders, setShowPegboardBorders] = useState(true);
  const [showCoordinates, setShowCoordinates] = useState(true);

  // Canvas DOM hooks
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Count active cols and rows dynamically
  const gridDimensions = useMemo(() => {
    if (gridConfig.sizeMode === "standard") {
      return {
        width: gridConfig.boardsX * 29,
        height: gridConfig.boardsY * 29
      };
    } else {
      return {
        width: gridConfig.customWidth,
        height: gridConfig.customHeight
      };
    }
  }, [gridConfig]);

  // Extract a list of all active color objects available for matching / palette selector
  const activePaletteList = useMemo(() => {
    return PERLER_PALETTE.filter(color => enabledPaletteIds.has(color.id));
  }, [enabledPaletteIds]);

  // Compute calculated statistics
  const calculatedStats = useMemo(() => {
    const totalSlots = gridDimensions.width * gridDimensions.height;
    
    // Count colors used
    const counts: Record<string, number> = {};
    let placedBeads = 0;
    
    // Populate counts based on gridData
    for (let x = 0; x < gridDimensions.width; x++) {
      for (let y = 0; y < gridDimensions.height; y++) {
        const val = gridData[`${x},${y}`];
        if (val && val !== "clear") {
          counts[val] = (counts[val] || 0) + 1;
          placedBeads++;
        }
      }
    }

    const colorStats = Object.keys(counts).map(cid => {
      const colorObj = PERLER_PALETTE.find(c => c.id === cid) || {
        id: cid,
        name: "Unknown Bead",
        hex: "#999999",
        code: "??",
        category: "Solid" as const
      };
      return {
        color: colorObj as BeadColor,
        count: counts[cid],
        percentage: placedBeads > 0 ? (counts[cid] / placedBeads) * 100 : 0
      };
    }).sort((a, b) => b.count - a.count);

    const diameter = BEAD_DIAMETERS[beadSize];
    const widthMm = gridDimensions.width * diameter;
    const heightMm = gridDimensions.height * diameter;

    return {
      placedBeads,
      totalSlots,
      emptyPercent: totalSlots > 0 ? ((totalSlots - placedBeads) / totalSlots) * 100 : 0,
      widthInches: (widthMm / 25.4).toFixed(1),
      heightInches: (heightMm / 25.4).toFixed(1),
      widthCm: (widthMm / 10).toFixed(1),
      heightCm: (heightMm / 10).toFixed(1),
      boardsCountX: Math.ceil(gridDimensions.width / 29),
      boardsCountY: Math.ceil(gridDimensions.height / 29),
      colorStats
    };
  }, [gridData, gridDimensions, beadSize]);

  // Initialize with a beautiful starter preset pattern on first boot
  useEffect(() => {
    loadPresetTemplate(PRESET_TEMPLATES[0]);
  }, []);

  // Sync canvas redraws to relevant state modifications
  useEffect(() => {
    drawGrid();
  }, [
    gridData,
    gridDimensions,
    meltStyle,
    zoomScale,
    soloColorId,
    showBeadBorders,
    showPegboardBorders,
    showCoordinates,
    hoveredCoords,
    beadSize
  ]);

  // Load a predefined pattern
  const loadPresetTemplate = (template: TemplatePattern) => {
    // Set appropriate grid size mode
    const cols = template.width;
    const rows = template.height;
    
    // Choose standard or custom to fit
    if (cols <= 29 && rows <= 29) {
      setGridConfig({
        sizeMode: "standard",
        boardsX: 1,
        boardsY: 1,
        customWidth: 29,
        customHeight: 29
      });
    } else {
      setGridConfig({
        sizeMode: "custom",
        boardsX: 1,
        boardsY: 1,
        customWidth: cols,
        customHeight: rows
      });
    }

    const newGrid: Record<string, string> = {};
    // Center the template in the 29x29 or custom boundary
    const tgtW = cols <= 29 ? 29 : cols;
    const tgtH = rows <= 29 ? 29 : rows;
    
    const offsetX = Math.floor((tgtW - cols) / 2);
    const offsetY = Math.floor((tgtH - rows) / 2);

    for (let r = 0; r < rows; r++) {
      const rowStr = template.grid[r];
      if (!rowStr) continue;
      for (let c = 0; c < cols; c++) {
        const char = rowStr[c];
        if (char && char !== " ") {
          const colorId = template.legend[char];
          if (colorId) {
            newGrid[`${c + offsetX},${r + offsetY}`] = colorId;
          }
        }
      }
    }
    setGridData(newGrid);
    setSoloColorId(null);
    setCompletedColors(new Set());
    setActiveTab("preset");
  };

  // Convert uploaded image to pixel grid
  const processImageToGrid = (imageToPixelate: HTMLImageElement) => {
    const width = gridDimensions.width;
    const height = gridDimensions.height;

    const tempCanvas = document.createElement("canvas");
    tempCanvas.width = width;
    tempCanvas.height = height;
    const ctx = tempCanvas.getContext("2d");
    if (!ctx) return;

    // Apply brightness, contrast, saturation values inside context
    ctx.filter = `brightness(${imageTuning.brightness}%) contrast(${imageTuning.contrast}%) saturate(${imageTuning.saturation}%)`;
    
    // Draw and downscale image to fit grid bounds exactly
    ctx.drawImage(imageToPixelate, 0, 0, width, height);

    try {
      const imgData = ctx.getImageData(0, 0, width, height);
      const pixels = imgData.data;
      const newGrid: Record<string, string> = {};

      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const idx = (y * width + x) * 4;
          const r = pixels[idx];
          const g = pixels[idx + 1];
          const b = pixels[idx + 2];
          const a = pixels[idx + 3];

          if (a < 80) {
            // Transparent/almost blank
            newGrid[`${x},${y}`] = "clear";
          } else {
            const matched = findNearestBeadColor(r, g, b, activePaletteList);
            newGrid[`${x},${y}`] = matched.id;
          }
        }
      }

      setGridData(newGrid);
      setSoloColorId(null);
    } catch (e) {
      console.error("Image pixel retrieval error", e);
    }
  };

  // Re-run image translation when tuning slider changes
  useEffect(() => {
    if (sourceImage && activeTab === "upload") {
      processImageToGrid(sourceImage);
    }
  }, [imageTuning, gridDimensions, activePaletteList, activeTab]);

  // Handle uploaded File
  const handleImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImageFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        setSourceImage(img);
        setGridConfig(prev => {
          // Auto-adjust width/height based on aspect ratio
          const aspect = img.width / img.height;
          let w = 29;
          let h = Math.round(29 / aspect);
          if (h < 10) h = 10;
          if (h > 120) h = 120;
          return {
            ...prev,
            sizeMode: "custom",
            customWidth: w,
            customHeight: h
          };
        });
        
        // Wait a tick for gridDimensions to update, then process
        setTimeout(() => {
          processImageToGrid(img);
        }, 150);
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
    setActiveTab("upload");
  };

  // Clear Grid Canvas completely
  const clearGrid = () => {
    if (window.confirm("Are you sure you want to erase your pattern? This cannot be undone.")) {
      setGridData({});
      setSoloColorId(null);
      setCompletedColors(new Set());
    }
  };

  // --- DRAWING CANVAS WORKSPACE RENDERER ---
  const drawGrid = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Compute pixel scaling inside canvas viewport
    const cols = gridDimensions.width;
    const rows = gridDimensions.height;

    // A bead space size on screen (base 20px multiplied by user zoom metrics)
    const baseCellSize = 16;
    const cellSize = baseCellSize * zoomScale;
    
    // Add extra margins for coordinate grid headers
    const offsetLeft = showCoordinates ? 32 : 12;
    const offsetTop = showCoordinates ? 32 : 12;

    const totalWidth = cols * cellSize + offsetLeft + 24;
    const totalHeight = rows * cellSize + offsetTop + 24;

    // Fit canvas resolution crispness (Retina displays)
    const dpr = window.devicePixelRatio || 1;
    canvas.width = totalWidth * dpr;
    canvas.height = totalHeight * dpr;
    canvas.style.width = `${totalWidth}px`;
    canvas.style.height = `${totalHeight}px`;
    ctx.scale(dpr, dpr);

    // Fill background with soft workstation blueprint slate
    ctx.fillStyle = "#1E293B"; // slate-800
    ctx.fillRect(0, 0, totalWidth, totalHeight);

    // Draw the structural plastic board pegs representation
    ctx.save();
    ctx.translate(offsetLeft, offsetTop);

    // Draw coordinate markers on margins
    if (showCoordinates) {
      ctx.fillStyle = "#94A3B8"; // slate-400
      ctx.font = "9px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      // Draw horizontal columns markers
      for (let x = 0; x < cols; x++) {
        // Label every 5 pegs or ends
        if (x === 0 || (x + 1) % 5 === 0 || x === cols - 1) {
          ctx.fillText((x + 1).toString(), x * cellSize + cellSize / 2, -14);
        }
        // Small grid ticks
        ctx.strokeStyle = "#475569";
        ctx.beginPath();
        ctx.moveTo(x * cellSize + cellSize / 2, -5);
        ctx.lineTo(x * cellSize + cellSize / 2, 0);
        ctx.stroke();
      }

      // Draw vertical rows markers
      ctx.textAlign = "right";
      for (let y = 0; y < rows; y++) {
        if (y === 0 || (y + 1) % 5 === 0 || y === rows - 1) {
          ctx.fillText((y + 1).toString(), -12, y * cellSize + cellSize / 2);
        }
        // Small ticks
        ctx.beginPath();
        ctx.moveTo(-5, y * cellSize + cellSize / 2);
        ctx.lineTo(0, y * cellSize + cellSize / 2);
        ctx.stroke();
      }
    }

    // Render underlying peg grid
    ctx.strokeStyle = "#334155"; // slate-700
    ctx.lineWidth = 0.5;

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const cx = x * cellSize + cellSize / 2;
        const cy = y * cellSize + cellSize / 2;

        // Draw individual bead cell grid outlines if requested
        if (showBeadBorders) {
          ctx.strokeRect(x * cellSize, y * cellSize, cellSize, cellSize);
        }

        // Draw a plastic spike/peg to represent an empty pegboard slot
        ctx.fillStyle = "#475569"; // slate-600
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(1.2, cellSize * 0.08), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // DRAW EXPOSED BEADS!
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const colorId = gridData[`${x},${y}`];
        if (!colorId || colorId === "clear") continue;

        const beadColor = PERLER_PALETTE.find(c => c.id === colorId);
        if (!beadColor) continue;

        // Is there a color solo filter active?
        const isMuted = soloColorId !== null && soloColorId !== colorId;

        const hexStr = beadColor.hex;
        const cx = x * cellSize + cellSize / 2;
        const cy = y * cellSize + cellSize / 2;
        const radius = (cellSize / 2) * 0.92;

        ctx.save();
        if (isMuted) {
          ctx.globalAlpha = 0.12; // Dim down other colors in Solo View
        }

        if (meltStyle === MeltStyle.REALISTIC_BEAD) {
          // Realistic 3D looking tube bead
          // Outer shadow/outline
          ctx.shadowColor = "rgba(0,0,0,0.3)";
          ctx.shadowBlur = 2;
          ctx.shadowOffsetY = 1;

          // Base fill
          ctx.fillStyle = hexStr;
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.fill();

          ctx.shadowColor = "transparent"; // Reset shadow
          ctx.shadowOffsetY = 0;
          ctx.shadowBlur = 0;

          // 3D Rim Highlights
          const valRgb = hexToRgb(hexStr);
          if (valRgb) {
            // Light highlight on upper half
            const gradient = ctx.createRadialGradient(
              cx - radius * 0.25,
              cy - radius * 0.3,
              radius * 0.1,
              cx,
              cy,
              radius
            );
            gradient.addColorStop(0, "rgba(255, 255, 255, 0.45)");
            gradient.addColorStop(0.2, "rgba(255, 255, 255, 0.15)");
            gradient.addColorStop(1, "rgba(0, 0, 0, 0.35)");
            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.arc(cx, cy, radius, 0, Math.PI * 2);
            ctx.fill();
          }

          // Center Hollow Hole (Midi Bead aspect ratios)
          ctx.fillStyle = "#1E293B"; // Matches the canvas backing
          ctx.beginPath();
          ctx.arc(cx, cy, radius * 0.35, 0, Math.PI * 2);
          ctx.fill();

          // Small interior circular shaded outline inside hole
          ctx.strokeStyle = "rgba(0,0,0,0.4)";
          ctx.lineWidth = 0.5;
          ctx.beginPath();
          ctx.arc(cx, cy, radius * 0.35, 0, Math.PI*2);
          ctx.stroke();

        } else if (meltStyle === MeltStyle.OPEN_CENTER) {
          // Standard ironed rim, hollow center melts (hollow circles)
          ctx.strokeStyle = hexStr;
          ctx.lineWidth = radius * 0.9;
          
          ctx.beginPath();
          ctx.arc(cx, cy, radius - (radius * 0.45), 0, Math.PI * 2);
          ctx.stroke();

          // Outer accent line
          ctx.strokeStyle = "rgba(0,0,0,0.15)";
          ctx.lineWidth = 0.5;
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.stroke();

        } else {
          // Flat melt - completely sealed square pixel
          ctx.fillStyle = hexStr;
          ctx.fillRect(x * cellSize + 0.5, y * cellSize + 0.5, cellSize - 1, cellSize - 1);
          
          // Faint border
          ctx.strokeStyle = "rgba(0,0,0,0.1)";
          ctx.lineWidth = 0.5;
          ctx.strokeRect(x * cellSize, y * cellSize, cellSize, cellSize);
        }

        ctx.restore();
      }
    }

    // Render interlocking border segments (Modular 29x29 lines)
    if (showPegboardBorders) {
      ctx.strokeStyle = "#F59E0B"; // amber-500
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);

      // Draw vertical divisions
      for (let x = 29; x < cols; x += 29) {
        ctx.beginPath();
        ctx.moveTo(x * cellSize, 0);
        ctx.lineTo(x * cellSize, rows * cellSize);
        ctx.stroke();
      }

      // Draw horizontal divisions
      for (let y = 29; y < rows; y += 29) {
        ctx.beginPath();
        ctx.moveTo(0, y * cellSize);
        ctx.lineTo(cols * cellSize, y * cellSize);
        ctx.stroke();
      }

      ctx.setLineDash([]); // Reset
    }

    // Overlay crosshairs or hover coordinates details
    if (hoveredCoords) {
      const { x, y } = hoveredCoords;
      if (x >= 0 && x < cols && y >= 0 && y < rows) {
        ctx.strokeStyle = "#38BDF8"; // sky-400
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x * cellSize, y * cellSize, cellSize, cellSize);
      }
    }

    ctx.restore();
  };

  // Canvas Mouse Coordinates extractor relative to size and zoom metrics
  const getCellFromEvent = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;

    const rect = canvas.getBoundingClientRect();
    
    // Mouse coords relative to canvas tag bounding rectangle
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const baseCellSize = 16;
    const cellSize = baseCellSize * zoomScale;
    
    const offsetLeft = showCoordinates ? 32 : 12;
    const offsetTop = showCoordinates ? 32 : 12;

    const gridX = Math.floor((mouseX - offsetLeft) / cellSize);
    const gridY = Math.floor((mouseY - offsetTop) / cellSize);

    return { x: gridX, y: gridY };
  };

  // Perform draw toolbar features (Paint, Erase, Buckets, Eyedroppers)
  const applyToolAtCell = (x: number, y: number) => {
    const cols = gridDimensions.width;
    const rows = gridDimensions.height;

    if (x < 0 || x >= cols || y < 0 || y >= rows) return;

    const coordKey = `${x},${y}`;

    if (activeTool === "draw") {
      setGridData(prev => ({
        ...prev,
        [coordKey]: selectedColor.id
      }));
    } else if (activeTool === "eraser") {
      setGridData(prev => {
        const next = { ...prev };
        delete next[coordKey];
        return next;
      });
    } else if (activeTool === "picker") {
      const cid = gridData[coordKey];
      if (cid && cid !== "clear") {
        const matchCol = PERLER_PALETTE.find(c => c.id === cid);
        if (matchCol) {
          setSelectedColor(matchCol);
          setActiveTool("draw"); // Switch back
        }
      }
    } else if (activeTool === "bucket") {
      const origColor = gridData[coordKey] || "clear";
      const paintColor = selectedColor.id;
      if (origColor === paintColor) return;

      const updatedGrid = { ...gridData };
      const queue: [number, number][] = [[x, y]];
      const visited = new Set<string>();

      while (queue.length > 0) {
        const curr = queue.shift();
        if (!curr) continue;
        const [cx, cy] = curr;
        const key = `${cx},${cy}`;

        if (cx < 0 || cx >= cols || cy < 0 || cy >= rows) continue;
        if (visited.has(key)) continue;
        visited.add(key);

        const spotColor = gridData[key] || "clear";
        if (spotColor === origColor) {
          updatedGrid[key] = paintColor;
          queue.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
        }
      }

      setGridData(updatedGrid);
    }
  };

  // Interactive mouse click tracking
  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return; // Left click only
    const cell = getCellFromEvent(e);
    if (!cell) return;

    setIsDrawing(true);
    applyToolAtCell(cell.x, cell.y);
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const cell = getCellFromEvent(e);
    if (!cell) return;

    const cols = gridDimensions.width;
    const rows = gridDimensions.height;

    if (cell.x >= 0 && cell.x < cols && cell.y >= 0 && cell.y < rows) {
      setHoveredCoords(cell);
      if (isDrawing) {
        applyToolAtCell(cell.x, cell.y);
      }
    } else {
      setHoveredCoords(null);
    }
  };

  const handleCanvasMouseUpOrLeave = () => {
    setIsDrawing(false);
  };

  // Toggle single color in-app active palette availability
  const togglePaletteColor = (id: string) => {
    setEnabledPaletteIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        // Prevent clearing all palette
        if (next.size > 1) {
          next.delete(id);
        }
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // Enable / disable entire category groupings in one click
  const toggleAllCategory = (category: string, enable: boolean) => {
    setEnabledPaletteIds(prev => {
      const next = new Set(prev);
      PERLER_PALETTE.forEach(color => {
        if (color.category === category || category === "All") {
          if (enable) {
            next.add(color.id);
          } else {
            if (next.size > 1) {
              next.delete(color.id);
            }
          }
        }
      });
      return next;
    });
  };

  // Filter shown list of colors in the visual paint tray
  const filteredPalette = useMemo(() => {
    return PERLER_PALETTE.filter(color => {
      const matchesSearch = color.name.toLowerCase().includes(paletteSearch.toLowerCase()) || 
                            color.code.includes(paletteSearch);
      const matchesCategory = paletteCategoryFilter === "All" || color.category === paletteCategoryFilter;
      return matchesSearch && matchesCategory;
    });
  }, [paletteSearch, paletteCategoryFilter]);

  // Handle Export: Download PNG Image of the finished creation!
  const handleExportPNG = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Create a temporary high density offscreen render canvas strictly centered for the bead block
    const exportCanvas = document.createElement("canvas");
    const cols = gridDimensions.width;
    const rows = gridDimensions.height;

    // Fixed realistic cell size for export to keep it high quality
    const expCellSize = 32;
    exportCanvas.width = cols * expCellSize;
    exportCanvas.height = rows * expCellSize;
    
    const ctx = exportCanvas.getContext("2d");
    if (!ctx) return;

    // Draw background texture
    ctx.fillStyle = "#1E293B"; // Slate
    ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const colorId = gridData[`${x},${y}`];
        const cx = x * expCellSize + expCellSize / 2;
        const cy = y * expCellSize + expCellSize / 2;
        const radius = (expCellSize / 2) * 0.94;

        if (!colorId || colorId === "clear") {
          // Draw a small empty peg pin
          ctx.fillStyle = "#334155";
          ctx.beginPath();
          ctx.arc(cx, cy, 3, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const beadColor = PERLER_PALETTE.find(c => c.id === colorId);
          if (!beadColor) continue;

          const hexStr = beadColor.hex;

          if (meltStyle === MeltStyle.REALISTIC_BEAD) {
            // Shadow
            ctx.shadowColor = "rgba(0,0,0,0.3)";
            ctx.shadowBlur = 4;
            ctx.shadowOffsetY = 2;

            // Fill Base
            ctx.fillStyle = hexStr;
            ctx.beginPath();
            ctx.arc(cx, cy, radius, 0, Math.PI * 2);
            ctx.fill();

            // Highlight shading
            ctx.shadowColor = "transparent";
            ctx.shadowOffsetY = 0;
            ctx.shadowBlur = 0;

            const radialGrad = ctx.createRadialGradient(
              cx - radius * 0.25,
              cy - radius * 0.3,
              radius * 0.1,
              cx,
              cy,
              radius
            );
            radialGrad.addColorStop(0, "rgba(255, 255, 255, 0.45)");
            radialGrad.addColorStop(0.2, "rgba(255, 255, 255, 0.1)");
            radialGrad.addColorStop(1, "rgba(0, 0, 0, 0.4)");
            
            ctx.fillStyle = radialGrad;
            ctx.beginPath();
            ctx.arc(cx, cy, radius, 0, Math.PI * 2);
            ctx.fill();

            // Inner hole
            ctx.fillStyle = "#1E293B";
            ctx.beginPath();
            ctx.arc(cx, cy, radius * 0.35, 0, Math.PI * 2);
            ctx.fill();
          } else if (meltStyle === MeltStyle.OPEN_CENTER) {
            ctx.strokeStyle = hexStr;
            ctx.lineWidth = radius * 0.9;
            ctx.beginPath();
            ctx.arc(cx, cy, radius - (radius * 0.45), 0, Math.PI * 2);
            ctx.stroke();

            ctx.strokeStyle = "rgba(0,0,0,0.1)";
            ctx.lineWidth = 0.5;
            ctx.beginPath();
            ctx.arc(cx, cy, radius, 0, Math.PI * 2);
            ctx.stroke();
          } else {
            // Flat melt grid
            ctx.fillStyle = hexStr;
            ctx.fillRect(x * expCellSize, y * expCellSize, expCellSize, expCellSize);
          }
        }
      }
    }

    // Trigger download of the output image file
    try {
      const url = exportCanvas.toDataURL("image/png");
      const downloadLink = document.createElement("a");
      downloadLink.href = url;
      downloadLink.download = `perler_pattern_${cols}x${rows}.png`;
      document.body.appendChild(downloadLink);
      downloadLink.click();
      document.body.removeChild(downloadLink);
    } catch (e) {
      console.error("Canvas export failed", e);
    }
  };

  // Auto layout triggers based on grid sizing adjustments
  const handleBoardDimensionChange = (axis: "X" | "Y", value: number) => {
    setGridConfig(prev => ({
      ...prev,
      sizeMode: "standard",
      [axis === "X" ? "boardsX" : "boardsY"]: value
    }));
  };

  const handleCustomDimensionChange = (axis: "W" | "H", value: number) => {
    setGridConfig(prev => ({
      ...prev,
      sizeMode: "custom",
      [axis === "W" ? "customWidth" : "customHeight"]: Math.max(5, Math.min(120, value))
    }));
  };

  return (
    <div className="w-full flex flex-col min-h-screen text-slate-850 bg-slate-50 font-sans antialiased">
      
      {/* HEADER SECTION */}
      <header className="border-b-4 border-orange-150 bg-white px-6 py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4 shrink-0 shadow-sm shadow-slate-100/50">
        <div className="flex items-center gap-3">
          <div className="bg-orange-500 text-white p-2 rounded-xl flex items-center justify-center shadow-lg shadow-orange-100">
            <Grid className="w-6 h-6 stroke-[2.5]" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-800 flex items-center gap-2">
              Perler Bead Pattern Generator
              <span className="text-[10px] font-semibold bg-orange-50 text-orange-600 border border-orange-100 px-2 py-0.5 rounded-full">
                Midi / Mini Support
              </span>
            </h1>
            <p className="text-xs text-slate-550 mt-1">
              Create real-world template blueprints for interlocking fuse bead sheets
            </p>
          </div>
        </div>

        {/* STATUS COUNTER BANNER */}
        <div className="flex flex-wrap items-center gap-3 bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-xs">
          <div className="px-3 py-1.5 border-r border-slate-200">
            <span className="text-slate-500 block tracking-wide uppercase font-mono text-[9px] font-semibold">Total Placed Beads</span>
            <span className="text-lg font-bold text-orange-500 font-mono">
              {calculatedStats.placedBeads.toLocaleString()}
            </span>
            <span className="text-slate-400"> / {calculatedStats.totalSlots.toLocaleString()}</span>
          </div>

          <div className="px-3 py-1.5 border-r border-slate-200">
            <span className="text-slate-500 block tracking-wide uppercase font-mono text-[9px] font-semibold">Standard Pegboards</span>
            <span className="text-sm font-bold text-slate-800 font-mono flex items-center gap-1">
              {calculatedStats.boardsCountX} × {calculatedStats.boardsCountY} Layout
              <span className="text-[10px] text-slate-400 font-normal block md:inline">
                ({calculatedStats.boardsCountX * calculatedStats.boardsCountY} boards)
              </span>
            </span>
          </div>

          <div className="px-3 py-1.5">
            <span className="text-slate-500 block tracking-wide uppercase font-mono text-[9px] font-semibold">Physical Bead Dimensions</span>
            <span className="text-xs font-semibold text-slate-800 font-mono">
              {calculatedStats.widthInches}″ × {calculatedStats.heightInches}″ 
              <span className="text-slate-400 ml-1">
                ({calculatedStats.widthCm} × {calculatedStats.heightCm} cm)
              </span>
            </span>
          </div>
        </div>
      </header>

      {/* CORE WORKSPACE GRID */}
      <main className="flex-1 w-full grid grid-cols-1 lg:grid-cols-12 min-h-0 bg-slate-50">
        
        {/* LEFT CONTROL RAIL: SOURCE PROPERTIES & GRID SETUP */}
        <section className="lg:col-span-3 p-5 border-b lg:border-b-0 lg:border-r border-slate-200 bg-white flex flex-col gap-6 overflow-y-auto max-h-shrink">
          
          {/* TAB HEADINGS */}
          <div>
            <span className="text-[11px] font-bold text-slate-400 tracking-wider uppercase block mb-3 font-mono">
              Step 1: Choose Base Template
            </span>
            <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-xl border border-slate-200">
              <button
                onClick={() => { setActiveTab("preset"); }}
                className={`py-1.5 px-3 text-xs font-bold rounded-lg transition-all ${
                  activeTab === "preset"
                    ? "bg-orange-500 text-white shadow-md shadow-orange-100"
                    : "text-slate-600 hover:text-slate-800 hover:bg-white/50"
                }`}
              >
                Preset Sprites
              </button>
              <button
                onClick={() => { setActiveTab("upload"); }}
                className={`py-1.5 px-3 text-xs font-bold rounded-lg transition-all ${
                  activeTab === "upload"
                    ? "bg-orange-500 text-white shadow-md shadow-orange-100"
                    : "text-slate-600 hover:text-slate-800 hover:bg-white/50"
                }`}
              >
                Upload Photo
              </button>
            </div>
          </div>

          {/* PRESETS WORKSPACE */}
          {activeTab === "preset" && (
            <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col gap-3">
              <h3 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-orange-500" />
                Select Classic Retro Sprite
              </h3>
              <p className="text-[11px] text-slate-550">
                Instantly load sample 8-bit blueprints to test the drafting tools:
              </p>
              <div className="grid grid-cols-2 gap-2 mt-1">
                {PRESET_TEMPLATES.map((tmpl, idx) => (
                  <button
                    key={idx}
                    onClick={() => loadPresetTemplate(tmpl)}
                    className="p-3 bg-slate-50 hover:bg-orange-50/50 rounded-xl text-left text-xs font-semibold border border-slate-200 hover:border-orange-300 transition-all flex flex-col justify-between h-24 h-max text-slate-750 cursor-pointer"
                  >
                    <span className="text-slate-800 text-xs leading-snug line-clamp-2 font-medium">{tmpl.name}</span>
                    <span className="text-[10px] text-orange-600 font-bold font-mono mt-2">
                      {tmpl.width}x{tmpl.height} pegs
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* UPLOAD & IMAGE CONTROLS */}
          {activeTab === "upload" && (
            <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col gap-4">
              <h3 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5 text-orange-500" />
                Pixelate Custom Photo
              </h3>

              {/* UPLOAD FILE CONTAINER */}
              <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-250 hover:border-orange-450 rounded-xl py-6 px-3 bg-slate-50 cursor-pointer group transition-all text-center">
                <Upload className="w-6 h-6 text-slate-400 group-hover:text-orange-500 mb-2 transition-colors" />
                <span className="text-xs font-bold text-slate-700">
                  {imageFileName ? "Change Image" : "Select Photo"}
                </span>
                <span className="text-[10px] text-slate-400 mt-1 max-w-full truncate block px-2">
                  {imageFileName ? imageFileName : "Drag & drop JPG, PNG"}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>

              {sourceImage ? (
                <div className="flex flex-col gap-3 mt-1 pt-3 border-t border-slate-100">
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="text-slate-700 font-bold flex items-center gap-1">
                      <Sliders className="w-3 h-3 text-orange-500" /> Image Shading adjustments
                    </span>
                    <button
                      onClick={() => setImageTuning({ brightness: 100, contrast: 100, saturation: 100, dither: false })}
                      className="text-[10px] text-orange-600 hover:underline flex items-center gap-1 font-bold"
                    >
                      <RotateCcw className="w-2.5 h-2.5" /> Reset
                    </button>
                  </div>

                  {/* BRIGHTNESS */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                      <span>Brightness</span>
                      <span>{imageTuning.brightness}%</span>
                    </div>
                    <input
                      type="range"
                      min="50"
                      max="150"
                      value={imageTuning.brightness}
                      onChange={(e) => setImageTuning(prev => ({ ...prev, brightness: parseInt(e.target.value) }))}
                      className="w-full accent-orange-500 h-1 bg-slate-200 rounded-lg cursor-pointer"
                    />
                  </div>

                  {/* CONTRAST */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                      <span>Contrast</span>
                      <span>{imageTuning.contrast}%</span>
                    </div>
                    <input
                      type="range"
                      min="50"
                      max="150"
                      value={imageTuning.contrast}
                      onChange={(e) => setImageTuning(prev => ({ ...prev, contrast: parseInt(e.target.value) }))}
                      className="w-full accent-orange-500 h-1 bg-slate-200 rounded-lg cursor-pointer"
                    />
                  </div>

                  {/* SATURATION */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                      <span>Color Saturation</span>
                      <span>{imageTuning.saturation}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="200"
                      value={imageTuning.saturation}
                      onChange={(e) => setImageTuning(prev => ({ ...prev, saturation: parseInt(e.target.value) }))}
                      className="w-full accent-orange-500 h-1 bg-slate-200 rounded-lg cursor-pointer"
                    />
                  </div>
                </div>
              ) : (
                <p className="text-[10px] text-slate-400 text-center px-1">
                  Upload an image to unlock fine-tuning sliders for optimized pixel values
                </p>
              )}
            </div>
          )}

          {/* PEGBOARD & PLASTIC BASE SIZE SELECTION */}
          <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col gap-4">
            <span className="text-[11px] font-bold text-slate-400 tracking-wider uppercase font-mono block">
              Step 2: Pegboard Grid Specs
            </span>

            {/* SIZE MODE TAB */}
            <div className="text-xs space-y-3">
              <label className="text-[11px] text-slate-700 block font-bold">Grid Sizing Method:</label>
              <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1 rounded-xl border border-slate-210 shadow-inner">
                <button
                  onClick={() => setGridConfig(prev => ({ ...prev, sizeMode: "standard" }))}
                  className={`py-1.5 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                    gridConfig.sizeMode === "standard"
                      ? "bg-white text-orange-600 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Pegboard Count
                </button>
                <button
                  onClick={() => setGridConfig(prev => ({ ...prev, sizeMode: "custom" }))}
                  className={`py-1.5 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                    gridConfig.sizeMode === "custom"
                      ? "bg-white text-orange-600 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Custom Pixels
                </button>
              </div>

              {gridConfig.sizeMode === "standard" ? (
                <div className="space-y-2 pt-1">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-550 font-bold font-mono">Boards Wide</label>
                      <select
                        value={gridConfig.boardsX}
                        onChange={(e) => handleBoardDimensionChange("X", parseInt(e.target.value))}
                        className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl p-2 font-mono font-semibold text-slate-800 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500"
                      >
                        <option value={1}>1 board (29)</option>
                        <option value={2}>2 boards (58)</option>
                        <option value={3}>3 boards (87)</option>
                        <option value={4}>4 boards (116)</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-550 font-bold font-mono">Boards High</label>
                      <select
                        value={gridConfig.boardsY}
                        onChange={(e) => handleBoardDimensionChange("Y", parseInt(e.target.value))}
                        className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl p-2 font-mono font-semibold text-slate-800 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500"
                      >
                        <option value={1}>1 board (29)</option>
                        <option value={2}>2 boards (58)</option>
                        <option value={3}>3 boards (87)</option>
                        <option value={4}>4 boards (116)</option>
                      </select>
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-orange-50/70 border border-orange-100 text-[10px] text-orange-850 leading-relaxed">
                    💡 Perler boards interlock in standard 29×29 grids. We highlight the orange boundary lines to show split points.
                  </div>
                </div>
              ) : (
                <div className="space-y-3 pt-1">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] text-slate-500 font-semibold font-mono">
                      <span>Width ({gridDimensions.width} pegs)</span>
                    </div>
                    <input
                      type="range"
                      min="10"
                      max="120"
                      value={gridConfig.customWidth}
                      onChange={(e) => handleCustomDimensionChange("W", parseInt(e.target.value))}
                      className="w-full accent-orange-500 h-1 bg-slate-200 rounded-lg cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] text-slate-500 font-semibold font-mono">
                      <span>Height ({gridDimensions.height} pegs)</span>
                    </div>
                    <input
                      type="range"
                      min="10"
                      max="120"
                      value={gridConfig.customHeight}
                      onChange={(e) => handleCustomDimensionChange("H", parseInt(e.target.value))}
                      className="w-full accent-orange-500 h-1 bg-slate-200 rounded-lg cursor-pointer"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* PHYSICAL BEAD CLASS SPEC */}
            <div className="pt-3.5 border-t border-slate-100 space-y-2">
              <label className="text-[11px] text-slate-705 font-bold block">
                Bead Physical Standard Class:
              </label>
              <div className="flex gap-2">
                {[
                  { size: BeadSize.MINI, label: "Mini (2.5mm)", desc: "Fine detail" },
                  { size: BeadSize.CLASSIC, label: "Midi (5mm)", desc: "Standard" },
                  { size: BeadSize.BIG, label: "Maxi (10mm)", desc: "Toddlers" }
                ].map((item) => (
                  <button
                    key={item.size}
                    onClick={() => setBeadSize(item.size)}
                    className={`flex-1 p-2 rounded-xl border text-center transition-all cursor-pointer ${
                      beadSize === item.size
                        ? "border-orange-500 bg-orange-50 text-orange-600 font-bold"
                        : "border-slate-200 bg-slate-50 text-slate-500 hover:text-slate-800 hover:bg-slate-100"
                    }`}
                  >
                    <span className="block text-xs font-bold leading-tight">{item.label}</span>
                    <span className="text-[9px] text-slate-400 block leading-tight mt-0.5">{item.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* COLOR MATCHER RESTRICTIONS */}
          <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col gap-3">
            <div className="flex justify-between items-center">
              <span className="text-[11px] font-bold text-slate-400 tracking-wider uppercase font-mono block">
                Step 3: Bead Color Restrictions
              </span>
              <span className="text-[10px] text-orange-600 font-bold font-mono">
                {enabledPaletteIds.size} / {PERLER_PALETTE.length} Active
              </span>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Customize which bead types are in your physical drawer. When pixelating, the match algorithm will avoid unselected formulas:
            </p>

            <div className="space-y-2 pt-1 font-mono text-[10px] text-slate-700">
              {/* SOLIDS ACCORDION CHECK */}
              {[
                { cat: "Solid", title: "Standard Solid Colors" },
                { cat: "Neon", title: "Flourescent / Neons" },
                { cat: "Glitter", title: "Glitter Finishes" },
                { cat: "Pearl", title: "Iridiscent Pearl" },
                { cat: "Translucent", title: "Translucent Clear styles" }
              ].map((group) => {
                const countOfCat = PERLER_PALETTE.filter(c => c.category === group.cat).length;
                const activeOfCat = PERLER_PALETTE.filter(c => c.category === group.cat && enabledPaletteIds.has(c.id)).length;

                return (
                  <div key={group.cat} className="flex justify-between items-center p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
                    <span className="font-sans font-semibold text-slate-700">{group.title} ({activeOfCat}/{countOfCat})</span>
                    <div className="flex gap-2">
                      <button
                        onClick={() => toggleAllCategory(group.cat, true)}
                        className="text-[10px] text-orange-600 font-bold hover:text-orange-850 hover:underline cursor-pointer"
                      >
                        All
                      </button>
                      <span className="text-slate-300">|</span>
                      <button
                        onClick={() => toggleAllCategory(group.cat, false)}
                        className="text-[10px] text-orange-600 font-bold hover:text-orange-850 hover:underline cursor-pointer"
                      >
                        None
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

        </section>

        {/* CENTER INTERACTIVE WORKSPACE CANVAS */}
        <section className="lg:col-span-6 flex flex-col min-h-[500px] border-b lg:border-b-0 lg:border-l border-slate-200 bg-slate-50">
          
          {/* INTERACTIVE WORKSPACE CONTROLLERS TOOLBAR */}
          <div className="bg-white p-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-sm z-10">
            
            {/* PAINT TOOLS */}
            <div className="flex items-center gap-1 bg-slate-100 border border-slate-200 p-1 rounded-xl">
              {[
                { id: "draw", icon: Paintbrush, label: "Draw" },
                { id: "eraser", icon: Eraser, label: "Erase" },
                { id: "bucket", icon: PaintBucket, label: "Flood Fill" },
                { id: "picker", icon: Pipette, label: "Pick Bead" }
              ].map((tool) => {
                const Icon = tool.icon;
                return (
                  <button
                    key={tool.id}
                    title={tool.label}
                    onClick={() => setActiveTool(tool.id as GridTool)}
                    className={`p-2 rounded-lg transition-transform relative group cursor-pointer ${
                      activeTool === tool.id
                        ? "bg-orange-500 text-white font-bold shadow-md shadow-orange-100"
                        : "text-slate-500 hover:text-slate-850 hover:bg-slate-200"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-2 py-1 bg-slate-900 text-[10px] text-white rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none z-50 shadow-md">
                      {tool.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* VISUAL STYLE MELT PROFILES */}
            <div className="flex items-center gap-1.5 bg-slate-100 border border-slate-200 p-1 rounded-xl">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-2 font-mono">
                Style Profile:
              </span>
              {[
                { id: MeltStyle.REALISTIC_BEAD, label: "Beads", tooltip: "Unmelted beads on pegboard" },
                { id: MeltStyle.OPEN_CENTER, label: "Open Ring", tooltip: "Hollow center melt profile" },
                { id: MeltStyle.FLAT_MELT, label: "Flat Melt", tooltip: "Continuous solid flat squares" }
              ].map((style) => (
                <button
                  key={style.id}
                  onClick={() => setMeltStyle(style.id)}
                  title={style.tooltip}
                  className={`px-3 py-1 text-xs rounded-lg transition-all cursor-pointer ${
                    meltStyle === style.id
                      ? "bg-white text-orange-600 font-bold border border-slate-200 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {style.label}
                </button>
              ))}
            </div>

            {/* VISIBILITY TOGGLES */}
            <div className="flex items-center gap-1.5">
              {/* ZOOM CONTROLS */}
              <div className="flex items-center bg-slate-100 border border-slate-200 p-1 rounded-xl">
                <button
                  onClick={() => setZoomScale(Math.max(0.5, zoomScale - 0.25))}
                  className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-200 rounded-lg cursor-pointer"
                  title="Zoom Out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="px-2 text-[10px] text-slate-600 font-bold font-mono text-center min-w-[44px]">
                  {Math.round(zoomScale * 100)}%
                </span>
                <button
                  onClick={() => setZoomScale(Math.min(3.0, zoomScale + 0.25))}
                  className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-200 rounded-lg cursor-pointer"
                  title="Zoom In"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* GRID CONFIG PRESETS */}
              <button
                onClick={() => {
                  setShowBeadBorders(p => !p);
                }}
                className={`p-2 rounded-xl border transition-all cursor-pointer ${
                  showBeadBorders
                    ? "text-orange-650 border-orange-200 bg-orange-50 shadow-sm font-bold"
                    : "border-slate-200 text-slate-500 hover:text-slate-800 bg-slate-100 hover:bg-slate-200"
                }`}
                title="Toggle Pixel Gridlines"
              >
                <Grid className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={() => {
                  setShowPegboardBorders(p => !p);
                }}
                className={`p-2 rounded-xl border transition-all cursor-pointer ${
                  showPegboardBorders
                    ? "text-orange-650 border-orange-200 bg-orange-50 shadow-sm font-bold"
                    : "border-slate-200 text-slate-500 hover:text-slate-800 bg-slate-100 hover:bg-slate-200"
                }`}
                title="Toggle Interlocking Board Highlights"
              >
                <Layers className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={() => {
                  setShowCoordinates(p => !p);
                }}
                className={`p-2 rounded-xl border text-center transition-all cursor-pointer ${
                  showCoordinates
                    ? "text-orange-650 border-orange-200 bg-orange-50 shadow-sm font-bold"
                    : "border-slate-200 text-slate-500 hover:text-slate-800 bg-slate-100 hover:bg-slate-200"
                }`}
                title="Toggle Coordinates Indicators"
              >
                <span className="text-[10px] font-mono leading-none font-bold">1,1</span>
              </button>
            </div>
            
          </div>

          {/* MAIN CANVAS BOARD MOUNT */}
          <div 
            ref={containerRef}
            className="flex-1 overflow-auto p-4 flex items-center justify-center relative min-h-0 bg-slate-100/50"
            style={{ backgroundImage: "radial-gradient(#cbd5e1 1.2px, transparent 1.2px)", backgroundSize: "16px 16px" }}
          >
            <div className="relative inline-block border-4 border-slate-300 shadow-xl rounded-2xl overflow-hidden bg-slate-200 shadow-slate-200">
              <canvas
                ref={canvasRef}
                onMouseDown={handleCanvasMouseDown}
                onMouseMove={handleCanvasMouseMove}
                onMouseUp={handleCanvasMouseUpOrLeave}
                onMouseLeave={handleCanvasMouseUpOrLeave}
                className="cursor-crosshair block"
              />
            </div>

            {/* OVERLAY: HOVER COORDINATE READOUTS */}
            {hoveredCoords && (
              <div className="absolute bottom-4 left-4 bg-white/95 border border-slate-250 shadow-lg px-3.5 py-2 rounded-xl text-xs font-mono text-slate-700 pointer-events-none flex items-center gap-2">
                <span className="text-orange-600 font-bold">Peg Coordinate:</span>
                Row {hoveredCoords.y + 1}, Col {hoveredCoords.x + 1}
                <span className="text-slate-300">|</span>
                <span className="text-slate-550">Board Row {Math.floor(hoveredCoords.y / 29) + 1}, Col {Math.floor(hoveredCoords.x / 29) + 1}</span>
                {gridData[`${hoveredCoords.x},${hoveredCoords.y}`] && (
                  <>
                    <span className="text-slate-300">|</span>
                    <span className="flex items-center gap-1.5 text-slate-800 font-semibold">
                      <span 
                        className="w-2.5 h-2.5 rounded-full inline-block border border-slate-300 shadow-sm"
                        style={{ backgroundColor: PERLER_PALETTE.find(c => c.id === gridData[`${hoveredCoords.x},${hoveredCoords.y}`])?.hex }}
                      />
                      {PERLER_PALETTE.find(c => c.id === gridData[`${hoveredCoords.x},${hoveredCoords.y}`])?.name}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>

          {/* COLOR PALETTE CHIPS / QUICK DRAWER ON CANVAS FOOTER */}
          <div className="bg-white p-4 border-t border-slate-200 flex flex-col gap-3.5 shrink-0">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-500 tracking-wider uppercase font-sans">
                Step 4: Active Painting Color Drawer
              </span>

              {/* PALETTE FILTER ACCORDION BAR */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 transform -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search color name..."
                    value={paletteSearch}
                    onChange={(e) => setPaletteSearch(e.target.value)}
                    className="pl-8 pr-2.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:border-orange-500 focus:outline-none text-slate-800 placeholder-slate-400 min-w-[140px]"
                  />
                </div>

                <select
                  value={paletteCategoryFilter}
                  onChange={(e) => setPaletteCategoryFilter(e.target.value)}
                  className="bg-slate-50 text-xs border border-slate-200 rounded-xl p-1 text-slate-700 font-mono focus:border-orange-500 focus:outline-none"
                >
                  <option value="All">All Categories</option>
                  <option value="Solid">Standard Solids</option>
                  <option value="Neon">Neons</option>
                  <option value="Glitter">Glitters</option>
                  <option value="Pearl">Pearls</option>
                  <option value="Translucent">Translucent</option>
                </select>
              </div>
            </div>

            {/* COLOR PALETTE CHIPS MATRIX */}
            <div className="flex flex-wrap gap-1.5 max-h-[105px] overflow-y-auto pr-1">
              {filteredPalette.map((bead) => {
                const isSelected = selectedColor.id === bead.id;
                const isBeadActive = enabledPaletteIds.has(bead.id);

                return (
                  <button
                    key={bead.id}
                    onClick={() => {
                      if (isBeadActive) {
                        setSelectedColor(bead);
                      } else {
                        // Dynamically unlock
                        togglePaletteColor(bead.id);
                        setSelectedColor(bead);
                      }
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full transition-all text-left group cursor-pointer ${
                      isSelected
                        ? "bg-orange-500 text-white font-bold shadow-md shadow-orange-100 ring-2 ring-orange-200"
                        : "bg-slate-50 border border-slate-200 text-slate-700 hover:text-slate-900 hover:bg-slate-100"
                    }`}
                    title={`${bead.name} [Code: ${bead.code}] (${bead.category})`}
                  >
                    <span
                      className="w-3 h-3 rounded-full border border-slate-350/50 shrink-0 shadow-sm"
                      style={{ backgroundColor: bead.hex }}
                    />
                    <span className="text-[10px] font-mono leading-none tracking-tight">
                      {bead.code} <span className="font-sans leading-none">{bead.name}</span>
                    </span>
                    
                    {!isBeadActive && (
                      <span className="text-[8px] bg-slate-200 text-slate-500 px-1.5 py-0.5 rounded-md border border-slate-300/60 ml-1">
                        muted
                      </span>
                    )}
                  </button>
                );
              })}
              {filteredPalette.length === 0 && (
                <div className="text-center text-slate-400 text-xs py-4 w-full font-mono">
                  No match color found in standard catalog
                </div>
              )}
            </div>

            {/* TOOL STATUS INFO BAR */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs pt-4 border-t border-slate-200/80 text-slate-600 bg-slate-50 p-3 rounded-xl">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-700">Current Paint Status:</span>
                <span className="flex items-center gap-1.5 text-orange-600 font-semibold">
                  <span
                    className="w-3.5 h-3.5 rounded-full inline-block border border-slate-300 shadow-sm"
                    style={{ backgroundColor: selectedColor.hex }}
                  />
                  {selectedColor.name} (Code {selectedColor.code} - {selectedColor.category})
                </span>
              </div>

              <div className="flex items-center gap-1 text-[11px] font-mono text-slate-400">
                <MousePointer className="w-3 h-3 text-slate-400" />
                <span>Drag to draw, right click is ignored.</span>
              </div>
            </div>

          </div>

        </section>

        {/* RIGHT PANEL: SUMMARY, SHOPPING CHECKLISTS, VISIBILITY TOGGLES */}
        <section className="lg:col-span-3 p-5 border-t lg:border-t-0 border-slate-200 bg-white flex flex-col gap-6 overflow-y-auto max-h-shrink">
          
          {/* GENERAL SHAPE TEMPLATE PATTERN SUMMARY STATS */}
          <div>
            <span className="text-[11px] font-bold text-slate-400 tracking-wider uppercase font-mono block mb-3.5">
              Step 5: Fusing Blueprints
            </span>

            <div className="bg-orange-50 border border-orange-100/70 p-5 rounded-2xl flex flex-col gap-3 shadow-sm shadow-orange-100/20">
              <h3 className="text-xs font-bold text-orange-900 flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-orange-600" />
                Physical Assembly Instructions
              </h3>
              
              <div className="space-y-2 text-xs leading-relaxed text-slate-750">
                <p>
                  1. Link <strong>{calculatedStats.boardsCountX * calculatedStats.boardsCountY} interlocking boards</strong> together.
                </p>
                <p>
                  2. Lay {calculatedStats.placedBeads.toLocaleString()} active beads. Make sure they align perfectly to coordinate rows.
                </p>
                <p>
                  3. Gently tape beads using painter's tape, lift, flip, lay iron paper and fuse with warm iron in continuous circles.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-3 border-t border-orange-150 mt-1">
                <button
                  onClick={handleExportPNG}
                  className="py-2 px-3 bg-orange-500 hover:bg-orange-600 text-white font-bold rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 shadow-md shadow-orange-100 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Export Pattern
                </button>
                <button
                  onClick={clearGrid}
                  className="py-2 px-3 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Erase Board
                </button>
              </div>
            </div>
          </div>

          {/* BEAD COUNTS & SHOPPING LIST STATS */}
          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-bold text-slate-400 tracking-wider uppercase font-mono block">
                Beads Checklist & Catalog
              </span>
              <span className="text-[10px] text-orange-600 font-bold font-mono bg-orange-50 px-2 py-0.5 rounded-lg border border-orange-100">
                {calculatedStats.colorStats.length} shades used
              </span>
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed mb-3">
              Check off colors you have finished placing on the canvas pegboard, or click the <span className="text-orange-600 font-bold">Eye icon</span> to highlight and solo only those beads:
            </p>

            {/* DYNAMIC SHOPPING LIST CONTAINER */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-2 overflow-y-auto flex-1 max-h-[380px] space-y-2">
              
              {calculatedStats.colorStats.map((stat) => {
                const isSoloed = soloColorId === stat.color.id;
                const isFinished = completedColors.has(stat.color.id);

                return (
                  <div
                    key={stat.color.id}
                    className={`p-3 flex items-center justify-between gap-3 text-xs bg-white border rounded-xl shadow-sm transition-all ${
                      isSoloed ? "border-orange-450 ring-2 ring-orange-100" : "border-slate-200/70"
                    } ${isFinished ? "opacity-50" : ""}`}
                  >
                    
                    {/* LEFT CHIP DETAIL */}
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        onClick={() => {
                          setCompletedColors(prev => {
                            const next = new Set(prev);
                            if (next.has(stat.color.id)) {
                              next.delete(stat.color.id);
                            } else {
                              next.add(stat.color.id);
                            }
                            return next;
                          });
                        }}
                        className={`w-5 h-5 rounded-lg border transition-colors flex items-center justify-center shrink-0 cursor-pointer ${
                          isFinished
                            ? "bg-emerald-500 border-emerald-400 text-white"
                            : "border-slate-300 bg-slate-50 hover:border-slate-400 hover:bg-slate-100"
                        }`}
                        title="Mark as completed/placed"
                      >
                        {isFinished && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </button>

                      <span
                        className="w-4 h-4 rounded-full border border-slate-300 shadow-sm shrink-0"
                        style={{ backgroundColor: stat.color.hex }}
                      />

                      <div className="min-w-0">
                        <span className="font-bold text-slate-800 block truncate leading-tight">
                          {stat.color.name}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono block leading-tight mt-0.5">
                          Code: {stat.color.code} ({stat.color.category})
                        </span>
                      </div>
                    </div>

                    {/* RIGHT NUMERICAL QUANTITY */}
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right font-mono">
                        <span className="text-sm font-bold text-orange-500 block leading-tight">
                          {stat.count} <span className="text-[10px] text-slate-400 font-normal">pcs</span>
                        </span>
                        <span className="text-[9px] text-slate-400 block leading-tight mt-0.5">
                          {stat.percentage.toFixed(1)}%
                        </span>
                      </div>

                      {/* EYE ICON: SPOTLIGHT ONLY THIS COLOR */}
                      <button
                        onClick={() => {
                          setSoloColorId(isSoloed ? null : stat.color.id);
                        }}
                        className={`p-2 rounded-xl border transition-all cursor-pointer ${
                          isSoloed
                            ? "bg-orange-500 border-orange-450 text-white shadow-sm"
                            : "border-slate-200 text-slate-400 hover:text-slate-700 hover:bg-slate-50 bg-white"
                        }`}
                        title={isSoloed ? "All colors visible" : "Spotlight only this color"}
                      >
                        {isSoloed ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                  </div>
                );
              })}

              {calculatedStats.colorStats.length === 0 && (
                <div className="p-8 text-center text-slate-400 text-xs font-mono bg-white border border-slate-200 rounded-xl shadow-inner shadow-slate-100/30">
                  Board is currently empty
                </div>
              )}
            </div>

            {/* QUICK ACTIONS ON ASSEMBLY LIST */}
            {calculatedStats.colorStats.length > 0 && (
              <div className="flex gap-2.5 mt-3">
                <button
                  onClick={() => {
                    setSoloColorId(null);
                  }}
                  className="flex-1 py-2 text-[10px] uppercase font-bold tracking-wider font-mono text-slate-600 bg-slate-100 hover:bg-slate-200 hover:text-slate-800 rounded-xl border border-slate-200 shadow-sm text-center cursor-pointer transition-colors"
                >
                  Show All Colors
                </button>
                <button
                  onClick={() => {
                    setCompletedColors(new Set());
                  }}
                  className="flex-1 py-2 text-[10px] uppercase font-bold tracking-wider font-mono text-slate-600 bg-slate-100 hover:bg-slate-200 hover:text-slate-800 rounded-xl border border-slate-200 shadow-sm text-center cursor-pointer transition-colors"
                >
                  Reset Checklist
                </button>
              </div>
            )}
          </div>

        </section>

      </main>
    </div>
  );
}
