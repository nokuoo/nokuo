import type { Extractor } from '../types'
import { connectionStringExtractor } from './connection-string'
import { jsonExtractor } from './json'
import { keyValueExtractor } from './key-value'
import { privateKeyExtractor } from './private-key'
import { sshExtractor } from './ssh'
import { tableExtractor } from './table'

export const primaryExtractors: Extractor[] = [
  privateKeyExtractor,
  jsonExtractor,
  tableExtractor,
  sshExtractor,
  keyValueExtractor,
  connectionStringExtractor,
]
