import { expect, it } from 'vitest'
import { lander, palette } from '../src/game/outpost'

it('renders a rectangular lander with a defined colour for every painted pixel', () => {
  for (const row of lander) {
    expect(row.length).toBe(lander[0].length)
    for (const pixel of row.replaceAll('.', '')) expect(palette).toHaveProperty(pixel)
  }
})
