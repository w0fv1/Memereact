import { invoke } from '@tauri-apps/api/core'
import { videoDir } from '@tauri-apps/api/path'
import { open } from '@tauri-apps/plugin-dialog'
import { openUrl } from '@tauri-apps/plugin-opener'
import type { Binding, ImportMediaResult, ProjectConfig, ProjectSnapshot } from './types'

const isTauri = () => Boolean((window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__)

const mockProject: ProjectConfig = {
  version: 2,
  project_id: 'default',
  name: '默认项目',
  canvas: { width: 1920, height: 1080, transparent: true, fullscreen: true, safe_area_percent: 20 },
  audio: {
    mode: 'overlay',
    master_volume: 0.8,
    tracks: {
      sfx: { volume: 1, max_concurrency: 20, on_overflow: 'drop_oldest' },
      music: { volume: 0.75, max_concurrency: 20, on_overflow: 'drop_oldest' },
      video: { volume: 0.8, max_concurrency: 20, on_overflow: 'drop_oldest' },
      voice: { volume: 1, max_concurrency: 20, on_overflow: 'drop_oldest' },
    },
  },
  assets: [],
  bindings: [],
}

export async function loadSnapshot(): Promise<ProjectSnapshot> {
  if (isTauri()) {
    return invoke<ProjectSnapshot>('get_project_snapshot')
  }

  return {
    project: mockProject,
    overlay_url: 'http://127.0.0.1:17890/overlay',
    hook_status: { state: 'stopped', error_count: 0, message: '浏览器预览模式' },
  }
}

export async function saveProject(project: ProjectConfig): Promise<void> {
  if (isTauri()) {
    await invoke('save_project', { project })
    return
  }
  mockProject.bindings = project.bindings
  mockProject.audio = project.audio
  mockProject.canvas = project.canvas
}

export async function pickAndImportMedia(): Promise<ImportMediaResult> {
  if (!isTauri()) {
    throw new Error('浏览器预览无法读取本地文件路径，请在 Tauri 应用内导入媒体。')
  }

  const defaultPath = await videoDir().catch(() => undefined)
  const selected = await open({
    multiple: true,
    defaultPath,
    filters: [
      {
        name: 'Media',
        extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'mp4', 'webm', 'mov', 'mkv', 'avi', 'm4v', 'mp3', 'wav', 'ogg', 'm4a'],
      },
    ],
  })

  const files = Array.isArray(selected) ? selected : selected ? [selected] : []
  if (files.length === 0) return { project: await loadSnapshot().then((snapshot) => snapshot.project), media_items: [] }
  return invoke<ImportMediaResult>('import_media', { files })
}

export async function testBinding(bindingId: string): Promise<void> {
  if (isTauri()) {
    await invoke('test_binding', { bindingId })
  }
}

export async function stopAll(): Promise<void> {
  if (isTauri()) {
    await invoke('stop_all_effects')
  }
}

export async function openOverlayPreview(url: string): Promise<void> {
  if (isTauri()) {
    await openUrl(url)
    return
  }
  window.open(url, '_blank', 'noopener,noreferrer')
}

export function createBinding(keys: string[]): Binding {
  const mainKey = keys[keys.length - 1] ?? 'F13'
  const id = `binding_${crypto.randomUUID()}`
  const triggerId = `trigger_${crypto.randomUUID()}`

  return {
    id,
    name: '新反应',
    enabled: true,
    triggers: [{ id: triggerId, type: 'hotkey', name: '快捷键触发', enabled: true, keys, main_key: mainKey, trigger_on: 'keydown' }],
    play_mode: 'parallel',
    retrigger_policy: 'overlay',
    cooldown_ms: 0,
    max_instances: 20,
    volume: 1,
    media_items: [],
  }
}
