/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Simple template maps (represented as 29x29 string grids for easy maintenance)
// Each character represents a color.

export interface TemplatePattern {
  name: string;
  width: number;
  height: number;
  legend: Record<string, string>; // Maps character to color ID
  grid: string[];
}

export const PRESET_TEMPLATES: TemplatePattern[] = [
  {
    name: "8-Bit Retro Mushroom",
    width: 16,
    height: 16,
    legend: {
      " ": "clear",      // Background
      "K": "black",      // Black border
      "W": "white",      // White spots
      "R": "red",        // Red cap
      "S": "peach",      // Skin/Peach face
      "U": "dark_blue"   // Mushroom eyes
    },
    grid: [
      "      KKKKKK      ",
      "    KKRRRRRRKK    ",
      "   KRRRWWWWWRRK   ",
      "  KRRRWWWWWWWWRK  ",
      " KRRWWWWRRWWWWWRK ",
      " KRRWWWWRRWWWWWRK ",
      "KRRRRWWRRRRWWRRRRK",
      "KRRRRWWRRRRWWRRRRK",
      "KKRRRRRRRRRRRRRRKK",
      " KKKKKKSSKKSSKKKK ",
      "      KSSSSSSK    ",
      "      KSUKKS0K    ",
      "      KSUKKS0K    ",
      "      KSSSSSSK    ",
      "       KKKKKK     ",
      "                  "
    ]
  },
  {
    name: "Rainbow Heart",
    width: 13,
    height: 12,
    legend: {
      " ": "clear",
      "R": "red",
      "O": "orange",
      "Y": "yellow",
      "G": "light_green",
      "B": "light_blue",
      "P": "purple",
      "K": "black"
    },
    grid: [
      "  KKK   KKK  ",
      " KRRRK KRRRK ",
      "KOOOOOKOOOOOK",
      "KYYYYYYYYYYYK",
      " KGGGGGGGGGK ",
      "  KBBBBBBBK  ",
      "   KPPPPPPT  ",
      "    KPPPPK   ",
      "     KPPK    ",
      "      KK     ",
      "             ",
      "             "
    ]
  },
  {
    name: "Pixel Star",
    width: 15,
    height: 15,
    legend: {
      " ": "clear",
      "K": "black",
      "Y": "yellow",
      "C": "cheddar",
      "W": "white"
    },
    grid: [
      "       K       ",
      "      KYK      ",
      "      KYK      ",
      "     KYYYK     ",
      "KKKKKKYYYKKKKKK",
      " KYYYYWYYYYYYK ",
      "  KYYYYYYYYYK  ",
      "   KYYYCYCCK   ",
      "  KCYYYCYCCYK  ",
      " KYYYYKKYKKYYK ",
      "KKKKYK   KYKYYK",
      "   KK     KKK  ",
      "               ",
      "               ",
      "               "
    ]
  },
  {
    name: "Cute Pixel Duck",
    width: 16,
    height: 15,
    legend: {
      " ": "clear",
      "K": "black",
      "Y": "yellow",
      "O": "orange",
      "W": "white",
      "P": "bubblegum"
    },
    grid: [
      "    KKKKKK      ",
      "   KYYYYYYKK    ",
      "  KYWKKYYYYYK   ",
      "  KYKKKYYYYK    ",
      "  KYYYYYYYYK    ",
      "   KOOOOOKPK    ",
      " KKKKOOOKKKP    ",
      "KYYYYYKKYYYYK   ",
      "KYYYYYYYYYYYK   ",
      "KYYYYYYYYYYYK   ",
      " KYYYYYYYYYK    ",
      "  KKYYYYYKK     ",
      "    KOOKOOK     ",
      "   KOOOOOOK     ",
      "    KKKKKK      "
    ]
  }
];
