import * as Dialog from '@radix-ui/react-dialog'
import { Settings, X } from 'lucide-react'
import type { ProjectConfig } from '../types'

interface GlobalSettingsDialogProps {
  project: ProjectConfig
  updateProject: (updater: (current: ProjectConfig) => ProjectConfig) => void
}

export function GlobalSettingsDialog({ project, updateProject }: GlobalSettingsDialogProps) {
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <button className="settings-trigger">
          <Settings size={17} />
          全局设置
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="settings-dialog">
          <div className="dialog-head">
            <Dialog.Title>全局设置</Dialog.Title>
            <Dialog.Description className="sr-only">配置画布和音频全局参数。</Dialog.Description>
            <Dialog.Close asChild>
              <button className="icon-button" aria-label="关闭全局设置">
                <X size={18} />
              </button>
            </Dialog.Close>
          </div>
          <div className="settings-form">
            <label className="toggle-line">
              <input
                type="checkbox"
                checked={project.canvas.fullscreen ?? true}
                onChange={(event) => updateProject((current) => ({ ...current, canvas: { ...current.canvas, fullscreen: event.target.checked } }))}
              />
              全屏画布
            </label>
            <label>
              安全区 %
              <input
                type="number"
                min={0}
                max={45}
                value={project.canvas.safe_area_percent ?? 20}
                onChange={(event) =>
                  updateProject((current) => ({
                    ...current,
                    canvas: { ...current.canvas, safe_area_percent: Math.max(0, Math.min(45, Number(event.target.value))) },
                  }))
                }
              />
            </label>
            <label>
              安全区
              <input
                type="range"
                min={0}
                max={45}
                step={1}
                value={project.canvas.safe_area_percent ?? 20}
                onChange={(event) => updateProject((current) => ({ ...current, canvas: { ...current.canvas, safe_area_percent: Number(event.target.value) } }))}
              />
            </label>
            {!(project.canvas.fullscreen ?? true) && (
              <div className="mini-grid">
                <label>
                  画布宽度
                  <input type="number" value={project.canvas.width} onChange={(event) => updateProject((current) => ({ ...current, canvas: { ...current.canvas, width: Number(event.target.value) } }))} />
                </label>
                <label>
                  画布高度
                  <input type="number" value={project.canvas.height} onChange={(event) => updateProject((current) => ({ ...current, canvas: { ...current.canvas, height: Number(event.target.value) } }))} />
                </label>
              </div>
            )}
            <label>
              音频输出
              <select value={project.audio.mode} onChange={(event) => updateProject((current) => ({ ...current, audio: { ...current.audio, mode: event.target.value as 'overlay' | 'system' } }))}>
                <option value="overlay">Overlay 浏览器源输出</option>
                <option value="system">系统默认设备输出</option>
              </select>
            </label>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
