import type { ProjectTemplateData } from '../components/projects/types';

/*
 * Ways to start a project, above the Projects page's grid. Each opens two
 * setup screens: its question (whose answer names the project), then
 * reference materials. The project starts with the template's line about it
 * and its instructions. Stand-ins; the backend can send its own.
 */

export type ProjectTemplate = ProjectTemplateData & {
  /** Step 1's heading: "Create a trip project". */
  setupTitle: string;
  /** Step 1's question; the answer names the project. */
  question: string;
  /** What the ⓘ beside the question says. */
  questionHint: string;
  projectDescription: string;
  instructions: string;
};

const NAME_HINT = 'Your answer names the project. You can change it later.';

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  {
    id: 'trip',
    title: 'Trip project',
    description: 'Turn the places you’ve saved into a plan',
    art: 'trip',
    setupTitle: 'Create a trip project',
    question: 'Where are you going?',
    questionHint: NAME_HINT,
    projectDescription: 'Where I’m going and what I’ve saved for it',
    instructions:
      'I’m planning a trip. Use the places, food and things to do I’ve saved for it first. When I ask for a plan, group it by day and area, and say which saved post each idea came from.',
  },
  {
    id: 'cooking',
    title: 'Cooking project',
    description: 'Cook the recipes you keep saving',
    art: 'cooking',
    setupTitle: 'Create a cooking project',
    question: 'What do you want to cook more of?',
    questionHint: NAME_HINT,
    projectDescription: 'Recipes I’ve saved and want to make',
    instructions:
      'Help me cook what I’ve saved. Suggest recipes from my saves first, keep them to what fits a weeknight unless I say otherwise, and turn a week of them into one shopping list when I ask.',
  },
  {
    id: 'learning',
    title: 'Learning project',
    description: 'Plan your learning from saved tutorials',
    art: 'learning',
    setupTitle: 'Create a learning project',
    question: 'What are you learning?',
    questionHint: NAME_HINT,
    projectDescription: 'What I’m learning and the videos that teach it',
    instructions:
      'I’m learning something new. Explain from first principles, then point me to the tutorials and explainers I’ve saved on it, in the order I should watch them.',
  },
];
