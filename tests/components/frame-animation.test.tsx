// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  FrameAnimation,
  getSpriteFramePosition,
  type SpriteSheetConfig,
} from '../../src/components/FrameAnimation'

const reactGlobal = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
reactGlobal.IS_REACT_ACT_ENVIRONMENT = true

function mount(element: React.ReactElement) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  act(() => root.render(element))
  return { container, root }
}

function unmount(root: Root, container: HTMLElement) {
  act(() => root.unmount())
  container.remove()
}

describe('FrameAnimation', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.runOnlyPendingTimers()
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  it('renders the first frame and exposes an accessible label', () => {
    const { container, root } = mount(
      <FrameAnimation frames={['🧍', '🏃']} ariaLabel="久留美待机动画" />,
    )

    const animation = container.querySelector('[role="img"]')
    expect(animation?.getAttribute('aria-label')).toBe('久留美待机动画')
    expect(animation?.textContent).toContain('🧍')
    expect(animation?.textContent).not.toContain('🏃')

    unmount(root, container)
  })

  it('advances frame arrays at the requested fps and loops by default', () => {
    const { container, root } = mount(<FrameAnimation frames={['A', 'B', 'C']} fps={10} />)
    const animation = container.querySelector('[role="img"]')

    act(() => vi.advanceTimersByTime(100))
    expect(animation?.textContent).toContain('B')

    act(() => vi.advanceTimersByTime(200))
    expect(animation?.textContent).toContain('A')

    unmount(root, container)
  })

  it('stops on the last frame when loop is disabled', () => {
    const { container, root } = mount(
      <FrameAnimation frames={['A', 'B', 'C']} fps={10} loop={false} />,
    )
    const animation = container.querySelector('[role="img"]')

    act(() => vi.advanceTimersByTime(600))
    expect(animation?.textContent).toContain('C')

    act(() => vi.advanceTimersByTime(500))
    expect(animation?.textContent).toContain('C')

    unmount(root, container)
  })

  it.each([
    { name: 'paused', props: { paused: true } },
    { name: 'reduced motion', props: { reducedMotion: true } },
  ])('does not advance when $name is enabled', ({ props }) => {
    const { container, root } = mount(
      <FrameAnimation frames={['A', 'B']} fps={10} {...props} />,
    )
    const animation = container.querySelector('[role="img"]')

    act(() => vi.advanceTimersByTime(500))
    expect(animation?.textContent).toContain('A')

    unmount(root, container)
  })

  it('computes sprite sheet offsets from frame dimensions and columns', () => {
    const spriteSheet: SpriteSheetConfig = {
      src: '/sprites/hero.png',
      frameWidth: 32,
      frameHeight: 48,
      frameCount: 8,
      columns: 4,
    }

    expect(getSpriteFramePosition(5, spriteSheet)).toEqual({ x: -32, y: -48 })
  })
})



