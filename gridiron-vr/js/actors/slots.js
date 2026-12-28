// Palette slots of the athlete mesh (shared by the renderer and the asset import pipeline in
// tools/assets). Each vertex carries one slot; the shader looks its colour up per player.
// sleeve is the left arm (bare skin or a sleeve), sleeveR the right; neck is skin or a turtleneck.
export const S = { jersey: 0, trim: 1, skin: 2, pants: 3, helmet: 4, mask: 5, socks: 6, gloves: 7, cleats: 8, numFill: 9, numLine: 10, sleeve: 11, visor: 12, digits: 13, white: 14, dark: 15, face: 16, sole: 17, cap: 18, neck: 19, sleeveR: 20,
  // catalog gear (gear3d.js): hair, mouthpiece, hand warmer, back plate, hip towels
  hair: 21, mouth: 22, warmer: 23, plate: 24, towel: 25 };
