import { publicAssetUrl } from './publicUrl';

/**
 * Replaceable visual and audio resource slots.
 *
 * Runtime files are served from the Vite public root, so the paths below map to
 * `public/assets/...` when real files are added. Keeping the slots in one place
 * lets the UI replace artwork without changing game logic or component markup.
 */

export type AssetKind = 'image' | 'sprite' | 'audio' | 'font'
export type AssetFormat = 'svg' | 'png' | 'webp' | 'woff2' | 'ogg' | 'wav'
export type PlaceholderKind =
  | 'css-portrait'
  | 'css-avatar'
  | 'text-symbol'
  | 'css-icon'
  | 'css-texture'
  | 'css-overlay'
  | 'css-glow'
  | 'css-marker'
  | 'css-flash'
  | 'css-particles'
  | 'silent'
  | 'system-font'

export interface AssetEntry {
  readonly kind: AssetKind
  readonly format: AssetFormat
  readonly path: string
  readonly size: readonly [width: number, height: number] | null
  readonly frames: number
  readonly placeholder: PlaceholderKind
}

export const ASSET_MANIFEST = {
  'character.jiurumi.full': {
    kind: 'image',
    format: 'png',
    path: '/assets/characters/jiurumi/kurumi-base.png',
    size: [512, 448],
    frames: 1,
    placeholder: 'css-portrait',
  },
  'character.jiurumi.avatar': {
    kind: 'image',
    format: 'png',
    path: '/assets/characters/jiurumi/kurumi-calm.png',
    size: [512, 448],
    frames: 1,
    placeholder: 'css-portrait',
  },
  'character.jiurumi.silhouette': {
    kind: 'image',
    format: 'webp',
    path: '/assets/characters/jiurumi/silhouette.webp',
    size: [768, 1024],
    frames: 1,
    placeholder: 'css-portrait',
  },

  'expression.jiurumi.neutral': {
    kind: 'image',
    format: 'png',
    path: '/assets/characters/jiurumi/kurumi-calm.png',
    size: [512, 448],
    frames: 1,
    placeholder: 'css-portrait',
  },
  'expression.jiurumi.focused': {
    kind: 'image',
    format: 'png',
    path: '/assets/characters/jiurumi/kurumi-determined.png',
    size: [512, 448],
    frames: 1,
    placeholder: 'css-portrait',
  },
  'expression.jiurumi.tense': {
    kind: 'image',
    format: 'png',
    path: '/assets/characters/jiurumi/kurumi-nervous.png',
    size: [512, 448],
    frames: 1,
    placeholder: 'css-portrait',
  },
  'expression.jiurumi.relieved': {
    kind: 'image',
    format: 'png',
    path: '/assets/characters/jiurumi/kurumi-calm.png',
    size: [512, 448],
    frames: 1,
    placeholder: 'css-portrait',
  },
  'expression.jiurumi.panic': {
    kind: 'image',
    format: 'png',
    path: '/assets/characters/jiurumi/kurumi-panic.png',
    size: [512, 448],
    frames: 1,
    placeholder: 'css-portrait',
  },
  'expression.jiurumi.exhausted': {
    kind: 'image',
    format: 'png',
    path: '/assets/characters/jiurumi/kurumi-exhausted.png',
    size: [512, 448],
    frames: 1,
    placeholder: 'css-portrait',
  },
  'expression.jiurumi.victory': {
    kind: 'image',
    format: 'png',
    path: '/assets/characters/jiurumi/kurumi-profit.png',
    size: [512, 448],
    frames: 1,
    placeholder: 'css-portrait',
  },
  'expression.jiurumi.defeat': {
    kind: 'image',
    format: 'png',
    path: '/assets/characters/jiurumi/kurumi-exhausted.png',
    size: [512, 448],
    frames: 1,
    placeholder: 'css-portrait',
  },

  'currency.btc': {
    kind: 'image',
    format: 'svg',
    path: '/assets/currency/btc.svg',
    size: [96, 96],
    frames: 1,
    placeholder: 'text-symbol',
  },
  'currency.eth': {
    kind: 'image',
    format: 'svg',
    path: '/assets/currency/eth.svg',
    size: [96, 96],
    frames: 1,
    placeholder: 'text-symbol',
  },
  'currency.sol': {
    kind: 'image',
    format: 'svg',
    path: '/assets/currency/sol.svg',
    size: [96, 96],
    frames: 1,
    placeholder: 'text-symbol',
  },
  'currency.doge': {
    kind: 'image',
    format: 'svg',
    path: '/assets/currency/doge.svg',
    size: [96, 96],
    frames: 1,
    placeholder: 'text-symbol',
  },
  'currency.shib': {
    kind: 'image',
    format: 'svg',
    path: '/assets/currency/shib.svg',
    size: [96, 96],
    frames: 1,
    placeholder: 'text-symbol',
  },
  'currency.pepe': {
    kind: 'image',
    format: 'svg',
    path: '/assets/currency/pepe.svg',
    size: [96, 96],
    frames: 1,
    placeholder: 'text-symbol',
  },

  'ui.logo.mark': {
    kind: 'image',
    format: 'svg',
    path: '/assets/ui/logo-mark.svg',
    size: [128, 128],
    frames: 1,
    placeholder: 'css-icon',
  },
  'ui.icon.caretUp': {
    kind: 'image',
    format: 'svg',
    path: '/assets/ui/icons/caret-up.svg',
    size: [24, 24],
    frames: 1,
    placeholder: 'css-icon',
  },
  'ui.icon.caretDown': {
    kind: 'image',
    format: 'svg',
    path: '/assets/ui/icons/caret-down.svg',
    size: [24, 24],
    frames: 1,
    placeholder: 'css-icon',
  },
  'ui.icon.close': {
    kind: 'image',
    format: 'svg',
    path: '/assets/ui/icons/close.svg',
    size: [24, 24],
    frames: 1,
    placeholder: 'css-icon',
  },
  'ui.icon.plus': {
    kind: 'image',
    format: 'svg',
    path: '/assets/ui/icons/plus.svg',
    size: [24, 24],
    frames: 1,
    placeholder: 'css-icon',
  },
  'ui.icon.warning': {
    kind: 'image',
    format: 'svg',
    path: '/assets/ui/icons/warning.svg',
    size: [24, 24],
    frames: 1,
    placeholder: 'css-icon',
  },
  'ui.icon.lock': {
    kind: 'image',
    format: 'svg',
    path: '/assets/ui/icons/lock.svg',
    size: [24, 24],
    frames: 1,
    placeholder: 'css-icon',
  },
  'ui.icon.play': {
    kind: 'image',
    format: 'svg',
    path: '/assets/ui/icons/play.svg',
    size: [24, 24],
    frames: 1,
    placeholder: 'css-icon',
  },
  'ui.icon.sound': {
    kind: 'image',
    format: 'svg',
    path: '/assets/ui/icons/sound.svg',
    size: [24, 24],
    frames: 1,
    placeholder: 'css-icon',
  },
  'ui.icon.mute': {
    kind: 'image',
    format: 'svg',
    path: '/assets/ui/icons/mute.svg',
    size: [24, 24],
    frames: 1,
    placeholder: 'css-icon',
  },
  'ui.icon.reset': {
    kind: 'image',
    format: 'svg',
    path: '/assets/ui/icons/reset.svg',
    size: [24, 24],
    frames: 1,
    placeholder: 'css-icon',
  },
  'ui.icon.pause': {
    kind: 'image',
    format: 'svg',
    path: '/assets/ui/icons/pause.svg',
    size: [24, 24],
    frames: 1,
    placeholder: 'css-icon',
  },
  'ui.texture.panel': {
    kind: 'image',
    format: 'webp',
    path: '/assets/ui/textures/panel-pink.webp',
    size: [512, 512],
    frames: 1,
    placeholder: 'css-texture',
  },
  'ui.overlay.scanlines': {
    kind: 'image',
    format: 'png',
    path: '/assets/ui/overlays/scanlines.png',
    size: [1024, 1024],
    frames: 1,
    placeholder: 'css-overlay',
  },

  'market.effect.pricePulse': {
    kind: 'sprite',
    format: 'webp',
    path: '/assets/market/effects/price-pulse.webp',
    size: [128, 128],
    frames: 8,
    placeholder: 'css-glow',
  },
  'market.effect.volumeBurst': {
    kind: 'sprite',
    format: 'webp',
    path: '/assets/market/effects/volume-burst.webp',
    size: [256, 256],
    frames: 12,
    placeholder: 'css-particles',
  },
  'market.effect.orderMarker': {
    kind: 'image',
    format: 'svg',
    path: '/assets/market/effects/order-marker.svg',
    size: [64, 64],
    frames: 1,
    placeholder: 'css-marker',
  },
  'market.effect.liquidationFlash': {
    kind: 'sprite',
    format: 'webp',
    path: '/assets/market/effects/liquidation-flash.webp',
    size: [768, 432],
    frames: 6,
    placeholder: 'css-flash',
  },
  'market.effect.chartGlow': {
    kind: 'image',
    format: 'png',
    path: '/assets/market/effects/chart-glow.png',
    size: [580, 220],
    frames: 1,
    placeholder: 'css-glow',
  },

  'settlement.effect.success': {
    kind: 'sprite',
    format: 'webp',
    path: '/assets/settlement/effects/success.webp',
    size: [768, 512],
    frames: 12,
    placeholder: 'css-particles',
  },
  'settlement.effect.failure': {
    kind: 'sprite',
    format: 'webp',
    path: '/assets/settlement/effects/failure.webp',
    size: [768, 512],
    frames: 10,
    placeholder: 'css-flash',
  },
  'settlement.effect.debtWarning': {
    kind: 'sprite',
    format: 'webp',
    path: '/assets/settlement/effects/debt-warning.webp',
    size: [512, 256],
    frames: 6,
    placeholder: 'css-glow',
  },
  'settlement.effect.dayStamp': {
    kind: 'image',
    format: 'svg',
    path: '/assets/settlement/effects/day-stamp.svg',
    size: [640, 256],
    frames: 1,
    placeholder: 'css-texture',
  },
  'settlement.effect.rewardParticles': {
    kind: 'sprite',
    format: 'webp',
    path: '/assets/settlement/effects/reward-particles.webp',
    size: [256, 256],
    frames: 10,
    placeholder: 'css-particles',
  },

  'audio.music.title': {
    kind: 'audio',
    format: 'ogg',
    path: '/assets/audio/music/title.ogg',
    size: null,
    frames: 1,
    placeholder: 'silent',
  },
  'audio.music.trading': {
    kind: 'audio',
    format: 'ogg',
    path: '/assets/audio/music/trading.ogg',
    size: null,
    frames: 1,
    placeholder: 'silent',
  },
  'audio.music.settlement': {
    kind: 'audio',
    format: 'ogg',
    path: '/assets/audio/music/settlement.ogg',
    size: null,
    frames: 1,
    placeholder: 'silent',
  },
  'audio.music.defeat': {
    kind: 'audio',
    format: 'ogg',
    path: '/assets/audio/music/defeat.ogg',
    size: null,
    frames: 1,
    placeholder: 'silent',
  },
  'audio.sfx.tick': {
    kind: 'audio',
    format: 'wav',
    path: '/assets/audio/sfx/tick.wav',
    size: null,
    frames: 1,
    placeholder: 'silent',
  },
  'audio.sfx.orderOpen': {
    kind: 'audio',
    format: 'wav',
    path: '/assets/audio/sfx/order-open.wav',
    size: null,
    frames: 1,
    placeholder: 'silent',
  },
  'audio.sfx.orderClose': {
    kind: 'audio',
    format: 'wav',
    path: '/assets/audio/sfx/order-close.wav',
    size: null,
    frames: 1,
    placeholder: 'silent',
  },
  'audio.sfx.profit': {
    kind: 'audio',
    format: 'wav',
    path: '/assets/audio/sfx/profit.wav',
    size: null,
    frames: 1,
    placeholder: 'silent',
  },
  'audio.sfx.loss': {
    kind: 'audio',
    format: 'wav',
    path: '/assets/audio/sfx/loss.wav',
    size: null,
    frames: 1,
    placeholder: 'silent',
  },
  'audio.sfx.liquidation': {
    kind: 'audio',
    format: 'wav',
    path: '/assets/audio/sfx/liquidation.wav',
    size: null,
    frames: 1,
    placeholder: 'silent',
  },
  'audio.sfx.debtWarning': {
    kind: 'audio',
    format: 'wav',
    path: '/assets/audio/sfx/debt-warning.wav',
    size: null,
    frames: 1,
    placeholder: 'silent',
  },
  'audio.sfx.button': {
    kind: 'audio',
    format: 'wav',
    path: '/assets/audio/sfx/button.wav',
    size: null,
    frames: 1,
    placeholder: 'silent',
  },
  'audio.sfx.tab': {
    kind: 'audio',
    format: 'wav',
    path: '/assets/audio/sfx/tab.wav',
    size: null,
    frames: 1,
    placeholder: 'silent',
  },
  'audio.sfx.dayStart': {
    kind: 'audio',
    format: 'wav',
    path: '/assets/audio/sfx/day-start.wav',
    size: null,
    frames: 1,
    placeholder: 'silent',
  },

  'font.display': {
    kind: 'font',
    format: 'woff2',
    path: '/assets/fonts/archivo-black-latin.woff2',
    size: null,
    frames: 1,
    placeholder: 'system-font',
  },
  'font.body': {
    kind: 'font',
    format: 'woff2',
    path: '/assets/fonts/source-sans-3-latin.woff2',
    size: null,
    frames: 1,
    placeholder: 'system-font',
  },
  'font.mono': {
    kind: 'font',
    format: 'woff2',
    path: '/assets/fonts/ibm-plex-mono-latin.woff2',
    size: null,
    frames: 1,
    placeholder: 'system-font',
  },
} as const satisfies Record<string, AssetEntry>

export type AssetKey = keyof typeof ASSET_MANIFEST

export function getAssetPath(key: AssetKey): string {
  return publicAssetUrl(ASSET_MANIFEST[key].path)
}
