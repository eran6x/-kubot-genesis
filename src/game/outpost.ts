// Original pixel mask. Dots leave the terrain visible through the sprite.
export const lander = [
  '....gggggg....',
  '...gwwwwwwg...',
  '.gggwwbbwwggg.',
  'gg.gwwbbwwg.gg',
  '...gwwwwwwg...',
  '..gggyyyyggg..',
  '.gg..gggg..gg.',
  'ggg........ggg',
] as const

export const palette: Record<string, number> = {
  g: 0x34333a, w: 0xe3c4a1, b: 0x487479, y: 0xe69b46,
}
