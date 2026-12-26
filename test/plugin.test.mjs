import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  apply,
  buildStyleText,
  canonicalStyle,
  cycleStyle,
  DEFAULT_CONFIG,
  inject,
  name,
  normalizeConfig,
  PRESETS,
  PRESET_STYLES,
  readSavedStyle,
  SECTION_NAME,
  stateFileFor,
  STYLE_ROUTE,
  writeSavedStyle,
} from '../lib/index.js'

function tempHome(t) {
  const home = mkdtempSync(join(tmpdir(), 'dsh-wenyan-voice-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  return home
}

function makeHarness(home, config) {
  const sections = []
  const routes = []
  const ctx = {
    profileContext: { home },
    systemPrompt: {
      section(section) {
        sections.push(section)
        return () => {}
      },
    },
    inject(names, callback) {
      assert.deepEqual(names, ['webServer'])
      callback({
        webServer: {
          register(route) {
            routes.push(route)
            return () => {}
          },
        },
        effect(fn) {
          return fn()
        },
      })
    },
  }
  apply(ctx, config)
  return { ctx, sections, routes }
}

function callRoute(route, method, principal = { kind: 'owner' }) {
  const res = {
    statusCode: 0,
    headers: {},
    body: '',
    setHeader(key, value) {
      this.headers[key.toLowerCase()] = value
    },
    end(chunk = '') {
      this.body += chunk
    },
  }
  route.handler({ method }, res, { principal })
  const json = res.body ? JSON.parse(res.body) : undefined
  return { status: res.statusCode, headers: res.headers, json }
}

test('plugin identity, defaults and presets', () => {
  assert.equal(name, 'dsh-wenyan-voice')
  assert.deepEqual(inject, ['systemPrompt'])
  assert.equal(SECTION_NAME, 'style:wenyan-voice')
  assert.equal(STYLE_ROUTE, '/dsh-wenyan-voice/style')
  assert.equal(DEFAULT_CONFIG.style, '雌小鬼')
  assert.deepEqual(PRESET_STYLES, ['雌小鬼', '抽象傲娇'])
  assert.equal(PRESETS.length, 2)
})

test('default section is dynamic, ordered after persona suffix, and speaks as mesugaki', (t) => {
  const { sections, routes } = makeHarness(tempHome(t))
  assert.equal(routes.length, 1)
  assert.equal(sections.length, 1)
  const s = sections[0]
  assert.equal(s.name, 'style:wenyan-voice')
  assert.equal(s.order, 10250)
  assert.equal(s.interpolate, false)
  assert.equal(typeof s.text, 'function')
  const text = s.text()
  assert.match(text, /文言底稿/)
  assert.match(text, /雌小鬼的调门/)
  assert.match(text, /杂鱼/)
  assert.match(text, /不在结尾客套/)
  assert.match(text, /代码、命令、路径/)
  assert.doesNotMatch(text, /三分傲、七分娇/)
})

test('abstract tsundere preset is 30% pride, 70% affection, with absurd humor kept readable', () => {
  const text = buildStyleText('抽象傲娇')
  assert.match(text, /文言底稿/)
  assert.match(text, /搞抽象的傲娇少女/)
  assert.match(text, /三分傲、七分娇/)
  assert.match(text, /才不是特意帮你/)
  assert.match(text, /搞抽象/)
  assert.match(text, /正话必须让人听懂/)
  assert.match(text, /不能为了逗人而省略、糊弄或捏造/)
  assert.doesNotMatch(text, /雌小鬼的调门/)
})

test('aliases fold to canonical preset names and unknown styles stay custom', () => {
  assert.equal(canonicalStyle('小雌鬼'), '雌小鬼')
  assert.equal(canonicalStyle('メスガキ'), '雌小鬼')
  assert.equal(canonicalStyle('mesugaki'), '雌小鬼')
  assert.equal(canonicalStyle('抽象傲娇少女'), '抽象傲娇')
  assert.equal(canonicalStyle('三分傲七分娇'), '抽象傲娇')
  assert.equal(canonicalStyle('  说书人  '), '说书人')
  assert.equal(canonicalStyle('   '), DEFAULT_CONFIG.style)
  assert.equal(cycleStyle('雌小鬼'), '抽象傲娇')
  assert.equal(cycleStyle('小雌鬼'), '抽象傲娇')
  assert.equal(cycleStyle('抽象傲娇'), '雌小鬼')
  assert.equal(cycleStyle('说书人'), '雌小鬼')
})

test('custom style gets generic voice; blank style falls back; disabled skips everything', (t) => {
  const home = tempHome(t)
  const custom = makeHarness(home, { style: '胡同口下棋的老头儿' })
  assert.match(custom.sections[0].text(), /“胡同口下棋的老头儿”/)
  assert.doesNotMatch(custom.sections[0].text(), /雌小鬼的调门|三分傲、七分娇/)
  assert.equal(normalizeConfig({ style: '   ' }).style, DEFAULT_CONFIG.style)
  assert.equal(normalizeConfig(null).order, 10250)

  const disabled = makeHarness(home, { enabled: false })
  assert.equal(disabled.sections.length, 0)
  assert.equal(disabled.routes.length, 0)
})

test('both presets keep hard-content, formal-format and user-override carve-outs', () => {
  for (const text of [buildStyleText('雌小鬼'), buildStyleText('抽象傲娇'), buildStyleText('说书人')]) {
    assert.match(text, /用户临时点名的腔调优先/)
    assert.match(text, /说人话/)
    assert.match(text, /必须按格式输出的内容不能被文风改坏/)
  }
  for (const text of [buildStyleText('雌小鬼'), buildStyleText('抽象傲娇')]) {
    assert.match(text, /不能为了逗人而省略、糊弄或捏造/)
  }
})

test('host without webServer still gets the prompt section', () => {
  let section
  apply({
    systemPrompt: {
      section(value) {
        section = value
        return () => {}
      },
    },
  })
  assert.match(section.text(), /三分傲|雌小鬼的调门/)
})

test('one POST flips the live prompt, persists the choice, and reports the next style', (t) => {
  const home = tempHome(t)
  const { sections, routes } = makeHarness(home)
  const route = routes[0]
  assert.equal(route.kind, 'exact')
  assert.equal(route.auth, 'required')
  assert.equal(route.path, STYLE_ROUTE)

  const before = callRoute(route, 'GET')
  assert.equal(before.status, 200)
  assert.equal(before.json.current, '雌小鬼')
  assert.equal(before.json.next, '抽象傲娇')
  assert.equal(before.headers['cache-control'], 'no-store')

  const flipped = callRoute(route, 'POST')
  assert.equal(flipped.status, 200)
  assert.equal(flipped.json.current, '抽象傲娇')
  assert.equal(flipped.json.next, '雌小鬼')
  assert.equal(flipped.json.persisted, true)
  assert.match(sections[0].text(), /三分傲、七分娇/)
  assert.doesNotMatch(sections[0].text(), /雌小鬼的调门/)

  const stateFile = stateFileFor({ profileContext: { home } })
  const saved = JSON.parse(readFileSync(stateFile, 'utf8'))
  assert.deepEqual(saved, { version: 1, style: '抽象傲娇', baseStyle: '雌小鬼' })

  const back = callRoute(route, 'POST')
  assert.equal(back.json.current, '雌小鬼')
  assert.match(sections[0].text(), /雌小鬼的调门/)
})

test('saved choice survives plugin reload; editing the configured base style overrides it', (t) => {
  const home = tempHome(t)
  const first = makeHarness(home)
  callRoute(first.routes[0], 'POST')

  const reloaded = makeHarness(home)
  assert.match(reloaded.sections[0].text(), /三分傲、七分娇/)

  const manual = makeHarness(home, { style: '胡同口下棋的老头儿' })
  assert.match(manual.sections[0].text(), /“胡同口下棋的老头儿”/)
  assert.doesNotMatch(manual.sections[0].text(), /三分傲、七分娇|雌小鬼的调门/)
})

test('state helpers ignore corrupt or mismatched files', (t) => {
  const home = tempHome(t)
  const file = stateFileFor({ profileContext: { home } })
  assert.equal(readSavedStyle(file, '雌小鬼'), undefined)

  writeSavedStyle(file, '抽象傲娇', '雌小鬼')
  assert.equal(readSavedStyle(file, '雌小鬼'), '抽象傲娇')
  assert.equal(readSavedStyle(file, '说书人'), undefined)

  writeFileSync(file, '{not json', 'utf8')
  assert.equal(readSavedStyle(file, '雌小鬼'), undefined)
})

test('style route rejects non-owners and unsupported methods', (t) => {
  const { routes } = makeHarness(tempHome(t))
  const route = routes[0]
  const forbidden = callRoute(route, 'GET', { kind: 'guest' })
  assert.equal(forbidden.status, 403)
  assert.equal(forbidden.json.ok, false)

  const badMethod = callRoute(route, 'PUT')
  assert.equal(badMethod.status, 405)
  assert.equal(badMethod.headers.allow, 'GET, POST')
})
