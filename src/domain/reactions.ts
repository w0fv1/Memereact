import { createBinding } from '../api'
import type { Binding, ProjectSnapshot, TriggerConfig } from '../types'

export const reactionWizardSteps = ['name', 'triggers', 'media', 'reaction-config'] as const

export type ReactionWizardStep = (typeof reactionWizardSteps)[number]
export type RecordingTarget = 'reaction-wizard' | 'trigger-editor'

export function formatStatus(snapshot: ProjectSnapshot | null) {
  const state = snapshot?.hook_status.state ?? 'stopped'
  if (state === 'running') return 'Hook 运行中'
  if (state === 'failed') return `Hook 异常：${snapshot?.hook_status.message ?? '未知错误'}`
  return 'Hook 未运行'
}

export function createReactionDraft(): Binding {
  const draft = createBinding(['F13'])
  return {
    ...draft,
    name: '新反应',
    triggers: [],
    media_items: [],
  }
}

export function createHotkeyTrigger(keys: string[]) {
  const mainKey = keys[keys.length - 1] ?? ''
  return {
    id: `trigger_${crypto.randomUUID()}`,
    type: 'hotkey' as const,
    name: '快捷键触发',
    enabled: true,
    keys,
    main_key: mainKey,
    trigger_on: 'keydown' as const,
  }
}

export function createWebhookTrigger() {
  const token = crypto.randomUUID().replaceAll('-', '').slice(0, 12)
  return {
    id: `trigger_${crypto.randomUUID()}`,
    type: 'webhook' as const,
    name: 'Webhook 触发',
    enabled: true,
    path: token,
  }
}

export function triggerTitle(trigger: TriggerConfig) {
  return trigger.name.trim() || (trigger.type === 'hotkey' ? '快捷键触发' : 'Webhook 触发')
}

export function triggerSubtitle(trigger: TriggerConfig) {
  if (trigger.type === 'hotkey') return trigger.keys.length > 0 ? trigger.keys.join('+') : '尚未录制'
  return trigger.path || '尚未配置'
}

export function webhookUrl(overlayUrl: string, trigger: Extract<TriggerConfig, { type: 'webhook' }>) {
  const origin = new URL(overlayUrl).origin
  return `${origin}/webhook/default/${trigger.path}`
}

export function sanitizeWebhookPath(value: string) {
  return value.replace(/[^a-zA-Z0-9_-]/g, '')
}
