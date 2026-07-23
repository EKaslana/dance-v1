import assert from 'node:assert/strict'
import test from 'node:test'

import {
  getCanonicalBrowserUrl,
  shouldUseHashRouter,
} from '../src/app/normalize-deployment-path.ts'

test('Render legacy hash paths are normalized to browser routes', () => {
  assert.equal(
    getCanonicalBrowserUrl({ pathname: '/workspace', search: '', hash: '#/growth' }),
    '/growth',
  )
})

test('paths without a legacy hash route are left unchanged', () => {
  assert.equal(
    getCanonicalBrowserUrl({ pathname: '/workspace', search: '', hash: '' }),
    null,
  )
})

test('Render uses browser routing while GitHub Pages keeps hash routing', () => {
  assert.equal(shouldUseHashRouter('/'), false)
  assert.equal(shouldUseHashRouter('/dance-v1/'), true)
})
