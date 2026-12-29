export const themeKey = 'devintel.appearance'

export function getTheme(browser) {
  try {
    return browser.localStorage.getItem(themeKey) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

export function applyTheme(browser, theme) {
  browser.document.documentElement.dataset.theme = theme
  try {
    browser.localStorage.setItem(themeKey, theme)
  } catch {
    // Private browsing may allow a session-only switch.
  }
}
