import { useState } from 'react'
import { Keyboard, Link, Trash2 } from 'lucide-react'
import { sanitizeWebhookPath, triggerSubtitle, triggerTitle, webhookUrl } from '../domain/reactions'
import type { TriggerConfig } from '../types'
import { ConfirmDeleteDialog } from './ConfirmDeleteDialog'

interface TriggerManagerProps {
  overlayUrl: string
  selectedTrigger: TriggerConfig | null
  triggers: TriggerConfig[]
  recording: boolean
  recordingPreview: string
  addHotkey: () => void
  addWebhook: () => void
  removeTrigger: (triggerId: string) => void
  selectTrigger: (triggerId: string) => void
  startRecording: () => void
  updateTrigger: (triggerId: string, updater: (trigger: TriggerConfig) => TriggerConfig) => void
}

export function TriggerManager({
  overlayUrl,
  selectedTrigger,
  triggers,
  recording,
  recordingPreview,
  addHotkey,
  addWebhook,
  removeTrigger,
  selectTrigger,
  startRecording,
  updateTrigger,
}: TriggerManagerProps) {
  const [deleteOpen, setDeleteOpen] = useState(false)
  const update = (updater: (trigger: TriggerConfig) => TriggerConfig) => {
    if (!selectedTrigger) return
    updateTrigger(selectedTrigger.id, updater)
  }

  return (
    <section className="resource-area">
      <div className="resource-list">
        <div className="section-title">
          <div className="title-with-tag">
            <h3>触发条件</h3>
            <span className="count-tag">{triggers.length}</span>
          </div>
          <div className="inline-actions">
            <button onClick={addHotkey}>
              <Keyboard size={17} />
              快捷键
            </button>
            <button onClick={addWebhook}>
              <Link size={17} />
              Webhook
            </button>
          </div>
        </div>
        {triggers.length === 0 ? (
          <div className="empty-state">还没有触发条件。</div>
        ) : (
          triggers.map((trigger) => (
            <button className={`resource-row ${selectedTrigger?.id === trigger.id ? 'selected' : ''}`} key={trigger.id} onClick={() => selectTrigger(trigger.id)}>
              <span>{triggerTitle(trigger)}</span>
              <small>{triggerSubtitle(trigger)}</small>
            </button>
          ))
        )}
      </div>

      {selectedTrigger ? (
        <div className="resource-editor">
          <div className="section-title">
            <h3>触发配置</h3>
            <button className="danger" onClick={() => setDeleteOpen(true)}>
              <Trash2 size={17} />
              删除
            </button>
          </div>
          <ConfirmDeleteDialog
            open={deleteOpen}
            title="删除触发条件"
            targetName={triggerTitle(selectedTrigger)}
            onOpenChange={setDeleteOpen}
            onConfirm={() => {
              removeTrigger(selectedTrigger.id)
              setDeleteOpen(false)
            }}
          />
          <label>
            名称
            <input value={selectedTrigger.name} onChange={(event) => update((trigger) => ({ ...trigger, name: event.target.value }))} />
          </label>
          <label className="toggle-line">
            <input type="checkbox" checked={selectedTrigger.enabled} onChange={(event) => update((trigger) => ({ ...trigger, enabled: event.target.checked }))} />
            启用触发条件
          </label>
          {selectedTrigger.type === 'hotkey' ? (
            <>
              <div className="hotkey-capture">
                <Keyboard size={19} />
                <strong>{recording ? (recordingPreview ? `${recordingPreview} ...` : '按下触发快捷键') : triggerSubtitle(selectedTrigger)}</strong>
              </div>
              <button className="primary-action" onClick={startRecording}>
                <Keyboard size={17} />
                录制快捷键
              </button>
            </>
          ) : (
            <>
              <label>
                Webhook 路径
                <input value={selectedTrigger.path} onChange={(event) => update((trigger) => (trigger.type === 'webhook' ? { ...trigger, path: sanitizeWebhookPath(event.target.value) } : trigger))} />
              </label>
              <label>
                请求地址
                <input readOnly value={webhookUrl(overlayUrl, selectedTrigger)} />
              </label>
            </>
          )}
        </div>
      ) : (
        <div className="resource-editor empty-state">选择一个触发条件查看配置。</div>
      )}
    </section>
  )
}
