import { useMemo } from "react";
import { FileText, Github } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FileNode } from "@/components/FileExplorer";
import { listFiles } from "@/lib/vfs";

interface GitPanelProps {
  files: FileNode[];
  onOpenGitHub: () => void;
  onFileSelect: (path: string) => void;
}

const GitPanel = ({ files, onOpenGitHub, onFileSelect }: GitPanelProps) => {
  const projectFiles = useMemo(() => listFiles(files), [files]);
  return (
    <div className="h-full flex flex-col bg-sidebar min-w-0">
      <div className="p-3 border-b border-border space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Source Control</h2>
        <p className="text-sm text-muted-foreground">No repository connected</p>
        <Button variant="outline" className="w-full gap-2" onClick={onOpenGitHub}><Github className="w-4 h-4" />GitHub setup</Button>
      </div>
      <div className="p-3 text-xs text-muted-foreground border-b border-border">Project files ({projectFiles.length})</div>
      <div className="flex-1 overflow-y-auto p-1">
        {projectFiles.map((file) => (
          <Button key={file.path} variant="ghost" className="w-full justify-start text-xs font-normal h-auto py-2 px-2 gap-2" title={file.path} onClick={() => onFileSelect(file.path)}>
            <FileText className="h-3 w-3 shrink-0 text-muted-foreground" /><span className="truncate">{file.path.replace(/^\//, "")}</span>
          </Button>
        ))}
        {projectFiles.length === 0 && <p className="p-2 text-xs text-muted-foreground">No project files</p>}
      </div>
    </div>
  );
};
export default GitPanel;
