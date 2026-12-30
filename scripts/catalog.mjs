// SPDX-License-Identifier: MIT
import { readFile } from 'node:fs/promises'
const { tools } = JSON.parse(await readFile(new URL('../docs/tools.json', import.meta.url), 'utf8'))
console.table(tools.map(({ name, scope, cost }) => ({ name, scope, credits: cost })))
