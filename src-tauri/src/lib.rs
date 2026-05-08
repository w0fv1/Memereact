mod asset_manager;
mod effect_engine;
mod input_service;
mod models;
mod overlay_server;
mod project_manager;

use std::sync::Arc;

use asset_manager::AssetManager;
use models::{
    HookStatus, ImportMediaResult, MediaType, ProjectConfig, ProjectSnapshot, RetriggerPolicy,
};
use project_manager::ProjectManager;
use tauri::{Manager, State};

pub struct AppRuntime {
    project_manager: ProjectManager,
    asset_manager: AssetManager,
    effect_engine: effect_engine::EffectEngine,
    input_service: input_service::InputService,
    project: std::sync::RwLock<ProjectConfig>,
    overlay_url: String,
}

impl AppRuntime {
    fn bootstrap() -> anyhow::Result<Arc<Self>> {
        let project_manager = ProjectManager::new()?;
        project_manager.ensure_layout()?;
        let overlay = overlay_server::OverlayServer::start(project_manager.base_dir(), 17890)?;
        let mut webhook_events = overlay.subscribe_webhooks();
        let asset_manager = AssetManager::new(project_manager.clone());
        let mut project = project_manager.load_or_create_default_project()?;
        asset_manager.repair_missing_assets(&mut project)?;
        migrate_playback_defaults(&mut project);
        project_manager.save_project(&project)?;
        let overlay_url = "http://127.0.0.1:17890/overlay".to_string();
        let runtime = Arc::new(Self {
            asset_manager,
            effect_engine: effect_engine::EffectEngine::new(overlay),
            input_service: input_service::InputService::new(),
            project_manager,
            project: std::sync::RwLock::new(project),
            overlay_url,
        });
        input_service::InputService::start(runtime.clone());
        let webhook_runtime = runtime.clone();
        tauri::async_runtime::spawn(async move {
            while let Ok(event) = webhook_events.recv().await {
                webhook_runtime.trigger_webhook(&event.project_id, &event.path);
            }
        });
        Ok(runtime)
    }

    fn snapshot(&self) -> anyhow::Result<ProjectSnapshot> {
        Ok(ProjectSnapshot {
            project: self.project.read().expect("project lock poisoned").clone(),
            overlay_url: self.overlay_url.clone(),
            hook_status: self.input_service.status(),
        })
    }

    fn save(&self, mut project: ProjectConfig) -> anyhow::Result<()> {
        let current_assets = self
            .project
            .read()
            .expect("project lock poisoned")
            .assets
            .clone();
        for asset in current_assets {
            if !project.assets.iter().any(|next| next.id == asset.id) {
                project.assets.push(asset);
            }
        }
        self.asset_manager.repair_missing_assets(&mut project)?;
        migrate_canvas_defaults(&mut project);
        migrate_media_display_defaults(&mut project, false);
        self.project_manager.save_project(&project)?;
        *self.project.write().expect("project lock poisoned") = project;
        Ok(())
    }

    fn import_media(&self, files: Vec<String>) -> anyhow::Result<ImportMediaResult> {
        let mut project = self.project.write().expect("project lock poisoned");
        let items = self.asset_manager.import_media(&mut project, files)?;
        self.project_manager.save_project(&project)?;
        Ok(ImportMediaResult {
            project: project.clone(),
            media_items: items,
        })
    }

    fn test_binding(&self, binding_id: String) -> anyhow::Result<()> {
        let project = self.project.read().expect("project lock poisoned").clone();
        self.effect_engine.play_binding(&project, &binding_id)
    }

    fn stop_all(&self) -> anyhow::Result<()> {
        self.effect_engine.stop_all()
    }

    pub fn trigger_hotkey(&self, hotkey: &[String]) {
        let project = self.project.read().expect("project lock poisoned").clone();
        self.effect_engine.trigger_hotkey(&project, hotkey);
    }

    pub fn trigger_webhook(&self, project_id: &str, path: &str) {
        let project = self.project.read().expect("project lock poisoned").clone();
        if project.project_id == project_id {
            self.effect_engine.trigger_webhook(&project, path);
        }
    }
}

fn migrate_playback_defaults(project: &mut ProjectConfig) {
    for binding in &mut project.bindings {
        if matches!(binding.retrigger_policy, RetriggerPolicy::Restart)
            && binding.max_instances <= 1
        {
            binding.retrigger_policy = RetriggerPolicy::Overlay;
            binding.max_instances = 20;
        }
        if matches!(binding.retrigger_policy, RetriggerPolicy::Overlay)
            && matches!(binding.cooldown_ms, 80 | 300)
        {
            binding.cooldown_ms = 0;
        }
    }
    migrate_canvas_defaults(project);
    for track in [
        &mut project.audio.tracks.sfx,
        &mut project.audio.tracks.music,
        &mut project.audio.tracks.video,
        &mut project.audio.tracks.voice,
    ] {
        if track.max_concurrency < 20 {
            track.max_concurrency = 20;
        }
        track.on_conflict = None;
        if track.on_overflow.is_none() {
            track.on_overflow = Some("drop_oldest".to_string());
        }
    }
    migrate_media_display_defaults(project, true);
}

fn migrate_canvas_defaults(project: &mut ProjectConfig) {
    project.canvas.fullscreen = true;
    if project.canvas.safe_area_percent <= 0.0 {
        project.canvas.safe_area_percent = 20.0;
    } else {
        project.canvas.safe_area_percent = project.canvas.safe_area_percent.clamp(0.0, 45.0);
    }
}

fn migrate_media_display_defaults(project: &mut ProjectConfig, reset_fullscreen_defaults: bool) {
    for binding in &mut project.bindings {
        for item in &mut binding.media_items {
            if !matches!(item.media_type, MediaType::Audio) && item.display_mode.is_none() {
                item.display_mode = Some("random".to_string());
            }
            if !matches!(item.media_type, MediaType::Audio) {
                if reset_fullscreen_defaults
                    && item.display_mode.as_deref() == Some("fullscreen")
                    && item.size.as_ref().is_none_or(|size| size.mode != "smart")
                {
                    item.display_mode = Some("random".to_string());
                }
                if let Some(size) = &mut item.size {
                    if !matches!(size.mode.as_str(), "stretch" | "smart") {
                        size.mode = "smart".to_string();
                    }
                }
            }
        }
    }
}

#[tauri::command]
fn get_project_snapshot(state: State<'_, Arc<AppRuntime>>) -> Result<ProjectSnapshot, String> {
    state.snapshot().map_err(|error| error.to_string())
}

#[tauri::command]
fn save_project(state: State<'_, Arc<AppRuntime>>, project: ProjectConfig) -> Result<(), String> {
    state.save(project).map_err(|error| error.to_string())
}

#[tauri::command]
fn import_media(
    state: State<'_, Arc<AppRuntime>>,
    files: Vec<String>,
) -> Result<ImportMediaResult, String> {
    state.import_media(files).map_err(|error| error.to_string())
}

#[tauri::command]
fn test_binding(state: State<'_, Arc<AppRuntime>>, binding_id: String) -> Result<(), String> {
    state
        .test_binding(binding_id)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn stop_all_effects(state: State<'_, Arc<AppRuntime>>) -> Result<(), String> {
    state.stop_all().map_err(|error| error.to_string())
}

#[tauri::command]
fn get_hook_status(state: State<'_, Arc<AppRuntime>>) -> HookStatus {
    state.input_service.status()
}

pub fn run() {
    tracing_subscriber::fmt()
        .with_env_filter(tracing_subscriber::EnvFilter::from_default_env())
        .init();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let runtime = AppRuntime::bootstrap().map_err(|error| error.to_string())?;
            app.manage(runtime);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_project_snapshot,
            save_project,
            import_media,
            test_binding,
            stop_all_effects,
            get_hook_status
        ])
        .run(tauri::generate_context!())
        .expect("error while running Memereact");
}
