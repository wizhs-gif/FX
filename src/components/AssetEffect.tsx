import { ASSET_MANIFEST, getAssetPath } from '../assets/manifest';
import { FrameAnimation } from './FrameAnimation';

export type EffectAsset = 'market.effect.pricePulse' | 'market.effect.volumeBurst' | 'market.effect.liquidationFlash' | 'settlement.effect.success' | 'settlement.effect.failure' | 'settlement.effect.debtWarning' | 'settlement.effect.rewardParticles';

/** Sprites are horizontal strips, not animated WebP files. Clip and scale one cell. */
export function AssetEffect({ asset, paused = false, reducedMotion = false, loop = false, className = '' }: {
  asset: EffectAsset; paused?: boolean; reducedMotion?: boolean; loop?: boolean; className?: string;
}) {
  const config = ASSET_MANIFEST[asset];
  return <span className={`asset-effect ${className}`} data-asset-effect={asset} aria-hidden="true" style={{ aspectRatio: `${config.size[0]} / ${config.size[1]}` }}>
    <FrameAnimation key={asset} spriteSheet={{ src: getAssetPath(asset), frameWidth: config.size[0], frameHeight: config.size[1], frameCount: config.frames, responsive: true }} fps={12} loop={loop} paused={paused} reducedMotion={reducedMotion} staticFrame={Math.floor((config.frames - 1) / 2)} ariaLabel="装饰特效" />
  </span>;
}
