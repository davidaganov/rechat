import assert from "node:assert/strict"
import { createServer } from "vite"

const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: "custom"
})
try {
  const { ExportAggregator } = await server.ssrLoadModule("/src/utils/exportAggregator.ts")
  const { createBattle } = await server.ssrLoadModule("/src/utils/battle.ts")
  const build = (excerpts) => {
    const a = new ExportAggregator(excerpts)
    for (let n = 1; n <= 40; n++) {
      a.processMessage({
        id: n,
        type: "message",
        date: n === 40 ? "2026-02-01" : "2026-01-01",
        from_id: "user" + (n % 3),
        from: "Person " + (n % 3),
        text: n % 3 ? "щас щас как привет море" : "привет чудеса случаются",
        photo: n === 40 ? "(File not included)" : undefined,
        reactions: [
          { emoji: "❤️", count: n },
          { emoji: "😂", count: 1 }
        ],
        reply_to_message_id: n > 1 ? 1 : undefined
      })
    }
    return a.buildSnapshot().lifetime
  }
  const slice = build(false)
  assert.equal(slice.highlights.length, 20)
  assert.equal(slice.highlights[0].kind, "photo")
  assert.equal(slice.highlights[0].total, 41)
  assert.equal(slice.specials["↩"].replies, 2)
  assert.equal(slice.specials["❤️"].id, "40")
  assert(!JSON.stringify(slice).includes('"excerpt"'))
  assert.equal(build(true).highlights[0].excerpt, "щас щас как привет море")
  assert.equal(slice.group.top_words["привет"], 40)
  assert.equal(slice.group.top_words["как"], undefined)
  assert.equal(Object.keys(slice.group.top_words)[0], "привет")
  assert.equal(slice.users.user0.wordShares["чудеса"], 100)
  assert.equal(slice.users.user0.phrases["чудеса случаются"], 13)
  assert.equal(slice.speakers["привет"].length, 3)
  const battle = createBattle(slice, "user1")
  const initial = structuredClone(battle.advance(100))
  assert.equal(battle.advance(battle.frames).leaders[0].count, 1)
  assert.deepEqual(battle.advance(100), initial)
  console.log("Recap checks passed")
} finally {
  await server.close()
}
