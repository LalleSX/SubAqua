import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Voyage,
  degrees,
  missions,
  origin,
  distance,
  limit,
  vector,
  bearing,
  delta,
} from '../src/simulation.ts'

function run(game, seconds) {
  for (let i = 0; i < seconds * 60; i++) game.update(1 / 60)
}
test('true bearings wrap and turn by the short arc', () => {
  for (const n of [0, 30, 90, 120, 180, 270, 330, 359])
    assert.equal(degrees(bearing(origin, vector(n))), degrees(n))
  assert.equal(delta(355, 5), 10)
  assert.equal(delta(1, 359), -2)
})
test('initial display is safe until commanded', () => {
  const game = new Voyage()
  run(game, 100)
  assert.equal(game.time, 0)
  assert.deepEqual(game.pos, origin)
  game.steer(270)
  run(game, 1)
  assert.equal(degrees(game.heading), '016°')
  assert.ok(distance(game.pos, origin) > 0)
})
test('passive limit, boost cooldown, penalties and permanent contact ID', () => {
  const game = new Voyage(2)
  const c = game.contacts[2]
  assert.equal(game.signal(c), false)
  assert.equal(game.identify(c, c.type), false)
  assert.ok(game.ping())
  assert.equal(game.ping(), false)
  assert.equal(game.exposure, 30)
  assert.equal(game.identify(c, 3), false)
  assert.equal(game.exposure, 42)
  assert.ok(game.identify(c, c.type))
  assert.equal(game.identify(c, c.type), false)
  run(game, 16)
  assert.ok(!game.boosted && c.identified && game.ping())
})
test('silent running limits speed and reduces exposure', () => {
  const game = new Voyage()
  game.throttle = 20
  game.steer(60)
  run(game, 11)
  assert.ok(game.exposure > 0 && game.speed === 20)
  game.silent = true
  run(game, 17)
  assert.equal(game.speed, 4)
  assert.equal(game.exposure, 0)
})
test('detection ends the mission and freezes the result', () => {
  const game = new Voyage()
  game.steer(0)
  game.throttle = 20
  run(game, 80)
  assert.equal(game.status, 'detected')
  const over = game.time
  assert.ok(!game.ping())
  run(game, 6)
  assert.equal(game.time, over)
})
test('the sector boundary stops motion but allows reentry', () => {
  const g = new Voyage()
  assert.ok(!g.navigate(vector(359, limit + 1)))
  g.steer(200)
  run(g, 340)
  assert.ok(distance(g.pos, origin) <= limit)
  assert.equal(g.speed, 0)
  g.navigate(origin)
  run(g, 340)
  assert.ok(distance(g.pos, origin) < 0.2)
})
test('arriving early holds station until all objectives are met', () => {
  const g = new Voyage(1)
  g.silent = true
  assert.ok(!g.decode())
  g.navigate(g.mission.end)
  run(g, 310)
  assert.ok(g.inZone && g.speed === 0 && !g.route)
  assert.equal(g.status, 'live')
  g.ping()
  for (const c of g.contacts) assert.ok(g.identify(c, c.type))
  g.dive = 220
  run(g, 12)
  assert.equal(g.status, 'live')
  g.channel = g.carrier + 2
  assert.ok(g.decode())
  run(g, 0.1)
  assert.equal(g.status, 'complete')
})
for (const [i, m] of missions.entries())
  test(m.name + ' has a winning route', () => {
    const game = new Voyage(i)
    if (m.depth) {
      game.channel = game.carrier
      assert.ok(game.decode())
      assert.equal(game.decode(), false)
      game.dive = m.depth
    }
    game.silent = true
    if (i === 2) game.ping()
    for (const c of game.contacts) assert.ok(game.identify(c, c.type))
    game.navigate(m.end)
    run(game, 340)
    assert.equal(game.status, 'complete')
    assert.ok(game.exposure < 100)
  })
