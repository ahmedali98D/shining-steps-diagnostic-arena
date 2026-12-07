// Shining Steps teacher certification quiz.
// Grading happens server-side only: the client receives questions with
// options but never the answer key. Passing requires 10 of 12 (about 83%).
// Teachers get exactly two attempts; only the admin can reset them.

export interface CertQuestion {
  id: number;
  question: string;
  options: string[]; // exactly 4, in display order (the client shuffles nothing)
  answer: number; // index of the correct option, server-side only
  why: string; // shown after grading when the answer was wrong
}

export const CERT_PASS_SCORE = 10; // out of CERT_QUESTIONS.length
export const CERT_MAX_ATTEMPTS = 2;

export const CERT_QUESTIONS: CertQuestion[] = [
  {
    id: 1,
    question: "What are the four pillars of English that the DDA measures?",
    options: [
      "Grammar, spelling, punctuation and handwriting",
      "Reading, Listening, Writing and Speaking",
      "Vocabulary, pronunciation, translation and dictation",
      "Only Speaking, because it is the hardest skill",
    ],
    answer: 1,
    why: "The DDA always measures the four pillars: Reading, Listening, Writing and Speaking.",
  },
  {
    id: 2,
    question: "How does the adaptive ladder find a student's true level?",
    options: [
      "Every student answers the same long list of questions from L0 to L8",
      "The engine starts mid-ladder and moves up or down after each answer until the true level is confirmed",
      "The teacher chooses the level before the student starts",
      "The student picks the level they feel is right and the system accepts it",
    ],
    answer: 1,
    why: "The diagnostic starts mid-ladder and branches up or down after every answer, so no question is wasted.",
  },
  {
    id: 3,
    question: "What exactly does a completed full diagnostic place the student on?",
    options: [
      "A single letter grade from A to F",
      "A percentage only, with no book position",
      "A Level (L0 to L8), a unit and a lesson of the real Shining Steps book, plus per-skill levels and a fluency percentage",
      "A certificate of completion for the whole course",
    ],
    answer: 2,
    why: "A full diagnostic pins the exact Level, Unit and Lesson of the Shining Steps books, with per-skill levels and a fluency percentage.",
  },
  {
    id: 4,
    question: "How many criteria are scored in the live speaking interview, and on what scale?",
    options: [
      "Three criteria on a 1 to 10 scale",
      "Six criteria, each scored from 0 to 4",
      "Ten criteria, scored pass or fail",
      "One overall impression score from 0 to 100",
    ],
    answer: 1,
    why: "The speaking interview scores six criteria, each on the 0 to 4 anchor scale.",
  },
  {
    id: 5,
    question: "Which six criteria are scored in the live speaking interview?",
    options: [
      "Grammar, Spelling, Handwriting, Reading, Listening and Accent",
      "Fluency, Volume, Speed, Length, Topic and Time",
      "Fluency, Pronunciation, Vocabulary, Grammar, Comprehension and Conversation",
      "Vocabulary only, scored six times",
    ],
    answer: 2,
    why: "The six criteria are Fluency, Pronunciation, Vocabulary, Grammar accuracy, Comprehension and Conversation.",
  },
  {
    id: 6,
    question: "How is the final speaking level computed from the interview?",
    options: [
      "The highest criterion score becomes the level",
      "The six scores are averaged, then doubled into the 0 to 8 ladder scale",
      "The student is asked which level they think they are",
      "The first criterion decides the whole level",
    ],
    answer: 1,
    why: "The six 0-4 scores are averaged and doubled, giving a speaking level on the 0 to 8 ladder.",
  },
  {
    id: 7,
    question: "A student's digital placement is provisional until what happens?",
    options: [
      "Until the student buys the book",
      "Until the student retakes the diagnostic three times",
      "Until Mr. Ahmed approves it manually",
      "Until the teacher runs the live speaking interview and records the six scores",
    ],
    answer: 3,
    why: "Three pillars are measured digitally. The live speaking interview by the teacher finalizes the overall placement.",
  },
  {
    id: 8,
    question: "What is the Big Task in writing?",
    options: [
      "A multiple-choice grammar quiz marked by the platform",
      "An open writing task that the teacher reviews and scores from 0 to 100 with an encouraging comment",
      "A copywriting exercise that is graded automatically",
      "An optional activity that most students skip",
    ],
    answer: 1,
    why: "The Big Task is an open writing task. Teachers review it and score it from 0 to 100 with a short comment.",
  },
  {
    id: 9,
    question: "What must a teacher record after every class session?",
    options: [
      "Nothing, the platform tracks itself",
      "Only attendance",
      "A class log: the date and what was taught, so the center can follow each class's progress",
      "Only the students' mistakes, sent to their parents",
    ],
    answer: 2,
    why: "Every session ends with a class log: the date and what you taught. Mr. Ahmed reads these logs.",
  },
  {
    id: 10,
    question: "A student submits feedback about your class. Who can read it?",
    options: [
      "You and the center admin together",
      "The whole teaching team",
      "The student's parents",
      "Only the center admin, Mr. Ahmed. Teachers never see it",
    ],
    answer: 3,
    why: "Student feedback is confidential. Only Mr. Ahmed reads it; teachers have no way to see it.",
  },
  {
    id: 11,
    question: "A student finishes the diagnostic with the band REPEAT. What does the system recommend?",
    options: [
      "Skip to the next book level immediately",
      "Repeat the current level's material before moving up",
      "Stop studying English for a while",
      "Move to a different center",
    ],
    answer: 1,
    why: "REPEAT means the student should repeat the current level's material before climbing higher.",
  },
  {
    id: 12,
    question: "Why do the exact book, unit and lesson matter after placement?",
    options: [
      "The Shining Steps books are written level by level, so starting at the exact unit and lesson means every lesson matches the student's real level and no gaps are left behind",
      "They do not really matter, any book works",
      "Only the book cover matters for the parent report",
      "The platform prints them only as decoration",
    ],
    answer: 0,
    why: "Each book continues the one before it. Starting at the exact unit and lesson keeps the ladder gapless.",
  },
];
