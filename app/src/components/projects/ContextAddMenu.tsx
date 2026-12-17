import { useRef, type RefObject } from 'react';
import { Menu, MenuDivider, MenuItem, MenuSubmenu } from '../menu/Menu';
import { CONTEXT_ACCEPT } from './ContextFiles';
import { ClipGlyph, FileGlyph, FolderGlyph, LinkFolderGlyph, TextGlyph } from './glyphs';

export type ContextAddMenuProps = {
  open: boolean;
  onClose: () => void;
  /** The "Add" it opens from (the side row's, or the Context dialog's). */
  anchorRef: RefObject<HTMLElement | null>;
  /** Files picked on this device; a folder picked whole comes as its files, with their paths. */
  onFiles: (files: File[]) => void;
  onAddText: () => void;
  onLinkFolder: () => void;
};

/**
 * The ways to add context (Image 2): upload files or a whole folder from
 * this device, paste text, or link a folder on this computer. The file
 * pickers sit outside the menu, so they stay when it closes.
 */
export function ContextAddMenu({ open, onClose, anchorRef, onFiles, onAddText, onLinkFolder }: ContextAddMenuProps) {
  const filesRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const picked = (input: HTMLInputElement) => {
    if (input.files?.length) onFiles([...input.files]);
    input.value = ''; // the same files can be picked again
  };
  return (
    <>
      <input ref={filesRef} type="file" multiple accept={CONTEXT_ACCEPT} hidden onChange={(e) => picked(e.currentTarget)} />
      <input
        ref={(el) => {
          folderRef.current = el;
          // A folder picker isn't a React prop yet.
          el?.setAttribute('webkitdirectory', '');
        }}
        type="file"
        multiple
        hidden
        onChange={(e) => picked(e.currentTarget)}
      />
      <Menu open={open} onClose={onClose} anchorRef={anchorRef} placement="bottom-end" offset={5} width={232} aria-label="Add context">
        <MenuSubmenu id="upload" label="Upload from device" icon={<ClipGlyph />} width={170}>
          <MenuItem label="Files…" icon={<FileGlyph />} onSelect={() => filesRef.current?.click()} />
          <MenuItem label="Folder…" icon={<FolderGlyph />} onSelect={() => folderRef.current?.click()} />
        </MenuSubmenu>
        <MenuItem label="Add text content" icon={<TextGlyph />} onSelect={onAddText} />
        <MenuDivider />
        <MenuItem label="Link local folder" icon={<LinkFolderGlyph />} onSelect={onLinkFolder} />
      </Menu>
    </>
  );
}
