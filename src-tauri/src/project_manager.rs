use std::fs;
use std::path::PathBuf;

use anyhow::{Context, Result};

use crate::models::{default_project, ProjectConfig};

#[derive(Clone)]
pub struct ProjectManager {
    base_dir: PathBuf,
}

impl ProjectManager {
    pub fn new() -> Result<Self> {
        let base_dir = dirs::data_dir()
            .context("Unable to locate AppData/Roaming")?
            .join("Memereact");
        Ok(Self { base_dir })
    }

    pub fn base_dir(&self) -> PathBuf {
        self.base_dir.clone()
    }

    pub fn default_project_dir(&self) -> PathBuf {
        self.base_dir.join("projects").join("default")
    }

    pub fn ensure_layout(&self) -> Result<()> {
        let project_dir = self.default_project_dir();
        for dir in [
            self.base_dir.join("logs"),
            self.base_dir.join("projects"),
            project_dir.join("assets").join("images"),
            project_dir.join("assets").join("gifs"),
            project_dir.join("assets").join("videos"),
            project_dir.join("assets").join("audio"),
            project_dir.join("thumbnails"),
        ] {
            fs::create_dir_all(&dir)
                .with_context(|| format!("Failed to create {}", dir.display()))?;
        }
        Ok(())
    }

    pub fn load_or_create_default_project(&self) -> Result<ProjectConfig> {
        let path = self.default_project_dir().join("project.json");
        if path.exists() {
            let content = fs::read_to_string(&path)
                .with_context(|| format!("Failed to read {}", path.display()))?;
            if let Ok(project) = serde_json::from_str(&content) {
                return Ok(project);
            }
        }

        let project = default_project();
        self.save_project(&project)?;
        Ok(project)
    }

    pub fn save_project(&self, project: &ProjectConfig) -> Result<()> {
        self.ensure_layout()?;
        let path = self.default_project_dir().join("project.json");
        let content = serde_json::to_string_pretty(project)?;
        fs::write(&path, content).with_context(|| format!("Failed to write {}", path.display()))?;
        Ok(())
    }
}
