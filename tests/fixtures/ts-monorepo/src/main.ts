import express from 'express'
import { helper } from '@lib/helper'
import { util } from '~util'
import './side-effect.js'
import type { Shape } from './types'
import { Button } from '@fix/ui'
import { Button as B2 } from '@fix/ui/button'
const legacy = require('./lib/helper')
export * from './lib/util'
async function later() {
  const m = await import('./lib/helper.js')
  const dynamic = await import(`./lib/${m}`)
  return [express, helper, util, Button, B2, legacy, dynamic]
}
