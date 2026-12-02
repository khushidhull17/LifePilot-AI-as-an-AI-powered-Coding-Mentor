import crypto from 'node:crypto';
import { DEMO_EMAIL, SUPERADMIN_DEMO_EMAIL } from '../config/demo.js';
import { challenges } from '../data/challenges.js';
import { Progress } from '../models/Progress.js';
import { Roadmap } from '../models/Roadmap.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * A ready-made roadmap for the demo account. It is sample content, not an AI
 * response: the demo is clearly labelled in the UI and exists so visitors can
 * explore every screen without signing up or configuring a Gemini key.
 */
const demoRoadmapPlan = () => ({
  title: 'React Full-Stack Launchpad',
  description:
    'A sample six-week path that takes you from React fundamentals to a deployed full-stack app. The demo account starts with a few topics and challenges already completed so you can explore the dashboard, roadmap and practice zone right away.',
  learningGoal: 'Build and deploy my first full-stack React app',
  language: 'React.js',
  skillLevel: 'beginner',
  phases: [
    {
      title: 'React foundations',
      description:
        'Learn how React turns small components into a complete user interface. You will practise JSX, props, state and forms before touching any backend code.',
      estimatedHours: 10,
      topics: [
        {
          title: 'Components and JSX',
          explanation:
            'Components are reusable pieces of UI. JSX looks like HTML, but it is JavaScript, so you can embed values with curly braces and must close every tag.',
          estimatedMinutes: 45,
          exercises: [
            'Build a Header component and render it from App.jsx.',
            'Convert a small HTML block into JSX, replacing class with className.',
          ],
          miniProject:
            'Create a profile card component that displays a name, role and three skills passed in as props.',
        },
        {
          title: 'Props and component reuse',
          explanation:
            'Props let a parent component pass data to a child. Thinking in props keeps components flexible and stops you from copying the same markup again and again.',
          estimatedMinutes: 40,
          exercises: [
            'Pass a different title and description to the same Card component twice.',
            'Add a default prop value for a missing avatar image.',
          ],
          miniProject:
            'Build a reusable Button component with variant, size and onClick props.',
        },
        {
          title: 'State with useState',
          explanation:
            'State is data that changes while the app is running. Calling the setter from useState tells React to re-render the component with the new value.',
          estimatedMinutes: 50,
          exercises: [
            'Build a counter with increment, decrement and reset buttons.',
            'Toggle a light/dark preview using a boolean state value.',
          ],
          miniProject:
            'Create a small flashcard component that reveals the answer when the user clicks Show answer.',
        },
        {
          title: 'Forms and events',
          explanation:
            'React events look like normal JavaScript handlers. For forms, keep the input value in state and update it in onChange so the UI always matches the data.',
          estimatedMinutes: 45,
          exercises: [
            'Build a controlled email input that shows the current value below it.',
            'Prevent the default form submit and log the entered values.',
          ],
          miniProject:
            'Build a study-session form that collects a topic and a number of minutes, then shows a summary card.',
        },
      ],
    },
    {
      title: 'Data and APIs',
      description:
        'Move beyond local state. Learn how to request data, show loading and error states, and shape API responses into UI components.',
      estimatedHours: 7,
      topics: [
        {
          title: 'Fetching data with useEffect',
          explanation:
            'useEffect runs side effects after rendering. Use it to fetch data once on mount, and remember to ignore the result if the component unmounts before the request finishes.',
          estimatedMinutes: 50,
          exercises: [
            'Fetch a list of users and render their names.',
            'Add a cleanup flag so a slow request cannot update an unmounted component.',
          ],
          miniProject:
            'Build a small dashboard that loads a list of tasks from a public API and groups them by completion status.',
        },
        {
          title: 'Loading and error states',
          explanation:
            'Real requests take time and sometimes fail. Three small state values - data, loading and error - make every screen feel predictable and friendly.',
          estimatedMinutes: 40,
          exercises: [
            'Show a skeleton while a request is loading.',
            'Show a Retry button when the request fails.',
          ],
          miniProject:
            'Create a reusable DataState component that renders loading, error and empty states consistently.',
        },
        {
          title: 'Working with REST APIs',
          explanation:
            'REST APIs use HTTP methods to describe actions: GET reads, POST creates, PATCH updates and DELETE removes. Status codes tell you whether the request worked.',
          estimatedMinutes: 45,
          exercises: [
            'Use fetch to send a POST request with a JSON body.',
            'Read a 404 response and display a helpful message instead of a blank screen.',
          ],
          miniProject:
            'Build a notes app that lists, creates and deletes notes through a public REST API.',
        },
      ],
    },
    {
      title: 'Full-stack essentials',
      description:
        'Connect the React frontend to your own Express API. You will design endpoints, validate input and keep the data flow easy to reason about.',
      estimatedHours: 9,
      topics: [
        {
          title: 'Build an Express API',
          explanation:
            'Express is a small Node.js framework for building APIs. Routes receive a request, run controller logic and send a JSON response.',
          estimatedMinutes: 60,
          exercises: [
            'Create GET /api/notes and POST /api/notes routes.',
            'Return a 404 JSON response when a note does not exist.',
          ],
          miniProject:
            'Build a notes API with an in-memory array before adding a database.',
        },
        {
          title: 'Design REST endpoints',
          explanation:
            'Good endpoints are predictable: nouns in the URL, actions in the HTTP method. Consistent status codes and error shapes make the frontend simpler.',
          estimatedMinutes: 50,
          exercises: [
            'Sketch the endpoints needed for a habit tracker.',
            'Write down the success and error response shape for each endpoint.',
          ],
          miniProject:
            'Document a five-endpoint REST API for a small study tracker using a table.',
        },
        {
          title: 'Connect React to your API',
          explanation:
            'A tiny API helper keeps fetch logic out of components. Centralising the base URL and error parsing makes every feature easier to maintain.',
          estimatedMinutes: 60,
          exercises: [
            'Create an api.js helper with get and post functions.',
            'Replace inline fetch calls in one component with the helper.',
          ],
          miniProject:
            'Connect the notes screen to your Express API and keep the list in sync after every create or delete.',
        },
      ],
    },
    {
      title: 'Ship your project',
      description:
        'Turn a working prototype into something you can share. Add authentication, deploy both halves and present the project clearly.',
      estimatedHours: 8,
      topics: [
        {
          title: 'Add authentication',
          explanation:
            'Authentication proves who a user is. A common pattern is hashing passwords on the server, issuing a JWT on login and sending it with protected requests.',
          estimatedMinutes: 60,
          exercises: [
            'Hash a password with bcrypt before saving a user.',
            'Protect one route by checking a JWT in middleware.',
          ],
          miniProject:
            'Add register and login screens to your notes app and show each user only their own notes.',
        },
        {
          title: 'Deploy the app',
          explanation:
            'Deployment means running the client and API somewhere other than your laptop. Environment variables keep secrets out of the repository.',
          estimatedMinutes: 45,
          exercises: [
            'Create a production build of a Vite app.',
            'List every environment variable your app needs to run.',
          ],
          miniProject:
            'Deploy your API and frontend, then test the full flow from a phone-sized browser window.',
        },
        {
          title: 'Polish your portfolio',
          explanation:
            'A finished project tells a story: the problem, the decisions and the result. A short README and a clean demo are often more useful than extra features.',
          estimatedMinutes: 40,
          exercises: [
            'Write a three-sentence project summary.',
            'Record a 60-second walkthrough of the main user flow.',
          ],
          miniProject:
            'Publish a case study for your deployed app with screenshots, the stack and one lesson you learned.',
        },
      ],
    },
  ],
});

/**
 * Which sample topics are already complete, and how many days ago.
 * Indexes point into the roadmap above so topic ids stay in sync.
 */
const TOPIC_COMPLETIONS = [
  { phase: 0, topic: 0, daysAgo: 6 },
  { phase: 0, topic: 1, daysAgo: 5 },
  { phase: 0, topic: 2, daysAgo: 4 },
  { phase: 0, topic: 3, daysAgo: 3 },
  { phase: 1, topic: 0, daysAgo: 1 },
  { phase: 1, topic: 1, daysAgo: 0 },
];

const CHALLENGE_COMPLETIONS = [
  { challengeId: 'css-flex-profile-card', daysAgo: 3 },
  { challengeId: 'html-semantic-section', daysAgo: 2 },
  { challengeId: 'js-reverse-string', daysAgo: 0 },
];

function daysAgo(days) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  return date;
}

async function createDemoRoadmap(user) {
  const plan = demoRoadmapPlan();

  for (const completion of TOPIC_COMPLETIONS) {
    const topic = plan.phases[completion.phase].topics[completion.topic];
    topic.completed = true;
    topic.completedAt = daysAgo(completion.daysAgo);
  }

  return Roadmap.create({
    userId: user._id,
    ...plan,
    isActive: true,
    status: 'published',
    publishedAt: new Date(),
  });
}

async function createDemoProgress(user, roadmap) {
  const completedTopics = TOPIC_COMPLETIONS.map((completion) => {
    const phase = roadmap.phases[completion.phase];
    const topic = phase.topics[completion.topic];

    return {
      roadmapId: roadmap._id,
      topicId: topic._id,
      title: topic.title,
      phaseTitle: phase.title,
      estimatedMinutes: topic.estimatedMinutes,
      completedAt: topic.completedAt,
    };
  });

  const solvedChallenges = CHALLENGE_COMPLETIONS.map((completion) => {
    const challenge = challenges.find((item) => item.id === completion.challengeId);
    if (!challenge) {
      throw new ApiError(
        500,
        `Demo challenge "${completion.challengeId}" is missing from the challenge data.`,
        'DEMO_SEED_FAILED'
      );
    }

    return { challenge, completedAt: daysAgo(completion.daysAgo) };
  });

  const completedChallenges = solvedChallenges.map(({ challenge, completedAt }) => ({
    challengeId: challenge.id,
    title: challenge.title,
    difficulty: challenge.difficulty,
    score: challenge.points,
    completedAt,
  }));

  const activities = [
    ...TOPIC_COMPLETIONS.map((completion) => {
      const phase = roadmap.phases[completion.phase];
      const topic = phase.topics[completion.topic];

      return {
        type: 'topic_completed',
        title: `Completed: ${topic.title}`,
        description: `${phase.title} • ${roadmap.title}`,
        minutes: topic.estimatedMinutes,
        date: topic.completedAt,
      };
    }),
    ...solvedChallenges.map(({ challenge, completedAt }) => ({
      type: 'challenge_completed',
      title: `Solved: ${challenge.title}`,
      description: `${challenge.difficulty} • ${challenge.topic} • +${challenge.points} points`,
      minutes: challenge.estimatedMinutes,
      date: completedAt,
    })),
  ].sort((a, b) => a.date - b.date);

  await Progress.findOneAndUpdate(
    { userId: user._id },
    {
      $set: {
        userId: user._id,
        completedTopics,
        completedChallenges,
        totalScore: completedChallenges.reduce((sum, item) => sum + item.score, 0),
        // Seven days of sample activity, with an older best streak to show
        // the difference between the current and longest streak on the UI.
        learningStreak: 7,
        longestStreak: 12,
        lastActiveDate: new Date(),
        activities,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

async function ensureDemoWorkspace(user) {
  let roadmap = await Roadmap.findOne({
    userId: user._id,
    isActive: true,
    status: { $ne: 'draft' },
  }).sort({ createdAt: -1 });
  let createdRoadmap = false;

  if (!roadmap) {
    roadmap = await createDemoRoadmap(user);
    createdRoadmap = true;
  }

  const progressExists = await Progress.exists({ userId: user._id });
  if (!progressExists || createdRoadmap) {
    await createDemoProgress(user, roadmap);
  }
}

async function findOrCreateDemoUser() {
  let user = await User.findOne({ email: DEMO_EMAIL, isDemo: true });

  if (!user) {
    try {
      user = await User.create({
        name: 'Demo Learner',
        email: DEMO_EMAIL,
        // Nobody logs in with this password; the demo endpoint issues a JWT
        // directly. The random value only satisfies the required field.
        password: crypto.randomBytes(32).toString('base64url'),
        skillLevel: 'beginner',
        preferredLanguage: 'React.js',
        dailyStudyTime: 60,
        learningGoal: 'Build and deploy my first full-stack React app',
        onboardingCompleted: true,
        isDemo: true,
      });
    } catch (error) {
      if (error?.code === 11000) {
        // Another server process may have created the account between our
        // lookup and insert. Reuse it instead of failing the demo login.
        user = await User.findOne({ email: DEMO_EMAIL, isDemo: true });
        if (!user) {
          throw new ApiError(
            409,
            'The demo account is unavailable right now. Please create a free account instead.',
            'DEMO_UNAVAILABLE'
          );
        }
      } else {
        throw error;
      }
    }
  }

  await ensureDemoWorkspace(user);
  return user;
}

async function findOrCreateSuperadminDemoUser() {
  let user = await User.findOne({ email: SUPERADMIN_DEMO_EMAIL, isDemo: true });

  if (!user) {
    try {
      user = await User.create({
        name: 'Demo Superadmin',
        email: SUPERADMIN_DEMO_EMAIL,
        password: crypto.randomBytes(32).toString('base64url'),
        role: 'superadmin',
        status: 'active',
        skillLevel: 'intermediate',
        preferredLanguage: 'Full Stack Web Development',
        dailyStudyTime: 60,
        learningGoal: 'Review and manage the LifePilot demo workspace',
        onboardingCompleted: true,
        isDemo: true,
      });
    } catch (error) {
      if (error?.code === 11000) {
        user = await User.findOne({ email: SUPERADMIN_DEMO_EMAIL, isDemo: true });
        if (!user) {
          throw new ApiError(
            409,
            'The superadmin demo account is unavailable. Please try again later.',
            'DEMO_UNAVAILABLE'
          );
        }
      } else {
        throw error;
      }
    }
  }

  return user;
}

// If two visitors click a demo button at the same time, share one creation
// promise so the database never receives duplicate demo accounts.
let pendingDemoLogin = null;
let pendingSuperadminDemoLogin = null;

export function getOrCreateDemoUser() {
  if (!pendingDemoLogin) {
    pendingDemoLogin = findOrCreateDemoUser().finally(() => {
      pendingDemoLogin = null;
    });
  }

  return pendingDemoLogin;
}

export function getOrCreateSuperadminDemoUser() {
  if (!pendingSuperadminDemoLogin) {
    pendingSuperadminDemoLogin = findOrCreateSuperadminDemoUser().finally(() => {
      pendingSuperadminDemoLogin = null;
    });
  }

  return pendingSuperadminDemoLogin;
}
