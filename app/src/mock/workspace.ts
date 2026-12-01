import type { ChatRecord, ContextItem, MemoryNote, ProjectRecord, WorkspaceSnapshot } from '../workspace/types';

/*
 * Stand-in projects and chats for the playground, as in the design: what a
 * device starts with before anything is kept (createLocalWorkspaceStore's
 * seed). Made up; no real person's data.
 */

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

const project = (id: string, name: string, age: number, more: Partial<ProjectRecord> = {}): ProjectRecord => ({
  id,
  name,
  description: '',
  instructions: '',
  parentId: null,
  pinned: true,
  archivedAt: null,
  useAccountMemory: true,
  createdAt: daysAgo(age),
  updatedAt: daysAgo(age),
  ...more,
});

/** Something in a project's context: a file (its text, if a text file), pasted text, or a folder. */
const ctx = (id: string, projectId: string, name: string, age: number, more: Partial<ContextItem> = {}): ContextItem => ({
  id,
  projectId,
  parentId: null,
  kind: 'file',
  name,
  size: more.text ? new TextEncoder().encode(more.text).length : 0,
  createdAt: daysAgo(age),
  ...more,
});

const note = (id: string, projectId: string, title: string, summary: string, body: string, age: number): MemoryNote => ({ id, projectId, title, summary, body, updatedAt: daysAgo(age) });

const chat = (id: string, title: string, projectId: string | null, age: number, flags?: ChatRecord['flags']): ChatRecord => ({
  id,
  title,
  projectId,
  createdAt: daysAgo(age),
  updatedAt: daysAgo(age),
  ...(flags ? { flags } : {}),
});

/** A scroll session started in a project: what was searched for. */
const scroll = (id: string, title: string, projectId: string, age: number): ChatRecord => ({ ...chat(id, title, projectId, age), kind: 'scroll' });

export const WORKSPACE_SEED: WorkspaceSnapshot = {
  projects: [
    project('life', 'Life + Productivity', 60, { description: 'Habits, routines and the small systems that keep my week running' }),
    project('work', 'Work', 50),
    project('art', 'Art + Creativity', 45, {
      description: 'What I’m drawing, modelling and collecting references for',
      instructions: 'I’m learning Blender and digital painting. Point me to the tutorials and references I’ve saved before suggesting new ones, and keep answers practical.',
    }),
    project('learning', 'Learning', 70, {
      pinned: false,
      description: 'I hope to push the boundary of my knowledge in fields of my choice',
      instructions: 'Explain from first principles, then point to the videos I’ve saved on the topic.',
    }),
    project('cooking', 'Weeknight cooking', 30, { pinned: false, description: 'Recipes I’ve saved and actually want to make' }),
    project('lisbon', 'Lisbon trip', 20, { pinned: false }),
    project('flat', 'Finding a flat', 120, { pinned: false, archivedAt: daysAgo(40), description: 'Listings and neighbourhood videos I saved while moving' }),
  ],
  chats: [
    chat('l1', 'Linear algebra: eigenvectors, visually', 'learning', 5),
    scroll('l2', 'Physics explainers I saved', 'learning', 6),
    chat('l3', 'Codeforces lock and unlock problem', 'learning', 12),
    chat('l4', 'Subsequence sum DP problem', 'learning', 25),
    scroll('k1', 'Quick pasta reels', 'cooking', 3),
    chat('k2', 'A week of dinners from what I saved', 'cooking', 10),
    chat('t1', 'Cafés from my saved reels', 'lisbon', 7),
    chat('c0', 'Morning routine ideas', 'life', 1),
    chat('c1', 'Advertisement project inspiration', 'work', 2),
    chat('c2', 'Instagram trends search', 'work', 9),
    chat('c3', 'Learning projects', 'art', 4),
    chat('c4', 'Finding inspiration for art', 'art', 41),
    // Recents: not in a project. Flags put a rule or board icon on the row.
    chat('r1', 'Opportunities on LinkedIn', null, 0, ['rule']),
    chat('r2', 'Videos to prepare for Linear Algebra midterm', null, 1, ['board']),
    chat('r3', 'Easy Blender tutorials', null, 3, ['board']),
    chat('r4', 'Physics problems', null, 5),
    chat('r5', 'Plugins for Digestr', null, 8),
    chat('r6', 'Identifying the best trends', null, 12, ['rule', 'board']),
  ],
  context: [
    ctx('lx1', 'learning', 'Linear algebra notes.md', 9, {
      text: '# Linear algebra\n\n- Eigenvectors keep their direction under a matrix; the eigenvalue is how much they stretch.\n- A basis is a set of vectors that spans the space with nothing extra.\n- Still shaky: change of basis, and why similar matrices share eigenvalues.\n',
    }),
    ctx('lx2', 'learning', 'How I like to learn', 14, {
      kind: 'text',
      text: 'Start from a picture or a worked example before the formal definition. Ask me to explain it back. Keep each step small, and tell me which of my saved videos covers it.',
    }),
    ctx('lx3', 'learning', 'Physics', 20, { kind: 'folder' }),
    ctx('lx4', 'learning', 'Projectile motion.md', 20, { parentId: 'lx3', text: '# Projectile motion\n\nHorizontal speed stays the same; vertical speed changes by g each second. Range is greatest at 45° on flat ground.\n' }),
    ctx('lx5', 'learning', 'Midterm formula sheet.pdf', 20, { parentId: 'lx3', size: 184_320, mime: 'application/pdf' }),
    ctx('lx6', 'learning', 'Units and notation.txt', 21, { parentId: 'lx3', text: 'Bold for vectors, hats for unit vectors, dots for time derivatives.' }),
    ctx('ax1', 'art', 'Blender shortcuts.md', 12, { text: '# Blender shortcuts\n\n- G, R, S: move, rotate, scale\n- Tab: edit mode\n- Ctrl+R: loop cut\n- Numpad 0: camera view\n' }),
    ctx('ax2', 'art', 'Colour palette references.pdf', 16, { size: 2_457_600, mime: 'application/pdf' }),
  ],
  memory: [
    note('lm1', 'learning', 'What you know', 'Solid on vectors and derivatives; shaky on change of basis…', 'Solid: vectors, dot products, derivatives, projectile motion. Shaky: change of basis, similar matrices, rotational motion. Next: change of basis with a worked 2×2 example.', 3),
    note('lm2', 'learning', 'How you learn best', 'Pictures and worked examples before definitions…', 'You understand fastest from a picture or a worked example, then the definition. You like to explain it back in your own words, and prefer short videos you’ve already saved over new ones.', 9),
    note('lm3', 'learning', 'Practice problems', 'Codeforces and DP problems you’ve worked through…', 'Worked through: lock and unlock (greedy), subsequence sum (DP over prefix sums). You get stuck on stating the DP state; start there next time.', 12),
    note('am1', 'art', 'Current projects', 'A low-poly room in Blender and a painting study…', 'A low-poly room in Blender (lighting next) and a digital painting study of warm interiors. You save more lighting tutorials than modelling ones.', 4),
    note('fm1', 'life', 'Routines', 'A morning routine you’re trying, and what stuck…', 'Trying: a 20-minute morning walk and planning the day before checking messages. What stuck so far: the walk, most weekdays.', 2),
  ],
};
