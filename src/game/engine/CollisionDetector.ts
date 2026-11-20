import type { Box, Interval, Platform } from './types.ts';

/** Tolerance for floating-point comparisons, in px. */
const EPSILON = 1e-6;

/**
 * Splits a platform into the solid spans between its open holes (spec §3.3).
 * Closed holes are ignored, overlapping holes merge, and holes are clipped to the platform.
 */
export function solidSegments(platform: Platform): Interval[] {
  const platformEnd = platform.x + platform.width;

  const openings = platform.holes
    .filter((hole) => hole.isOpen && hole.width > 0)
    .map((hole) => ({
      start: Math.max(hole.x, platform.x),
      end: Math.min(hole.x + hole.width, platformEnd),
    }))
    .filter((span) => span.end > span.start)
    .sort((a, b) => a.start - b.start);

  const segments: Interval[] = [];
  let cursor = platform.x;
  for (const opening of openings) {
    if (opening.start > cursor) segments.push({ start: cursor, end: opening.start });
    cursor = Math.max(cursor, opening.end);
  }
  if (cursor < platformEnd) segments.push({ start: cursor, end: platformEnd });
  return segments;
}

/**
 * True if the horizontal span [left, right) touches any solid part of the platform.
 * Uses the whole bounding box (spec §4.3): a character only passes through a hole
 * when it fits entirely inside the opening.
 */
export function overlapsSolid(left: number, right: number, platform: Platform): boolean {
  return solidSegments(platform).some((segment) => left < segment.end && right > segment.start);
}

/**
 * Finds the platform a falling box lands on during this step.
 *
 * Swept check: it lands when its bottom crossed a platform top between the previous and
 * the current position, so a fast fall can't tunnel through a thin platform.
 * Returns the highest such platform, or null.
 */
export function findLanding(
  box: Box,
  previousBottom: number,
  platforms: readonly Platform[],
): Platform | null {
  const bottom = box.y + box.height;
  let landing: Platform | null = null;

  for (const platform of platforms) {
    const crossedTop = previousBottom <= platform.y + EPSILON && bottom >= platform.y;
    if (!crossedTop) continue;
    if (!overlapsSolid(box.x, box.x + box.width, platform)) continue;
    if (landing === null || platform.y < landing.y) landing = platform;
  }
  return landing;
}

/**
 * Finds the platform a rising box hits with its head during this step (swept, like
 * `findLanding`). Rising through a hole the box fits into is allowed.
 * Returns the lowest such platform, or null.
 */
export function findCeiling(
  box: Box,
  previousTop: number,
  platforms: readonly Platform[],
): Platform | null {
  let ceiling: Platform | null = null;

  for (const platform of platforms) {
    const platformBottom = platform.y + platform.height;
    const crossedBottom = previousTop >= platformBottom - EPSILON && box.y <= platformBottom;
    if (!crossedBottom) continue;
    if (!overlapsSolid(box.x, box.x + box.width, platform)) continue;
    if (ceiling === null || platformBottom > ceiling.y + ceiling.height) ceiling = platform;
  }
  return ceiling;
}

/**
 * Stops horizontal movement into the side of a platform. Only matters while the box is
 * vertically inside a platform's thickness, i.e. while passing through a hole.
 * Returns the corrected x.
 */
export function resolveHorizontal(
  box: Box,
  velocityX: number,
  platforms: readonly Platform[],
): number {
  if (velocityX === 0) return box.x;
  let x = box.x;

  for (const platform of platforms) {
    const verticalOverlap = box.y < platform.y + platform.height && box.y + box.height > platform.y;
    if (!verticalOverlap) continue;

    for (const segment of solidSegments(platform)) {
      if (x < segment.end && x + box.width > segment.start) {
        x = velocityX > 0 ? segment.start - box.width : segment.end;
      }
    }
  }
  return x;
}
