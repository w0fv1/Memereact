use std::sync::{Arc, Mutex, OnceLock, RwLock};

use tokio::sync::mpsc;

use crate::models::{HookState, HookStatus, KeyEventType, RawKeyboardEvent};

#[cfg(windows)]
mod platform {
    use super::*;
    use windows_sys::Win32::Foundation::{LPARAM, LRESULT, WPARAM};
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CallNextHookEx, DispatchMessageW, GetMessageW, SetWindowsHookExW, TranslateMessage,
        HC_ACTION, KBDLLHOOKSTRUCT, LLKHF_UP, MSG, WH_KEYBOARD_LL, WM_KEYDOWN, WM_KEYUP,
        WM_SYSKEYDOWN, WM_SYSKEYUP,
    };

    static SENDER: OnceLock<Mutex<Option<mpsc::UnboundedSender<RawKeyboardEvent>>>> =
        OnceLock::new();

    pub fn start(sender: mpsc::UnboundedSender<RawKeyboardEvent>, status: Arc<RwLock<HookStatus>>) {
        std::thread::spawn(move || {
            SENDER
                .get_or_init(|| Mutex::new(None))
                .lock()
                .expect("sender lock poisoned")
                .replace(sender);

            unsafe {
                let hook = SetWindowsHookExW(
                    WH_KEYBOARD_LL,
                    Some(low_level_keyboard_proc),
                    std::ptr::null_mut(),
                    0,
                );
                if hook.is_null() {
                    let mut current = status.write().expect("hook status lock poisoned");
                    current.state = HookState::Failed;
                    current.message = Some("SetWindowsHookExW(WH_KEYBOARD_LL) failed".to_string());
                    current.error_count += 1;
                    return;
                }

                {
                    let mut current = status.write().expect("hook status lock poisoned");
                    current.state = HookState::Running;
                    current.message = None;
                }

                let mut msg: MSG = std::mem::zeroed();
                while GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0) > 0 {
                    let _ = TranslateMessage(&msg);
                    DispatchMessageW(&msg);
                }
            }
        });
    }

    unsafe extern "system" fn low_level_keyboard_proc(
        n_code: i32,
        w_param: WPARAM,
        l_param: LPARAM,
    ) -> LRESULT {
        if n_code == HC_ACTION as i32 {
            let data = *(l_param as *const KBDLLHOOKSTRUCT);
            let event_type = match w_param as u32 {
                WM_KEYDOWN => KeyEventType::KeyDown,
                WM_KEYUP => KeyEventType::KeyUp,
                WM_SYSKEYDOWN => KeyEventType::SysKeyDown,
                WM_SYSKEYUP => KeyEventType::SysKeyUp,
                _ if data.flags & LLKHF_UP != 0 => KeyEventType::KeyUp,
                _ => KeyEventType::KeyDown,
            };

            if let Some(lock) = SENDER.get() {
                if let Some(sender) = lock.lock().expect("sender lock poisoned").as_ref() {
                    let _ = sender.send(RawKeyboardEvent {
                        vk_code: data.vkCode,
                        scan_code: data.scanCode,
                        flags: data.flags,
                        event_type,
                        timestamp_ms: data.time as u64,
                    });
                }
            }
        }

        CallNextHookEx(std::ptr::null_mut(), n_code, w_param, l_param)
    }
}

#[cfg(not(windows))]
mod platform {
    use super::*;

    pub fn start(
        _sender: mpsc::UnboundedSender<RawKeyboardEvent>,
        status: Arc<RwLock<HookStatus>>,
    ) {
        let mut current = status.write().expect("hook status lock poisoned");
        current.state = HookState::Failed;
        current.message = Some("WH_KEYBOARD_LL is only available on Windows".to_string());
        current.error_count += 1;
    }
}

pub fn start(sender: mpsc::UnboundedSender<RawKeyboardEvent>, status: Arc<RwLock<HookStatus>>) {
    platform::start(sender, status);
}
