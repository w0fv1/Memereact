use std::collections::{HashMap, VecDeque};
use std::sync::{Arc, RwLock};
use std::time::{Duration, Instant};

use anyhow::{bail, Result};
use uuid::Uuid;

use crate::models::{
    OverlayCommand, OverlayMediaItem, OverlayPlayEffect, ProjectConfig, RetriggerPolicy,
    TriggerConfig,
};
use crate::overlay_server::OverlayHandle;

pub struct EffectEngine {
    overlay: OverlayHandle,
    active_instances: Arc<RwLock<HashMap<String, Vec<String>>>>,
    last_trigger_at: RwLock<HashMap<String, Instant>>,
    queues: RwLock<HashMap<String, VecDeque<String>>>,
}

impl EffectEngine {
    pub fn new(overlay: OverlayHandle) -> Self {
        let active_instances = Arc::new(RwLock::new(HashMap::<String, Vec<String>>::new()));
        let mut events = overlay.subscribe_events();
        let cleanup_instances = active_instances.clone();
        tauri::async_runtime::spawn(async move {
            while let Ok(event) = events.recv().await {
                match event {
                    crate::models::OverlayEvent::EffectFinished {
                        instance_id,
                        binding_id,
                        reason,
                    } => {
                        tracing::debug!(%binding_id, %instance_id, %reason, "effect instance finished");
                        remove_instance(&cleanup_instances, &binding_id, &instance_id);
                    }
                    crate::models::OverlayEvent::MediaError {
                        instance_id,
                        media_id,
                        error,
                    } => {
                        tracing::warn!(%instance_id, %media_id, %error, "overlay media error");
                    }
                }
            }
        });

        Self {
            overlay,
            active_instances,
            last_trigger_at: RwLock::new(HashMap::new()),
            queues: RwLock::new(HashMap::new()),
        }
    }

    pub fn trigger_hotkey(&self, project: &ProjectConfig, hotkey: &[String]) {
        let Some(binding) = project.bindings.iter().find(|binding| {
            binding.enabled
                && binding.triggers.iter().any(|trigger| match trigger {
                    TriggerConfig::Hotkey(config) => config.enabled && config.keys == hotkey,
                    TriggerConfig::Webhook(_) => false,
                })
        }) else {
            return;
        };

        if !self.cooldown_elapsed(&binding.id, binding.cooldown_ms) {
            return;
        }

        if let Err(error) = self.play_binding(project, &binding.id) {
            tracing::warn!(binding_id = %binding.id, error = %error, "failed to trigger binding");
        }
    }

    pub fn trigger_webhook(&self, project: &ProjectConfig, path: &str) {
        let Some(binding) = project.bindings.iter().find(|binding| {
            binding.enabled
                && binding.triggers.iter().any(|trigger| match trigger {
                    TriggerConfig::Hotkey(_) => false,
                    TriggerConfig::Webhook(config) => config.enabled && config.path == path,
                })
        }) else {
            return;
        };

        if !self.cooldown_elapsed(&binding.id, binding.cooldown_ms) {
            return;
        }

        if let Err(error) = self.play_binding(project, &binding.id) {
            tracing::warn!(binding_id = %binding.id, error = %error, "failed to trigger webhook binding");
        }
    }

    pub fn play_binding(&self, project: &ProjectConfig, binding_id: &str) -> Result<()> {
        let binding = project
            .bindings
            .iter()
            .find(|binding| binding.id == binding_id && binding.enabled)
            .ok_or_else(|| anyhow::anyhow!("Binding not found or disabled: {binding_id}"))?;

        if binding.media_items.iter().all(|item| !item.enabled) {
            bail!("绑定没有可播放媒体：{}", binding.name);
        }

        self.apply_retrigger_policy(binding_id, &binding.retrigger_policy, binding.max_instances)?;

        let request_id = format!("req_{}", Uuid::new_v4().simple());
        let instance_id = format!("inst_{}", Uuid::new_v4().simple());
        let media_items = binding
            .media_items
            .iter()
            .filter(|item| item.enabled)
            .filter_map(|item| {
                let asset = project
                    .assets
                    .iter()
                    .find(|asset| asset.id == item.asset_id)?;
                Some(OverlayMediaItem {
                    item: item.clone(),
                    asset_url: format!(
                        "/assets/{}/{}",
                        project.project_id,
                        asset.relative_path.replace('\\', "/")
                    ),
                })
            })
            .collect::<Vec<_>>();

        self.active_instances
            .write()
            .expect("instances lock poisoned")
            .entry(binding_id.to_string())
            .or_default()
            .push(instance_id.clone());

        self.last_trigger_at
            .write()
            .expect("trigger lock poisoned")
            .insert(binding_id.to_string(), Instant::now());

        self.overlay
            .broadcast(OverlayCommand::PlayEffect(Box::new(OverlayPlayEffect {
                request_id,
                binding_id: binding.id.clone(),
                instance_id,
                play_mode: binding.play_mode.clone(),
                retrigger_policy: binding.retrigger_policy.clone(),
                binding_volume: binding.volume,
                canvas_config: project.canvas.clone(),
                audio_config: project.audio.clone(),
                media_items,
            })))
    }

    pub fn stop_all(&self) -> Result<()> {
        self.active_instances
            .write()
            .expect("instances lock poisoned")
            .clear();
        self.queues.write().expect("queues lock poisoned").clear();
        self.overlay.broadcast(OverlayCommand::StopAll {
            mode: "immediate".to_string(),
        })
    }

    fn cooldown_elapsed(&self, binding_id: &str, cooldown_ms: u64) -> bool {
        let last_trigger_at = self.last_trigger_at.read().expect("trigger lock poisoned");
        let Some(last) = last_trigger_at.get(binding_id) else {
            return true;
        };
        last.elapsed() >= Duration::from_millis(cooldown_ms)
    }

    fn apply_retrigger_policy(
        &self,
        binding_id: &str,
        policy: &RetriggerPolicy,
        max_instances: u32,
    ) -> Result<()> {
        let mut active = self
            .active_instances
            .write()
            .expect("instances lock poisoned");
        let instances = active.entry(binding_id.to_string()).or_default();

        match policy {
            RetriggerPolicy::Restart => {
                for instance_id in instances.drain(..) {
                    self.overlay.broadcast(OverlayCommand::StopEffect {
                        binding_id: binding_id.to_string(),
                        instance_id,
                        mode: "fade".to_string(),
                    })?;
                }
            }
            RetriggerPolicy::Overlay => {
                while instances.len() >= max_instances as usize {
                    if let Some(instance_id) = instances.first().cloned() {
                        instances.remove(0);
                        self.overlay.broadcast(OverlayCommand::StopEffect {
                            binding_id: binding_id.to_string(),
                            instance_id,
                            mode: "fade".to_string(),
                        })?;
                    }
                }
            }
            RetriggerPolicy::Ignore => {
                if !instances.is_empty() {
                    bail!("Binding is already playing");
                }
            }
            RetriggerPolicy::Queue => {
                if !instances.is_empty() {
                    let mut queues = self.queues.write().expect("queues lock poisoned");
                    let queue = queues.entry(binding_id.to_string()).or_default();
                    if queue.len() < 3 {
                        queue.push_back(binding_id.to_string());
                    }
                    bail!("Binding queued");
                }
            }
        }

        Ok(())
    }
}

fn remove_instance(
    active_instances: &RwLock<HashMap<String, Vec<String>>>,
    binding_id: &str,
    instance_id: &str,
) {
    let mut active = active_instances.write().expect("instances lock poisoned");
    let Some(instances) = active.get_mut(binding_id) else {
        return;
    };
    instances.retain(|current| current != instance_id);
    if instances.is_empty() {
        active.remove(binding_id);
    }
}
