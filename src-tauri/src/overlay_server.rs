use std::net::SocketAddr;
use std::path::{Component, PathBuf};

use anyhow::{Context, Result};
use axum::body::Body;
use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::extract::{Path, State};
use axum::http::{header, StatusCode};
use axum::response::{Html, IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use futures_util::{SinkExt, StreamExt};
use serde_json::json;
use tokio::sync::broadcast;
use tower_http::cors::CorsLayer;

use crate::models::{OverlayCommand, OverlayEvent, WebhookTriggerEvent};

const OVERLAY_HTML: &str = include_str!("../overlay/index.html");

#[derive(Clone)]
pub struct OverlayHandle {
    sender: broadcast::Sender<OverlayCommand>,
    event_sender: broadcast::Sender<OverlayEvent>,
    webhook_sender: broadcast::Sender<WebhookTriggerEvent>,
}

impl OverlayHandle {
    pub fn broadcast(&self, command: OverlayCommand) -> Result<()> {
        let _ = self.sender.send(command);
        Ok(())
    }
}

impl OverlayHandle {
    pub fn subscribe_events(&self) -> broadcast::Receiver<OverlayEvent> {
        self.event_sender.subscribe()
    }

    pub fn subscribe_webhooks(&self) -> broadcast::Receiver<WebhookTriggerEvent> {
        self.webhook_sender.subscribe()
    }
}

#[derive(Clone)]
struct OverlayState {
    project_root: PathBuf,
    sender: broadcast::Sender<OverlayCommand>,
    event_sender: broadcast::Sender<OverlayEvent>,
    webhook_sender: broadcast::Sender<WebhookTriggerEvent>,
}

pub struct OverlayServer;

impl OverlayServer {
    pub fn start(base_dir: PathBuf, port: u16) -> Result<OverlayHandle> {
        let project_root = base_dir.join("projects");
        let (sender, _) = broadcast::channel(128);
        let (event_sender, _) = broadcast::channel(128);
        let (webhook_sender, _) = broadcast::channel(128);
        let state = OverlayState {
            project_root,
            sender: sender.clone(),
            event_sender: event_sender.clone(),
            webhook_sender: webhook_sender.clone(),
        };

        let app = Router::new()
            .route("/health", get(health))
            .route("/overlay", get(overlay_page))
            .route("/overlay/:project_id", get(overlay_page))
            .route("/assets/:project_id/*asset_path", get(asset))
            .route("/ws", get(ws))
            .route("/ws/:project_id", get(ws))
            .route("/webhook/:project_id/:path", post(webhook))
            .layer(CorsLayer::permissive())
            .with_state(state);

        let addr = SocketAddr::from(([127, 0, 0, 1], port));
        tauri::async_runtime::spawn(async move {
            match tokio::net::TcpListener::bind(addr).await {
                Ok(listener) => {
                    tracing::info!(%addr, "overlay server listening");
                    if let Err(error) = axum::serve(listener, app).await {
                        tracing::error!(%error, "overlay server failed");
                    }
                }
                Err(error) => tracing::error!(%addr, %error, "overlay port unavailable"),
            }
        });

        Ok(OverlayHandle {
            sender,
            event_sender,
            webhook_sender,
        })
    }
}

async fn health() -> impl IntoResponse {
    Json(json!({ "ok": true, "service": "memereact-overlay" }))
}

async fn overlay_page() -> impl IntoResponse {
    Html(OVERLAY_HTML)
}

async fn webhook(
    State(state): State<OverlayState>,
    Path((project_id, path)): Path<(String, String)>,
) -> impl IntoResponse {
    if path.is_empty() || path.contains('/') || path.contains('\\') || path == ".." {
        return StatusCode::BAD_REQUEST.into_response();
    }
    let _ = state
        .webhook_sender
        .send(WebhookTriggerEvent { project_id, path });
    StatusCode::ACCEPTED.into_response()
}

async fn asset(
    State(state): State<OverlayState>,
    Path((project_id, asset_path)): Path<(String, String)>,
) -> Response {
    if asset_path
        .split('/')
        .any(|segment| segment == ".." || segment.contains('\\') || segment.is_empty())
    {
        return StatusCode::BAD_REQUEST.into_response();
    }

    let mut full_path = state.project_root.join(project_id);
    for component in PathBuf::from(asset_path).components() {
        match component {
            Component::Normal(part) => full_path.push(part),
            _ => return StatusCode::BAD_REQUEST.into_response(),
        }
    }

    let bytes = match tokio::fs::read(&full_path).await {
        Ok(bytes) => bytes,
        Err(_) => return StatusCode::NOT_FOUND.into_response(),
    };
    let mime = mime_guess::from_path(&full_path)
        .first_or_octet_stream()
        .to_string();

    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, mime)
        .body(Body::from(bytes))
        .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
}

async fn ws(
    State(state): State<OverlayState>,
    path: Option<Path<String>>,
    ws: WebSocketUpgrade,
) -> impl IntoResponse {
    let project_id = path
        .map(|Path(value)| value)
        .unwrap_or_else(|| "default".to_string());
    ws.on_upgrade(move |socket| handle_socket(project_id, state, socket))
}

async fn handle_socket(project_id: String, state: OverlayState, socket: WebSocket) {
    tracing::info!(%project_id, "overlay connected");
    let (mut tx, mut rx) = socket.split();
    let mut command_rx = state.sender.subscribe();

    let sender_task = tokio::spawn(async move {
        while let Ok(command) = command_rx.recv().await {
            let Ok(payload) = serde_json::to_string(&command).context("serialize overlay command")
            else {
                continue;
            };
            if tx.send(Message::Text(payload)).await.is_err() {
                break;
            }
        }
    });

    while let Some(message) = rx.next().await {
        match message {
            Ok(Message::Text(payload)) => {
                tracing::debug!(%payload, "overlay event");
                if let Ok(event) = serde_json::from_str::<OverlayEvent>(&payload) {
                    let _ = state.event_sender.send(event);
                }
            }
            Ok(Message::Close(_)) | Err(_) => break,
            _ => {}
        }
    }

    sender_task.abort();
    tracing::info!(%project_id, "overlay disconnected");
}
