export type MediaType = 'image' | 'gif' | 'video' | 'audio'
export type PlayMode = 'parallel' | 'sequence'
export type RetriggerPolicy = 'restart' | 'overlay' | 'ignore' | 'queue'
export type TrackName = 'sfx' | 'music' | 'video' | 'voice'
export type EndPolicy = 'duration' | 'media_end' | 'manual' | 'binding_end'
export type DisplayMode = 'random' | 'fullscreen' | 'fixed'

export interface CanvasConfig {
  width: number
  height: number
  transparent: boolean
  fullscreen: boolean
  safe_area_percent: number
}

export interface AudioTrackConfig {
  volume: number
  max_concurrency: number
  on_overflow?: 'drop_oldest' | 'drop_newest'
  on_conflict?: 'restart' | 'fade_out_old_then_play_new'
}

export interface AudioConfig {
  mode: 'overlay' | 'system'
  master_volume: number
  tracks: Record<TrackName, AudioTrackConfig>
}

export type TriggerType = 'hotkey' | 'webhook'

export interface HotkeyTriggerConfig {
  id: string
  type: 'hotkey'
  name: string
  enabled: boolean
  keys: string[]
  main_key: string
  trigger_on: 'keydown' | 'keyup'
}

export interface WebhookTriggerConfig {
  id: string
  type: 'webhook'
  name: string
  enabled: boolean
  path: string
}

export type TriggerConfig = HotkeyTriggerConfig | WebhookTriggerConfig

export interface Position {
  x: number
  y: number
}

export interface Size {
  width: number
  height: number
  mode: 'original' | 'contain' | 'stretch' | 'smart'
}

export interface AssetRecord {
  id: string
  hash: string
  original_name: string
  relative_path: string
  media_type: MediaType
  mime_type: string
  imported_at: string
}

export interface MediaItem {
  id: string
  enabled: boolean
  type: MediaType
  name: string
  asset_id: string
  delay_ms: number
  duration_ms: number | null
  end_policy: EndPolicy
  fallback_duration_ms?: number
  z_index?: number
  display_mode?: DisplayMode
  position?: Position
  size?: Size
  opacity?: number
  enter_animation?: 'none' | 'fade' | 'pop'
  exit_animation?: 'none' | 'fade'
  volume?: number
  track?: TrackName
  muted?: boolean
  loop?: boolean
  playback_rate?: number
  fade_in_ms?: number
  fade_out_ms?: number
}

export interface Binding {
  id: string
  name: string
  enabled: boolean
  triggers: TriggerConfig[]
  play_mode: PlayMode
  retrigger_policy: RetriggerPolicy
  cooldown_ms: number
  max_instances: number
  volume: number
  media_items: MediaItem[]
}

export interface ProjectConfig {
  version: number
  project_id: string
  name: string
  canvas: CanvasConfig
  audio: AudioConfig
  bindings: Binding[]
  assets: AssetRecord[]
}

export interface HookStatus {
  state: 'starting' | 'running' | 'failed' | 'stopping' | 'stopped'
  message?: string
  last_event_at_ms?: number | null
  error_count: number
}

export interface ProjectSnapshot {
  project: ProjectConfig
  overlay_url: string
  hook_status: HookStatus
}

export interface ImportMediaResult {
  project: ProjectConfig
  media_items: MediaItem[]
}
