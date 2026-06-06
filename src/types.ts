/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export enum BeadSize {
  MINI = "MINI",       // 2.5mm
  CLASSIC = "CLASSIC", // 5.0mm (standard Midi)
  BIG = "BIG"          // 10.0mm (Maxi)
}

export enum MeltStyle {
  REALISTIC_BEAD = "REALISTIC_BEAD", // 3D beads on pegs
  FLAT_MELT = "FLAT_MELT",           // Solid pixel squares
  OPEN_CENTER = "OPEN_CENTER"        // Hollow rings with thick borders
}

export interface BeadColor {
  id: string;        // unique string identifier
  code: string;      // official brand id/code (e.g., "01" for White, "05" for Red)
  name: string;      // friendly color name
  hex: string;       // hex value representation
  category: "Solid" | "Translucent" | "Neon" | "Glitter" | "Pearl" | "Metallic";
  description?: string;
  isCustom?: boolean; // if added by user
}

export interface GridConfig {
  sizeMode: "standard" | "custom";
  boardsX: number; // number of 29x29 interlocking pegboards wide
  boardsY: number; // number of 29x29 interlocking pegboards high
  customWidth: number; // in custom mode
  customHeight: number; // in custom mode
}

export interface PatternPixel {
  x: number;
  y: number;
  colorId: string; // references BeadColor.id
}

export interface PaletteCount {
  color: BeadColor;
  count: number;
  percentage: number;
}

export type GridTool = "select" | "draw" | "eraser" | "bucket" | "picker";
