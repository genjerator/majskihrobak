import { describe, expect, it } from 'vitest';
import { RULES } from '../engine/rules.ts';
import { HAZARD_COLORS, hazardColor, hueRotation } from './hazardColor.ts';
import { HAZARD_SPRITES, hazardSprite } from './hazardSprites.ts';

describe('hazardColor', () => {
  it('starts with yellow, then red', () => {
    expect(hazardColor(0).name).toBe('yellow');
    expect(hazardColor(1).name).toBe('red');
  });

  it('has a different colour for every hazard a level can have', () => {
    expect(HAZARD_COLORS.length).toBeGreaterThanOrEqual(RULES.maxHazards);
    const colors = Array.from({ length: RULES.maxHazards }, (_, i) => hazardColor(i));
    expect(new Set(colors.map((c) => c.name)).size).toBe(RULES.maxHazards);
    expect(new Set(colors.map((c) => c.hue)).size).toBe(RULES.maxHazards);
  });

  it('rotates each sprite onto the target colour', () => {
    const red = hazardColor(1);
    expect(hueRotation(5, red)).toBe(355); // red shooter → red: barely turns
    expect(hueRotation(290, red)).toBe(70); // magenta monster → red
    for (const sprite of HAZARD_SPRITES) {
      for (const c of HAZARD_COLORS) {
        const r = hueRotation(sprite.hue, c);
        expect(r).toBeGreaterThanOrEqual(0);
        expect(r).toBeLessThan(360);
        expect((sprite.hue + r) % 360).toBe(c.hue);
      }
    }
  });
});

describe('hazardSprite', () => {
  it('has one sprite per hazard look', () => {
    expect(HAZARD_SPRITES).toHaveLength(RULES.hazardKinds);
    expect(hazardSprite(1).name).toBe('snake');
  });

  it('wraps unknown kinds instead of failing', () => {
    expect(hazardSprite(3).name).toBe('monster');
    expect(hazardSprite(-1).name).toBe('shooter');
  });
});
