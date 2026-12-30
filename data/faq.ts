export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: "is-it-free",
    question: "Will CS Path be free?",
    answer:
      "The core study planner, progress tracking, daily target calculator, and revision schedule are planned to stay free for CS students. Optional paid extras may be considered later, such as evaluated mock tests, without locking basic tracking behind a paywall.",
  },
  {
    id: "not-affiliated",
    question: "Is CS Path affiliated with ICSI?",
    answer:
      "No. CS Path is an independent student project and is not affiliated with, endorsed by, or sponsored by the Institute of Company Secretaries of India (ICSI). Always verify syllabus and exam updates against official ICSI publications.",
  },
  {
    id: "what-works-now",
    question: "What can I try right now?",
    answer:
      "You can test the interactive daily target calculator and browse the course level structure. Student accounts, chapter tracking, quizzes, mistake notebook, and note submissions are planned for upcoming releases.",
  },
  {
    id: "mobile-support",
    question: "Can I use it on my phone?",
    answer:
      "Yes. The website is designed mobile-first and works in a mobile browser on phones and tablets, as well as desktop screens.",
  },
  {
    id: "notes-copyright",
    question: "How will community notes and copyright complaints be handled?",
    answer:
      "Students will only be able to submit notes they wrote themselves or link to properly credited sources, and an admin will review every submission before it appears publicly with the contributor's name. Reported items are hidden while we review them.",
  },
];
