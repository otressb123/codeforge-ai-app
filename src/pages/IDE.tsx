import { useState, useCallback, useRef, useEffect } from "react";
import { motion } from "framer-motion";
import TopBar from "@/components/TopBar";
import ActivityBar from "@/components/ActivityBar";
import FileExplorer, { FileNode } from "@/components/FileExplorer";
import EditorTabs from "@/components/EditorTabs";
import CodeEditor, { getLanguage } from "@/components/CodeEditor";
import AIChatPanel, { AIChatPanelRef } from "@/components/AIChatPanel";
import PreviewPanel, { PreviewPanelRef } from "@/components/PreviewPanel";
import SearchPanel from "@/components/SearchPanel";
import TerminalPanel from "@/components/TerminalPanel";
import SettingsPanel from "@/components/SettingsPanel";
import ExtensionsPanel from "@/components/ExtensionsPanel";
import PomodoroWidget from "@/components/PomodoroWidget";
import GitPanel from "@/components/GitPanel";
import ComponentLibrary from "@/components/ComponentLibrary";
import PageManager from "@/components/PageManager";
import AssetManager from "@/components/AssetManager";
import ProductionExport from "@/components/ProductionExport";
import BreadcrumbBar from "@/components/BreadcrumbBar";
import HistoryPanel from "@/components/HistoryPanel";
import ProjectMemoryPanel from "@/components/ProjectMemoryPanel";
import NewProjectDialog from "@/components/NewProjectDialog";
import { pushSnapshot, loadHistory, saveHistory } from "@/lib/projectHistory";
import GitHubDialog from "@/components/GitHubDialog";
import GitLabDialog from "@/components/GitLabDialog";
import ExportImportDialog from "@/components/ExportImportDialog";
import CollabPanel from "@/components/CollabPanel";
import Editor3D from "@/components/Editor3D";
import ImageStudioPanel from "@/components/ImageStudioPanel";
import PythonPanel from "@/components/PythonPanel";
import Anime2DStudio from "@/components/Anime2DStudio";
import SculptStudio from "@/components/SculptStudio";
import TemplateGallery from "@/components/TemplateGallery";
import CommandPalette from "@/components/CommandPalette";
import StatusBar from "@/components/StatusBar";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { toast } from "sonner";
import { findNode } from "@/lib/vfs";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";

type SidebarTab = "files" | "search" | "ai" | "components" | "pages" | "assets" | "extensions" | "git" | "terminal" | "settings" | "history" | "memory" | "collab" | "editor3d" | "imagestudio" | "templates" | "python" | "anime2d" | "sculpt";

interface OpenFile {
  path: string;
  name: string;
  content: string;
  isModified: boolean;
}

const initialFiles: FileNode[] = [
  {
    name: "src",
    type: "folder",
    children: [
      {
        name: "components",
        type: "folder",
        children: [
          { name: "Button.tsx", type: "file", content: "import React from 'react';\n\ninterface ButtonProps {\n  children: React.ReactNode;\n  onClick?: () => void;\n  variant?: 'primary' | 'secondary';\n}\n\nexport const Button = ({ children, onClick, variant = 'primary' }: ButtonProps) => {\n  const classes = variant === 'primary'\n    ? 'px-4 py-2 rounded-lg font-medium transition-all bg-blue-500 text-white hover:bg-blue-600'\n    : 'px-4 py-2 rounded-lg font-medium transition-all bg-gray-700 text-white hover:bg-gray-600';\n  return (\n    <button onClick={onClick} className={classes}>\n      {children}\n    </button>\n  );\n};" },
          { name: "Header.tsx", type: "file", content: `import React from 'react';\nimport { Button } from './Button';\n\nexport const Header = () => {\n  return (\n    <header className="flex items-center justify-between p-4 bg-card border-b">\n      <h1 className="text-xl font-bold">My App</h1>\n      <nav className="flex gap-4">\n        <Button>Home</Button>\n        <Button variant="secondary">About</Button>\n      </nav>\n    </header>\n  );\n};` },
        ],
      },
      { name: "App.tsx", type: "file", content: `import React from 'react';\nimport { Header } from './components/Header';\nimport { Button } from './components/Button';\n\nfunction App() {\n  return (\n    <div className="min-h-screen bg-background">\n      <Header />\n      <main className="container mx-auto p-8">\n        <h2 className="text-3xl font-bold mb-4">Welcome to My App</h2>\n        <p className="text-muted-foreground mb-6">\n          This is a demo application built with React and TypeScript.\n        </p>\n        <div className="flex gap-4">\n          <Button onClick={() => alert('Clicked!')}>Get Started</Button>\n          <Button variant="secondary">Learn More</Button>\n        </div>\n      </main>\n    </div>\n  );\n}\n\nexport default App;` },
      { name: "index.tsx", type: "file", content: `import React from 'react';\nimport ReactDOM from 'react-dom/client';\nimport App from './App';\nimport './styles.css';\n\nReactDOM.createRoot(document.getElementById('root')!).render(\n  <React.StrictMode>\n    <App />\n  </React.StrictMode>\n);` },
      { name: "styles.css", type: "file", content: `@tailwind base;\n@tailwind components;\n@tailwind utilities;\n\n:root {\n  --primary: 187 100% 50%;\n  --secondary: 222 47% 12%;\n  --background: 222 47% 6%;\n  --foreground: 210 40% 98%;\n}\n\nbody {\n  @apply bg-background text-foreground;\n}` },
    ],
  },
  {
    name: "public",
    type: "folder",
    children: [
      { name: "index.html", type: "file", content: `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>My App</title>\n</head>\n<body>\n  <div id="root"></div>\n  <!-- React app is bundled by the preview -->\n</body>\n</html>` },
    ],
  },
  { name: "package.json", type: "file", content: `{\n  "name": "my-app",\n  "version": "1.0.0",\n  "scripts": {\n    "dev": "vite",\n    "build": "vite build",\n    "preview": "vite preview"\n  },\n  "dependencies": {\n    "react": "^18.2.0",\n    "react-dom": "^18.2.0"\n  },\n  "devDependencies": {\n    "typescript": "^5.0.0",\n    "vite": "^5.0.0"\n  }\n}` },
  { name: "README.md", type: "file", content: `# My App\n\nA modern web application built with React and TypeScript.\n\n## Getting Started\n\n\`\`\`bash\nnpm install\nnpm run dev\n\`\`\`\n\n## Features\n\n- ⚡ Fast development with Vite\n- 🎨 Beautiful UI with Tailwind CSS\n- 📦 TypeScript for type safety\n- 🧩 Component-based architecture` },
];

const STORAGE_KEY = "codeforge:project-state:v1";

const loadPersistedState = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.files)) return null;
    return parsed as {
      files: FileNode[];
      openFiles: OpenFile[];
      activeFile: string | null;
      selectedPath: string | null;
      projectName: string;
    };
  } catch (e) {
    console.warn("Failed to load persisted project state", e);
    return null;
  }
};

const IDE = () => {
  const persisted = typeof window !== "undefined" ? loadPersistedState() : null;
  const [activeTab, setActiveTab] = useState<SidebarTab>("ai");
  const [files, setFiles] = useState<FileNode[]>(persisted?.files ?? initialFiles);
  const [openFiles, setOpenFiles] = useState<OpenFile[]>(persisted?.openFiles ?? []);
  const [activeFile, setActiveFile] = useState<string | null>(persisted?.activeFile ?? null);
  const [revealPosition, setRevealPosition] = useState<{ path: string; line: number; column: number; nonce: number } | null>(null);
  const [selectedPath, setSelectedPath] = useState<string | null>(persisted?.selectedPath ?? null);
  const [projectName, setProjectName] = useState(persisted?.projectName ?? "my-awesome-app");
  const [isNewProjectOpen, setIsNewProjectOpen] = useState(false);
  const [isGitHubOpen, setIsGitHubOpen] = useState(false);
  const [isGitLabOpen, setIsGitLabOpen] = useState(false);
  const [isExportImportOpen, setIsExportImportOpen] = useState(false);
  const [isProductionExportOpen, setIsProductionExportOpen] = useState(false);
  const [isGitHubConnected, setIsGitHubConnected] = useState(false);
  const [previewKey, setPreviewKey] = useState(0);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [autocompleteEnabled, setAutocompleteEnabled] = useState(true);
  const [editorTheme, setEditorTheme] = useState("codeforge-dark");
  const [showMinimap, setShowMinimap] = useState(true);
  const [wordWrap, setWordWrap] = useState(true);
  const [lineNumbers, setLineNumbers] = useState(true);
  const [pomodoroOpen, setPomodoroOpen] = useState(false);
  const previewRef = useRef<PreviewPanelRef>(null);
  const aiChatRef = useRef<AIChatPanelRef>(null);
  const bottomAiChatRef = useRef<AIChatPanelRef>(null);
  const lastAutoFixError = useRef<string>("");
  const autoFixCooldown = useRef<number>(0);

  // Auto-fix handler: debounced, prevents loops
  const handlePreviewError = useCallback((error: string) => {
    const now = Date.now();
    // Skip if same error or within 6s cooldown (fully-automatic mode)
    if (error === lastAutoFixError.current || now - autoFixCooldown.current < 6000) return;
    lastAutoFixError.current = error;
    autoFixCooldown.current = now;
    // Try sidebar AI chat first, then bottom panel
    const ref = aiChatRef.current || bottomAiChatRef.current;
    ref?.triggerAutoFix(error);
  }, []);

  // Screenshot capture function for AI
  const handleCaptureScreenshot = useCallback(async () => {
    if (!previewRef.current) return null;
    return previewRef.current.captureScreenshot();
  }, []);

  // Keyboard shortcuts
  useKeyboardShortcuts({
    onSave: () => handleSave(),
    onExport: () => setIsExportImportOpen(true),
    onNewFile: () => handleCreateFile("/src", "NewFile.tsx"),
    onNewProject: () => setIsNewProjectOpen(true),
    onRefreshPreview: () => setPreviewKey(prev => prev + 1),
    onQuickOpen: () => setIsCommandPaletteOpen(true),
    onToggleSidebar: () => setActiveTab(prev => prev === "files" ? "ai" : "files"),
    onToggleTerminal: () => setActiveTab(prev => prev === "terminal" ? "files" : "terminal"),
  });

  // Persist project state to localStorage (debounced)
  const persistTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (persistTimer.current) clearTimeout(persistTimer.current);
    persistTimer.current = setTimeout(() => {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ files, openFiles, activeFile, selectedPath, projectName })
        );
      } catch (e) {
        console.warn("Failed to persist project state", e);
      }
    }, 400);
    return () => {
      if (persistTimer.current) clearTimeout(persistTimer.current);
    };
  }, [files, openFiles, activeFile, selectedPath, projectName]);

  const findFileContent = useCallback((files: FileNode[], path: string): string | null => {
    for (const file of files) {
      if (file.type === "file") {
        const fullPath = `/${file.name}`;
        if (path.endsWith(fullPath)) {
          return file.content || "";
        }
      }
      if (file.children) {
        const content = findFileContent(file.children, path);
        if (content !== null) return content;
      }
    }
    return null;
  }, []);

  const handleFileSelect = useCallback((file: FileNode, path: string) => {
    if (file.type !== "file") return;

    setSelectedPath(path);

    const existingFile = openFiles.find((f) => f.path === path);
    if (existingFile) {
      setActiveFile(path);
      return;
    }

    const content = file.content || "";
    setOpenFiles((prev) => [...prev, { path, name: file.name, content, isModified: false }]);
    setActiveFile(path);
  }, [openFiles]);

  const handleSearchResult = useCallback((path: string, line: number, column: number) => {
    const node = findNode(files, path);
    if (!node || node.type !== "file") return;
    handleFileSelect(node, path);
    setRevealPosition({ path, line, column, nonce: Date.now() });
  }, [files, handleFileSelect]);


  const handleTabClose = useCallback((path: string) => {
    setOpenFiles((prev) => prev.filter((f) => f.path !== path));
    if (activeFile === path) {
      const remaining = openFiles.filter((f) => f.path !== path);
      setActiveFile(remaining.length > 0 ? remaining[remaining.length - 1].path : null);
    }
  }, [activeFile, openFiles]);

  const handleCodeChange = useCallback((value: string | undefined) => {
    if (!activeFile || value === undefined) return;
    setOpenFiles((prev) =>
      prev.map((f) => (f.path === activeFile ? { ...f, content: value, isModified: true } : f))
    );
  }, [activeFile]);

  // Auto-refresh preview when code changes (debounced)
  const autoRefreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (autoRefreshTimer.current) clearTimeout(autoRefreshTimer.current);
    autoRefreshTimer.current = setTimeout(() => {
      setPreviewKey(prev => prev + 1);
    }, 1000);
    return () => {
      if (autoRefreshTimer.current) clearTimeout(autoRefreshTimer.current);
    };
  }, [openFiles]);

  // Handle AI-generated code - add to editor
  const handleAICodeGenerated = useCallback((code: string, filename: string) => {
    const path = `/src/${filename}`;
    
    // Check if file already exists
    const existingFile = openFiles.find((f) => f.name === filename);
    
    if (existingFile) {
      // Update existing file
      setOpenFiles((prev) =>
        prev.map((f) =>
          f.name === filename ? { ...f, content: code, isModified: true } : f
        )
      );
      setActiveFile(existingFile.path);
    } else {
      // Create new file tab
      const newFile: OpenFile = {
        path,
        name: filename,
        content: code,
        isModified: true,
      };
      setOpenFiles((prev) => [...prev, newFile]);
      setActiveFile(path);
    }
  }, [openFiles]);

  // Handle bulk file generation from AI (Cursor-style) - auto-save and update preview
  const handleFilesGenerated = useCallback((generatedFiles: { path: string; content: string; language: string }[]) => {
    // Snapshot BEFORE the change so users can roll back
    try { pushSnapshot(`AI applied ${generatedFiles.length} file${generatedFiles.length > 1 ? "s" : ""}`, files); } catch {}
    generatedFiles.forEach(({ path, content }) => {
      // Parse the path to create necessary folders
      const pathParts = path.split('/').filter(Boolean);
      const fileName = pathParts.pop()!;
      
      // Create folder structure if needed
      pathParts.forEach((_, index) => {
        const folderParts = pathParts.slice(0, index + 1);
        
        const folderExists = (nodes: FileNode[], parts: string[]): boolean => {
          if (parts.length === 0) return true;
          const folder = nodes.find(n => n.name === parts[0] && n.type === 'folder');
          if (!folder) return false;
          if (parts.length === 1) return true;
          return folderExists(folder.children || [], parts.slice(1));
        };
        
        setFiles(prev => {
          if (!folderExists(prev, folderParts)) {
            const newFolder: FileNode = { name: folderParts[folderParts.length - 1], type: 'folder', children: [] };
            return addNodeToPath(prev, folderParts.slice(0, -1), newFolder);
          }
          return prev;
        });
      });
      
      // Create or update the file in file system
      const newFile: FileNode = { name: fileName, type: 'file', content };
      setFiles(prev => {
        // Check if file exists and update it
        const updateFileInPath = (nodes: FileNode[], parts: string[], file: FileNode): FileNode[] => {
          if (parts.length === 0) {
            const existingIndex = nodes.findIndex(n => n.name === file.name);
            if (existingIndex >= 0) {
              return nodes.map((n, i) => i === existingIndex ? { ...n, content: file.content } : n);
            }
            return [...nodes, file];
          }
          return nodes.map(n => {
            if (n.type === 'folder' && n.name === parts[0]) {
              return { ...n, children: updateFileInPath(n.children || [], parts.slice(1), file) };
            }
            return n;
          });
        };
        return updateFileInPath(prev, pathParts, newFile);
      });
      
      // Open the file in editor - AUTO-SAVED (isModified: false)
      const fullPath = path.startsWith('/') ? path : `/${path}`;
      setOpenFiles(prev => {
        const exists = prev.find(f => f.path === fullPath);
        if (exists) {
          return prev.map(f => f.path === fullPath ? { ...f, content, isModified: false } : f);
        }
        return [...prev, { path: fullPath, name: fileName, content, isModified: false }];
      });
    });
    
    // Set the first file as active
    if (generatedFiles.length > 0) {
      const firstPath = generatedFiles[0].path.startsWith('/') ? generatedFiles[0].path : `/${generatedFiles[0].path}`;
      setActiveFile(firstPath);
    }
    
    // Auto-refresh the preview after files are generated
    setPreviewKey(prev => prev + 1);
  }, [files]);

  // Agent mode: lets the AI apply a transformation to the file tree directly.
  // Snapshots before the change, syncs open editor tabs, and refreshes preview.
  const handleAgentApply = useCallback((mutator: (f: FileNode[]) => FileNode[]): FileNode[] => {
    let nextRef: FileNode[] = files;
    try { pushSnapshot("Agent edit", files); } catch {}
    setFiles((prev) => {
      const next = mutator(prev);
      nextRef = next;
      // Sync any open tabs whose underlying file content changed
      const flat: Record<string, string> = {};
      const walk = (nodes: FileNode[], base = "") => {
        for (const n of nodes) {
          const p = `${base}/${n.name}`;
          if (n.type === "file") flat[p] = n.content || "";
          if (n.children) walk(n.children, p);
        }
      };
      walk(next);
      setOpenFiles((tabs) =>
        tabs
          .filter((t) => flat[t.path] !== undefined) // drop tabs for deleted files
          .map((t) => flat[t.path] !== t.content ? { ...t, content: flat[t.path], isModified: false } : t)
      );
      return next;
    });
    setPreviewKey((k) => k + 1);
    return nextRef;
  }, [files]);

  const handleTerminalFiles = useCallback((mutator: (f: FileNode[]) => FileNode[]) => {
    handleAgentApply(mutator);
  }, [handleAgentApply]);

  // Pop the most recent snapshot and restore the project tree to it
  const handleRevertLastSnapshot = useCallback((): boolean => {
    const list = loadHistory();
    if (list.length === 0) return false;
    const last = list[list.length - 1];
    saveHistory(list.slice(0, -1));
    setFiles(last.files);
    setPreviewKey((k) => k + 1);
    return true;
  }, []);


  const handleSave = useCallback(() => {
    setOpenFiles((prev) => prev.map((f) => ({ ...f, isModified: false })));
    toast.success("All files saved!");
  }, []);

  const handleRun = () => {
    setPreviewKey(prev => prev + 1);
    toast.success("Running application...");
  };

  const handleImportProject = (importedFiles: FileNode[]) => {
    setFiles(importedFiles);
    setOpenFiles([]);
    setActiveFile(null);
    setSelectedPath(null);
    toast.success("Project imported successfully!");
  };

  const handleGitHubConnect = () => {
    setIsGitHubConnected(true);
    toast.success("Connected to GitHub!");
  };

  const handleGitHubPush = (message: string) => {
    toast.success(`Pushed changes: ${message}`);
  };

  const handleGitHubPull = () => {
    toast.success("Pulled latest changes!");
  };

  const handleNewProject = (name: string, newFiles: FileNode[]) => {
    setProjectName(name);
    setFiles(newFiles);
    setOpenFiles([]);
    setActiveFile(null);
    setSelectedPath(null);
    toast.success(`Created project: ${name}`);
  };

  // Helper to find parent folder and add node
  const addNodeToPath = (nodes: FileNode[], pathParts: string[], newNode: FileNode): FileNode[] => {
    if (pathParts.length === 0) {
      return [...nodes, newNode];
    }

    return nodes.map((node) => {
      if (node.type === "folder" && node.name === pathParts[0]) {
        if (pathParts.length === 1) {
          return {
            ...node,
            children: [...(node.children || []), newNode],
          };
        }
        return {
          ...node,
          children: addNodeToPath(node.children || [], pathParts.slice(1), newNode),
        };
      }
      return node;
    });
  };

  // Helper to remove node from path
  const removeNodeFromPath = (nodes: FileNode[], pathParts: string[]): FileNode[] => {
    if (pathParts.length === 1) {
      return nodes.filter((node) => node.name !== pathParts[0]);
    }

    return nodes.map((node) => {
      if (node.type === "folder" && node.name === pathParts[0]) {
        return {
          ...node,
          children: removeNodeFromPath(node.children || [], pathParts.slice(1)),
        };
      }
      return node;
    });
  };

  // Helper to rename node
  const renameNodeInPath = (nodes: FileNode[], pathParts: string[], newName: string): FileNode[] => {
    if (pathParts.length === 1) {
      return nodes.map((node) =>
        node.name === pathParts[0] ? { ...node, name: newName } : node
      );
    }

    return nodes.map((node) => {
      if (node.type === "folder" && node.name === pathParts[0]) {
        return {
          ...node,
          children: renameNodeInPath(node.children || [], pathParts.slice(1), newName),
        };
      }
      return node;
    });
  };

  const handleCreateFile = useCallback((parentPath: string, fileName: string) => {
    const pathParts = parentPath.split("/").filter(Boolean);
    const newFile: FileNode = {
      name: fileName,
      type: "file",
      content: `// ${fileName}\n`,
    };
    setFiles((prev) => addNodeToPath(prev, pathParts, newFile));
    
    // Open the new file in editor
    const fullPath = parentPath ? `${parentPath}/${fileName}` : `/${fileName}`;
    setOpenFiles((prev) => [...prev, { path: fullPath, name: fileName, content: newFile.content || "", isModified: true }]);
    setActiveFile(fullPath);
    toast.success(`Created ${fileName}`);
  }, []);

  const handleCreateFolder = useCallback((parentPath: string, folderName: string) => {
    const pathParts = parentPath.split("/").filter(Boolean);
    const newFolder: FileNode = {
      name: folderName,
      type: "folder",
      children: [],
    };
    setFiles((prev) => addNodeToPath(prev, pathParts, newFolder));
    toast.success(`Created folder ${folderName}`);
  }, []);

  const handleDeleteNode = useCallback((nodePath: string) => {
    const pathParts = nodePath.split("/").filter(Boolean);
    setFiles((prev) => removeNodeFromPath(prev, pathParts));
    
    // Close the file if it's open
    setOpenFiles((prev) => prev.filter((f) => !f.path.startsWith(nodePath)));
    if (activeFile?.startsWith(nodePath)) {
      setActiveFile(null);
    }
    toast.success("Deleted successfully");
  }, [activeFile]);

  const handleRenameNode = useCallback((nodePath: string, newName: string) => {
    const pathParts = nodePath.split("/").filter(Boolean);
    setFiles((prev) => renameNodeInPath(prev, pathParts, newName));
    
    // Update open files
    const oldName = pathParts[pathParts.length - 1];
    const newPath = nodePath.replace(new RegExp(`${oldName}$`), newName);
    setOpenFiles((prev) =>
      prev.map((f) =>
        f.path === nodePath ? { ...f, path: newPath, name: newName } : f
      )
    );
    if (activeFile === nodePath) {
      setActiveFile(newPath);
    }
    toast.success(`Renamed to ${newName}`);
  }, [activeFile]);

  const currentFile = openFiles.find((f) => f.path === activeFile);

  // Generate preview HTML from files (including file system for auto-generated files)
  // Returns HTML only for pure HTML projects; returns null for React projects so the bundler handles them
  const getPreviewHtml = useCallback(() => {
    // Helper to find file in file tree
    const findFileInTree = (nodes: FileNode[], fileName: string): FileNode | null => {
      for (const node of nodes) {
        if (node.type === 'file' && node.name === fileName) return node;
        if (node.children) {
          const found = findFileInTree(node.children, fileName);
          if (found) return found;
        }
      }
      return null;
    };

    // Check if this is a React project (has App.tsx/jsx or main.tsx/jsx)
    const hasReactFiles = ['App.tsx', 'App.jsx', 'main.tsx', 'index.tsx'].some(name => {
      const inOpen = openFiles.some(f => f.name === name);
      const inTree = findFileInTree(files, name) !== null;
      return inOpen || inTree;
    });

    // For React projects, return null so PreviewPanel uses the bundler with the files prop
    if (hasReactFiles) return null;

    // First check open files, then fall back to file tree
    const getFileContent = (fileName: string): string | null => {
      const openFile = openFiles.find(f => f.name === fileName);
      if (openFile) return openFile.content;
      const treeFile = findFileInTree(files, fileName);
      return treeFile?.content || null;
    };

    // Find index.html for pure HTML projects
    const htmlContent = getFileContent("index.html");
    const cssContent = getFileContent("styles.css") || getFileContent("style.css");
    
    if (htmlContent) {
      let html = htmlContent;
      if (cssContent) {
        html = html.replace('</head>', `<style>${cssContent}</style></head>`);
      }
      return html;
    }
    
    // Generate simple preview from current file
    if (currentFile) {
      if (currentFile.name.endsWith('.html')) {
        return currentFile.content;
      }
      if (currentFile.name.endsWith('.css')) {
        return `<!DOCTYPE html><html><head><style>${currentFile.content}</style></head><body><h1>CSS Preview</h1><p>Editing: ${currentFile.name}</p><div class="demo">Demo content</div></body></html>`;
      }
    }
    
    return null;
  }, [openFiles, currentFile, files]);

  const renderSidePanel = () => {
    switch (activeTab) {
      case "files":
        return (
          <FileExplorer
            files={files}
            onFileSelect={handleFileSelect}
            selectedPath={selectedPath}
            onCreateFile={handleCreateFile}
            onCreateFolder={handleCreateFolder}
            onDeleteNode={handleDeleteNode}
            onRenameNode={handleRenameNode}
          />
        );
      case "search":
        return <SearchPanel files={files} onResultClick={handleSearchResult} />;
      case "ai":
        return <AIChatPanel ref={aiChatRef} onCodeGenerated={handleAICodeGenerated} onFilesGenerated={handleFilesGenerated} previewHtml={getPreviewHtml()} onCaptureScreenshot={handleCaptureScreenshot} projectFiles={files} onAgentApply={handleAgentApply} onRevertLastSnapshot={handleRevertLastSnapshot} />;
      case "components":
        return <ComponentLibrary onInsertComponent={handleFilesGenerated} />;
      case "pages":
        return (
          <PageManager
            onPagesChanged={() => {}}
            onGenerateRouting={(pages) => {
              // Generate routing prompt for AI
              const pageList = pages.map(p => `${p.name} (${p.path})`).join(", ");
              const ref = aiChatRef.current || bottomAiChatRef.current;
              if (ref) {
                setActiveTab("ai");
                const prompt = `Build me a multi-page React website with these pages: ${pageList}. Include a shared navbar with links to all pages, a router setup in App.tsx, and create each page component with relevant content. Make it beautiful with a cohesive design.`;
                // Trigger via auto-fix mechanism (reuse the flow)
                ref.triggerAutoFix(`USER_REQUEST: ${prompt}`);
              }
            }}
          />
        );
      case "assets":
        return <AssetManager onInsertCode={handleAICodeGenerated} />;
      case "git":
        return <GitPanel />;
      case "extensions":
        return (
          <ExtensionsPanel
            onThemeChange={setEditorTheme}
            onRunCommand={(command, ext) => {
              if (command === "Start Pomodoro") {
                setPomodoroOpen(true);
                return;
              }
              if (command === "Format Document") {
                // Monaco exposes its formatter via the editor; trigger via keyboard shortcut hint
                document.dispatchEvent(new KeyboardEvent("keydown", {
                  key: "F", code: "KeyF", shiftKey: true, altKey: true, bubbles: true,
                }));
                toast.success("Formatting document…", { description: "Shift+Alt+F" });
                return;
              }
              if (command === "Open Git Panel") {
                setActiveTab("git");
                return;
              }
              if (command === "Toggle Copilot") {
                setAutocompleteEnabled((v) => !v);
                toast.success(autocompleteEnabled ? "Copilot disabled" : "Copilot enabled");
                return;
              }
              toast.info(`${ext.name}: ${command}`);
            }}
          />
        );
      case "terminal":
        return <TerminalPanel files={files} onFilesChange={handleTerminalFiles} />;
      case "history":
        return <HistoryPanel onRestore={(restored) => { pushSnapshot("Pre-restore", files); setFiles(restored); setPreviewKey(p => p + 1); }} />;
      case "memory":
        return <ProjectMemoryPanel />;
      case "collab":
        return <CollabPanel currentFile={activeFile ?? undefined} />;
      case "editor3d":
        return <Editor3D />;
      case "imagestudio":
        return <ImageStudioPanel />;
      case "sculpt":
        return <SculptStudio />;
      case "anime2d":
        return <Anime2DStudio />;
      case "python": {
        const pyFiles: { path: string; content: string }[] = [];
        const walkPy = (nodes: FileNode[], base = "") => {
          for (const n of nodes) {
            const p = `${base}/${n.name}`;
            if (n.type === "file" && n.name.endsWith(".py")) pyFiles.push({ path: p, content: n.content || "" });
            if (n.children) walkPy(n.children, p);
          }
        };
        walkPy(files);
        return <PythonPanel pyFiles={pyFiles} />;
      }
      case "templates":
        return <TemplateGallery onLoad={(name, tplFiles) => { pushSnapshot("Pre-template", files); handleNewProject(name, tplFiles); setPreviewKey(p => p + 1); }} />;
      case "settings":
        return (
          <SettingsPanel
            onOpenGitHub={() => setIsGitHubOpen(true)}
            onOpenGitLab={() => setIsGitLabOpen(true)}
            onExport={() => setIsExportImportOpen(true)}
            isGitHubConnected={isGitHubConnected}
            showMinimap={showMinimap}
            onMinimapToggle={setShowMinimap}
            wordWrap={wordWrap}
            onWordWrapToggle={setWordWrap}
            lineNumbers={lineNumbers}
            onLineNumbersToggle={setLineNumbers}
          />
        );
    }
  };

  return (
    <div className="h-screen flex flex-col bg-background overflow-hidden">
      <TopBar 
        projectName={projectName} 
        onSave={handleSave} 
        onRun={handleRun} 
        onNewProject={() => setIsNewProjectOpen(true)}
        onGitHub={() => setIsGitHubOpen(true)}
        onExportImport={() => setIsExportImportOpen(true)}
        onProductionExport={() => setIsProductionExportOpen(true)}
        isGitHubConnected={isGitHubConnected}
      />
      
      <NewProjectDialog
        open={isNewProjectOpen}
        onOpenChange={setIsNewProjectOpen}
        onCreateProject={handleNewProject}
      />

      <GitHubDialog
        open={isGitHubOpen}
        onOpenChange={setIsGitHubOpen}
        projectName={projectName}
        onConnect={handleGitHubConnect}
        onPush={handleGitHubPush}
        onPull={handleGitHubPull}
      />

      <GitLabDialog
        open={isGitLabOpen}
        onOpenChange={setIsGitLabOpen}
        projectName={projectName}
        files={files}
        onPull={(pulled) => { setFiles(pulled); toast.success("Project updated from GitLab"); }}
      />

      <ExportImportDialog
        open={isExportImportOpen}
        onOpenChange={setIsExportImportOpen}
        projectName={projectName}
        files={files}
        onImport={handleImportProject}
      />

      <ProductionExport
        open={isProductionExportOpen}
        onOpenChange={setIsProductionExportOpen}
        projectName={projectName}
        files={files}
      />

      <div className="flex-1 flex overflow-hidden">
        <ActivityBar activeTab={activeTab} onTabChange={setActiveTab} />

        <ResizablePanelGroup direction="horizontal" className="flex-1">
          {/* Side Panel */}
          <ResizablePanel defaultSize={20} minSize={15} maxSize={35}>
            <motion.div
              className="h-full"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.2 }}
            >
              {renderSidePanel()}
            </motion.div>
          </ResizablePanel>

          <ResizableHandle className="w-1 bg-border hover:bg-primary/50 transition-colors" />

          {/* Main Content */}
          <ResizablePanel defaultSize={55}>
            <ResizablePanelGroup direction="vertical">
              {/* Code Editor */}
              <ResizablePanel defaultSize={70}>
                <div className="h-full flex flex-col bg-editor">
                  <EditorTabs
                    tabs={openFiles}
                    activeTab={activeFile}
                    onTabSelect={setActiveFile}
                    onTabClose={handleTabClose}
                  />
                  {currentFile ? (
                    <div className="flex-1 flex flex-col">
                      <BreadcrumbBar filePath={currentFile.path} />
                      <div className="flex-1">
                        <CodeEditor
                          content={currentFile.content}
                          language={getLanguage(currentFile.name)}
                          onChange={handleCodeChange}
                          autocompleteEnabled={autocompleteEnabled}
                          onAutocompleteToggle={() => setAutocompleteEnabled(prev => !prev)}
                          editorTheme={editorTheme}
                          onThemeChange={setEditorTheme}
                          showMinimap={showMinimap}
                          wordWrap={wordWrap}
                          lineNumbers={lineNumbers}
                          revealPosition={revealPosition?.path === activeFile ? revealPosition : null}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1 flex items-center justify-center">
                      <div className="text-center">
                        <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-primary/20 to-accent/20 flex items-center justify-center">
                          <span className="text-3xl">📝</span>
                        </div>
                        <h3 className="text-lg font-medium text-foreground mb-2">No file open</h3>
                        <p className="text-sm text-muted-foreground">
                          Select a file from the explorer to start editing
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </ResizablePanel>

              <ResizableHandle className="h-1 bg-border hover:bg-primary/50 transition-colors" />

              {/* Terminal */}
              <ResizablePanel defaultSize={30} minSize={10}>
                <TerminalPanel files={files} onFilesChange={handleTerminalFiles} />
              </ResizablePanel>
            </ResizablePanelGroup>
          </ResizablePanel>

          <ResizableHandle className="w-1 bg-border hover:bg-primary/50 transition-colors" />

          {/* Preview / AI Chat */}
          <ResizablePanel defaultSize={25} minSize={20}>
            <ResizablePanelGroup direction="vertical">
              <ResizablePanel defaultSize={60}>
                <PreviewPanel
                  ref={previewRef}
                  key={previewKey}
                  html={getPreviewHtml()}
                  files={files}
                  onRefresh={() => setPreviewKey(prev => prev + 1)}
                  onPreviewError={handlePreviewError}
                  onManualFix={(err) => {
                    lastAutoFixError.current = "";
                    autoFixCooldown.current = 0;
                    handlePreviewError(err);
                  }}
                />
              </ResizablePanel>
              <ResizableHandle className="h-1 bg-border hover:bg-primary/50 transition-colors" />
              <ResizablePanel defaultSize={40}>
                <AIChatPanel ref={bottomAiChatRef} onCodeGenerated={handleAICodeGenerated} onFilesGenerated={handleFilesGenerated} previewHtml={getPreviewHtml()} onCaptureScreenshot={handleCaptureScreenshot} projectFiles={files} onAgentApply={handleAgentApply} onRevertLastSnapshot={handleRevertLastSnapshot} />
              </ResizablePanel>
            </ResizablePanelGroup>
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>

      {/* Command Palette */}
      <CommandPalette
        open={isCommandPaletteOpen}
        onOpenChange={setIsCommandPaletteOpen}
        files={files}
        onFileSelect={handleFileSelect}
        onSave={handleSave}
        onExport={() => setIsExportImportOpen(true)}
        onImport={() => setIsExportImportOpen(true)}
        onRefreshPreview={() => setPreviewKey(prev => prev + 1)}
        onNewFile={() => handleCreateFile("/src", "NewFile.tsx")}
        onNewFolder={() => handleCreateFolder("/src", "new-folder")}
        onNewProject={() => setIsNewProjectOpen(true)}
        onOpenGitHub={() => setIsGitHubOpen(true)}
        onOpenSettings={() => setActiveTab("settings")}
        onOpenSearch={() => setActiveTab("search")}
        onOpenTerminal={() => setActiveTab("terminal")}
        onRun={handleRun}
      />

      {/* Status Bar */}
      <StatusBar
        activeFile={activeFile}
        lineCount={currentFile?.content.split("\n").length}
        isAIEnabled={autocompleteEnabled}
      />

      {/* Pomodoro extension widget */}
      <PomodoroWidget open={pomodoroOpen} onClose={() => setPomodoroOpen(false)} />
    </div>
  );
};

export default IDE;
