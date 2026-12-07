import { Search, X, CaseSensitive, WholeWord, Regex } from "lucide-react";
import { useMemo, useState, useEffect } from "react";
import type { FileNode } from "@/components/FileExplorer";
import { searchFiles, type SearchHit } from "@/lib/vfs";

interface SearchPanelProps {
  files: FileNode[];
  onResultClick?: (path: string, line: number, column: number) => void;
}

const SearchPanel = ({ files, onResultClick }: SearchPanelProps) => {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [regex, setRegex] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), 200);
    return () => clearTimeout(t);
  }, [query]);

  const { hits, error } = useMemo(() => {
    if (!debounced) return { hits: [] as SearchHit[], error: null as string | null };
    try {
      return { hits: searchFiles(files, debounced, { caseSensitive, wholeWord, regex }), error: null };
    } catch (e: any) {
      return { hits: [] as SearchHit[], error: e?.message || "Invalid pattern" };
    }
  }, [files, debounced, caseSensitive, wholeWord, regex]);

  const grouped = useMemo(() => {
    const m = new Map<string, SearchHit[]>();
    for (const h of hits) m.set(h.path, [...(m.get(h.path) || []), h]);
    return [...m.entries()];
  }, [hits]);

  const Toggle = ({ on, set, label, Icon }: { on: boolean; set: (v: boolean) => void; label: string; Icon: any }) => (
    <button type="button" title={label} aria-label={label} aria-pressed={on} onClick={() => set(!on)}
      className={`p-1 rounded ${on ? "bg-primary/30 text-primary" : "text-muted-foreground hover:text-foreground"}`}>
      <Icon className="w-4 h-4" />
    </button>
  );

  return (
    <div className="h-full bg-sidebar flex flex-col">
      <div className="p-3 border-b border-border space-y-2">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search in files..."
            className="w-full bg-input border border-border rounded-lg pl-9 pr-8 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 placeholder:text-muted-foreground" />
          {query && (
            <button onClick={() => setQuery("")} aria-label="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2">
              <X className="w-4 h-4 text-muted-foreground hover:text-foreground" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-1">
          <Toggle on={caseSensitive} set={setCaseSensitive} label="Match case" Icon={CaseSensitive} />
          <Toggle on={wholeWord} set={setWholeWord} label="Match whole word" Icon={WholeWord} />
          <Toggle on={regex} set={setRegex} label="Use regular expression" Icon={Regex} />
          {debounced && !error && (
            <span className="ml-auto text-xs text-muted-foreground">{hits.length}{hits.length >= 500 ? "+" : ""} results in {grouped.length} files</span>
          )}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto scrollbar-thin p-2">
        {error ? (
          <p className="text-sm text-destructive p-2">{error}</p>
        ) : grouped.length > 0 ? (
          <div className="space-y-3">
            {grouped.map(([path, list]) => (
              <div key={path}>
                <div className="text-xs font-medium text-foreground/90 px-1 mb-1 truncate">{path} <span className="text-muted-foreground">({list.length})</span></div>
                {list.map((h, i) => {
                  const start = Math.max(0, h.column - 1 - 30);
                  const before = h.text.slice(start, h.column - 1);
                  const match = h.text.slice(h.column - 1, h.column - 1 + h.matchLength);
                  const after = h.text.slice(h.column - 1 + h.matchLength, h.column - 1 + h.matchLength + 60);
                  return (
                    <button key={i} onClick={() => onResultClick?.(h.path, h.line, h.column)}
                      className="w-full text-left px-2 py-1 rounded hover:bg-secondary/50 text-xs font-mono truncate block">
                      <span className="text-muted-foreground mr-2">{h.line}</span>
                      {start > 0 && "…"}{before}<mark className="bg-primary/40 text-foreground rounded-sm">{match}</mark>{after}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        ) : debounced ? (
          <p className="text-sm text-muted-foreground text-center py-4">No results found</p>
        ) : (
          <p className="text-sm text-muted-foreground text-center py-4">Search across every file in your project</p>
        )}
      </div>
    </div>
  );
};

export default SearchPanel;
