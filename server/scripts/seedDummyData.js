import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { challenges } from '../data/challenges.js';
import { AgentRun } from '../models/AgentRun.js';
import { AuditLog } from '../models/AuditLog.js';
import { Chat } from '../models/Chat.js';
import { Progress } from '../models/Progress.js';
import { Payment } from '../models/Payment.js';
import { Plan } from '../models/Plan.js';
import { ProjectRecommendation } from '../models/ProjectRecommendation.js';
import { Roadmap } from '../models/Roadmap.js';
import { Subscription } from '../models/Subscription.js';
import { TokenTransaction } from '../models/TokenTransaction.js';
import { User } from '../models/User.js';
import { ensureBillingDefaults } from '../services/billingService.js';

const SEED_PASSWORD = process.env.SEED_PASSWORD || 'Seed@12345';
const DAY = 24 * 60 * 60 * 1000;

const seedUsers = [
  {
    key: 'superadmin',
    name: 'Seed Superadmin',
    email: 'seed.superadmin@lifepilot.local',
    role: 'superadmin',
    skillLevel: 'intermediate',
    preferredLanguage: 'Full Stack Web Development',
    dailyStudyTime: 90,
    learningGoal: 'Review platform data and support learners',
    onboardingCompleted: true,
  },
  {
    key: 'admin',
    name: 'Seed Admin',
    email: 'seed.admin@lifepilot.local',
    role: 'admin',
    skillLevel: 'intermediate',
    preferredLanguage: 'React.js',
    dailyStudyTime: 45,
    learningGoal: 'Keep the learning community safe and well organised',
    onboardingCompleted: true,
  },
  {
    key: 'ava',
    name: 'Ava Sharma',
    email: 'seed.ava@lifepilot.local',
    role: 'user',
    skillLevel: 'beginner',
    preferredLanguage: 'React.js',
    dailyStudyTime: 90,
    learningGoal: 'Ship a React portfolio and land a frontend internship',
    onboardingCompleted: true,
  },
  {
    key: 'noah',
    name: 'Noah Patel',
    email: 'seed.noah@lifepilot.local',
    role: 'user',
    skillLevel: 'absolute-beginner',
    preferredLanguage: 'Python',
    dailyStudyTime: 45,
    learningGoal: 'Automate repetitive work with Python scripts',
    onboardingCompleted: true,
  },
  {
    key: 'mia',
    name: 'Mia Chen',
    email: 'seed.mia@lifepilot.local',
    role: 'user',
    skillLevel: 'beginner',
    preferredLanguage: 'HTML, CSS & JavaScript',
    dailyStudyTime: 60,
    learningGoal: 'Build responsive websites for local businesses',
    onboardingCompleted: true,
  },
  {
    key: 'liam',
    name: 'Liam Brooks',
    email: 'seed.liam@lifepilot.local',
    role: 'user',
    status: 'suspended',
    skillLevel: 'intermediate',
    preferredLanguage: 'Full Stack Web Development',
    dailyStudyTime: 120,
    learningGoal: 'Deploy a full-stack capstone project',
    onboardingCompleted: true,
  },
];

function daysAgo(days, hour = 10) {
  const date = new Date(Date.now() - days * DAY);
  date.setUTCHours(hour, 0, 0, 0);
  return date;
}

function addMonths(date, months) {
  const next = new Date(date);
  next.setUTCMonth(next.getUTCMonth() + months);
  return next;
}

function topic(title, explanation, estimatedMinutes, options = {}) {
  const hasCompletion = options.completedDaysAgo !== undefined;
  return {
    title,
    explanation,
    estimatedMinutes,
    exercises: options.exercises || [],
    miniProject: options.miniProject || '',
    completed: hasCompletion,
    completedAt: hasCompletion ? daysAgo(options.completedDaysAgo, 16) : null,
  };
}

function phase(title, description, estimatedHours, topics) {
  return { title, description, estimatedHours, topics };
}

const roadmapBlueprints = {
  ava: [
    {
      key: 'ava-active',
      title: 'React Portfolio Sprint',
      description:
        'A focused React path that turns component basics into a deployed portfolio with routing, API data and a written case study.',
      learningGoal: 'Ship a polished React portfolio and prepare for frontend interviews',
      language: 'React.js',
      skillLevel: 'beginner',
      status: 'published',
      isActive: true,
      publishedDaysAgo: 12,
      phases: [
        phase('React core refresher', 'Practice the component, state and form patterns used in every React app.', 8, [
          topic(
            'Components and props',
            'Components split the interface into reusable pieces, and props pass read-only data from a parent to a child.',
            45,
            {
              completedDaysAgo: 11,
              exercises: ['Build a reusable profile card', 'Pass a list of skills into the card'],
              miniProject: 'Create a team directory with one reusable member card.',
            }
          ),
          topic(
            'State and events',
            'State holds values that change while the app is running, while event handlers update that state safely.',
            50,
            {
              completedDaysAgo: 9,
              exercises: ['Build a counter', 'Toggle a details panel with a button'],
              miniProject: 'Create a flashcard that flips between the question and answer.',
            }
          ),
          topic(
            'Forms and validation',
            'Controlled inputs keep form values in React state so validation messages and submit buttons always match the data.',
            45,
            {
              exercises: ['Validate an email field', 'Disable submit until the form is valid'],
              miniProject: 'Build a study-session form with a live summary card.',
            }
          ),
        ]),
        phase('Data and routing', 'Load real data from an API and move between portfolio pages without a full reload.', 9, [
          topic(
            'Fetching API data',
            'Fetch requests are asynchronous, so components need loading and error states while the data is on its way.',
            55,
            {
              completedDaysAgo: 5,
              exercises: ['Fetch a list of projects', 'Show a retry button after a failed request'],
              miniProject: 'Build a project gallery backed by a public JSON API.',
            }
          ),
          topic(
            'React Router essentials',
            'Client-side routing maps URLs to components and keeps shared layouts mounted between page changes.',
            45,
            {
              exercises: ['Create home, projects and contact routes', 'Add a shared navigation bar'],
              miniProject: 'Turn the portfolio into a three-page site with a 404 page.',
            }
          ),
          topic(
            'Loading and error states',
            'Small, predictable loading and error components make every API-powered screen easier to trust.',
            35,
            {
              exercises: ['Build a skeleton card', 'Add a reusable error panel'],
              miniProject: 'Create a DataState wrapper for the portfolio project gallery.',
            }
          ),
        ]),
        phase('Ship the portfolio', 'Deploy the app, test it on small screens and present the work clearly.', 6, [
          topic(
            'Deployment checklist',
            'A deployment checklist covers environment variables, production builds, redirects and a final smoke test.',
            40,
            {
              exercises: ['Write every required environment variable', 'Test deep links in production'],
              miniProject: 'Deploy the portfolio to a public URL and test it on a phone.',
            }
          ),
          topic(
            'Case study and polish',
            'A concise case study explains the problem, the decisions and the result, which is often more useful than another small feature.',
            40,
            {
              exercises: ['Write a three-sentence project summary', 'List two tradeoffs you made'],
              miniProject: 'Add a case-study page with screenshots and a live demo link.',
            }
          ),
        ]),
      ],
    },
    {
      key: 'ava-archived',
      title: 'JavaScript Interview Warmup',
      description:
        'An archived warmup path covering the JavaScript array, string and async patterns that appear in junior frontend interviews.',
      learningGoal: 'Refresh JavaScript fundamentals before interview season',
      language: 'HTML, CSS & JavaScript',
      skillLevel: 'beginner',
      status: 'published',
      isActive: false,
      publishedDaysAgo: 48,
      phases: [
        phase('Language essentials', 'Rebuild confidence with values, functions and array methods.', 6, [
          topic('Array methods', 'map, filter and reduce transform arrays without mutating the original data.', 35, {
            completedDaysAgo: 43,
            exercises: ['Double every number with map', 'Filter active users'],
            miniProject: 'Build a small expense summary with filter and reduce.',
          }),
          topic('Strings and objects', 'String methods and object destructuring make everyday data shaping much shorter.', 30, {
            completedDaysAgo: 41,
            exercises: ['Reverse a string', 'Destructure a nested user object'],
            miniProject: 'Format a list of names into display labels.',
          }),
        ]),
        phase('Async practice', 'Understand promises and async/await before the next mock interview.', 5, [
          topic('Promises and async/await', 'Promises represent work that finishes later, and async/await lets you read that flow like synchronous code.', 45, {
            completedDaysAgo: 39,
            exercises: ['Wait for two requests in sequence', 'Catch and display an API error'],
            miniProject: 'Build a weather lookup with graceful error handling.',
          }),
          topic('Debounce and timing', 'Debouncing delays work until the user pauses, which avoids sending a request on every keystroke.', 35, {
            completedDaysAgo: 37,
            exercises: ['Debounce a search input', 'Compare throttling and debouncing'],
            miniProject: 'Build a live search box that only searches after typing stops.',
          }),
        ]),
      ],
    },
    {
      key: 'ava-draft',
      title: 'Advanced React Patterns',
      description:
        'A private draft path for compound components, context and performance profiling once the portfolio is live.',
      learningGoal: 'Learn patterns for larger React codebases',
      language: 'React.js',
      skillLevel: 'intermediate',
      status: 'draft',
      isActive: false,
      publishedDaysAgo: null,
      phases: [
        phase('Composition patterns', 'Explore patterns that keep larger component trees flexible.', 7, [
          topic('Compound components', 'Compound components share implicit state through context and expose a small expressive API.', 50, {
            exercises: ['Build Tabs and Tab components', 'Move the selected index into context'],
            miniProject: 'Create an accessible accordion component.',
          }),
          topic('Render props and slots', 'Render props and slots let a parent decide how a reusable component displays its data.', 45, {
            exercises: ['Replace a render prop with a slot prop', 'Compare both approaches'],
            miniProject: 'Build a reusable data table with a custom row renderer.',
          }),
        ]),
        phase('Performance', 'Measure before optimizing, then target the components that actually re-render.', 5, [
          topic('Profiling re-renders', 'The React profiler shows which components render and why, so performance work starts with evidence.', 40, {
            exercises: ['Profile a list with expensive rows', 'Record a second profile after memoising'],
            miniProject: 'Write a one-page performance report for the portfolio app.',
          }),
          topic('Memoisation tradeoffs', 'Memoisation can skip work, but it also adds comparison cost and complexity when used everywhere.', 35, {
            exercises: ['Memoise a filtered list', 'Explain when memoisation is not worth it'],
            miniProject: 'Refactor one slow list and document the before/after timings.',
          }),
        ]),
      ],
    },
  ],
  noah: [
    {
      key: 'noah-active',
      title: 'Python Automation Path',
      description:
        'A practical Python path for automating files, spreadsheets and everyday reports without any prior programming experience.',
      learningGoal: 'Automate repetitive office tasks with Python',
      language: 'Python',
      skillLevel: 'absolute-beginner',
      status: 'published',
      isActive: true,
      publishedDaysAgo: 8,
      phases: [
        phase('Python foundations', 'Learn the syntax and data structures needed for small automation scripts.', 8, [
          topic('Variables and functions', 'Variables name values, and functions package reusable steps behind a clear name.', 40, {
            completedDaysAgo: 7,
            exercises: ['Write a greeting function', 'Return a formatted total'],
            miniProject: 'Build a tip calculator with a reusable function.',
          }),
          topic('Lists, dictionaries and loops', 'Lists keep ordered items, dictionaries map keys to values, and loops process both without repetition.', 45, {
            completedDaysAgo: 5,
            exercises: ['Loop through a dictionary', 'Filter a list of file names'],
            miniProject: 'Create a reading list that can add, list and remove books.',
          }),
          topic('Reading and writing files', 'The pathlib module reads and writes text files while keeping paths predictable across operating systems.', 45, {
            exercises: ['Read a text file', 'Append a dated line to a log'],
            miniProject: 'Build a small daily journal that saves entries to disk.',
          }),
        ]),
        phase('Everyday automation', 'Use Python libraries to clean spreadsheets and generate useful reports.', 10, [
          topic('Working with CSV files', 'The csv module turns rows into dictionaries so scripts can filter and calculate values safely.', 50, {
            exercises: ['Count rows in a CSV', 'Filter rows by a status column'],
            miniProject: 'Build a script that extracts overdue tasks from a CSV export.',
          }),
          topic('Spreadsheet reports', 'OpenPyXL reads and writes Excel workbooks, making it useful for recurring reports that people already use.', 60, {
            exercises: ['Read one worksheet', 'Write a summary row'],
            miniProject: 'Create a monthly sales summary workbook from raw CSV data.',
          }),
          topic('Scheduling a script', 'A reliable automation runs at the right time, logs failures and avoids overlapping executions.', 35, {
            exercises: ['Add timestamps to console output', 'Write a simple lock file'],
            miniProject: 'Schedule the CSV report and log every successful run.',
          }),
        ]),
      ],
    },
    {
      key: 'noah-archived',
      title: 'Python Basics Refresher',
      description:
        'An archived refresher path covering syntax, conditions and small programs before moving into automation work.',
      learningGoal: 'Rebuild Python basics',
      language: 'Python',
      skillLevel: 'absolute-beginner',
      status: 'published',
      isActive: false,
      publishedDaysAgo: 35,
      phases: [
        phase('Syntax basics', 'Practice the small building blocks that every Python program uses.', 5, [
          topic('Printing and input', 'The print function displays output and input reads a line of text from the user.', 25, {
            completedDaysAgo: 33,
            exercises: ['Print a formatted introduction', 'Read a name and greet the user'],
            miniProject: 'Build a command-line greeting card.',
          }),
          topic('Conditions', 'if, elif and else choose one branch based on a boolean condition.', 30, {
            completedDaysAgo: 31,
            exercises: ['Classify a number as even or odd', 'Validate a password length'],
            miniProject: 'Build a simple quiz scorer with pass and fail messages.',
          }),
        ]),
        phase('Small programs', 'Combine loops and functions into scripts that solve complete tasks.', 6, [
          topic('Loops and ranges', 'For loops repeat work for every item, and range generates predictable number sequences.', 35, {
            completedDaysAgo: 29,
            exercises: ['Print FizzBuzz from 1 to 30', 'Sum a list without using sum'],
            miniProject: 'Build a multiplication-table generator.',
          }),
          topic('Functions and return values', 'Functions should return data instead of only printing it so the result can be reused and tested.', 35, {
            completedDaysAgo: 27,
            exercises: ['Return the largest value in a list', 'Refactor a print-only function'],
            miniProject: 'Create reusable helpers for a small expense tracker.',
          }),
        ]),
      ],
    },
  ],
  mia: [
    {
      key: 'mia-active',
      title: 'Frontend Foundations',
      description:
        'A responsive frontend path that builds semantic HTML, modern CSS layout and the JavaScript interactions needed for real client sites.',
      learningGoal: 'Build accessible, responsive websites for local businesses',
      language: 'HTML, CSS & JavaScript',
      skillLevel: 'beginner',
      status: 'published',
      isActive: true,
      publishedDaysAgo: 18,
      phases: [
        phase('Semantic structure', 'Write HTML that is clear for browsers, search engines and assistive technology.', 6, [
          topic('Semantic HTML', 'Semantic elements describe the meaning of content, which improves accessibility and makes page structure easier to maintain.', 35, {
            completedDaysAgo: 17,
            exercises: ['Replace divs with semantic elements', 'Add a labelled section heading'],
            miniProject: 'Build a portfolio About section with semantic HTML.',
          }),
          topic('Accessible forms', 'Labels, field descriptions and sensible focus order make forms usable with a keyboard and screen reader.', 40, {
            completedDaysAgo: 15,
            exercises: ['Connect every label to an input', 'Add an inline error message'],
            miniProject: 'Build a contact form with accessible validation copy.',
          }),
          topic('Images and metadata', 'Alt text, responsive image sizes and page metadata make a site faster and easier to understand.', 30, {
            completedDaysAgo: 13,
            exercises: ['Write useful alt text', 'Add Open Graph metadata'],
            miniProject: 'Prepare a landing page to share on social media.',
          }),
        ]),
        phase('Responsive CSS', 'Create layouts that work from a small phone to a wide desktop.', 9, [
          topic('Flexbox layouts', 'Flexbox arranges items along one main axis and is ideal for navigation, cards and alignment.', 45, {
            completedDaysAgo: 10,
            exercises: ['Center a profile card', 'Build a wrapping card row'],
            miniProject: 'Create a responsive services section with Flexbox.',
          }),
          topic('CSS Grid', 'Grid handles two-dimensional layouts and makes page-level columns predictable across screen sizes.', 50, {
            completedDaysAgo: 6,
            exercises: ['Build a three-column gallery', 'Collapse it to one column on mobile'],
            miniProject: 'Create a responsive pricing page with CSS Grid.',
          }),
          topic('Mobile navigation', 'A small-screen navigation pattern needs a clear toggle, keyboard support and visible focus states.', 45, {
            exercises: ['Build a hamburger toggle', 'Close the menu after a link is selected'],
            miniProject: 'Add an accessible mobile menu to the landing page.',
          }),
        ]),
      ],
    },
    {
      key: 'mia-draft',
      title: 'Responsive Landing Pages',
      description:
        'A draft client-work path covering wireframes, reusable sections and the handoff process for small business landing pages.',
      learningGoal: 'Deliver polished landing pages for small businesses',
      language: 'HTML, CSS & JavaScript',
      skillLevel: 'beginner',
      status: 'draft',
      isActive: false,
      publishedDaysAgo: null,
      phases: [
        phase('From brief to wireframe', 'Turn a client brief into a clear page structure before writing code.', 5, [
          topic('Reading a client brief', 'A useful brief identifies the audience, the primary action and the content the client can actually supply.', 30, {
            exercises: ['Highlight the primary call to action', 'List missing content'],
            miniProject: 'Write a one-page brief for a local bakery.',
          }),
          topic('Low-fidelity wireframes', 'Simple boxes and labels expose layout problems before visual design adds distraction.', 35, {
            exercises: ['Sketch desktop and mobile layouts', 'Annotate the content hierarchy'],
            miniProject: 'Create wireframes for a three-section landing page.',
          }),
        ]),
        phase('Build and hand off', 'Create reusable sections and document what the client needs to maintain.', 8, [
          topic('Reusable page sections', 'A small set of well-named sections keeps a landing page consistent and easy to edit later.', 45, {
            exercises: ['Build reusable hero and feature sections', 'Document the section classes'],
            miniProject: 'Turn the wireframe into a responsive one-page site.',
          }),
          topic('Client handoff', 'A handoff includes credentials, editing instructions, analytics access and a short launch checklist.', 30, {
            exercises: ['Write a launch checklist', 'Record a short editing walkthrough'],
            miniProject: 'Prepare a handoff pack for the bakery landing page.',
          }),
        ]),
      ],
    },
  ],
  liam: [
    {
      key: 'liam-active',
      title: 'Full Stack Capstone',
      description:
        'A capstone path for planning, building and deploying a full-stack application with authentication, testing and production monitoring.',
      learningGoal: 'Ship a production-ready full-stack capstone',
      language: 'Full Stack Web Development',
      skillLevel: 'intermediate',
      status: 'published',
      isActive: true,
      publishedDaysAgo: 21,
      phases: [
        phase('Architecture and data', 'Choose a scope and design the data model before writing screens.', 10, [
          topic('Capstone scope', 'A narrow capstone with one complete user journey is easier to finish and explain than a broad unfinished product.', 45, {
            completedDaysAgo: 19,
            exercises: ['Write the core user journey', 'Cut two non-essential features'],
            miniProject: 'Publish a one-page capstone product brief.',
          }),
          topic('MongoDB data modelling', 'Embedded and referenced documents solve different problems, so the choice should follow the read and write patterns.', 60, {
            exercises: ['Draw the collection relationships', 'Choose embed or reference for each relation'],
            miniProject: 'Design the capstone schema and index list.',
          }),
          topic('API contracts', 'A written API contract keeps frontend and backend work aligned and makes validation rules explicit.', 50, {
            exercises: ['Define request and response shapes', 'List validation failures'],
            miniProject: 'Document every capstone endpoint in a table.',
          }),
        ]),
        phase('Build the product', 'Implement authentication, the core workflow and a dependable UI.', 16, [
          topic('JWT authentication flow', 'The server verifies credentials, issues a signed token and reloads the user before protected actions.', 60, {
            exercises: ['Protect one route', 'Handle an expired token'],
            miniProject: 'Add register, login and protected account settings.',
          }),
          topic('Core workflow screens', 'The main workflow should handle loading, empty, error and success states before secondary features.', 75, {
            exercises: ['Build the create flow', 'Add empty and error states'],
            miniProject: 'Complete the capstone primary user journey.',
          }),
        ]),
        phase('Test and launch', 'Add automated checks, deploy both halves and monitor the first real users.', 10, [
          topic('API tests', 'API tests should cover permissions, validation, the happy path and the data changes each action makes.', 60, {
            exercises: ['Test a protected route', 'Assert a database change'],
            miniProject: 'Write tests for the three most important capstone endpoints.',
          }),
          topic('Production deployment', 'A production launch needs environment variables, database backups, logging and a rollback plan.', 45, {
            exercises: ['Write the launch checklist', 'Verify the health endpoint'],
            miniProject: 'Deploy the capstone and run a production smoke test.',
          }),
        ]),
      ],
    },
  ],
};

const progressSeeds = [
  {
    user: 'ava',
    challengeIds: ['html-semantic-section', 'css-flex-profile-card', 'js-reverse-string', 'react-todo-state'],
    learningStreak: 6,
    longestStreak: 14,
    lastActiveDaysAgo: 0,
  },
  {
    user: 'noah',
    challengeIds: ['python-temperature', 'html-semantic-section'],
    learningStreak: 3,
    longestStreak: 7,
    lastActiveDaysAgo: 1,
  },
  {
    user: 'mia',
    challengeIds: ['html-semantic-section', 'css-flex-profile-card', 'js-reverse-string', 'js-fizzbuzz'],
    learningStreak: 9,
    longestStreak: 11,
    lastActiveDaysAgo: 0,
  },
  {
    user: 'liam',
    challengeIds: ['js-debounce', 'react-todo-state'],
    learningStreak: 1,
    longestStreak: 18,
    lastActiveDaysAgo: 4,
  },
];

const chatSeeds = [
  {
    user: 'ava',
    title: 'React state is confusing',
    daysAgo: 6,
    messages: [
      ['user', 'I understand props but useState still feels confusing. When should I use it?'],
      ['assistant', 'Use state when a value changes while the user is on the page, such as a counter, an open panel or a form input. Props are for values passed in from a parent.'],
      ['user', 'So the selected tab should be state?'],
      ['assistant', 'Yes. The selected tab changes in response to a click, so it belongs in state. The tab content can stay as props or children.'],
      ['user', 'Can I put everything in one state object?'],
      ['assistant', 'You can, but separate values are easier when they change independently. Group related fields together only when they always update as one unit.'],
    ],
  },
  {
    user: 'ava',
    title: 'Deploying my portfolio',
    daysAgo: 2,
    messages: [
      ['user', 'My React routes work locally but break after deployment. What should I check?'],
      ['assistant', 'Make sure the host rewrites unknown paths to index.html. Client-side routes only work when the server returns the React app for deep links.'],
      ['user', 'And the API URL?'],
      ['assistant', 'Move it into an environment variable, set the production value in the host dashboard and rebuild after changing it.'],
    ],
  },
  {
    user: 'noah',
    title: 'Python list comprehensions',
    daysAgo: 5,
    messages: [
      ['user', 'Can you explain list comprehensions without the fancy syntax?'],
      ['assistant', 'A list comprehension is a compact loop that builds a new list. Read [name for name in names if name] as: include each name only when it is truthy.'],
      ['user', 'Is it faster?'],
      ['assistant', 'It is often a little faster and more idiomatic, but a normal loop is perfectly fine when the logic is long or needs several steps.'],
    ],
  },
  {
    user: 'noah',
    title: 'CSV report automation',
    daysAgo: 1,
    messages: [
      ['user', 'My script reads a CSV but the date column is always a string. How do I filter this month?'],
      ['assistant', 'Parse the date with datetime.strptime using the exact CSV format, then compare the parsed date with the first day of the target month.'],
      ['user', 'It has some empty dates too.'],
      ['assistant', 'Skip rows with an empty date and count them. A report that logs skipped rows is easier to trust than one that silently drops data.'],
    ],
  },
  {
    user: 'mia',
    title: 'Grid or Flexbox?',
    daysAgo: 4,
    messages: [
      ['user', 'When should I choose Grid instead of Flexbox?'],
      ['assistant', 'Use Grid when you need rows and columns together, such as a page layout or gallery. Use Flexbox for a single row or column of items and alignment.'],
      ['user', 'So navigation is usually Flexbox?'],
      ['assistant', 'Yes, navigation is usually a one-dimensional row. Grid can work too, but Flexbox is often the simpler fit.'],
    ],
  },
  {
    user: 'mia',
    title: 'Accessible mobile menu',
    daysAgo: 1,
    messages: [
      ['user', 'My mobile menu opens on click but keyboard focus remains behind it.'],
      ['assistant', 'Move focus into the menu when it opens, trap focus while it is open and return focus to the toggle when it closes. Also connect the toggle to the menu with aria-controls and aria-expanded.'],
      ['user', 'Do I need a close button?'],
      ['assistant', 'Yes. Escape should close the menu, and a visible close button is helpful for pointer users.'],
    ],
  },
  {
    user: 'liam',
    title: 'Capstone architecture review',
    daysAgo: 8,
    messages: [
      ['user', 'I have users, projects and tasks. Should tasks be embedded in projects?'],
      ['assistant', 'Embed tasks when they are always read with the project and never exceed a reasonable document size. Use references if tasks are queried independently or can grow without limit.'],
      ['user', 'The dashboard needs tasks across all projects.'],
      ['assistant', 'Then a separate tasks collection with a projectId reference will make those dashboard queries much simpler.'],
    ],
  },
];

const projectSeeds = [
  {
    user: 'ava',
    language: 'React.js',
    skillLevel: 'beginner',
    completedTopics: ['Components and props', 'State and events', 'Fetching API data'],
    projects: [
      {
        title: 'Interview Flashcard Studio',
        description: 'A React study app with decks, keyboard shortcuts and local persistence for frontend interview practice.',
        difficulty: 'intermediate',
        estimatedTime: '8-10 hours',
        skills: ['React', 'useReducer', 'localStorage'],
        features: ['Create flashcard decks', 'Flip cards with keyboard shortcuts', 'Save progress between sessions'],
        steps: ['Model decks and cards', 'Build the study view', 'Persist decks locally', 'Add keyboard and screen-reader support'],
      },
      {
        title: 'GitHub Profile Explorer',
        description: 'A portfolio-ready app that searches GitHub users, compares repositories and handles rate limits cleanly.',
        difficulty: 'intermediate',
        estimatedTime: '6-8 hours',
        skills: ['React', 'REST APIs', 'Error handling'],
        features: ['Search users and repositories', 'Sort repositories by stars', 'Show loading, empty and rate-limit states'],
        steps: ['Design the API helper', 'Build the search flow', 'Add repository sorting', 'Handle API failures'],
      },
      {
        title: 'Portfolio Analytics Dashboard',
        description: 'A private dashboard that reads project data and shows visitor-style demo metrics with charts.',
        difficulty: 'advanced',
        estimatedTime: '12-15 hours',
        skills: ['React', 'Data visualisation', 'Routing'],
        features: ['Multiple dashboard routes', 'Filterable charts', 'Responsive chart layout'],
        steps: ['Shape the sample data', 'Build chart components', 'Add filters', 'Profile and optimise re-renders'],
      },
    ],
  },
  {
    user: 'noah',
    language: 'Python',
    skillLevel: 'absolute-beginner',
    completedTopics: ['Variables and functions', 'Lists, dictionaries and loops'],
    projects: [
      {
        title: 'Receipt Cleanup Automator',
        description: 'A command-line tool that reads messy receipt exports and produces one clean monthly CSV.',
        difficulty: 'beginner',
        estimatedTime: '4-6 hours',
        skills: ['Python', 'CSV', 'pathlib'],
        features: ['Skip invalid rows', 'Normalise dates and amounts', 'Write a summary CSV'],
        steps: ['Inspect the input format', 'Write parser functions', 'Add validation counters', 'Generate the report'],
      },
      {
        title: 'Folder Backup Reporter',
        description: 'A scheduled script that compares two folders and emails a readable summary of missing or changed files.',
        difficulty: 'intermediate',
        estimatedTime: '6-8 hours',
        skills: ['Python', 'Filesystem', 'Email'],
        features: ['Compare file hashes', 'Write a timestamped log', 'Send a summary email'],
        steps: ['Build the folder walker', 'Add hash comparison', 'Create the report template', 'Schedule and log runs'],
      },
    ],
  },
  {
    user: 'mia',
    language: 'HTML, CSS & JavaScript',
    skillLevel: 'beginner',
    completedTopics: ['Semantic HTML', 'Flexbox layouts', 'CSS Grid'],
    projects: [
      {
        title: 'Bakery Landing Page',
        description: 'A responsive one-page site for a local bakery with menu sections, testimonials and a contact form.',
        difficulty: 'beginner',
        estimatedTime: '6-8 hours',
        skills: ['Semantic HTML', 'CSS Grid', 'Accessibility'],
        features: ['Responsive hero section', 'Accessible menu grid', 'Validated contact form'],
        steps: ['Write the content outline', 'Build the page sections', 'Add mobile navigation', 'Test with keyboard and small screens'],
      },
      {
        title: 'Community Event Directory',
        description: 'A filterable directory of local events with responsive cards and a clean empty state.',
        difficulty: 'intermediate',
        estimatedTime: '8-10 hours',
        skills: ['JavaScript', 'CSS Grid', 'DOM'],
        features: ['Filter by category', 'Search by title', 'Empty and error states'],
        steps: ['Shape the event data', 'Build the card grid', 'Add filters', 'Refine the mobile layout'],
      },
    ],
  },
  {
    user: 'liam',
    language: 'Full Stack Web Development',
    skillLevel: 'intermediate',
    completedTopics: ['Capstone scope'],
    projects: [
      {
        title: 'Client Project Tracker',
        description: 'A full-stack tracker with authentication, project stages, task lists and a simple activity feed.',
        difficulty: 'advanced',
        estimatedTime: '18-24 hours',
        skills: ['React', 'Express', 'MongoDB', 'JWT'],
        features: ['JWT authentication', 'Project and task CRUD', 'Activity feed', 'Responsive dashboard'],
        steps: ['Model users and projects', 'Build protected APIs', 'Create the dashboard', 'Add tests and deploy'],
      },
      {
        title: 'Release Notes Portal',
        description: 'A public changelog with an authenticated editor, draft releases and a searchable archive.',
        difficulty: 'advanced',
        estimatedTime: '14-18 hours',
        skills: ['React', 'MongoDB', 'Validation', 'Deployment'],
        features: ['Draft and published releases', 'Markdown rendering', 'Search and filters', 'Audit trail'],
        steps: ['Design the release schema', 'Build editor permissions', 'Add the public archive', 'Deploy and monitor'],
      },
    ],
  },
];

function createRoadmap(user, spec) {
  return Roadmap.create({
    userId: user._id,
    title: spec.title,
    description: spec.description,
    learningGoal: spec.learningGoal,
    language: spec.language,
    skillLevel: spec.skillLevel,
    phases: spec.phases,
    status: spec.status,
    isActive: spec.isActive,
    publishedAt:
      spec.status === 'published' ? daysAgo(spec.publishedDaysAgo, 12) : null,
    createdAt: daysAgo(spec.publishedDaysAgo ?? 3, 9),
    updatedAt: daysAgo(0, 9),
  });
}

function completedTopicsFor(roadmaps) {
  return roadmaps.flatMap((roadmap) =>
    roadmap.phases.flatMap((phase) =>
      phase.topics
        .filter((item) => item.completed)
        .map((item) => ({
          roadmapId: roadmap._id,
          topicId: item._id,
          title: item.title,
          phaseTitle: phase.title,
          estimatedMinutes: item.estimatedMinutes,
          completedAt: item.completedAt,
        }))
    )
  );
}

function activitiesFrom(roadmaps, solvedChallenges, progressSeed) {
  const topicActivities = roadmaps.flatMap((roadmap) =>
    roadmap.phases.flatMap((phase) =>
      phase.topics
        .filter((item) => item.completed)
        .map((item) => ({
          type: 'topic_completed',
          title: `Completed: ${item.title}`,
          description: `${phase.title} - ${roadmap.title}`,
          minutes: item.estimatedMinutes,
          date: item.completedAt,
        }))
    )
  );

  const challengeActivities = solvedChallenges.map(({ challenge, completedAt }) => ({
    type: 'challenge_completed',
    title: `Solved: ${challenge.title}`,
    description: `${challenge.difficulty} - ${challenge.topic} - +${challenge.points} points`,
    minutes: challenge.estimatedMinutes,
    date: completedAt,
  }));

  const milestoneActivities = [
    {
      type: 'roadmap_generated',
      title: 'Generated a new learning roadmap',
      description: roadmaps[0]?.title || 'Learning roadmap',
      minutes: 0,
      date: daysAgo(20, 9),
    },
    {
      type: 'mentor_session',
      title: 'Asked the AI mentor for help',
      description: 'Reviewed React state and deployment questions',
      minutes: 15,
      date: daysAgo(6, 18),
    },
    {
      type: 'projects_generated',
      title: 'Generated project recommendations',
      description: 'Saved three portfolio-ready project ideas',
      minutes: 5,
      date: daysAgo(3, 17),
    },
    {
      type: 'agent_action',
      title: 'Reviewed an agent proposal',
      description: 'Approved a topic completion from the AI agent',
      minutes: 2,
      date: daysAgo(2, 19),
    },
  ];

  const activities = [...topicActivities, ...challengeActivities, ...milestoneActivities]
    .filter((item) => item.date)
    .sort((a, b) => a.date - b.date);

  return activities.slice(-40).map((item, index) => {
    if (index !== activities.slice(-40).length - 1) return item;
    return {
      ...item,
      date: daysAgo(progressSeed.lastActiveDaysAgo, 20),
    };
  });
}

async function createProgress(user, roadmaps, progressSeed) {
  const completionEntries = completedTopicsFor(roadmaps);
  const solvedChallenges = progressSeed.challengeIds.map((challengeId, index) => {
    const challenge = challenges.find((item) => item.id === challengeId);
    if (!challenge) {
      throw new Error(`Seed challenge not found: ${challengeId}`);
    }
    return {
      challenge,
      completedAt: daysAgo(5 - Math.min(index, 4), 15),
    };
  });

  const completedChallenges = solvedChallenges.map(({ challenge, completedAt }) => ({
    challengeId: challenge.id,
    title: challenge.title,
    difficulty: challenge.difficulty,
    score: challenge.points,
    completedAt,
  }));

  const activities = activitiesFrom(roadmaps, solvedChallenges, progressSeed);
  const lastActiveDate = daysAgo(progressSeed.lastActiveDaysAgo, 20);

  return Progress.create({
    userId: user._id,
    completedTopics: completionEntries,
    completedChallenges,
    totalScore: completedChallenges.reduce((sum, item) => sum + item.score, 0),
    learningStreak: progressSeed.learningStreak,
    longestStreak: progressSeed.longestStreak,
    lastActiveDate,
    activities,
  });
}

async function createChats(users) {
  return Promise.all(
    chatSeeds.map((seed) => {
      const messages = seed.messages.map(([role, content], index) => ({
        role,
        content,
        createdAt: daysAgo(seed.daysAgo, 9 + index),
      }));
      return Chat.create({
        userId: users[seed.user]._id,
        title: seed.title,
        messages,
        lastMessageAt: messages.at(-1).createdAt,
        createdAt: daysAgo(seed.daysAgo, 9),
        updatedAt: messages.at(-1).createdAt,
      });
    })
  );
}

async function createProjectRecommendations(users) {
  return Promise.all(
    projectSeeds.map((seed) =>
      ProjectRecommendation.create({
        userId: users[seed.user]._id,
        context: {
          language: seed.language,
          skillLevel: seed.skillLevel,
          completedTopics: seed.completedTopics,
        },
        projects: seed.projects,
        createdAt: daysAgo(3, 17),
        updatedAt: daysAgo(3, 17),
      })
    )
  );
}

function nextIncompleteTopic(roadmap) {
  for (const phase of roadmap.phases) {
    for (const item of phase.topics) {
      if (!item.completed) return { topic: item, phase };
    }
  }
  return null;
}

async function createAgentRuns(users, roadmaps) {
  const avaNext = nextIncompleteTopic(roadmaps['ava-active']);
  const noahNext = nextIncompleteTopic(roadmaps['noah-active']);
  const miaNext = nextIncompleteTopic(roadmaps['mia-active']);
  const liamNext = nextIncompleteTopic(roadmaps['liam-active']);

  const runs = [
    {
      userId: users.ava._id,
      input: 'What should I focus on this week?',
      output:
        'Focus on **Forms and validation**, then move into **React Router essentials**. You already have a strong component and data-fetching base.\n\n1. Finish the form topic and its mini-project.\n2. Add one route to the portfolio.\n3. Spend 20 minutes reviewing the deployment checklist.',
      steps: 2,
      toolTrace: ['getUserProgress', 'getNextLearningTask'],
      pendingActions: [],
      status: 'completed',
      createdAt: daysAgo(2, 11),
    },
    {
      userId: users.ava._id,
      input: 'Mark my next topic complete. I finished the form practice.',
      output:
        'I found your next incomplete topic and prepared a completion action. Approve it below to update the roadmap and progress record.',
      steps: 2,
      toolTrace: ['getNextLearningTask', 'updateTopicStatus'],
      pendingActions: avaNext
        ? [
            {
              name: 'updateTopicStatus',
              args: { topicId: avaNext.topic._id.toString(), completed: true },
              summary: `Mark "${avaNext.topic.title}" as complete`,
              status: 'pending',
            },
          ]
        : [],
      status: 'awaiting_confirmation',
      createdAt: daysAgo(0, 14),
    },
    {
      userId: users.noah._id,
      input: 'Recommend a beginner Python automation project.',
      output:
        'Build the **Receipt Cleanup Automator**. It practices CSV parsing, validation and writing a report without requiring a web framework.\n\nStart by printing the first five rows, then write one parser function per column you need.',
      steps: 2,
      toolTrace: ['getUserProgress', 'recommendProjects'],
      pendingActions: [],
      status: 'completed',
      createdAt: daysAgo(1, 10),
    },
    {
      userId: users.mia._id,
      input: 'What is blocking my responsive landing page?',
      output:
        `Your next topic is **${miaNext?.topic.title || 'Mobile navigation'}**. Build the menu first, then test it with a keyboard before polishing the animation.`,
      steps: 2,
      toolTrace: ['getUserProgress', 'getNextLearningTask'],
      pendingActions: [],
      status: 'completed',
      createdAt: daysAgo(1, 16),
    },
    {
      userId: users.liam._id,
      input: 'Review the next step for my capstone.',
      output:
        `Continue with **${liamNext?.topic.title || 'MongoDB data modelling'}**. Decide which collections need references before adding more screens.`,
      steps: 1,
      toolTrace: ['getUserProgress'],
      pendingActions: [],
      status: 'completed',
      createdAt: daysAgo(4, 12),
    },
  ];

  return AgentRun.create(
    runs.map((run) => ({
      ...run,
      updatedAt: run.createdAt,
    }))
  );
}

function createAuditLogs(superadmin, users, roadmaps) {
  const logs = [
    {
      action: 'roadmap.created',
      target: users.ava,
      details: { roadmapId: roadmaps['ava-active']._id.toString(), title: roadmaps['ava-active'].title, status: 'published', topics: 8 },
      days: 12,
    },
    {
      action: 'roadmap.updated',
      target: users.ava,
      details: { roadmapId: roadmaps['ava-active']._id.toString(), title: roadmaps['ava-active'].title, topics: 8, removedTopics: 0 },
      days: 9,
    },
    {
      action: 'roadmap.drafted',
      target: users.mia,
      details: { roadmapId: roadmaps['mia-draft']._id.toString(), title: roadmaps['mia-draft'].title, from: 'published', to: 'draft' },
      days: 7,
    },
    {
      action: 'roadmap.published',
      target: users.mia,
      details: { roadmapId: roadmaps['mia-active']._id.toString(), title: roadmaps['mia-active'].title, from: 'draft', to: 'published' },
      days: 6,
    },
    {
      action: 'roadmap.archived',
      target: users.ava,
      details: { roadmapId: roadmaps['ava-archived']._id.toString(), title: roadmaps['ava-archived'].title, archivedOthers: 1 },
      days: 5,
    },
    {
      action: 'user.role_changed',
      target: users.admin,
      details: { from: 'user', to: 'admin' },
      days: 4,
    },
    {
      action: 'user.suspended',
      target: users.liam,
      details: { reason: 'Demo moderation example' },
      days: 3,
    },
    {
      action: 'progress.reset',
      target: users.noah,
      details: { completedTopics: 2, completedChallenges: 2, points: 20 },
      days: 2,
    },
    {
      action: 'chat.deleted',
      target: users.ava,
      details: { title: 'Old React notes', messageCount: 4 },
      days: 1,
    },
  ];

  return AuditLog.create(
    logs.map((log) => ({
      actorId: superadmin._id,
      actorEmail: superadmin.email,
      action: log.action,
      targetId: log.target._id,
      targetEmail: log.target.email,
      details: log.details,
      ip: '127.0.0.1',
      userAgent: 'LifePilot dummy data seed',
      createdAt: daysAgo(log.days, 13),
      updatedAt: daysAgo(log.days, 13),
    }))
  );
}

async function removeExistingSeedData(emails) {
  const existingUsers = await User.find({ email: { $in: emails } }).select('_id email');
  const userIds = existingUsers.map((user) => user._id);

  await Promise.all([
    AgentRun.deleteMany({ userId: { $in: userIds } }),
    Chat.deleteMany({ userId: { $in: userIds } }),
    Payment.deleteMany({ userId: { $in: userIds } }),
    Subscription.deleteMany({ userId: { $in: userIds } }),
    TokenTransaction.deleteMany({ userId: { $in: userIds } }),
    ProjectRecommendation.deleteMany({ userId: { $in: userIds } }),
    Progress.deleteMany({ userId: { $in: userIds } }),
    Roadmap.deleteMany({ userId: { $in: userIds } }),
    AuditLog.deleteMany({
      $or: [
        { actorEmail: { $in: emails } },
        { targetId: { $in: userIds } },
      ],
    }),
  ]);

  if (userIds.length) {
    await User.deleteMany({ _id: { $in: userIds } });
  }
}

const billingAssignments = [
  { key: 'superadmin', slug: 'pro-annual', used: 120 },
  { key: 'admin', slug: 'starter-free', used: 6 },
  { key: 'ava', slug: 'pro-monthly', used: 42 },
  { key: 'noah', slug: 'starter-free', used: 14 },
  { key: 'mia', slug: 'pro-annual', used: 310 },
  { key: 'liam', slug: 'pro-monthly', used: 25 },
];

async function createBilling(users) {
  const plans = await Plan.find({ slug: { $in: billingAssignments.map((item) => item.slug) } });
  const bySlug = new Map(plans.map((plan) => [plan.slug, plan]));
  const now = new Date();

  for (const assignment of billingAssignments) {
    const user = users[assignment.key];
    const plan = bySlug.get(assignment.slug);
    if (!user || !plan) continue;

    const periodStart = daysAgo(10, 9);
    const periodEnd = addMonths(now, plan.interval === 'annual' ? 12 : 1);
    const used = Math.min(assignment.used, Math.max(plan.tokens - 1, 0));
    const balance = Math.max(plan.tokens - used, 0);

    const subscription = await Subscription.create({
      userId: user._id,
      planId: plan._id,
      planSnapshot: {
        name: plan.name,
        slug: plan.slug,
        kind: plan.kind,
        interval: plan.interval,
        price: plan.price,
        currency: plan.currency,
        tokens: plan.tokens,
        isFree: plan.isDefaultFree,
      },
      status: 'active',
      provider: 'none',
      currentPeriodStart: periodStart,
      currentPeriodEnd: periodEnd,
      tokenBalance: balance,
      tokensUsedTotal: used,
      tokensGrantedTotal: plan.tokens,
      lastPaymentAt: plan.price > 0 ? daysAgo(30, 12) : null,
    });

    await TokenTransaction.create([
      {
        userId: user._id,
        subscriptionId: subscription._id,
        type: 'grant',
        amount: plan.tokens,
        balanceAfter: plan.tokens,
        description: `${plan.name} seed allocation`,
        createdAt: periodStart,
        updatedAt: periodStart,
      },
      ...(used
        ? [
            {
              userId: user._id,
              subscriptionId: subscription._id,
              type: 'usage',
              amount: -used,
              balanceAfter: balance,
              actionKey: 'roadmap',
              description: 'Seed AI usage',
              createdAt: daysAgo(5, 15),
              updatedAt: daysAgo(5, 15),
            },
          ]
        : []),
    ]);
  }
}

async function createUsers() {
  const users = {};

  for (const spec of seedUsers) {
    const user = await User.create({
      name: spec.name,
      email: spec.email,
      password: SEED_PASSWORD,
      role: spec.role,
      status: spec.status || 'active',
      skillLevel: spec.skillLevel,
      preferredLanguage: spec.preferredLanguage,
      dailyStudyTime: spec.dailyStudyTime,
      learningGoal: spec.learningGoal,
      onboardingCompleted: spec.onboardingCompleted,
      isDemo: false,
    });
    users[spec.key] = user;
  }

  return users;
}

async function createRoadmaps(users) {
  const byKey = {};

  for (const [userKey, specs] of Object.entries(roadmapBlueprints)) {
    for (const spec of specs) {
      byKey[spec.key] = await createRoadmap(users[userKey], spec);
    }
  }

  return byKey;
}

async function seed() {
  console.log(`Connecting to ${env.mongoUri}...`);
  const connection = await connectDB(env.mongoUri);
  const emails = seedUsers.map((user) => user.email);

  try {
    console.log('Ensuring billing plans exist...');
    await ensureBillingDefaults();

    console.log('Removing previous seed accounts and their data...');
    await removeExistingSeedData(emails);

    console.log('Creating seed users...');
    const users = await createUsers();

    console.log('Creating subscriptions and token balances...');
    await createBilling(users);

    console.log('Creating roadmaps...');
    const roadmaps = await createRoadmaps(users);

    console.log('Creating progress records...');
    for (const progressSeed of progressSeeds) {
      const learnerRoadmaps = roadmapBlueprints[progressSeed.user]
        .filter((spec) => spec.status === 'published')
        .map((spec) => roadmaps[spec.key]);
      await createProgress(users[progressSeed.user], learnerRoadmaps, progressSeed);
    }

    console.log('Creating mentor chats...');
    await createChats(users);

    console.log('Creating project recommendations...');
    await createProjectRecommendations(users);

    console.log('Creating agent runs...');
    await createAgentRuns(users, roadmaps);

    console.log('Creating audit logs...');
    await createAuditLogs(users.superadmin, users, roadmaps);

    const counts = {
      users: await User.countDocuments(),
      roadmaps: await Roadmap.countDocuments(),
      progress: await Progress.countDocuments(),
      chats: await Chat.countDocuments(),
      projects: await ProjectRecommendation.countDocuments(),
      agentRuns: await AgentRun.countDocuments(),
      auditLogs: await AuditLog.countDocuments(),
      plans: await Plan.countDocuments(),
      subscriptions: await Subscription.countDocuments(),
      tokenTransactions: await TokenTransaction.countDocuments(),
    };

    console.log('');
    console.log(`Dummy data created in ${connection.connection.name}.`);
    console.log(`Database totals: ${JSON.stringify(counts)}`);
    console.log('');
    console.log('Seed logins (password for all accounts):');
    console.log(`  ${SEED_PASSWORD}`);
    for (const spec of seedUsers) {
      console.log(`  ${spec.role.padEnd(10)} ${spec.email}`);
    }
    console.log('');
    console.log('Seed scope: deleting and re-running this command only replaces these seed accounts.');
  } finally {
    await disconnectDB();
  }
}

seed().catch((error) => {
  console.error('Failed to seed dummy data:', error);
  process.exitCode = 1;
});
