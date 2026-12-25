import { createRng, hashSeed } from '../world/rng.js'

const SKIN = ['#f6d3b8', '#edbf9b', '#dfa67d', '#c98a5f', '#a86b44', '#7b4a2e']
const HAIR = ['#1b1512', '#3a261a', '#5e3c22', '#8a5a2f', '#b98a4a', '#d8b46a']
const EYES = ['#4a2f1c', '#6b4a24', '#4d6b3a', '#3f6f94', '#5b7f8f']

// משקלים לפי מדינה: [גוון עור], [צבע שיער]. טווחים רחבים וחופפים בכוונה.
const NATIONS = {
  isr: [[1, 3, 4, 4, 2, 1], [5, 5, 3, 1, 1, 0]],
  hun: [[4, 5, 3, 1, 0, 0], [2, 4, 4, 3, 2, 1]],
  cro: [[2, 5, 4, 1, 0, 0], [3, 5, 4, 2, 1, 1]],
  srb: [[2, 5, 4, 1, 0, 0], [4, 5, 4, 2, 1, 0]],
  mne: [[2, 4, 5, 1, 0, 0], [5, 5, 3, 1, 0, 0]],
  ita: [[1, 4, 5, 2, 1, 0], [5, 5, 3, 1, 1, 0]],
  esp: [[1, 4, 5, 2, 1, 0], [5, 5, 3, 1, 1, 0]],
  gre: [[1, 3, 5, 2, 0, 0], [6, 5, 3, 1, 0, 0]],
}

// תווי הפנים קבועים לפי המזהה והלאום. הגיל מוסיף זקן, קמטים ושיער אפור.
export function avatarOf({ id, nationality, age }) {
  const rng = createRng(hashSeed('face', id, nationality))
  const [skins, hairs] = NATIONS[nationality] ?? NATIONS.isr
  const pick = (list, weights) => list[rng.weighted([...weights.keys()], (i) => weights[i])]
  const face = {
    skin: pick(SKIN, skins),
    hair: pick(HAIR, hairs),
    eyes: rng.pick(EYES),
    width: rng.range(15.4, 17.6),
    jaw: rng.range(0.78, 0.98),
    brow: rng.range(1.5, 2.7),
    nose: rng.range(3.2, 5),
    mouth: rng.range(-0.6, 1.9),
    sideburns: rng.chance(0.75),
  }
  const beardRoll = rng.next()
  const greyFrom = rng.int(31, 40)
  const beardChance = age < 20 ? 0.08 : age < 25 ? 0.4 : 0.65
  const kinds = ['stubble', 'stubble', 'full', 'full', 'goatee', 'moustache']
  return {
    ...face,
    beard: beardRoll < beardChance ? kinds[Math.floor((beardRoll / 0.65) * kinds.length) % kinds.length] : null,
    grey: Math.max(0, Math.min(1, (age - greyFrom) / 7)),
    lines: age >= 33 ? 2 : age >= 29 ? 1 : 0,
  }
}
