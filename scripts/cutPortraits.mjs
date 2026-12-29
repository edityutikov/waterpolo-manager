// חותך את 14 הגיליונות (4x4) מ-portraits_raw ל-224 קובצי WebP ב-public/portraits.
// הרצה חד-פעמית: npm install --no-save sharp && node scripts/cutPortraits.mjs
import { mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import sharp from 'sharp'

const RAW = new URL('../portraits_raw/', import.meta.url)
const OUT = new URL('../public/portraits/', import.meta.url)
const SHEETS = { young: 4, prime: 5, vet: 3, gk: 2 }
const GRID = 4
const SIZE = 192
const QUALITY = 86
// החלק שנשמר מכל תא: ראש, כובע וסנטר. כתפיים נחתכות כדי שהכובע והמספר שעליו יהיו גדולים, ובלי פיקסלים מהתא השכן.
const CROP = { left: 0.11, top: 0.015, side: 0.78 }

const path = (base, name) => decodeURIComponent(new URL(name, base).pathname).replace(/^\/(?=[A-Za-z]:)/, '')

rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
const sheets = Object.entries(SHEETS).flatMap(([group, count]) => Array.from({ length: count }, (_, sheet) => ({ group, sheet })))
await Promise.all(
  sheets.map(async ({ group, sheet }) => {
    const file = path(RAW, `${group}_${sheet + 1}.jpeg`)
    // הגיליון מפוענח פעם אחת, וכל 16 התאים נחתכים ממנו
    const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true })
    const { width, height, channels } = info
    if (width !== height || width % GRID) throw new Error(`${file}: גיליון ${width}x${height} לא מתחלק ל-${GRID}x${GRID}`)
    const cell = width / GRID
    const side = Math.round(cell * CROP.side)
    for (let i = 0; i < GRID * GRID; i++) {
      const name = `${group}_${String(sheet * GRID * GRID + i).padStart(2, '0')}.webp`
      await sharp(data, { raw: { width, height, channels } })
        .extract({ left: (i % GRID) * cell + Math.round(cell * CROP.left), top: Math.floor(i / GRID) * cell + Math.round(cell * CROP.top), width: side, height: side })
        .resize(SIZE, SIZE, { kernel: 'lanczos3' })
        .webp({ quality: QUALITY, effort: 6, smartSubsample: true })
        .toFile(path(OUT, name))
    }
  }),
)
const files = readdirSync(OUT)
const bytes = files.reduce((s, f) => s + statSync(new URL(f, OUT)).size, 0)
console.log(`${files.length} קבצים, ${(bytes / 1024 / 1024).toFixed(2)}MB`)
