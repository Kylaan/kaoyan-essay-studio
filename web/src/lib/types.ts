export type ViewId = 'today' | 'plan' | 'write' | 'review' | 'errors' | 'corpus' | 'bank';

export interface Phase {
  key: string;
  name: string;
  range: string;
  start: string;
  end: string;
  content: string;
  output: string;
  days: number;
}

export interface PlanDay {
  n: number;
  date: string;
  weekday: string;
  phaseKey: string;
  phaseName: string;
  content: string;
  output: string;
  state: 'past' | 'today' | 'future' | 'done';
  done: boolean;
  trained: boolean;
  trainingFile: string | null;
}

export interface ErrorCategory {
  name: string;
  meaning: string;
  count: number;
}

export interface ErrorEntry {
  date: string;
  title: string;
  type: string;
  band: string;
  score: string;
  errors: string;
  next: string;
}

export interface Recurrence {
  error: string;
  first: string;
  again: string;
  note: string;
}

export interface Submission {
  id: string;
  title: string;
  date: string;
  timeLimit: string;
  words: number;
  scoreText: string;
  score: number | null;
  outOf: number | null;
  band: string;
  essay: string;
  errorTable: { type: string; count: string; where: string }[];
  keep: string[];
  next: string[];
  file: string;
}

export interface CorpusBlock {
  en: string;
  note: string;
}

export interface CorpusGroup {
  title: string;
  blocks: CorpusBlock[];
  empty: boolean;
}

export interface Question {
  id: string;
  year: number;
  paper: string;
  paperLabel: string;
  part: string;
  partLabel: string;
  modality: string;
  page: number;
  text: string;
  image: string | null;
  thumb: string | null;
  folder: string;
  index: number;
}

export interface TrainingQuestion {
  n: number;
  topic: string;
  sentence: string;
  raw: string;
}

export interface TrainingDay {
  n: number;
  date: string;
  title: string;
  file: string;
  questions: TrainingQuestion[];
  answers: string;
}

export interface Message {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  time: number;
  turn: number | null;
  step?: number | null;
  attachments?: string[];
}

export interface AnnotationNote {
  quote: string;
  sentence: string;
  severity: 'must' | 'opt' | 'keep';
  type: string;
  tag: string;
  note: string;
  suggestion: string;
  start: number;
  end: number;
  markId: number;
}

export interface AnnotationMark {
  id: number;
  start: number;
  end: number;
  severity: 'must' | 'opt' | 'keep';
}

export interface Annotation {
  messageId: number;
  time: number;
  essay: string;
  essayMessageId: number;
  score: number | null;
  outOf: number;
  band: string;
  notes: AnnotationNote[];
  marks: AnnotationMark[];
  noteCount: number;
  source?: string;
}

export interface QueueItem {
  id: string;
  at: number;
  questionId: string | null;
  title: string;
  words: number;
  checks: string[];
  text: string;
}

export interface Archive {
  id: string;
  messages: Message[];
  stats: Snapshot['live'];
  trainingFrom: number | null;
  annotation: Annotation | null;
}

export interface Article {
  id: string;
  title: string;
  score: number | null;
  outOf: number;
  band: string;
  at: number;
  noteCount: number;
  source: string;
  annotation: Annotation | null;
}

export interface Snapshot {
  generatedAt: number;
  meta: {
    today: string;
    startDate: string;
    examDate: string;
    totalDays: number;
    dayNumber: number;
    daysLeft: number;
    streak: number;
    weekday: string;
    completedDays: number;
    sessionId: string;
  };
  plan: {
    phases: Phase[];
    steps: { step: string; who: string; what: string; time: string }[];
    assets: { name: string; role: string; when: string }[];
    days: PlanDay[];
    target: string;
    principle: string;
  };
  today: PlanDay;
  errors: {
    categories: ErrorCategory[];
    entries: ErrorEntry[];
    recurrences: Recurrence[];
    total: number;
    top: ErrorCategory[];
  };
  submissions: Submission[];
  corpus: CorpusGroup[];
  bank: Question[];
  training: TrainingDay[];
  current: { id: string | null; score: number | null; outOf: number; band: string; title: string; words: number; essays: number; drafts: number };
  live: {
    count: number;
    userCount: number;
    assistantCount: number;
    lastActive: number;
    title: string | null;
    turns: number;
    online: boolean;
  };
  conversation: Message[];
  trainingFrom: number | null;
  annotation: Annotation | null;
  articles: Article[];
  queue: QueueItem[];
  progress: { completed: number[]; updatedAt: number };
  currentTask: { id: string; year: number; paper: string; part: string } | null;
  latestGrade: { id: number; time: number; score: number; outOf: number; band: string } | null;
  archive: Archive | null;
}
