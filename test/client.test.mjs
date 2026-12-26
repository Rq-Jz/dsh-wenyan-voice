import test from 'node:test'
import assert from 'node:assert/strict'

test('client bundle registers a compact composer toggle', async (t) => {
  let definition
  const previousWindow = globalThis.window
  globalThis.window = { __ModuleLoader__: { load(value) { definition = value } } }
  t.after(() => {
    if (previousWindow === undefined) delete globalThis.window
    else globalThis.window = previousWindow
  })

  await import(`../lib/client.js?test=${Date.now()}`)
  assert.ok(definition)
  assert.equal(definition.id, 'dsh-wenyan-voice')

  const react = {
    createElement() {},
    useState() {},
    useRef() {},
    useEffect() {},
  }
  const mod = definition.factory((specifier) => {
    assert.equal(specifier, 'react')
    return react
  })
  assert.equal(typeof mod.apply, 'function')
  assert.deepEqual(mod.inject, ['slots'])

  let captured
  const ctx = {
    effect(fn) { return fn() },
    slots: {
      inject(name, fn) {
        assert.equal(name, 'conversation.input.left')
        return fn()
      },
      register(options, component) {
        captured = { options, component }
        return () => {}
      },
    },
  }
  mod.apply(ctx)
  assert.equal(captured.options.name, 'conversation.input.left')
  assert.equal(captured.options.id, 'wenyan-voice-toggle')
  assert.equal(captured.options.order, 60)
  assert.equal(captured.options.label(), '说话口吻切换')
  assert.equal(typeof captured.component, 'function')

  assert.equal(mod.__internals.ENDPOINT, '/dsh-wenyan-voice/style')
  assert.equal(mod.__internals.toneOf('雌小鬼'), 'mesugaki')
  assert.equal(mod.__internals.toneOf('抽象傲娇'), 'tsundere')
  assert.equal(mod.__internals.toneOf('说书人'), 'neutral')
  assert.deepEqual(mod.__internals.pickState({ current: '雌小鬼', next: '抽象傲娇' }), {
    current: '雌小鬼',
    next: '抽象傲娇',
  })
  assert.equal(mod.__internals.pickState({ current: '雌小鬼' }), null)
  assert.match(mod.__internals.CSS, /@keyframes dsh-wv-pop/)
  assert.match(mod.__internals.CSS, /prefers-reduced-motion/)
})
