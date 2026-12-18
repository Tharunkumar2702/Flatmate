import { Capacitor, SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core'

export type Platform = 'ios' | 'android' | 'web'

/**
 * Platform is used only for fit: insets, gesture zones, keyboard, and system-bar icons.
 * Brand, flows, copy, and features are identical everywhere.
 */
function detectPlatform(): Platform {
  const native = Capacitor.getPlatform()
  if (native === 'ios' || native === 'android') return native
  const ua = window.navigator.userAgent
  if (/android/i.test(ua)) return 'android'
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios'
  return 'web'
}

export const platform: Platform = detectPlatform()

const KEYBOARD_INPUT_TYPES = new Set([
  'text',
  'search',
  'email',
  'password',
  'tel',
  'url',
  'number',
])

function opensKeyboard(el: Element | null): boolean {
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled
  if (el instanceof HTMLInputElement) {
    return KEYBOARD_INPUT_TYPES.has(el.type) && !el.readOnly && !el.disabled
  }
  return el instanceof HTMLElement && el.isContentEditable
}

export function initPlatformFit(): void {
  const root = document.documentElement
  root.dataset.platform = platform
  if (platform === 'web') return

  // Android resizes the window for the keyboard, which would lift the floating tab bar
  // above it. Hide the bar while a text field has focus instead.
  let frame = 0
  const sync = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      if (opensKeyboard(document.activeElement)) root.dataset.keyboard = 'open'
      else delete root.dataset.keyboard
    })
  }
  document.addEventListener('focusin', sync)
  document.addEventListener('focusout', sync)
}

/** Light status-bar icons over the dark match and call screens, dark icons elsewhere. */
export function setSystemBarsOnDark(onDark: boolean): void {
  if (!Capacitor.isNativePlatform()) return
  SystemBars.setStyle({
    style: onDark ? SystemBarsStyle.Dark : SystemBarsStyle.Light,
    bar: SystemBarType.StatusBar,
  }).catch(() => {
    // Older shells without the SystemBars core plugin keep their default icons.
  })
}
