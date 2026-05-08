import { useCallback, useEffect, useMemo, useState } from 'react'
import * as Toast from '@radix-ui/react-toast'
import { Activity, Copy, Eye, FilePlus2, Play, Plus, Save, Square } from 'lucide-react'
import { ConfirmDeleteDialog } from './components/ConfirmDeleteDialog'
import { EditReactionDialog } from './components/EditReactionDialog'
import { GlobalSettingsDialog } from './components/GlobalSettingsDialog'
import { MediaEditor } from './components/MediaEditor'
import { ReactionWizardDialog } from './components/ReactionWizardDialog'
import { TriggerManager } from './components/TriggerManager'
import {
  createHotkeyTrigger,
  createReactionDraft,
  createWebhookTrigger,
  formatStatus,
  type ReactionWizardStep,
  type RecordingTarget,
} from './domain/reactions'
import { composeHotkey, mainKeyFromEvent } from './domain/hotkeys'
import {
  loadSnapshot,
  openOverlayPreview,
  pickAndImportMedia,
  saveProject,
  stopAll,
  testBinding,
} from './api'
import type { Binding, MediaItem, ProjectConfig, ProjectSnapshot, TriggerConfig } from './types'
import './App.css'

function App() {
  const [snapshot, setSnapshot] = useState<ProjectSnapshot | null>(null)
  const [project, setProject] = useState<ProjectConfig | null>(null)
  const [selectedBindingId, setSelectedBindingId] = useState<string | null>(null)
  const [selectedMediaId, setSelectedMediaId] = useState<string | null>(null)
  const [selectedTriggerId, setSelectedTriggerId] = useState<string | null>(null)
  const [recordingTarget, setRecordingTarget] = useState<RecordingTarget | null>(null)
  const [recordingPreview, setRecordingPreview] = useState('')
  const [reactionWizardOpen, setReactionWizardOpen] = useState(false)
  const [reactionWizardStep, setReactionWizardStep] = useState<ReactionWizardStep>('name')
  const [reactionDraft, setReactionDraft] = useState<Binding | null>(null)
  const [reactionDraftMediaId, setReactionDraftMediaId] = useState<string | null>(null)
  const [reactionDraftTriggerId, setReactionDraftTriggerId] = useState<string | null>(null)
  const [reactionMenu, setReactionMenu] = useState<{ bindingId: string; x: number; y: number } | null>(null)
  const [editingReactionId, setEditingReactionId] = useState<string | null>(null)
  const [deletingReactionId, setDeletingReactionId] = useState<string | null>(null)
  const [editingReactionName, setEditingReactionName] = useState('')
  const [bootMessage, setBootMessage] = useState('正在启动 Memereact...')
  const [toastOpen, setToastOpen] = useState(false)
  const [toastText, setToastText] = useState('')

  const notify = (text: string) => {
    setToastOpen(false)
    window.setTimeout(() => {
      setToastText(text)
      setToastOpen(true)
    }, 0)
  }

  useEffect(() => {
    loadSnapshot()
      .then((next) => {
        setSnapshot(next)
        setProject(next.project)
        const firstBinding = next.project.bindings[0] ?? null
        setSelectedBindingId(firstBinding?.id ?? null)
        setSelectedTriggerId(firstBinding?.triggers[0]?.id ?? null)
        setBootMessage('就绪')
      })
      .catch((error) => setBootMessage(String(error)))
  }, [])

  const selectedBinding = useMemo(
    () => project?.bindings.find((binding) => binding.id === selectedBindingId) ?? null,
    [project, selectedBindingId],
  )

  const menuBinding = useMemo(
    () => project?.bindings.find((binding) => binding.id === reactionMenu?.bindingId) ?? null,
    [project, reactionMenu],
  )

  const editingReaction = useMemo(
    () => project?.bindings.find((binding) => binding.id === editingReactionId) ?? null,
    [project, editingReactionId],
  )

  const deletingReaction = useMemo(
    () => project?.bindings.find((binding) => binding.id === deletingReactionId) ?? null,
    [project, deletingReactionId],
  )

  const selectedMedia = useMemo(
    () => selectedBinding?.media_items.find((item) => item.id === selectedMediaId) ?? selectedBinding?.media_items[0] ?? null,
    [selectedBinding, selectedMediaId],
  )

  const selectedTrigger = useMemo(
    () => selectedBinding?.triggers.find((trigger) => trigger.id === selectedTriggerId) ?? selectedBinding?.triggers[0] ?? null,
    [selectedBinding, selectedTriggerId],
  )

  const reactionDraftMedia = useMemo(
    () => reactionDraft?.media_items.find((item) => item.id === reactionDraftMediaId) ?? reactionDraft?.media_items[0] ?? null,
    [reactionDraft, reactionDraftMediaId],
  )

  const reactionDraftTrigger = useMemo(
    () => reactionDraft?.triggers.find((trigger) => trigger.id === reactionDraftTriggerId) ?? reactionDraft?.triggers[0] ?? null,
    [reactionDraft, reactionDraftTriggerId],
  )

  const sortedBindings = useMemo(
    () => [...(project?.bindings ?? [])].sort((left, right) => Number(right.enabled) - Number(left.enabled)),
    [project?.bindings],
  )

  const updateProject = useCallback((updater: (current: ProjectConfig) => ProjectConfig) => {
    setProject((current) => (current ? updater(current) : current))
  }, [])

  const updateBinding = useCallback((bindingId: string, updater: (binding: Binding) => Binding) => {
    updateProject((current) => ({
      ...current,
      bindings: current.bindings.map((binding) => (binding.id === bindingId ? updater(binding) : binding)),
    }))
  }, [updateProject])

  const updateMedia = useCallback((bindingId: string, mediaId: string, updater: (item: MediaItem) => MediaItem) => {
    updateBinding(bindingId, (binding) => ({
      ...binding,
      media_items: binding.media_items.map((item) => (item.id === mediaId ? updater(item) : item)),
    }))
  }, [updateBinding])

  const updateTrigger = useCallback((bindingId: string, triggerId: string, updater: (trigger: TriggerConfig) => TriggerConfig) => {
    updateBinding(bindingId, (binding) => ({
      ...binding,
      triggers: binding.triggers.map((trigger) => (trigger.id === triggerId ? updater(trigger) : trigger)),
    }))
  }, [updateBinding])

  useEffect(() => {
    if (!recordingTarget) return

    const onKeyDown = (event: KeyboardEvent) => {
      event.preventDefault()
      event.stopPropagation()

      const mainKey = mainKeyFromEvent(event)
      const keys = composeHotkey(event)
      setRecordingPreview(keys.join('+'))
      if (!mainKey) return

      if (recordingTarget === 'reaction-wizard') {
        setReactionDraft((current) => {
          if (!current) return current
          const selectedDraftTrigger = current.triggers.find((trigger) => trigger.id === reactionDraftTriggerId)
          if (selectedDraftTrigger?.type === 'hotkey') {
            return {
              ...current,
              triggers: current.triggers.map((trigger) =>
                trigger.id === selectedDraftTrigger.id && trigger.type === 'hotkey' ? { ...trigger, keys, main_key: mainKey } : trigger,
              ),
            }
          }
          const trigger = createHotkeyTrigger(keys)
          setReactionDraftTriggerId(trigger.id)
          return { ...current, triggers: [...current.triggers, trigger] }
        })
      }

      if (recordingTarget === 'trigger-editor') {
        const bindingId = selectedBinding?.id
        const triggerId = selectedTrigger?.id
        if (bindingId && triggerId) {
          updateTrigger(bindingId, triggerId, (trigger) =>
            trigger.type === 'hotkey' ? { ...trigger, keys, main_key: mainKey } : trigger,
          )
        }
      }

      setRecordingTarget(null)
      setRecordingPreview('')
      notify(`已录制触发快捷键：${keys.join('+')}`)
    }

    const onBlur = () => {
      setRecordingTarget(null)
      setRecordingPreview('')
      notify('触发快捷键录制已取消')
    }

    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('blur', onBlur)
    }
  }, [reactionDraftTriggerId, recordingTarget, selectedBinding?.id, selectedTrigger?.id, updateTrigger])

  const persist = async () => {
    if (!project) return
    try {
      await saveProject(project)
      notify('配置已保存')
    } catch (error) {
      notify(String(error))
    }
  }

  const addMedia = async () => {
    if (!selectedBinding) return
    try {
      const result = await pickAndImportMedia()
      const items = result.media_items
      if (items.length === 0) return
      const nextProject = project
        ? {
            ...result.project,
            bindings: project.bindings.map((binding) =>
              binding.id === selectedBinding.id ? { ...binding, media_items: [...binding.media_items, ...items] } : binding,
            ),
          }
        : result.project
      setProject(nextProject)
      await saveProject(nextProject)
      setSelectedMediaId(items[0].id)
      notify(`已导入并保存 ${items.length} 个媒体`)
    } catch (error) {
      notify(String(error))
    }
  }

  const openReactionWizard = () => {
    setReactionDraft(createReactionDraft())
    setReactionDraftMediaId(null)
    setReactionDraftTriggerId(null)
    setReactionWizardStep('name')
    setRecordingTarget(null)
    setRecordingPreview('')
    setReactionWizardOpen(true)
  }

  const updateReactionDraft = (updater: (current: Binding) => Binding) => {
    setReactionDraft((current) => (current ? updater(current) : current))
  }

  const updateReactionDraftTrigger = (triggerId: string, updater: (trigger: TriggerConfig) => TriggerConfig) => {
    updateReactionDraft((current) => ({
      ...current,
      triggers: current.triggers.map((trigger) => (trigger.id === triggerId ? updater(trigger) : trigger)),
    }))
  }

  const updateReactionDraftMedia = (mediaId: string, updater: (item: MediaItem) => MediaItem) => {
    updateReactionDraft((current) => ({
      ...current,
      media_items: current.media_items.map((item) => (item.id === mediaId ? updater(item) : item)),
    }))
  }

  const importReactionDraftMedia = async () => {
    if (!reactionDraft) return
    try {
      const result = await pickAndImportMedia()
      const items = result.media_items
      if (items.length === 0) return
      setProject((current) => (current ? { ...current, assets: result.project.assets } : current))
      updateReactionDraft((current) => ({ ...current, media_items: [...current.media_items, ...items] }))
      setReactionDraftMediaId(items[0].id)
      setReactionWizardStep('media')
      notify(`已导入 ${items.length} 个媒体`)
    } catch (error) {
      notify(String(error))
    }
  }

  const finishReactionWizard = async () => {
    if (!project || !reactionDraft) return
    if (reactionDraft.name.trim().length === 0) {
      notify('请输入反应名称')
      setReactionWizardStep('name')
      return
    }
    const nextReaction = { ...reactionDraft, name: reactionDraft.name.trim() }
    const nextProject = { ...project, bindings: [...project.bindings, nextReaction] }
    try {
      setProject(nextProject)
      await saveProject(nextProject)
      setSelectedBindingId(nextReaction.id)
      setSelectedMediaId(nextReaction.media_items[0]?.id ?? null)
      setReactionWizardOpen(false)
      setRecordingTarget(null)
      setRecordingPreview('')
      notify('反应已创建')
    } catch (error) {
      notify(String(error))
    }
  }

  const addSelectedHotkeyTrigger = () => {
    if (!selectedBinding) return
    const trigger = createHotkeyTrigger([])
    updateBinding(selectedBinding.id, (binding) => ({ ...binding, triggers: [...binding.triggers, trigger] }))
    setSelectedTriggerId(trigger.id)
  }

  const addSelectedWebhookTrigger = () => {
    if (!selectedBinding) return
    const trigger = createWebhookTrigger()
    updateBinding(selectedBinding.id, (binding) => ({ ...binding, triggers: [...binding.triggers, trigger] }))
    setSelectedTriggerId(trigger.id)
  }

  const removeSelectedTrigger = (triggerId: string) => {
    if (!selectedBinding) return
    updateBinding(selectedBinding.id, (binding) => ({ ...binding, triggers: binding.triggers.filter((trigger) => trigger.id !== triggerId) }))
    setSelectedTriggerId(selectedBinding.triggers.find((trigger) => trigger.id !== triggerId)?.id ?? null)
  }

  const openReactionEditor = (binding: Binding) => {
    setEditingReactionId(binding.id)
    setEditingReactionName(binding.name)
    setReactionMenu(null)
  }

  const saveReactionName = () => {
    if (!editingReaction) return
    updateBinding(editingReaction.id, (binding) => ({ ...binding, name: editingReactionName.trim() || binding.name }))
    setEditingReactionId(null)
    setEditingReactionName('')
  }

  const removeReaction = (bindingId: string) => {
    setProject((current) => {
      if (!current) return current
      return { ...current, bindings: current.bindings.filter((binding) => binding.id !== bindingId) }
    })
    if (selectedBindingId === bindingId) {
      const nextBinding = project?.bindings.find((binding) => binding.id !== bindingId) ?? null
      setSelectedBindingId(nextBinding?.id ?? null)
      setSelectedMediaId(nextBinding?.media_items[0]?.id ?? null)
      setSelectedTriggerId(nextBinding?.triggers[0]?.id ?? null)
    }
    setDeletingReactionId(null)
    setReactionMenu(null)
  }

  if (!project || !snapshot) {
    return <main className="boot">{bootMessage}</main>
  }

  return (
    <Toast.Provider swipeDirection="right">
      <main className="app-shell" onClick={() => setReactionMenu(null)}>
        <header className="topbar">
          <div className="brand">
            <span className="brand-mark">M</span>
            <div>
              <strong>Memereact</strong>
              <span>{project.name}</span>
            </div>
          </div>
          <div className="overlay-url">
            <span>{snapshot.overlay_url}</span>
            <button
              className="icon-button"
              title="复制 Overlay URL"
              onClick={() => {
                navigator.clipboard.writeText(snapshot.overlay_url)
                notify('Overlay URL 已复制')
              }}
            >
              <Copy size={18} />
            </button>
            <button
              className="icon-button"
              title="打开预览"
              onClick={() => {
                openOverlayPreview(snapshot.overlay_url).catch((error) => notify(String(error)))
              }}
            >
              <Eye size={18} />
            </button>
          </div>
          <div className="status-actions">
            <div className="status-line">
              <Activity size={16} />
              <span>{formatStatus(snapshot)}</span>
            </div>
            <GlobalSettingsDialog project={project} updateProject={updateProject} />
          </div>
        </header>

        <section className="workspace">
          <aside className="binding-pane">
            <div className="pane-head">
              <h1>反应</h1>
              <button className="primary-action" onClick={openReactionWizard}>
                <Plus size={17} />
                添加
              </button>
            </div>

            <div className="binding-list">
              {sortedBindings.map((binding) => (
                <button
                  className={`binding-row ${binding.id === selectedBindingId ? 'selected' : ''}`}
                  key={binding.id}
                  onClick={() => {
                    setSelectedBindingId(binding.id)
                    setSelectedMediaId(binding.media_items[0]?.id ?? null)
                    setSelectedTriggerId(binding.triggers[0]?.id ?? null)
                    setReactionMenu(null)
                  }}
                  onContextMenu={(event) => {
                    event.preventDefault()
                    setSelectedBindingId(binding.id)
                    setReactionMenu({ bindingId: binding.id, x: event.clientX, y: event.clientY })
                  }}
                >
                  <span className="binding-name">{binding.name}</span>
                </button>
              ))}
            </div>
            {reactionMenu && menuBinding && (
              <div
                className="context-menu"
                style={{ left: reactionMenu.x, top: reactionMenu.y }}
                onClick={(event) => event.stopPropagation()}
              >
                <button onClick={() => openReactionEditor(menuBinding)}>编辑</button>
                <button
                  className="danger"
                  onClick={() => {
                    setDeletingReactionId(menuBinding.id)
                    setReactionMenu(null)
                  }}
                >
                  删除
                </button>
              </div>
            )}
          </aside>

          <section className="detail-pane">
            {selectedBinding ? (
              <>
                <div className="detail-head">
                  <div>
                    <span className="eyebrow">当前反应</span>
                    <h2>{selectedBinding.name}</h2>
                  </div>
                  <div className="toolbar">
                    <button onClick={persist}>
                      <Save size={17} />
                      保存
                    </button>
                    <button onClick={() => testBinding(selectedBinding.id)}>
                      <Play size={17} />
                      测试播放
                    </button>
                    <button onClick={stopAll}>
                      <Square size={17} />
                      停止全部
                    </button>
                  </div>
                </div>

                <section className="config-grid">
                  <label>
                    名称
                    <input value={selectedBinding.name} onChange={(event) => updateBinding(selectedBinding.id, (binding) => ({ ...binding, name: event.target.value }))} />
                  </label>
                  <label>
                    播放策略
                    <select
                      value={selectedBinding.play_mode}
                      onChange={(event) => updateBinding(selectedBinding.id, (binding) => ({ ...binding, play_mode: event.target.value as Binding['play_mode'] }))}
                    >
                      <option value="parallel">同时播放</option>
                      <option value="sequence">顺序播放</option>
                    </select>
                  </label>
                  <label>
                    重复触发
                    <select
                      value={selectedBinding.retrigger_policy}
                      onChange={(event) =>
                        updateBinding(selectedBinding.id, (binding) => ({ ...binding, retrigger_policy: event.target.value as Binding['retrigger_policy'] }))
                      }
                    >
                      <option value="overlay">叠加新实例</option>
                      <option value="restart">停止旧实例后重新播放</option>
                      <option value="ignore">正在播放时忽略</option>
                      <option value="queue">正在播放时排队</option>
                    </select>
                  </label>
                  <label>
                    冷却时间 ms
                    <input
                      type="number"
                      min={0}
                      value={selectedBinding.cooldown_ms}
                      onChange={(event) => updateBinding(selectedBinding.id, (binding) => ({ ...binding, cooldown_ms: Number(event.target.value) }))}
                    />
                  </label>
                  <label>
                    最大实例
                    <input
                      type="number"
                      min={1}
                      value={selectedBinding.max_instances}
                      onChange={(event) => updateBinding(selectedBinding.id, (binding) => ({ ...binding, max_instances: Number(event.target.value) }))}
                    />
                  </label>
                  <label className="toggle-line">
                    <input
                      type="checkbox"
                      checked={selectedBinding.enabled}
                      onChange={(event) => updateBinding(selectedBinding.id, (binding) => ({ ...binding, enabled: event.target.checked }))}
                    />
                    启用反应
                  </label>
                </section>

                <TriggerManager
                  overlayUrl={snapshot.overlay_url}
                  selectedTrigger={selectedTrigger}
                  triggers={selectedBinding.triggers}
                  recording={recordingTarget === 'trigger-editor'}
                  recordingPreview={recordingPreview}
                  addHotkey={addSelectedHotkeyTrigger}
                  addWebhook={addSelectedWebhookTrigger}
                  removeTrigger={removeSelectedTrigger}
                  selectTrigger={setSelectedTriggerId}
                  startRecording={() => {
                    setRecordingTarget('trigger-editor')
                    setRecordingPreview('')
                    notify('正在录制触发快捷键')
                  }}
                  updateTrigger={(triggerId, updater) => updateTrigger(selectedBinding.id, triggerId, updater)}
                />

                <section className="media-area">
                  <div className="media-list">
                    <div className="section-title">
                      <div className="title-with-tag">
                        <h3>媒体列表</h3>
                        <span className="count-tag">{selectedBinding.media_items.length}</span>
                      </div>
                      <button onClick={addMedia}>
                        <FilePlus2 size={17} />
                        添加媒体
                      </button>
                    </div>
                    {selectedBinding.media_items.length === 0 ? (
                      <div className="empty-state">还没有媒体。导入 GIF、图片、视频或音频后可测试播放。</div>
                    ) : (
                      selectedBinding.media_items.map((item) => (
                        <button
                          className={`media-row ${selectedMedia?.id === item.id ? 'selected' : ''}`}
                          key={item.id}
                          onClick={() => setSelectedMediaId(item.id)}
                        >
                          <span>{item.name}</span>
                          <small>{item.type}</small>
                        </button>
                      ))
                    )}
                  </div>

                  <MediaEditor
                    item={selectedMedia}
                    updateMedia={(mediaId, updater) => updateMedia(selectedBinding.id, mediaId, updater)}
                    removeMedia={(mediaId) => {
                      updateBinding(selectedBinding.id, (binding) => ({
                        ...binding,
                        media_items: binding.media_items.filter((item) => item.id !== mediaId),
                      }))
                      setSelectedMediaId(null)
                    }}
                  />
                </section>
              </>
            ) : (
              <div className="reaction-empty">
                <button className="reaction-empty-action" onClick={openReactionWizard}>
                  <Plus size={22} />
                  创建反应
                </button>
              </div>
            )}
          </section>
        </section>
      </main>
      <ReactionWizardDialog
        draft={reactionDraft}
        media={reactionDraftMedia}
        overlayUrl={snapshot.overlay_url}
        open={reactionWizardOpen}
        recording={recordingTarget === 'reaction-wizard'}
        recordingPreview={recordingPreview}
        step={reactionWizardStep}
        finish={finishReactionWizard}
        importMedia={importReactionDraftMedia}
        removeMedia={(mediaId) => {
          updateReactionDraft((current) => ({ ...current, media_items: current.media_items.filter((item) => item.id !== mediaId) }))
          setReactionDraftMediaId(null)
        }}
        removeTrigger={(triggerId) => {
          updateReactionDraft((current) => ({ ...current, triggers: current.triggers.filter((trigger) => trigger.id !== triggerId) }))
          setReactionDraftTriggerId(null)
        }}
        setDraftMediaId={setReactionDraftMediaId}
        selectedTrigger={reactionDraftTrigger}
        setDraftTriggerId={setReactionDraftTriggerId}
        setOpen={(open) => {
          setReactionWizardOpen(open)
          if (!open) {
            setRecordingTarget(null)
            setRecordingPreview('')
          }
        }}
        setStep={setReactionWizardStep}
        startRecording={() => {
          setRecordingTarget('reaction-wizard')
          setRecordingPreview('')
          setReactionWizardStep('triggers')
          notify('正在录制触发快捷键')
        }}
        addHotkey={() => {
          const trigger = createHotkeyTrigger([])
          updateReactionDraft((current) => ({ ...current, triggers: [...current.triggers, trigger] }))
          setReactionDraftTriggerId(trigger.id)
          setReactionWizardStep('triggers')
        }}
        addWebhook={() => {
          const trigger = createWebhookTrigger()
          updateReactionDraft((current) => ({ ...current, triggers: [...current.triggers, trigger] }))
          setReactionDraftTriggerId(trigger.id)
          setReactionWizardStep('triggers')
        }}
        updateDraft={updateReactionDraft}
        updateDraftTrigger={updateReactionDraftTrigger}
        updateMedia={updateReactionDraftMedia}
      />
      <EditReactionDialog
        name={editingReactionName}
        open={Boolean(editingReaction)}
        onNameChange={setEditingReactionName}
        onOpenChange={(open) => {
          if (!open) {
            setEditingReactionId(null)
            setEditingReactionName('')
          }
        }}
        onSave={saveReactionName}
      />
      <ConfirmDeleteDialog
        open={Boolean(deletingReaction)}
        title="删除反应"
        targetName={deletingReaction?.name ?? ''}
        onOpenChange={(open) => {
          if (!open) setDeletingReactionId(null)
        }}
        onConfirm={() => {
          if (deletingReaction) removeReaction(deletingReaction.id)
        }}
      />
      <Toast.Root className="toast-root" open={toastOpen} onOpenChange={setToastOpen}>
        <Toast.Title className="toast-title">{toastText}</Toast.Title>
      </Toast.Root>
      <Toast.Viewport className="toast-viewport" />
    </Toast.Provider>
  )
}

export default App
