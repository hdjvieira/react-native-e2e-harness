import assert from 'node:assert/strict'
import { it } from 'node:test'
import { serverEnv } from './window.js'

it("keeps the runner's own settings out of a server it starts", () => {
  assert.deepEqual(
    serverEnv(['E2E_DASHBOARD_PORT'], {
      PATH: '/usr/bin',
      NODE_OPTIONS: '--import tsx',
      NODE_ENV: 'test',
      E2E_UI: 'off',
      E2E_DASHBOARD_PORT: '4780',
    }),
    { PATH: '/usr/bin', E2E_DASHBOARD_PORT: '4780' },
  )
})

it('leaves a NODE_ENV the developer chose', () => {
  assert.deepEqual(serverEnv([], { NODE_ENV: 'production' }), {
    NODE_ENV: 'production',
  })
})
