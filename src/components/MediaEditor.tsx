import { useState } from 'react'
import { Trash2, Volume2 } from 'lucide-react'
import { trackLabels } from '../domain/labels'
import type { MediaItem, TrackName } from '../types'
import { ConfirmDeleteDialog } from './ConfirmDeleteDialog'

interface MediaEditorProps {
  item: MediaItem | null
  updateMedia: (mediaId: string, updater: (item: MediaItem) => MediaItem) => void
  removeMedia: (mediaId: string) => void
}

export function MediaEditor({ item, updateMedia, removeMedia }: MediaEditorProps) {
  const [deleteOpen, setDeleteOpen] = useState(false)

  if (!item) {
    return <div className="media-editor empty-state">选择一个媒体查看详情。</div>
  }

  const update = (updater: (item: MediaItem) => MediaItem) => updateMedia(item.id, updater)
  const isVisual = item.type !== 'audio'
  const displayMode = item.display_mode ?? 'random'
  const smartSize = item.size?.mode === 'smart' || !item.size

  return (
    <div className="media-editor">
      <div className="section-title">
        <h3>媒体详情</h3>
        <button className="danger" onClick={() => setDeleteOpen(true)}>
          <Trash2 size={17} />
          删除
        </button>
      </div>
      <ConfirmDeleteDialog
        open={deleteOpen}
        title="删除媒体"
        targetName={item.name}
        onOpenChange={setDeleteOpen}
        onConfirm={() => {
          removeMedia(item.id)
          setDeleteOpen(false)
        }}
      />
      <label>
        名称
        <input value={item.name} onChange={(event) => update((current) => ({ ...current, name: event.target.value }))} />
      </label>
      <label className="toggle-line">
        <input type="checkbox" checked={item.enabled} onChange={(event) => update((current) => ({ ...current, enabled: event.target.checked }))} />
        启用媒体
      </label>
      <div className="mini-grid">
        <label>
          延迟 ms
          <input type="number" min={0} value={item.delay_ms} onChange={(event) => update((current) => ({ ...current, delay_ms: Number(event.target.value) }))} />
        </label>
        <label>
          持续 ms
          <input
            type="number"
            min={0}
            value={item.duration_ms ?? ''}
            placeholder="自然结束"
            onChange={(event) => update((current) => ({ ...current, duration_ms: event.target.value === '' ? null : Number(event.target.value) }))}
          />
        </label>
      </div>
      <label>
        结束方式
        <select value={item.end_policy} onChange={(event) => update((current) => ({ ...current, end_policy: event.target.value as MediaItem['end_policy'] }))}>
          <option value="duration">固定时长</option>
          <option value="media_end">媒体自然结束</option>
          <option value="binding_end">跟随反应结束</option>
          <option value="manual">手动停止</option>
        </select>
      </label>

      {isVisual && (
        <>
          <label>
            显示方式
            <select value={displayMode} onChange={(event) => update((current) => ({ ...current, display_mode: event.target.value as MediaItem['display_mode'] }))}>
              <option value="random">随机位置</option>
              <option value="fullscreen">全屏播放</option>
              <option value="fixed">固定位置</option>
            </select>
          </label>
          {displayMode === 'fixed' && (
            <div className="mini-grid">
              <label>
                X
                <input type="number" value={item.position?.x ?? 0} onChange={(event) => update((current) => ({ ...current, position: { x: Number(event.target.value), y: current.position?.y ?? 0 } }))} />
              </label>
              <label>
                Y
                <input type="number" value={item.position?.y ?? 0} onChange={(event) => update((current) => ({ ...current, position: { x: current.position?.x ?? 0, y: Number(event.target.value) } }))} />
              </label>
            </div>
          )}
          <label className="toggle-line">
            <input
              type="checkbox"
              checked={smartSize}
              onChange={(event) =>
                update((current) => ({
                  ...current,
                  size: {
                    width: current.size?.width ?? 384,
                    height: current.size?.height ?? 216,
                    mode: event.target.checked ? 'smart' : 'contain',
                  },
                }))
              }
            />
            智能控制大小
          </label>
          {!smartSize && (
            <div className="mini-grid">
              <label>
                宽
                <input
                  type="number"
                  value={item.size?.width ?? 384}
                  onChange={(event) => update((current) => ({ ...current, size: { width: Number(event.target.value), height: current.size?.height ?? 216, mode: current.size?.mode === 'smart' ? 'contain' : (current.size?.mode ?? 'contain') } }))}
                />
              </label>
              <label>
                高
                <input
                  type="number"
                  value={item.size?.height ?? 216}
                  onChange={(event) => update((current) => ({ ...current, size: { width: current.size?.width ?? 384, height: Number(event.target.value), mode: current.size?.mode === 'smart' ? 'contain' : (current.size?.mode ?? 'contain') } }))}
                />
              </label>
            </div>
          )}
        </>
      )}

      {(item.type === 'audio' || item.type === 'video') && (
        <>
          <label>
            <span className="label-icon">
              <Volume2 size={15} />
              音量
            </span>
            <input type="range" min={0} max={1} step={0.01} value={item.volume ?? 1} onChange={(event) => update((current) => ({ ...current, volume: Number(event.target.value) }))} />
          </label>
          <label>
            音轨
            <select value={item.track ?? (item.type === 'video' ? 'video' : 'sfx')} onChange={(event) => update((current) => ({ ...current, track: event.target.value as TrackName }))}>
              <option value="sfx">{trackLabels.sfx}</option>
              <option value="music">{trackLabels.music}</option>
              <option value="video">{trackLabels.video}</option>
              <option value="voice">{trackLabels.voice}</option>
            </select>
          </label>
        </>
      )}
    </div>
  )
}
