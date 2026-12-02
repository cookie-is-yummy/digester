import type { ReactNode } from 'react';
import type { ShapeKind } from '../../boards/types';
import {
  ArrowToolGlyph,
  CommentToolGlyph,
  DiamondToolGlyph,
  EllipseToolGlyph,
  FrameToolGlyph,
  HandToolGlyph,
  LineToolGlyph,
  LinkToolGlyph,
  NodeToolGlyph,
  PenToolGlyph,
  RectToolGlyph,
  ScribbleToolGlyph,
  SelectToolGlyph,
  TextToolGlyph,
  TriangleToolGlyph,
} from './glyphs';

/*
 * The board's tools, as data: the toolbar is drawn from this list, and
 * the shortcuts are read from it. A tool with variants shows the last one
 * used, with a mark in its corner, and opens a flyout. `ready: false`
 * marks a tool that is coming in a later slice (A-010): it shows, and
 * says so, but can't be picked yet.
 */

export type BoardToolId = 'select' | 'node' | 'hand' | 'link' | 'frame' | `shape:${ShapeKind}` | 'pen' | 'scribble' | 'text' | 'comment';

export type BoardToolVariant = { id: BoardToolId; label: string; icon: ReactNode; key: string; ready?: boolean };

export type BoardToolGroup = {
  id: string;
  variants: readonly BoardToolVariant[];
};

export const BOARD_TOOLS: readonly BoardToolGroup[] = [
  {
    id: 'select',
    variants: [
      { id: 'select', label: 'Select', icon: <SelectToolGlyph />, key: 'V' },
      { id: 'hand', label: 'Hand', icon: <HandToolGlyph />, key: 'H' },
      { id: 'node', label: 'Edit points', icon: <NodeToolGlyph />, key: 'A', ready: false },
    ],
  },
  { id: 'link', variants: [{ id: 'link', label: 'Link', icon: <LinkToolGlyph />, key: 'L' }] },
  { id: 'frame', variants: [{ id: 'frame', label: 'Frame', icon: <FrameToolGlyph />, key: 'F' }] },
  {
    id: 'shape',
    variants: [
      { id: 'shape:rect', label: 'Rectangle', icon: <RectToolGlyph />, key: 'R' },
      { id: 'shape:ellipse', label: 'Ellipse', icon: <EllipseToolGlyph />, key: 'O' },
      { id: 'shape:triangle', label: 'Triangle', icon: <TriangleToolGlyph />, key: '' },
      { id: 'shape:diamond', label: 'Diamond', icon: <DiamondToolGlyph />, key: '' },
      { id: 'shape:line', label: 'Line', icon: <LineToolGlyph />, key: 'Shift+L' },
      { id: 'shape:arrow', label: 'Arrow', icon: <ArrowToolGlyph />, key: 'Shift+A' },
    ],
  },
  { id: 'pen', variants: [{ id: 'pen', label: 'Pen', icon: <PenToolGlyph />, key: 'P', ready: false }] },
  { id: 'text', variants: [{ id: 'text', label: 'Text', icon: <TextToolGlyph />, key: 'T' }] },
  { id: 'comment', variants: [{ id: 'comment', label: 'Comment', icon: <CommentToolGlyph />, key: 'C', ready: false }] },
  { id: 'scribble', variants: [{ id: 'scribble', label: 'Scribble', icon: <ScribbleToolGlyph />, key: 'D', ready: false }] },
];

export const ALL_TOOLS = BOARD_TOOLS.flatMap((g) => g.variants);

/** The tool a key (as "R", or "Shift+L") picks. */
export function toolForKey(key: string, shift: boolean): BoardToolVariant | undefined {
  const name = (shift ? 'Shift+' : '') + key.toUpperCase();
  return ALL_TOOLS.find((t) => t.key === name && t.ready !== false);
}

export const groupOf = (tool: BoardToolId) => BOARD_TOOLS.find((g) => g.variants.some((v) => v.id === tool))!;
