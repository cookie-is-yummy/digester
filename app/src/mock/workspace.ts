import type { ChatRecord, ProjectRecord, WorkspaceSnapshot } from '../workspace/types';

/*
 * Stand-in projects and chats for the playground, as in the design: what a
 * device starts with before anything is kept (createLocalWorkspaceStore's
 * seed). Made up; no real person's data.
 */

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

const project = (id: string, name: string, age: number): ProjectRecord => ({ id, name, parentId: null, pinned: true, createdAt: daysAgo(age), updatedAt: daysAgo(age) });

const chat = (id: string, title: string, projectId: string | null, age: number, flags?: ChatRecord['flags']): ChatRecord => ({
  id,
  title,
  projectId,
  createdAt: daysAgo(age),
  updatedAt: daysAgo(age),
  ...(flags ? { flags } : {}),
});

export const WORKSPACE_SEED: WorkspaceSnapshot = {
  projects: [project('life', 'Life + Productivity', 60), project('work', 'Work', 50), project('art', 'Art + Creativity', 45)],
  chats: [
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
};
