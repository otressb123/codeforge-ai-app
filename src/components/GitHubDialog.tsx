import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Github, Upload, Download, Link } from "lucide-react";

interface GitHubDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectName: string;
}

const GitHubDialog = ({ open, onOpenChange, projectName }: GitHubDialogProps) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-[500px] bg-sidebar border-border max-h-[85vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2"><Github className="h-5 w-5" />GitHub</DialogTitle>
        <DialogDescription className="break-words">{projectName} · Not connected</DialogDescription>
      </DialogHeader>
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">GitHub account access is not configured for this app. A workspace owner must configure a GitHub client in Lovable’s App User Connectors settings before account connection and repository sync can be enabled.</p>
        <p className="text-sm text-muted-foreground">No GitHub repositories have been created or changed.</p>
        <Button disabled className="w-full gap-2"><Link className="h-4 w-4" />Connection setup required</Button>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" disabled><Upload className="h-4 w-4 mr-2" />Push</Button>
          <Button variant="outline" disabled><Download className="h-4 w-4 mr-2" />Pull</Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>
);
export default GitHubDialog;
