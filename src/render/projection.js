import { POOL } from '../engine/rules.js'

// שוליים במטרים סביב המים: מאחורי השערים, השפה הרחוקה והשפה הקרובה
const MARGIN = { along: POOL.BEHIND + 0.6, far: 2.8, near: 1.7 } // בשפה הרחוקה יש מקום לשופט
// יחס העומק: 1 = מבט מלמעלה. ערך נמוך יותר = מצלמת שידור מוטה.
const TILT = { min: 0.6, max: 0.92 }

/**
 * ממיר מיקום במנוע (x לרוחב הבריכה, y לאורכה, z גובה) לפיקסלים במסך לרוחב.
 * סיבוב של 90° ולא שיקוף, כדי שימין ושמאל של השחקנים יישמרו.
 * y=0 בצד שמאל של המסך, x=0 בשפה הקרובה (למטה).
 */
export function createProjection(width, height) {
  const across = POOL.W + MARGIN.far + MARGIN.near
  let sx = width / (POOL.L + MARGIN.along * 2)
  let sy = height / across
  if (sy > sx * TILT.max) sy = sx * TILT.max
  if (sy < sx * TILT.min) sx = sy / TILT.min
  const ox = (width - POOL.L * sx) / 2
  const oy = (height - across * sy) / 2 + MARGIN.far * sy
  const lift = sx * Math.sqrt(1 - (sy / sx) ** 2)
  return {
    width,
    height,
    sx,
    sy,
    ox,
    oy,
    unit: Math.sqrt(sx * sy), // גודל מטר לדברים שלא מתעוותים: שחקנים, כדור וטקסט
    X: (y) => ox + y * sx,
    Y: (x, z = 0) => oy + (POOL.W - x) * sy - z * lift,
  }
}
