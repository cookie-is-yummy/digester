import type { ProjectTemplateData } from '../components/projects/types';

/*
 * Ways to start a project, above the Projects page's grid: each makes a
 * project with a name, a line about it and instructions to start from.
 * Stand-ins; the backend can send its own.
 */

export type ProjectTemplate = ProjectTemplateData & { name: string; projectDescription: string; instructions: string };

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  {
    id: 'trip',
    title: 'Trip project',
    description: 'Turn the places you’ve saved into a plan',
    art: 'trip',
    name: 'New trip',
    projectDescription: 'Where I’m going and what I’ve saved for it',
    instructions:
      'I’m planning a trip. Use the places, food and things to do I’ve saved for it first. When I ask for a plan, group it by day and area, and say which saved post each idea came from.',
  },
  {
    id: 'cooking',
    title: 'Cooking project',
    description: 'Cook the recipes you keep saving',
    art: 'cooking',
    name: 'Cooking',
    projectDescription: 'Recipes I’ve saved and want to make',
    instructions:
      'Help me cook what I’ve saved. Suggest recipes from my saves first, keep them to what fits a weeknight unless I say otherwise, and turn a week of them into one shopping list when I ask.',
  },
  {
    id: 'learning',
    title: 'Learning project',
    description: 'Plan your learning from saved tutorials',
    art: 'learning',
    name: 'Learning',
    projectDescription: 'What I’m learning and the videos that teach it',
    instructions:
      'I’m learning something new. Explain from first principles, then point me to the tutorials and explainers I’ve saved on it, in the order I should watch them.',
  },
];
