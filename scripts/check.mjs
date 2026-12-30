// SPDX-License-Identifier: MIT
import { readFileSync, existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'

for (const path of ['src/index.mjs', 'src/connection.mjs', 'examples/status.mjs',
  'examples/transactions.mjs', 'scripts/catalog.mjs']) {
  execFileSync(process.execPath, ['--check', path])
}
const skills = ['kinshi', 'kinshi-setup'].map(name => 'skills/' + name + '/SKILL.md')
for (const file of ['README.md', 'docs/client.md', 'CONTRIBUTING.md', 'SECURITY.md', ...skills]) {
  const text = readFileSync(file, 'utf8')
  for (const [, link] of text.matchAll(/\]\(([^)]+)\)/g)) {
    if (/^(https:|mailto:|#)/.test(link)) continue
    assert(existsSync(resolve(dirname(file), link.split('#')[0])), 'Broken link in ' + file + ' to ' + link)
  }
  if (skills.includes(file)) {
    assert(text.startsWith('---\nname: ' + file.split('/')[1] + '\n'))
    assert(text.includes('https://www.kinshi.app/api/mcp'))
  }
}
