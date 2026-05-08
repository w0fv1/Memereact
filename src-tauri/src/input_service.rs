use std::collections::{HashMap, HashSet};
use std::sync::{Arc, RwLock};
use std::time::{SystemTime, UNIX_EPOCH};

use tokio::sync::mpsc;

use crate::models::{HookState, HookStatus, KeyEventType, RawKeyboardEvent};
use crate::AppRuntime;

mod keyboard_hook;

pub struct InputService {
    status: Arc<RwLock<HookStatus>>,
}

impl InputService {
    pub fn new() -> Self {
        Self {
            status: Arc::new(RwLock::new(HookStatus {
                state: HookState::Stopped,
                message: None,
                last_event_at_ms: None,
                error_count: 0,
            })),
        }
    }

    pub fn start(runtime: Arc<AppRuntime>) {
        let (sender, mut receiver) = mpsc::unbounded_channel::<RawKeyboardEvent>();
        let status = runtime.input_service.status.clone();

        {
            let mut current = status.write().expect("hook status lock poisoned");
            current.state = HookState::Starting;
            current.message = None;
        }

        keyboard_hook::start(sender, status.clone());

        tauri::async_runtime::spawn(async move {
            let mut keyboard_state = KeyboardState::default();
            while let Some(event) = receiver.recv().await {
                {
                    let mut current = status.write().expect("hook status lock poisoned");
                    current.last_event_at_ms = Some(now_ms());
                }

                if let Some(hotkey) = keyboard_state.apply(event) {
                    runtime.trigger_hotkey(&hotkey);
                }
            }
        });
    }

    pub fn status(&self) -> HookStatus {
        self.status
            .read()
            .expect("hook status lock poisoned")
            .clone()
    }
}

#[derive(Default)]
struct KeyboardState {
    pressed: HashSet<String>,
    down_keys: HashSet<String>,
    last_down_at: HashMap<String, u64>,
}

impl KeyboardState {
    fn apply(&mut self, event: RawKeyboardEvent) -> Option<Vec<String>> {
        let _raw_identity = (event.scan_code, event.flags);
        let key = key_from_vk(event.vk_code)?;
        let is_down = matches!(
            event.event_type,
            KeyEventType::KeyDown | KeyEventType::SysKeyDown
        );
        let is_up = matches!(
            event.event_type,
            KeyEventType::KeyUp | KeyEventType::SysKeyUp
        );

        if is_down {
            self.pressed.insert(key.clone());
            self.down_keys.insert(key.clone());
            self.last_down_at.insert(key.clone(), event.timestamp_ms);

            if is_modifier(&key) {
                return None;
            }

            return Some(canonical_hotkey(&self.pressed, &key));
        }

        if is_up {
            self.pressed.remove(&key);
            self.down_keys.remove(&key);
        }

        None
    }
}

fn canonical_hotkey(pressed: &HashSet<String>, main_key: &str) -> Vec<String> {
    let mut keys = Vec::new();
    for modifier in ["Ctrl", "Alt", "Shift", "Meta"] {
        if pressed.contains(modifier) {
            keys.push(modifier.to_string());
        }
    }
    keys.push(main_key.to_string());
    keys
}

fn is_modifier(key: &str) -> bool {
    matches!(key, "Ctrl" | "Alt" | "Shift" | "Meta")
}

fn key_from_vk(vk: u32) -> Option<String> {
    match vk {
        0x08 => Some("Backspace".to_string()),
        0x09 => Some("Tab".to_string()),
        0x0D => Some("Enter".to_string()),
        0x10 | 0xA0 | 0xA1 => Some("Shift".to_string()),
        0x11 | 0xA2 | 0xA3 => Some("Ctrl".to_string()),
        0x12 | 0xA4 | 0xA5 => Some("Alt".to_string()),
        0x1B => Some("Esc".to_string()),
        0x20 => Some("Space".to_string()),
        0x25 => Some("Left".to_string()),
        0x26 => Some("Up".to_string()),
        0x27 => Some("Right".to_string()),
        0x28 => Some("Down".to_string()),
        0x5B | 0x5C => Some("Meta".to_string()),
        0x30..=0x39 => char::from_u32(vk).map(|char| char.to_string()),
        0x41..=0x5A => char::from_u32(vk).map(|char| char.to_string()),
        0x70..=0x87 => Some(format!("F{}", vk - 0x6F)),
        _ => None,
    }
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as u64)
        .unwrap_or_default()
}
