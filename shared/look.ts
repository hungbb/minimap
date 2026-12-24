// A person's own character: its body color. Everything it wears comes from the shop (see
// shared/shop.ts). The server checks the color, and the editor offers colors that pass.

/** What a username gets by itself on its head, when the person wears nothing there. */
export const ACCESSORIES = ['sprout', 'ears', 'antenna', 'bow', 'party', 'headphones'] as const;

export type Accessory = (typeof ACCESSORIES)[number];

/**
 * A ready-made line on the character's body or face, in its 64 by 62 drawing space. Shop items
 * and the fund's looks are made of these, so 2D and 3D draw the same shapes.
 */
export interface Stroke {
  color: string;
  width: number;
  /** Flat x, y pairs. */
  points: number[];
}

export interface CharacterDesign {
  color: string;
}

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
}
