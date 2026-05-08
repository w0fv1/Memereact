import * as Dialog from '@radix-ui/react-dialog'
import { FilePlus2, X } from 'lucide-react'
import { reactionWizardSteps, triggerTitle, type ReactionWizardStep } from '../domain/reactions'
import type { Binding, MediaItem, TriggerConfig } from '../types'
import { MediaEditor } from './MediaEditor'
import { TriggerManager } from './TriggerManager'

interface ReactionWizardDialogProps {
  draft: Binding | null
  media: MediaItem | null
  overlayUrl: string
  open: boolean
  recording: boolean
  recordingPreview: string
  selectedTrigger: TriggerConfig | null
  step: ReactionWizardStep
  addHotkey: () => void
  addWebhook: () => void
  finish: () => void
  importMedia: () => void
  removeMedia: (mediaId: string) => void
  removeTrigger: (triggerId: string) => void
  setDraftMediaId: (mediaId: string | null) => void
  setDraftTriggerId: (triggerId: string) => void
  setOpen: (open: boolean) => void
  setStep: (step: ReactionWizardStep) => void
  startRecording: () => void
  updateDraft: (updater: (current: Binding) => Binding) => void
  updateDraftTrigger: (triggerId: string, updater: (trigger: TriggerConfig) => TriggerConfig) => void
  updateMedia: (mediaId: string, updater: (item: MediaItem) => MediaItem) => void
}

export function ReactionWizardDialog({
  draft,
  media,
  overlayUrl,
  open,
  recording,
  recordingPreview,
  selectedTrigger,
  step,
  addHotkey,
  addWebhook,
  finish,
  importMedia,
  removeMedia,
  removeTrigger,
  setDraftMediaId,
  setDraftTriggerId,
  setOpen,
  setStep,
  startRecording,
  updateDraft,
  updateDraftTrigger,
  updateMedia,
}: ReactionWizardDialogProps) {
  if (!draft) return null

  const stepIndex = reactionWizardSteps.indexOf(step)
  const goPrevious = () => setStep(reactionWizardSteps[Math.max(0, stepIndex - 1)])
  const goNext = () => {
    setStep(reactionWizardSteps[Math.min(reactionWizardSteps.length - 1, stepIndex + 1)])
  }
  const canGoNext = step !== 'name' || draft.name.trim().length > 0

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="wizard-dialog">
          <div className="dialog-head">
            <Dialog.Title>创建反应</Dialog.Title>
            <Dialog.Description className="sr-only">按步骤创建反应、触发条件、媒体和反应配置。</Dialog.Description>
            <Dialog.Close asChild>
              <button className="icon-button" aria-label="关闭创建反应">
                <X size={18} />
              </button>
            </Dialog.Close>
          </div>

          <div className="wizard-body">
            <div className="wizard-steps">
              <button className={step === 'name' ? 'selected' : ''} onClick={() => setStep('name')}>
                名称
              </button>
              <button className={step === 'triggers' ? 'selected' : ''} onClick={() => setStep('triggers')}>
                触发条件
              </button>
              {draft.triggers.map((trigger) => (
                <button
                  className="subitem"
                  key={trigger.id}
                  onClick={() => {
                    setDraftTriggerId(trigger.id)
                    setStep('triggers')
                  }}
                >
                  {triggerTitle(trigger)}
                </button>
              ))}
              <button className={step === 'media' ? 'selected' : ''} onClick={() => setStep('media')}>
                媒体
              </button>
              {draft.media_items.map((item) => (
                <button
                  className="subitem"
                  key={item.id}
                  onClick={() => {
                    setDraftMediaId(item.id)
                    setStep('media')
                  }}
                >
                  {item.name}
                </button>
              ))}
              <button className={step === 'reaction-config' ? 'selected' : ''} onClick={() => setStep('reaction-config')}>
                反应配置
              </button>
            </div>

            <div className="wizard-content">
              {step === 'name' && (
                <section className="wizard-panel">
                  <label>
                    反应名称
                    <input value={draft.name} onChange={(event) => updateDraft((current) => ({ ...current, name: event.target.value }))} />
                  </label>
                </section>
              )}

              {step === 'triggers' && (
                <section className="wizard-panel">
                  <TriggerManager
                    overlayUrl={overlayUrl}
                    selectedTrigger={selectedTrigger}
                    triggers={draft.triggers}
                    recording={recording}
                    recordingPreview={recordingPreview}
                    addHotkey={addHotkey}
                    addWebhook={addWebhook}
                    removeTrigger={removeTrigger}
                    selectTrigger={setDraftTriggerId}
                    startRecording={startRecording}
                    updateTrigger={updateDraftTrigger}
                  />
                </section>
              )}

              {step === 'media' && (
                <section className="wizard-panel">
                  <div className="media-area wizard-media-area">
                    <div className="media-list">
                      <div className="section-title">
                        <div className="title-with-tag">
                          <h3>媒体</h3>
                          <span className="count-tag">{draft.media_items.length}</span>
                        </div>
                        <button onClick={importMedia}>
                          <FilePlus2 size={17} />
                          添加媒体
                        </button>
                      </div>
                      {draft.media_items.length === 0 ? (
                        <div className="empty-state">可先跳过媒体，之后仍可在反应详情中添加。</div>
                      ) : (
                        draft.media_items.map((item) => (
                          <button className={`media-row ${media?.id === item.id ? 'selected' : ''}`} key={item.id} onClick={() => setDraftMediaId(item.id)}>
                            <span>{item.name}</span>
                            <small>{item.type}</small>
                          </button>
                        ))
                      )}
                    </div>
                    <MediaEditor item={media} updateMedia={updateMedia} removeMedia={removeMedia} />
                  </div>
                </section>
              )}

              {step === 'reaction-config' && (
                <section className="wizard-panel">
                  <div className="config-grid wizard-config-grid">
                    <label>
                      播放策略
                      <select value={draft.play_mode} onChange={(event) => updateDraft((current) => ({ ...current, play_mode: event.target.value as Binding['play_mode'] }))}>
                        <option value="parallel">同时播放</option>
                        <option value="sequence">顺序播放</option>
                      </select>
                    </label>
                    <label>
                      重复触发
                      <select value={draft.retrigger_policy} onChange={(event) => updateDraft((current) => ({ ...current, retrigger_policy: event.target.value as Binding['retrigger_policy'] }))}>
                        <option value="overlay">叠加新实例</option>
                        <option value="restart">停止旧实例后重新播放</option>
                        <option value="ignore">正在播放时忽略</option>
                        <option value="queue">正在播放时排队</option>
                      </select>
                    </label>
                    <label>
                      冷却时间 ms
                      <input type="number" min={0} value={draft.cooldown_ms} onChange={(event) => updateDraft((current) => ({ ...current, cooldown_ms: Number(event.target.value) }))} />
                    </label>
                    <label>
                      最大实例
                      <input type="number" min={1} value={draft.max_instances} onChange={(event) => updateDraft((current) => ({ ...current, max_instances: Number(event.target.value) }))} />
                    </label>
                    <label className="toggle-line">
                      <input type="checkbox" checked={draft.enabled} onChange={(event) => updateDraft((current) => ({ ...current, enabled: event.target.checked }))} />
                      启用反应
                    </label>
                  </div>
                </section>
              )}
            </div>
          </div>

          <div className="wizard-footer">
            <button disabled={stepIndex === 0} onClick={goPrevious}>
              上一步
            </button>
            {step === 'reaction-config' ? (
              <button className="primary-action" onClick={finish}>
                创建反应
              </button>
            ) : (
              <>
                {step === 'triggers' && (
                  <>
                    <button onClick={addHotkey}>继续创建快捷键</button>
                    <button onClick={addWebhook}>继续创建 Webhook</button>
                  </>
                )}
                {step === 'media' && <button onClick={importMedia}>继续添加媒体</button>}
                <button className="primary-action" disabled={!canGoNext} onClick={goNext}>
                  下一步
                </button>
              </>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
