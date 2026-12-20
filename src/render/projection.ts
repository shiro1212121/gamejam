import { BOARD } from '../config';
import manifest from '../art/taoyuan.json';
import type { BoardTile } from '../types';

export type Point = {x: number; y: number};
export const [DX, DY] = manifest.tilePlacement.stepAbsPx;
export const [CX, CY] = manifest.tilePlacement.centerPx;
export const view = { scale: 1, camX: 0, camY: 0, w: 0, h: 0, free: false, ready: false };

export function project(p: Point): Point {
  const u = (p.x - BOARD.originX) / BOARD.colGap;
  const v = (p.y - BOARD.originY) / BOARD.rowGap;
  return {x:(u-v)*DX, y:(u+v)*DY};
}
export function screen(p: Point): Point {
  const {x,y} = project(p);
  return {x:(x-view.camX)*view.scale + view.w/2, y:(y-view.camY)*view.scale + view.h/2};
}
export function unproject(x: number, y: number): Point {
  const a = ((x-view.w/2)/view.scale + view.camX) / DX;
  const b = ((y-view.h/2)/view.scale + view.camY) / DY;
  return {x:BOARD.originX + (a+b)*.5*BOARD.colGap, y:BOARD.originY + (b-a)*.5*BOARD.rowGap};
}
export function diamondHit(mouse: Point, tile: BoardTile) {
  const {x,y} = screen(tile);
  return (Math.abs(mouse.x-x)/281 + Math.abs(mouse.y-y)/158) / view.scale;
}
export function projectedBounds(board: BoardTile[]) {
  const points = board.map(project);
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  return {
    minX:Math.min(...xs)-CX, maxX:Math.max(...xs)+CX,
    minY:Math.min(...ys)-CY, maxY:Math.max(...ys)+CY,
  };
}
