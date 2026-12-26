import { useMemo, useState } from 'react';
import { Check, Copy, FileCode, FileJson, FileText } from 'lucide-react';
import { generateExtensionFiles } from '../extension/extensionFiles';
import type { ExtensionConfig } from '../types';

interface ExtensionCodeViewProps {
  config: ExtensionConfig;
}

export function ExtensionCodeView({ config }: ExtensionCodeViewProps) {
  const files = useMemo(() => generateExtensionFiles(config), [config]);
  const [selectedPath, setSelectedPath] = useState<string>(files[0].path);
  const [copied, setCopied] = useState<boolean>(false);

  const activeFile = files.find((f) => f.path === selectedPath) || files[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const iconFor = (lang: string) => {
    if (lang === 'json') return <FileJson className="h-4 w-4 text-[#d97706] shrink-0" />;
    if (lang === 'markdown') return <FileText className="h-4 w-4 text-[#94a3b8] shrink-0" />;
    return <FileCode className="h-4 w-4 text-[#8b5cf6] shrink-0" />;
  };

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-[#232b3a]">
        <h2 className="text-lg font-semibold text-[#f1f5f9]">Manifest V3 extension source</h2>
        <p className="text-sm text-[#94a3b8] mt-0.5">
          These exact files are packaged into your downloadable ZIP with your current settings baked in.
        </p>
      </div>

      <div className="border border-[#232b3a] rounded-xl bg-[#131822] overflow-hidden grid grid-cols-1 lg:grid-cols-4">
        {/* File sidebar */}
        <div className="lg:border-r border-b lg:border-b-0 border-[#232b3a] divide-y divide-[#1a2130]">
          {files.map((file) => {
            const isActive = file.path === activeFile.path;
            return (
              <button
                key={file.path}
                type="button"
                onClick={() => setSelectedPath(file.path)}
                className={`w-full text-left px-4 py-3 flex items-center gap-2.5 text-sm transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#1a2130] text-[#f1f5f9] font-medium'
                    : 'text-[#94a3b8] hover:bg-[#1a2130]/60 hover:text-[#f1f5f9]'
                }`}
              >
                {iconFor(file.language)}
                <span className="font-mono text-xs truncate">{file.path}</span>
              </button>
            );
          })}
        </div>

        {/* Code viewer */}
        <div className="lg:col-span-3 flex flex-col min-w-0">
          <div className="px-5 py-3.5 border-b border-[#232b3a] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-mono text-sm font-medium text-[#f1f5f9]">
                {activeFile.path}
              </div>
              <p className="text-xs text-[#94a3b8] mt-0.5">{activeFile.description}</p>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#232b3a] hover:bg-[#1a2130] text-xs font-medium text-[#f1f5f9] transition-colors whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#16a34a]" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy file
                </>
              )}
            </button>
          </div>

          <pre className="p-5 overflow-auto max-h-[620px] bg-[#0b0e14] text-xs leading-6 font-mono text-[#e2e8f0]">
            <code>{activeFile.content}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}
