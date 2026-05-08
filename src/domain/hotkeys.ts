const modifierOrder = ['Ctrl', 'Alt', 'Shift', 'Meta']

function normalizeKey(event: KeyboardEvent): string {
  if (event.key === ' ') return 'Space'
  if (event.key === 'Control') return 'Ctrl'
  if (event.key === 'Escape') return 'Esc'
  if (event.key.length === 1) return event.key.toUpperCase()
  return event.key.replace('Arrow', '')
}

export function composeHotkey(event: KeyboardEvent): string[] {
  const keys = new Set<string>()
  if (event.ctrlKey) keys.add('Ctrl')
  if (event.altKey) keys.add('Alt')
  if (event.shiftKey) keys.add('Shift')
  if (event.metaKey) keys.add('Meta')

  const main = normalizeKey(event)
  if (!modifierOrder.includes(main)) keys.add(main)

  return [...modifierOrder.filter((key) => keys.has(key)), ...[...keys].filter((key) => !modifierOrder.includes(key))]
}

export function mainKeyFromEvent(event: KeyboardEvent): string | null {
  const key = normalizeKey(event)
  return modifierOrder.includes(key) ? null : key
}
