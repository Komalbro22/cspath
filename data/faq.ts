export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: "is-it-free",
    question: "Is CS Path free?",
    answer:
      "Yes. Browsing papers, study notes, practice questions, formats, the daily target calculator, and saving your subject plan are free for CS students.",
  },
  {
    id: "not-affiliated",
    question: "Is CS Path affiliated with ICSI?",
    answer:
      "No. CS Path is an independent student project and is not affiliated with, endorsed by, or sponsored by the Institute of Company Secretaries of India (ICSI). Always verify syllabus and exam updates against official ICSI publications.",
  },
  {
    id: "what-works-now",
    question: "What works right now?",
    answer:
      "You can search published papers and chapters across CSEET, Executive, and Professional; read printable A4 study notes, practice questions (with hidden answers that expand when printing), and drafting formats; open official ICSI study material links; sign in with Google, email and password, or a magic link; save your groups, papers, and exam target in IST; submit notes or PDFs on /contribute; report copyright concerns; and delete your student account anytime. Personal chapter progress checkmarks, quizzes, and mistake notebooks are coming next.",
  },
  {
    id: "mobile-support",
    question: "Can I use it on my phone?",
    answer:
      "Yes. The website is designed mobile-first and works cleanly in a mobile browser on phones and tablets, as well as desktop screens.",
  },
  {
    id: "notes-copyright",
    question: "How are community notes and copyright complaints handled?",
    answer:
      "Students submit notes they wrote themselves or link to credited sources on /contribute. Uploaded PDFs stay in a private bucket until an admin reviews and approves them, after which they appear with the contributor's display name (never their email). Clicking Report on a resource hides copyright-reported items while an admin reviews them, and rights holders can also email contact@cspath.in.",
  },
];
