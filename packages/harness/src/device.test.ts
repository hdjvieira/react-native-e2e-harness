import assert from 'node:assert/strict'
import { it } from 'node:test'
import { resolvedPackage, servesThisApp, shellQuoted } from './device.js'

it("tells this checkout's Metro from a sibling's", () => {
  const owner =
    'node C:\\work\\app\\node_modules\\@react-native-community\\cli\\build\\bin.js start'
  assert.ok(servesThisApp(owner, 'C:\\work\\app'))
  assert.ok(!servesThisApp(owner, 'C:\\work\\ap'))
  assert.ok(!servesThisApp(owner.replace('app', 'app-alt'), 'C:\\work\\app'))
  assert.ok(
    servesThisApp('node cli.js start (cwd /Users/me/app)', '/Users/me/app'),
  )
  assert.ok(
    !servesThisApp(
      'node cli.js start (cwd /Users/me/app-alt)',
      '/Users/me/app',
    ),
  )
})

it('reads the one app Android resolves a link or Home to', () => {
  assert.equal(
    resolvedPackage(
      'priority=0 preferredOrder=0 match=0x208000\ncom.android.chrome/com.google.android.apps.chrome.IntentDispatcher',
    ),
    'com.android.chrome',
  )
  assert.equal(
    resolvedPackage('com.sec.android.app.launcher/.Launcher\r\n'),
    'com.sec.android.app.launcher',
  )
  // no default: the system's own chooser answers
  assert.equal(
    resolvedPackage('android/com.android.internal.app.ResolverActivity'),
    undefined,
  )
  assert.equal(resolvedPackage('No activity found'), undefined)
  assert.equal(resolvedPackage(''), undefined)
})

it("quotes a link for the device's shell", () => {
  assert.equal(
    shellQuoted('https://example.com/a?b=1&c=2'),
    "'https://example.com/a?b=1&c=2'",
  )
  assert.equal(shellQuoted("it's"), "'it'\\''s'")
})
