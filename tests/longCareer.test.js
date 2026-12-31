// 4 עונות רצופות על שמירה אמיתית שהומרה מגרסה 9: בלי קריסה, בלי NaN, ובלי שהשמירה מתנפחת
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { parseImport } from '../src/state/saves.js'
import { careerStats } from '../src/world/players.js'
import { clubRecords, leagueRecords } from '../src/world/records.js'
import { startNextSeason } from '../src/world/seasonEnd.js'
import { graduates, releaseGraduates } from '../src/world/youth.js'
import { playSeason, valid } from './helpers.js'

// כל מספר בשמירה, בכל עומק
function finite(v, path = '') {
  if (typeof v === 'number') assert.ok(Number.isFinite(v), path)
  else if (v && typeof v === 'object') for (const [key, x] of Object.entries(v)) finite(x, `${path}.${key}`)
}

test('4 עונות אחרי ההמרה', () => {
  let c = parseImport(gunzipSync(readFileSync(new URL('./fixtures/save-v9-end.json.gz', import.meta.url))).toString())
  const sizes = []
  let formers = 0
  for (let i = 0; i < 4; i++) {
    c = startNextSeason(releaseGraduates(c, graduates(c).map((p) => p.id)))
    valid(c)
    formers += c.staffMarket.filter((x) => x.former).length
    c = playSeason(c)
    finite(c)
    sizes.push(JSON.stringify(c).length / 1024)
    valid(c)
  }
  assert.equal(c.history.length, 6)
  assert.deepEqual(c.history.map((h) => h.awards?.length), [undefined, undefined, 5, 5, 5, 5])
  assert.ok(sizes.every((kb) => kb < 1000) && sizes[3] - sizes[0] < 60, sizes.join(', '))
  assert.ok(formers >= 4 && formers <= 24, `${formers}`)
  const old = Object.values(c.players).filter((p) => p.past)
  assert.ok(old.length > 700 && old.every((p) => Object.values(careerStats(p)).every(Number.isInteger)))
  const { scorer, apps, goals, win, streak } = clubRecords(c)
  assert.ok(scorer.goals >= goals.goals && apps.apps > 40 && win.gf > win.ga && streak.best >= streak.run)
  assert.ok(leagueRecords(c).champions.count >= 2)
})
