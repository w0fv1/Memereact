use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};

use anyhow::{bail, Context, Result};
use chrono::Utc;
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::models::{AssetRecord, EndPolicy, MediaItem, MediaType, Position, ProjectConfig, Size};
use crate::project_manager::ProjectManager;

pub struct AssetManager {
    project_manager: ProjectManager,
}

impl AssetManager {
    pub fn new(project_manager: ProjectManager) -> Self {
        Self { project_manager }
    }

    pub fn import_media(
        &self,
        project: &mut ProjectConfig,
        files: Vec<String>,
    ) -> Result<Vec<MediaItem>> {
        let mut imported = Vec::new();

        for file in files {
            let source = PathBuf::from(&file);
            if !source.exists() {
                bail!("文件不存在：{}", source.display());
            }

            let hash = sha256_file(&source)?;
            let asset =
                if let Some(existing) = project.assets.iter().find(|asset| asset.hash == hash) {
                    existing.clone()
                } else {
                    let asset = self.copy_asset(&source, hash)?;
                    project.assets.push(asset.clone());
                    asset
                };

            imported.push(media_item_from_asset(&asset));
        }

        Ok(imported)
    }

    pub fn repair_missing_assets(&self, project: &mut ProjectConfig) -> Result<()> {
        let project_dir = self.project_manager.default_project_dir();
        for folder in ["images", "gifs", "videos", "audio"] {
            let asset_dir = project_dir.join("assets").join(folder);
            if !asset_dir.exists() {
                continue;
            }

            for entry in fs::read_dir(&asset_dir)? {
                let path = entry?.path();
                if !path.is_file() {
                    continue;
                }

                let Some(file_name) = path.file_name().and_then(|value| value.to_str()) else {
                    continue;
                };
                let Some((asset_id, original_name)) = parse_asset_file_name(file_name) else {
                    continue;
                };
                if project.assets.iter().any(|asset| asset.id == asset_id) {
                    continue;
                }

                let media_type = detect_media_type(&path)?;
                let hash = sha256_file(&path)?;
                let relative_path = format!("assets/{folder}/{file_name}");
                let extension = path
                    .extension()
                    .and_then(|ext| ext.to_str())
                    .unwrap_or("bin");
                project.assets.push(AssetRecord {
                    id: asset_id,
                    hash,
                    original_name: original_name.to_string(),
                    relative_path,
                    media_type,
                    mime_type: mime_guess::from_ext(extension)
                        .first_or_octet_stream()
                        .to_string(),
                    imported_at: Utc::now(),
                });
            }
        }

        Ok(())
    }

    fn copy_asset(&self, source: &Path, hash: String) -> Result<AssetRecord> {
        let media_type = detect_media_type(source)?;
        let original_name = source
            .file_name()
            .and_then(|name| name.to_str())
            .context("Invalid file name")?
            .to_string();
        let safe_name = safe_file_name(&original_name);
        let extension = source
            .extension()
            .and_then(|ext| ext.to_str())
            .unwrap_or("bin");
        let asset_id = format!("asset_{}", Uuid::new_v4().simple());
        let folder = match media_type {
            MediaType::Image => "images",
            MediaType::Gif => "gifs",
            MediaType::Video => "videos",
            MediaType::Audio => "audio",
        };
        let file_name = format!("{asset_id}_{safe_name}");
        let relative_path = format!("assets/{folder}/{file_name}");
        let target = self
            .project_manager
            .default_project_dir()
            .join(&relative_path);
        fs::create_dir_all(target.parent().context("Missing asset parent")?)?;
        fs::copy(source, &target).with_context(|| {
            format!(
                "Failed to copy {} to {}",
                source.display(),
                target.display()
            )
        })?;

        Ok(AssetRecord {
            id: asset_id,
            hash,
            original_name,
            relative_path,
            media_type,
            mime_type: mime_guess::from_ext(extension)
                .first_or_octet_stream()
                .to_string(),
            imported_at: Utc::now(),
        })
    }
}

fn sha256_file(path: &Path) -> Result<String> {
    let mut file = fs::File::open(path)?;
    let mut hasher = Sha256::new();
    let mut buffer = [0_u8; 64 * 1024];

    loop {
        let read = file.read(&mut buffer)?;
        if read == 0 {
            break;
        }
        hasher.update(&buffer[..read]);
    }

    Ok(format!("{:x}", hasher.finalize()))
}

fn detect_media_type(path: &Path) -> Result<MediaType> {
    let extension = path
        .extension()
        .and_then(|ext| ext.to_str())
        .unwrap_or("")
        .to_lowercase();
    match extension.as_str() {
        "png" | "jpg" | "jpeg" | "webp" => Ok(MediaType::Image),
        "gif" => Ok(MediaType::Gif),
        "mp4" | "webm" | "mov" | "mkv" | "avi" | "m4v" => Ok(MediaType::Video),
        "mp3" | "wav" | "ogg" | "m4a" => Ok(MediaType::Audio),
        _ => bail!("不支持的媒体格式：{}", path.display()),
    }
}

fn safe_file_name(name: &str) -> String {
    name.chars()
        .map(|character| {
            if character.is_ascii_alphanumeric() || matches!(character, '.' | '-' | '_') {
                character
            } else {
                '_'
            }
        })
        .collect()
}

fn parse_asset_file_name(file_name: &str) -> Option<(String, &str)> {
    let rest = file_name.strip_prefix("asset_")?;
    let split_at = rest.find('_')?;
    let id = format!("asset_{}", &rest[..split_at]);
    let original_name = &rest[split_at + 1..];
    Some((id, original_name))
}

fn media_item_from_asset(asset: &AssetRecord) -> MediaItem {
    let is_visual = matches!(
        asset.media_type,
        MediaType::Image | MediaType::Gif | MediaType::Video
    );
    let is_audio = matches!(asset.media_type, MediaType::Audio);

    MediaItem {
        id: format!("media_{}", Uuid::new_v4().simple()),
        enabled: true,
        media_type: asset.media_type.clone(),
        name: asset.original_name.clone(),
        asset_id: asset.id.clone(),
        delay_ms: 0,
        duration_ms: if matches!(asset.media_type, MediaType::Image | MediaType::Gif) {
            Some(3000)
        } else {
            None
        },
        end_policy: if matches!(asset.media_type, MediaType::Image | MediaType::Gif) {
            EndPolicy::Duration
        } else {
            EndPolicy::MediaEnd
        },
        fallback_duration_ms: Some(10000),
        z_index: is_visual.then_some(if matches!(asset.media_type, MediaType::Video) {
            20
        } else {
            10
        }),
        display_mode: is_visual.then_some("random".to_string()),
        position: is_visual.then_some(Position { x: 200, y: 120 }),
        size: is_visual.then_some(Size {
            width: 384,
            height: 216,
            mode: "smart".to_string(),
        }),
        opacity: is_visual.then_some(1.0),
        enter_animation: is_visual.then_some("pop".to_string()),
        exit_animation: is_visual.then_some("fade".to_string()),
        volume: (!matches!(asset.media_type, MediaType::Image | MediaType::Gif)).then_some(0.8),
        track: if is_audio {
            Some("sfx".to_string())
        } else if matches!(asset.media_type, MediaType::Video) {
            Some("video".to_string())
        } else {
            None
        },
        muted: matches!(asset.media_type, MediaType::Video).then_some(false),
        looped: (!matches!(asset.media_type, MediaType::Image)).then_some(false),
        playback_rate: matches!(asset.media_type, MediaType::Video).then_some(1.0),
        fade_in_ms: is_audio.then_some(0),
        fade_out_ms: is_audio.then_some(200),
    }
}
