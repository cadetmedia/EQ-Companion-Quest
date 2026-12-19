import type { OverlayKind } from './types'

/** Epic Tracker always keeps its own appearance, even while the other overlays are synced. */
export const usesOwnOverlayAppearance = (kind?: OverlayKind): boolean => kind === 'epic'
