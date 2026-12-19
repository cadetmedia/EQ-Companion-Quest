import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { usesOwnOverlayAppearance } from '../src/shared/overlayAppearance'
import { effectiveOverlayBgAlpha } from '../src/shared/overlayBgAlpha'
import { effectiveOverlayTextScale } from '../src/shared/overlayTextScale'
import { OVERLAY_KINDS, type OverlayConfig } from '../src/shared/types'
import { applyQuestOverlayKnobs } from '../src/main/storeSkyQuestsKnob'

test('Epic appearance remains independent under shared preferences and later global opt-in', () => {
  for (const independent of [false, true]) {
    assert.equal(effectiveOverlayTextScale({ shared: 1.8, independent }, 1.2, 'epic'), 1.2)
    assert.equal(effectiveOverlayBgAlpha({ shared: 0.3, independent }, 0.65, 'epic'), 0.65)
  }
  assert.equal(effectiveOverlayTextScale({ shared: 1.8, independent: false }, 1.2, 'quests'), 1.8)
  assert.equal(effectiveOverlayBgAlpha({ shared: 0.3, independent: false }, 0.65, 'quests'), 0.3)
  assert.deepEqual(OVERLAY_KINDS.filter(usesOwnOverlayAppearance), ['epic'])
  const routed = readFileSync(new URL('../src/main/ipc/windowControls.ts', import.meta.url), 'utf8')
  assert.match(routed, /if \(usesOwnOverlayAppearance\(kind\)\) return \{ rest, routed: false \}/)
  for (const module of ['storeOverlayTextSize', 'storeOverlayBgAlpha']) {
    const source = readFileSync(new URL(`../src/main/${module}.ts`, import.meta.url), 'utf8')
    assert.match(source, /for \(const kind of OVERLAY_KINDS\.filter\(k => !usesOwnOverlayAppearance\(k\)\)\)/)
  }
})

test('Epic and Quests each retain valid filters, unrelated overlays reject quest knobs', () => {
  const knobs = { ready: false, focus: true, here: true, status: false, sort: 'zone' as const }
  for (const kind of ['epic', 'quests'] as const) {
    const cfg: OverlayConfig = { open: true, locked: true, bgAlpha: 0.65, drill: null, questOverlay: knobs }
    applyQuestOverlayKnobs(kind, cfg)
    assert.deepEqual(cfg.questOverlay, knobs)
    assert.equal(cfg.locked, true)
  }
  const other: OverlayConfig = { open: true, locked: false, bgAlpha: 0.65, drill: null, questOverlay: knobs }
  applyQuestOverlayKnobs('fight', other)
  assert.equal(other.questOverlay, undefined)
})
