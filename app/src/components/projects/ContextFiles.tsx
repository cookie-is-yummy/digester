import { useRef, useState, type DragEvent, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { DocumentsArt, FileGlyph, RemoveGlyph } from './glyphs';
import './ContextFiles.css';

/**
 * Files picked to give a project as context: what the person chose, as the
 * page shows it. Kept in the page only; attaching them to the project comes
 * with the Context editor.
 */
export type PickedFile = { id: string; name: string; size: number; file: File };

/** PDFs, documents and plain text. */
export const CONTEXT_ACCEPT = '.pdf,.doc,.docx,.txt,.md,.rtf,.csv,.json,.html,application/pdf,text/*';

let counter = 0;
export function pickedFiles(list: FileList | readonly File[]): PickedFile[] {
  return [...list].map((file) => ({ id: `file_${++counter}`, name: file.name, size: file.size, file }));
}

/** "PDF · 1.2 MB". */
export function describeFile(f: Pick<PickedFile, 'name' | 'size'>) {
  const ext = f.name.includes('.') ? f.name.split('.').pop()!.toUpperCase() : 'File';
  const size = f.size < 1024 ? `${f.size} B` : f.size < 1024 * 1024 ? `${Math.round(f.size / 1024)} KB` : `${(f.size / 1024 / 1024).toFixed(1)} MB`;
  return `${ext} · ${size}`;
}

/** A hidden file input and a way to open it. */
function useFileInput(onAdd: (files: PickedFile[]) => void) {
  const input = useRef<HTMLInputElement>(null);
  const element = (
    <input
      ref={input}
      type="file"
      multiple
      accept={CONTEXT_ACCEPT}
      hidden
      onChange={(e) => {
        if (e.target.files?.length) onAdd(pickedFiles(e.target.files));
        e.target.value = ''; // the same file can be picked again after it's removed
      }}
    />
  );
  return { open: () => input.current?.click(), element };
}

/** A button that opens the file picker: "+ Add context", or the "+" by a heading. */
export function AddFilesButton({ onAdd, className, label, children }: { onAdd: (files: PickedFile[]) => void; className: string; label?: string; children: ReactNode }) {
  const picker = useFileInput(onAdd);
  return (
    <>
      <button type="button" className={className} aria-label={label} onClick={picker.open}>
        {children}
      </button>
      {picker.element}
    </>
  );
}

/**
 * A soft box to drop files on, or click to pick them (Image 3): a drawing of
 * pages and a line about what goes in. Dragged over, it takes a deeper fill.
 */
export function FileDropzone({ text, onAdd }: { text: ReactNode; onAdd: (files: PickedFile[]) => void }) {
  const picker = useFileInput(onAdd);
  const [over, setOver] = useState(false);
  const hasFiles = (e: DragEvent) => [...e.dataTransfer.types].includes('Files');
  return (
    <>
      <button
        type="button"
        className="sd-dropzone"
        data-over={over || undefined}
        onClick={picker.open}
        onDragOver={(e) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (e.dataTransfer.files.length) onAdd(pickedFiles(e.dataTransfer.files));
        }}
      >
        <span className="sd-dropzone__art">
          <DocumentsArt />
        </span>
        <span className="sd-dropzone__text">{text}</span>
      </button>
      {picker.element}
    </>
  );
}

/** The files picked so far, each with its kind and size and a button to take it away. They open in and close up. */
export function PickedFileList({ files, onRemove }: { files: readonly PickedFile[]; onRemove: (id: string) => void }) {
  return (
    <ul className="sd-picked-files" aria-label="Files to add">
      <AnimatePresence initial={false}>
        {files.map((f) => (
          <motion.li
            key={f.id}
            className="sd-picked-file"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.3, 0, 0.2, 1] }}
          >
            <span className="sd-picked-file__row">
              <span className="sd-picked-file__icon">
                <FileGlyph />
              </span>
              <span className="sd-picked-file__name">{f.name}</span>
              <span className="sd-picked-file__meta">{describeFile(f)}</span>
              <button type="button" className="sd-picked-file__remove" aria-label={`Remove ${f.name}`} onClick={() => onRemove(f.id)}>
                <RemoveGlyph />
              </button>
            </span>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
