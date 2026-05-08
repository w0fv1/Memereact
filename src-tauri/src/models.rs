use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ProjectSnapshot {
    pub project: ProjectConfig,
    pub overlay_url: String,
    pub hook_status: HookStatus,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ImportMediaResult {
    pub project: ProjectConfig,
    pub media_items: Vec<MediaItem>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ProjectConfig {
    pub version: u32,
    pub project_id: String,
    pub name: String,
    pub canvas: CanvasConfig,
    pub audio: AudioConfig,
    pub bindings: Vec<Binding>,
    #[serde(default)]
    pub assets: Vec<AssetRecord>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct CanvasConfig {
    pub width: u32,
    pub height: u32,
    pub transparent: bool,
    #[serde(default = "default_canvas_fullscreen")]
    pub fullscreen: bool,
    #[serde(default)]
    pub safe_area_percent: f32,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct AudioConfig {
    pub mode: AudioOutputMode,
    pub master_volume: f32,
    pub tracks: AudioTracks,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AudioOutputMode {
    Overlay,
    System,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct AudioTracks {
    pub sfx: AudioTrackConfig,
    pub music: AudioTrackConfig,
    pub video: AudioTrackConfig,
    pub voice: AudioTrackConfig,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct AudioTrackConfig {
    pub volume: f32,
    pub max_concurrency: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub on_overflow: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub on_conflict: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Binding {
    pub id: String,
    pub name: String,
    pub enabled: bool,
    pub triggers: Vec<TriggerConfig>,
    pub play_mode: PlayMode,
    pub retrigger_policy: RetriggerPolicy,
    pub cooldown_ms: u64,
    pub max_instances: u32,
    pub volume: f32,
    pub media_items: Vec<MediaItem>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum TriggerConfig {
    Hotkey(HotkeyTriggerConfig),
    Webhook(WebhookTriggerConfig),
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct HotkeyTriggerConfig {
    pub id: String,
    pub name: String,
    pub enabled: bool,
    pub keys: Vec<String>,
    pub main_key: String,
    pub trigger_on: TriggerOn,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct WebhookTriggerConfig {
    pub id: String,
    pub name: String,
    pub enabled: bool,
    pub path: String,
}

#[derive(Clone, Debug)]
pub struct WebhookTriggerEvent {
    pub project_id: String,
    pub path: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TriggerOn {
    Keydown,
    Keyup,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum PlayMode {
    Parallel,
    Sequence,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum RetriggerPolicy {
    Restart,
    Overlay,
    Ignore,
    Queue,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct AssetRecord {
    pub id: String,
    pub hash: String,
    pub original_name: String,
    pub relative_path: String,
    pub media_type: MediaType,
    pub mime_type: String,
    pub imported_at: DateTime<Utc>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum MediaType {
    Image,
    Gif,
    Video,
    Audio,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct MediaItem {
    pub id: String,
    pub enabled: bool,
    #[serde(rename = "type")]
    pub media_type: MediaType,
    pub name: String,
    pub asset_id: String,
    pub delay_ms: u64,
    pub duration_ms: Option<u64>,
    pub end_policy: EndPolicy,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fallback_duration_ms: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub z_index: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub display_mode: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub position: Option<Position>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub size: Option<Size>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub opacity: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub enter_animation: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub exit_animation: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub volume: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub track: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub muted: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[serde(rename = "loop")]
    pub looped: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub playback_rate: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fade_in_ms: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fade_out_ms: Option<u64>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Position {
    pub x: i32,
    pub y: i32,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Size {
    pub width: u32,
    pub height: u32,
    pub mode: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EndPolicy {
    Duration,
    MediaEnd,
    Manual,
    BindingEnd,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct HookStatus {
    pub state: HookState,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
    pub last_event_at_ms: Option<u64>,
    pub error_count: u32,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum HookState {
    Starting,
    Running,
    Failed,
    Stopping,
    Stopped,
}

#[derive(Clone, Debug)]
pub struct RawKeyboardEvent {
    pub vk_code: u32,
    pub scan_code: u32,
    pub flags: u32,
    pub event_type: KeyEventType,
    pub timestamp_ms: u64,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum KeyEventType {
    KeyDown,
    KeyUp,
    SysKeyDown,
    SysKeyUp,
}

#[derive(Clone, Debug, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum OverlayCommand {
    PlayEffect(Box<OverlayPlayEffect>),
    StopEffect {
        binding_id: String,
        instance_id: String,
        mode: String,
    },
    StopAll {
        mode: String,
    },
}

#[derive(Clone, Debug, Serialize)]
pub struct OverlayPlayEffect {
    pub request_id: String,
    pub binding_id: String,
    pub instance_id: String,
    pub play_mode: PlayMode,
    pub retrigger_policy: RetriggerPolicy,
    pub binding_volume: f32,
    pub canvas_config: CanvasConfig,
    pub audio_config: AudioConfig,
    pub media_items: Vec<OverlayMediaItem>,
}

fn default_canvas_fullscreen() -> bool {
    true
}

#[derive(Clone, Debug, Serialize)]
pub struct OverlayMediaItem {
    #[serde(flatten)]
    pub item: MediaItem,
    pub asset_url: String,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum OverlayEvent {
    EffectFinished {
        instance_id: String,
        binding_id: String,
        reason: String,
    },
    MediaError {
        instance_id: String,
        media_id: String,
        error: String,
    },
}

pub fn default_project() -> ProjectConfig {
    ProjectConfig {
        version: 2,
        project_id: "default".to_string(),
        name: "默认项目".to_string(),
        canvas: CanvasConfig {
            width: 1920,
            height: 1080,
            transparent: true,
            fullscreen: true,
            safe_area_percent: 20.0,
        },
        audio: AudioConfig {
            mode: AudioOutputMode::Overlay,
            master_volume: 0.8,
            tracks: AudioTracks {
                sfx: AudioTrackConfig {
                    volume: 1.0,
                    max_concurrency: 20,
                    on_overflow: Some("drop_oldest".to_string()),
                    on_conflict: None,
                },
                music: AudioTrackConfig {
                    volume: 0.75,
                    max_concurrency: 20,
                    on_overflow: Some("drop_oldest".to_string()),
                    on_conflict: None,
                },
                video: AudioTrackConfig {
                    volume: 0.8,
                    max_concurrency: 20,
                    on_overflow: Some("drop_oldest".to_string()),
                    on_conflict: None,
                },
                voice: AudioTrackConfig {
                    volume: 1.0,
                    max_concurrency: 20,
                    on_overflow: Some("drop_oldest".to_string()),
                    on_conflict: None,
                },
            },
        },
        bindings: Vec::new(),
        assets: Vec::new(),
    }
}
