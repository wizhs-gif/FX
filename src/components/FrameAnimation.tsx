import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import '../styles/frame-animation.css'

export interface SpriteSheetConfig {
  src: string
  frameWidth: number
  frameHeight: number
  frameCount: number
  columns?: number
  responsive?: boolean
}

export interface FrameAnimationProps {
  frames?: ReactNode[]
  spriteSheet?: SpriteSheetConfig
  fps?: number
  loop?: boolean
  paused?: boolean
  reducedMotion?: boolean
  ariaLabel?: string
  className?: string
  style?: CSSProperties
  onComplete?: () => void
  staticFrame?: number
}

const DEFAULT_PLACEHOLDER = '◆'

function getFrameCount(frames: ReactNode[] | undefined, spriteSheet: SpriteSheetConfig | undefined) {
  if (frames && frames.length > 0) return frames.length
  if (spriteSheet && spriteSheet.frameCount > 0) return Math.floor(spriteSheet.frameCount)
  return 1
}

export function getSpriteFramePosition(frameIndex: number, spriteSheet: SpriteSheetConfig) {
  const frameCount = Math.max(1, Math.floor(spriteSheet.frameCount))
  const columns = Math.max(1, Math.floor(spriteSheet.columns ?? frameCount))
  const safeIndex = Math.min(Math.max(0, Math.floor(frameIndex)), frameCount - 1)
  return {
    x: -(safeIndex % columns) * spriteSheet.frameWidth,
    y: -Math.floor(safeIndex / columns) * spriteSheet.frameHeight,
  }
}

export function FrameAnimation({
  frames,
  spriteSheet,
  fps = 8,
  loop = true,
  paused = false,
  reducedMotion = false,
  ariaLabel = '帧动画',
  className = '',
  style,
  onComplete,
  staticFrame = 0,
}: FrameAnimationProps) {
  const frameCount = getFrameCount(frames, spriteSheet)
  const safeFps = Number.isFinite(fps) && fps > 0 ? fps : 0
  const [frameIndex, setFrameIndex] = useState(0)
  const frameIndexRef = useRef(0)
  const completedRef = useRef(false)
  const onCompleteRef = useRef(onComplete)

  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])

  useEffect(() => {
    const nextIndex = Math.min(frameIndexRef.current, frameCount - 1)
    frameIndexRef.current = nextIndex
    setFrameIndex(nextIndex)
    completedRef.current = false
  }, [frameCount])

  useEffect(() => {
    if (paused || reducedMotion || frameCount <= 1 || safeFps === 0) return undefined

    const timer = window.setInterval(() => {
      const currentIndex = frameIndexRef.current
      if (currentIndex >= frameCount - 1) {
        if (!loop) {
          if (!completedRef.current) {
            completedRef.current = true
            onCompleteRef.current?.()
          }
          return
        }

        completedRef.current = false
        frameIndexRef.current = 0
        setFrameIndex(0)
        return
      }

      const nextIndex = currentIndex + 1
      frameIndexRef.current = nextIndex
      setFrameIndex(nextIndex)
    }, 1000 / safeFps)

    return () => window.clearInterval(timer)
  }, [frameCount, loop, paused, reducedMotion, safeFps])

  const currentIndex = reducedMotion ? Math.min(Math.max(0, Math.floor(staticFrame)), frameCount - 1) : Math.min(frameIndex, frameCount - 1)
  const animationClassName = ['frame-animation', className].filter(Boolean).join(' ')

  let visual: ReactNode
  if (frames && frames.length > 0) {
    visual = <span className="frame-animation__frame" aria-hidden="true">{frames[currentIndex % frames.length]}</span>
  } else if (spriteSheet) {
    const position = getSpriteFramePosition(currentIndex, spriteSheet)
    const columns = Math.max(1, Math.floor(spriteSheet.columns ?? spriteSheet.frameCount))
    const rows = Math.max(1, Math.ceil(spriteSheet.frameCount / columns))
    visual = (
      <span
        className="frame-animation__sprite"
        aria-hidden="true"
        style={{
          width: spriteSheet.responsive ? '100%' : spriteSheet.frameWidth,
          height: spriteSheet.responsive ? '100%' : spriteSheet.frameHeight,
          backgroundImage: `url(${JSON.stringify(spriteSheet.src)})`,
          backgroundPosition: spriteSheet.responsive ? `${columns > 1 ? (currentIndex % columns) * 100 / (columns - 1) : 0}% ${rows > 1 ? Math.floor(currentIndex / columns) * 100 / (rows - 1) : 0}%` : `${position.x}px ${position.y}px`,
          backgroundSize: spriteSheet.responsive ? `${columns * 100}% ${rows * 100}%` : `${columns * spriteSheet.frameWidth}px ${rows * spriteSheet.frameHeight}px`,
        }}
      />
    )
  } else {
    visual = <span className="frame-animation__placeholder" aria-hidden="true">{DEFAULT_PLACEHOLDER}</span>
  }

  return (
    <span
      className={animationClassName}
      role="img"
      aria-label={ariaLabel}
      data-frame-index={currentIndex}
      data-paused={paused || reducedMotion ? 'true' : 'false'}
      style={style}
    >
      {visual}
    </span>
  )
}
