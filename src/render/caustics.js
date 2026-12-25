const SIZE = 192
const TAU = Math.PI * 2

// אריח שקוף של החזרי אור על המים. נבנה פעם אחת, וחוזר על עצמו בלי תפר.
export function createCausticsTile(time) {
  const canvas = document.createElement('canvas')
  canvas.width = SIZE
  canvas.height = SIZE
  const ctx = canvas.getContext('2d')
  const image = ctx.createImageData(SIZE, SIZE)
  for (let py = 0; py < SIZE; py++) {
    for (let px = 0; px < SIZE; px++) {
      const x = (px / SIZE) * TAU - 250
      const y = (py / SIZE) * TAU - 250
      let ix = x
      let iy = y
      let c = 1
      for (let n = 1; n <= 5; n++) {
        const t = time * (1 - 3.5 / n)
        const nx = x + Math.cos(t - ix) + Math.sin(t + iy)
        iy = y + Math.sin(t - iy) + Math.cos(t + ix)
        ix = nx
        c += 1 / Math.hypot((x * 0.005) / Math.sin(ix + t), (y * 0.005) / Math.cos(iy + t))
      }
      const light = Math.min(1, Math.abs(1.17 - Math.pow(c / 5, 1.4)) ** 8)
      const i = (py * SIZE + px) * 4
      image.data[i] = 225
      image.data[i + 1] = 250
      image.data[i + 2] = 255
      image.data[i + 3] = light * 255
    }
  }
  ctx.putImageData(image, 0, 0)
  return canvas
}
