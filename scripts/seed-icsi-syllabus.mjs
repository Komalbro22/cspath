import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const envPath = path.resolve(".env.local");
for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
}

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SECRET_KEY = process.env.SUPABASE_SECRET_KEY;
if (!URL || !SECRET_KEY) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY");
  process.exit(1);
}

const sb = createClient(URL, SECRET_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function slugify(input) {
  return input
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);
}

// Official ICSI syllabus data verbatim from user-provided verified list.
// chaptersPublished: true for complete verified lists, false for partial lists so admins know to add remaining lessons.
const DATA = [
  // ===================== CSEET (Restructured) =====================
  {
    courseSlug: "cseet",
    paperType: "compulsory",
    groupNumber: 1,
    paperNumber: 1,
    code: "1",
    title: "Business Communication",
    slug: "business-communication",
    createPublished: true,
    chaptersPublished: true,
    chapters: [
      "Essentials of Good English",
      "Communication",
      "Business Correspondence",
      "Common Business Terminologies",
    ],
    notes: [
      {
        title: "ICSI Study Material — Business Communication (CSEET, 18 Dec 2025)",
        source_url: "https://icsi-static.b-cdn.net/icsi-prod/media/cms_uploads/paper-1-business-communication-cseet-18122025-e34cf674.pdf",
      },
      {
        title: "ICSI Mirror — Business Communication (CSEET)",
        source_url: "https://test.icsi.edu/media/webmodules/student/Paper_1_Business_Communication_CSEET_18122025.pdf",
      },
    ],
  },
  {
    courseSlug: "cseet",
    paperType: "compulsory",
    groupNumber: 1,
    paperNumber: 2,
    code: "2",
    title: "Fundamentals of Accounting",
    slug: "fundamentals-of-accounting",
    createPublished: true,
    chaptersPublished: true,
    chapters: [
      "Basic Concepts and Principles of Accounting",
      "Accounting Process",
      "Bank Reconciliation Statement",
      "Depreciation and Amortization",
      "Preparation of Final Accounts for Sole Proprietorship",
      "Partnership and LLP Accounts",
      "Introduction to Company Accounts",
      "Accounting for Non-Profit Organizations",
    ],
    notes: [
      {
        title: "ICSI Study Material — Fundamentals of Accounting (CSEET, 18 Dec 2025)",
        source_url: "https://icsi-static.b-cdn.net/icsi-prod/media/cms_uploads/paper-2-fundamental-of-accounting-cseet-18122025-5c581aaa.pdf",
      },
      {
        title: "ICSI Mirror — Fundamentals of Accounting (CSEET)",
        source_url: "https://test.icsi.edu/media/webmodules/student/Paper_2_Fundamental_of_Accounting_CSEET_18122025.pdf",
      },
    ],
  },
  {
    courseSlug: "cseet",
    paperType: "compulsory",
    groupNumber: 1,
    paperNumber: 3,
    code: "3",
    title: "Economic and Business Environment",
    slug: "economic-and-business-environment",
    createPublished: true,
    chaptersPublished: true,
    chapters: [
      "Basics of Demand and Supply and Forms of Market Competition",
      "National Income Accounting and Related Concepts",
      "Indian Union Budget",
      "Indian Financial Markets",
      "Indian Economy",
      "Entrepreneurship Scenario",
      "Business Environment",
      "Key Government Institutions",
      "Global Environment",
      "Environmental Governance",
      "AI and Business Environment",
      "Elements of Corporate Governance",
    ],
    notes: [
      {
        title: "ICSI Study Material — Economic and Business Environment (CSEET, 18 Dec 2025)",
        source_url: "https://icsi-static.b-cdn.net/icsi-prod/media/cms_uploads/paper-3-economic-and-business-environment-cseet-18122025-ea07511a.pdf",
      },
      {
        title: "ICSI Mirror — Economic and Business Environment (CSEET)",
        source_url: "https://test.icsi.edu/media/webmodules/student/Paper_3_Economic_and_Business_Environment_CSEET_18122025.pdf",
      },
    ],
  },
  {
    courseSlug: "cseet",
    paperType: "compulsory",
    groupNumber: 1,
    paperNumber: 4,
    code: "4",
    title: "Business Laws & Management",
    slug: "business-laws-management",
    createPublished: true,
    chaptersPublished: true,
    chapters: [
      "Introduction to Law",
      "Elements of Company Law",
      "Elements of Law of Contracts",
      "Elements of Law relating to Partnership and Limited Liability Partnership",
      "Elements of Law relating to Sale of Goods",
      "Elements of Law relating to Negotiable Instruments",
      "Introduction to Management",
      "Functions of Management",
      "Principles of Management and Modern Approaches",
      "Management Knowledge for Company Secretaries",
    ],
    notes: [
      {
        title: "ICSI Study Material — Business Laws & Management (CSEET, 18 Dec 2025)",
        source_url: "https://icsi-static.b-cdn.net/icsi-prod/media/cms_uploads/paper-4-business-law-management-cseet-18122025-c31dfb06.pdf",
      },
      {
        title: "ICSI Mirror — Business Laws & Management (CSEET)",
        source_url: "https://test.icsi.edu/media/webmodules/student/Paper_4_Business_Law_&_Management_CSEET_18122025.pdf",
      },
      {
        title: "ICSI Mar 2026 Corrigendum — Business Laws & Management",
        source_url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/corrigendum.pdf",
      },
    ],
  },

  // ===================== CS EXECUTIVE (New Syllabus 2022) =====================
  {
    courseSlug: "executive",
    paperType: "compulsory",
    groupNumber: 1,
    paperNumber: 1,
    code: "1",
    title: "Jurisprudence, Interpretation & General Laws",
    slug: "jurisprudence-interpretation-and-general-laws",
    createPublished: true,
    chaptersPublished: true,
    chapters: [
      "Sources of Law",
      "Constitution of India",
      "Interpretation of Statutes",
      "Administrative Laws",
      "Law of Torts",
      "Law relating to Civil Procedure",
      "Laws relating to Crime and its Procedure",
      "Law relating to Evidence",
      "Law relating to Specific Relief",
      "Law relating to Limitation",
      "Arbitration, Mediation and Conciliation",
      "Indian Stamp Law",
      "Law relating to Registration of Documents",
      "Right to Information Law",
      "Law relating to Information Technology",
      "Contract Law (Indian Contract Act, 1872)",
      "Law relating to Sale of Goods",
      "Law relating to Negotiable Instruments",
    ],
    notes: [
      {
        title: "ICSI Study Material — JIGL Module (Code 521)",
        source_url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/jigl7454845410012025-a99d4cae.pdf",
      },
      {
        title: "ICSI Mirror — JIGL Module",
        source_url: "https://test.icsi.edu/media/webmodules/Academics/JIGL7454845410012025.pdf",
      },
    ],
  },
  {
    courseSlug: "executive",
    paperType: "compulsory",
    groupNumber: 1,
    paperNumber: 2,
    code: "2",
    title: "Company Law & Practice",
    slug: "company-law-and-practice",
    createPublished: true,
    chaptersPublished: true,
    chapters: [
      "Introduction to Company Law",
      "Legal Status and Types of Registered Companies",
      "Memorandum and Articles of Associations and its Alteration",
      "Share and Share Capital – Concepts",
      "Members and Shareholders",
      "Debt Instruments – Concepts",
      "Charges",
      "Distribution of Profits",
      "Accounts and Auditors",
      "Compromise, Arrangement and Amalgamations – Concepts",
      "Dormant Company",
      "General Meetings",
      "Directors",
      "Board Composition and Powers of the Board",
      "Meetings of Board and its Committees",
      "Annual Report – Concepts",
      "Key Managerial Personnel (KMPs) and their Remuneration",
    ],
    notes: [
      {
        title: "ICSI Study Material — Company Law & Practice (Code 522)",
        source_url: "https://test.icsi.edu/media/webmodules/Academics/Company_Law_Practices.pdf",
      },
      {
        title: "ICSI Dec 2026 Supplement — Company Law & Practice",
        source_url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/company-law-and-practice-01-dec-25-to-31-may-2026-dec-2026-attempt-e7da07f8.pdf",
      },
    ],
  },
  {
    courseSlug: "executive",
    paperType: "compulsory",
    groupNumber: 1,
    paperNumber: 3,
    code: "3",
    title: "Setting Up of Business, Industrial & Labour Laws",
    slug: "setting-up-of-business-industrial-and-labour-laws",
    createPublished: true,
    chaptersPublished: true,
    chapters: [
      "Selection of Business Organization",
      "Corporate Entities – Companies",
      "Limited Liability Partnership",
      "Startups and its Registration",
      "Micro, Small and Medium Enterprises",
      "Conversion of Business Entities",
      "Non-Corporate Entities",
      "Financial Services Organization",
      "Business Collaborations",
      "Setting up of Branch Office / Liaison Office / Wholly Owned Subsidiary by Foreign Company",
      "Setting up of Business outside India and Issues Relating Thereto",
      "Identifying Laws applicable to Various Industries and their Initial Compliances",
      "Various Initial Registrations and Licenses",
      "Constitution and Labour Laws",
      "Evaluation of Labour Legislation and need of Labour Code",
      "Law of Welfare & Working Condition",
      "Law of Industrial Relations",
      "Law of Wages",
      "Social Security Legislations",
      "The Child and Adolescent Labour (Prohibition and Regulation) Act, 1986",
    ],
    notes: [
      {
        title: "ICSI Study Material — SBILL Module (Code 523)",
        source_url: "https://test.icsi.edu/media/webmodules/Academics/SBILL_10012025545454.pdf",
      },
      {
        title: "ICSI Dec 2026 Supplement — SBILL",
        source_url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/sbill-01-dec-25-to-31-may-2026-dec-2026-attempt-701397df.pdf",
      },
    ],
  },
  {
    courseSlug: "executive",
    paperType: "compulsory",
    groupNumber: 1,
    paperNumber: 4,
    code: "4",
    title: "Corporate Accounting & Financial Management",
    slug: "corporate-accounting-and-financial-management",
    createPublished: true,
    chaptersPublished: true,
    chapters: [
      "Introduction to Accounting",
      "Introduction to Corporate Accounting",
      "Accounting Standards (AS)",
      "Accounting for Share Capital",
      "Accounting for Debentures",
      "Related Aspects of Company Accounts",
      "Consolidation of Accounts",
      "Financial Statement Analysis",
      "Cash Flows",
      "Forecasting Financial Statements",
      "Introduction (Financial Management)",
      "Time Value of Money",
      "Capital Budgeting",
      "Cost of Capital",
      "Capital Structure",
      "Dividend Decisions",
      "Working Capital Management",
      "Security Analysis",
      "Operational Approach to Financial Decision",
    ],
    notes: [
      {
        title: "ICSI Study Material — CAFM Module (Code 524)",
        source_url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/cafm1001202455454-5e6f27c6.pdf",
      },
    ],
  },
  {
    courseSlug: "executive",
    paperType: "compulsory",
    groupNumber: 2,
    paperNumber: 5,
    code: "5",
    title: "Capital Market & Securities Laws",
    slug: "capital-market-and-securities-laws",
    createPublished: true,
    chaptersPublished: true,
    chapters: [
      "Basics of Capital Market",
      "Secondary Market in India",
      "Securities Contracts (Regulation) Act, 1956",
      "Securities and Exchange Board of India",
      "Laws Governing to Depositories and Depository Participants",
      "Securities Market Intermediaries",
      "International Financial Services Centres Authority (IFSCA)",
      "Issue of Capital & Disclosure Requirements",
      "Share Based Employee Benefits and Sweat Equity",
      "Issue and Listing of Non-Convertible Securities",
      "Listing Obligations and Disclosure Requirements",
      "Acquisition of Shares and Takeovers – Concepts",
      "Prohibition of Insider Trading",
      "Prohibition of Fraudulent and Unfair Trade Practices Relating to Securities Market",
      "Delisting of Equity Shares",
      "Buy-Back of Securities",
      "Mutual Funds",
      "Collective Investment Schemes",
    ],
    notes: [
      {
        title: "ICSI Study Material — CMSL Module (Code 525)",
        source_url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/cmslbook100120254574154-e1147f86.pdf",
      },
    ],
  },
  {
    courseSlug: "executive",
    paperType: "compulsory",
    groupNumber: 2,
    paperNumber: 6,
    code: "6",
    title: "Economic, Commercial & Intellectual Property Laws",
    slug: "economic-commercial-and-intellectual-property-laws",
    createPublished: true,
    chaptersPublished: true,
    chapters: [
      "Law relating to Foreign Exchange Management",
      "Foreign Direct Investments – Regulations & Policy",
      "Overseas Direct Investments (ODI)",
      "Foreign Trade Policy & Procedure",
      "Law relating to Special Economic Zones",
      "Law relating to Foreign Contribution Regulation",
      "Prevention of Money Laundering",
      "Competition Law",
      "Law relating to Consumer Protection",
      "Legal Metrology",
      "Real Estate Regulation and Development Law",
      "Intellectual Property Rights",
      "Law relating to Patents",
      "Law relating to Trade Marks",
      "Law relating to Copyright",
      "Law relating to Geographical Indications of Goods",
      "Law relating to Industrial Designs",
    ],
    notes: [
      {
        title: "ICSI Study Material — ECIPL Module (Code 526)",
        source_url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/ecipl-study-material-5d2e05ce.pdf",
      },
    ],
  },
  {
    courseSlug: "executive",
    paperType: "compulsory",
    groupNumber: 2,
    paperNumber: 7,
    code: "7",
    title: "Tax Laws & Practice",
    slug: "tax-laws-and-practice",
    createPublished: true,
    chaptersPublished: true,
    chapters: [
      "Direct Taxes – At a Glance",
      "Basic Concept of Income Tax",
      "Incomes which do not form part of Total Income",
      "Income under the head Salary",
      "Income under the head House Property",
      "Profits and Gains from Business and Profession",
      "Capital Gains",
      "Income from Other Sources",
      "Clubbing provisions and Set off and / or Carry forward of Losses",
      "Deductions",
      "Computation of Total Income and Tax Liability of various Entities",
      "Classification and Tax incidence on Companies",
      "Procedural Compliance",
      "Concept of Indirect Taxes at a Glance",
      "Basics of Goods and Services Tax 'GST'",
      "Levy and Collection of GST",
      "Time, Value & Place of Supply",
      "Input Tax Credit & Computation of GST Liability",
      "Procedural Compliance under GST",
      "Overview of Customs Act",
    ],
    notes: [
      {
        title: "ICSI Study Material — Tax Laws & Practice (Dec 2026, IT Act 1961)",
        source_url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/final-book-tax-laws-practice-249189b8.pdf",
      },
      {
        title: "ICSI Dec 2026 Direct Tax Supplement",
        source_url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/supplement-tax-laws-practice-direct-tax-june-01-2025-to-may-31-2026-b09d4ac3.pdf",
      },
      {
        title: "ICSI Study Material — Tax Laws & Practice (June 2027+, IT Act 2025)",
        source_url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/final-book-tax-law-practice-27-7-2026-131c7ff9.pdf",
      },
    ],
  },

  // ===================== CS PROFESSIONAL (New Syllabus 2022) =====================
  {
    courseSlug: "professional",
    paperType: "compulsory",
    groupNumber: 1,
    paperNumber: 1,
    code: "1",
    title: "Environmental, Social and Governance (ESG): Principles and Practice",
    slug: "esg-principles-and-practice",
    createPublished: false,
    chaptersPublished: true,
    chapters: [
      "Conceptual Framework of Corporate Governance",
      "Legislative Framework of Corporate Governance in India",
      "Board Effectiveness / Building Better Boards",
      "Boards Processes through Secretarial Standards",
      "Board Committees",
      "Building Better Boards (merged with Lesson 3)",
      "Concept of Governance in Professional Managed Company & Promoters Driven Company",
      "Board Disclosures and Website Disclosures",
      "Data Governance",
      "Stakeholders Rights",
      "Business Ethics, Code of Conduct and Anti-Bribery",
      "Board's Accountability on ESG",
      "Environment",
      "CSR (Corporate Social Responsibility)",
      "Green Initiatives",
      "Governance Influencers",
      "Empowerment of the Company Secretary Profession",
      "Risk Management",
      "Sustainability Audit; ESG Rating; Emerging Mandates from Government and Regulators",
      "Integrated Reporting Framework; Global Reporting Initiative Framework; Business Responsibility & Sustainability Reporting",
    ],
    notes: [
      {
        title: "ICSI Study Material — ESG Principles & Practice (14 Aug 2025)",
        source_url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/environmental-social-and-governance-esg-principles-practice-14082025-663140de.pdf",
      },
    ],
  },
  {
    courseSlug: "professional",
    paperType: "compulsory",
    groupNumber: 1,
    paperNumber: 2,
    code: "2",
    title: "Drafting, Pleadings and Appearances",
    slug: "drafting-pleadings-and-appearances",
    createPublished: false,
    chaptersPublished: true,
    chapters: [
      "Types of Documents",
      "General Principles of Drafting",
      "Laws relating to Drafting and Conveyancing",
      "Drafting of Agreements, Deeds and Documents",
      "Drafting of Commercial Contracts",
      "Documents under Companies Act, 2013",
      "Art of Opinion Writing",
      "Commercial Contract Management",
      "Judicial & Administrative Framework",
      "Pleadings",
      "Art of Advocacy and Appearances",
      "Applications, Petitions and Appeals under Companies Act, 2013",
      "Adjudications and Appeals under SEBI Laws",
      "Appearance before other Regulatory and Quasi-judicial Authorities",
    ],
    notes: [
      {
        title: "ICSI Study Material — Drafting, Pleadings & Appearances (Updated up to May 2026)",
        source_url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/drafting-pleadings-appearances-professional-programme-july2023-a3bb2bb4.pdf",
      },
    ],
  },
  {
    courseSlug: "professional",
    paperType: "compulsory",
    groupNumber: 1,
    paperNumber: 3,
    code: "3",
    title: "Compliance Management, Audit and Due Diligence",
    slug: "compliance-management-audit-and-due-diligence",
    createPublished: false,
    chaptersPublished: true,
    chapters: [
      "Compliance Framework",
      "Documentation & Maintenance of Records",
      "Signing and Certification",
      "Legal Framework Governing Company Secretaries",
      "Values, Ethics and Professional Conduct",
      "Non-Compliances, Penalties and Adjudications",
      "Relief and Remedies",
      "Concepts of Various Audits",
      "Audit Engagement",
      "Audit Principles and Techniques",
      "Audit Process and Documentation",
      "Forming an Opinion & Reporting",
      "Secretarial Audit",
      "Internal Audit & Performance Audit",
      "Peer Review and Quality Review",
      "Due Diligence",
    ],
    notes: [
      {
        title: "ICSI Study Material — CMADD Module",
        source_url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/compliance-management-audit-due-diligence-e804a060.pdf",
      },
    ],
  },
  // Elective 1 (Group 1, Paper 4)
  {
    courseSlug: "professional",
    paperType: "elective",
    groupNumber: 1,
    paperNumber: 4,
    optionNumber: 1,
    code: "4.1",
    title: "CSR & SOCIAL GOVERNANCE",
    slug: "csr-social-governance",
    createPublished: true,
    chaptersPublished: false, // Lessons 1-12 verified; 13-16 pending
    chapters: [
      "Corporate Social Responsibility",
      "CSR Policy",
      "CSR Projects & Implementation Agency",
      "Social Impact Assessment & CSR Audit",
      "Guidelines on CSR",
      "CSR and Sustainable Development Goals",
      "Impact of CSR",
      "Social Governance",
      "Social Stock Exchange",
      "Contribution of Non-Corporate Entities (NCE) in Social Governance",
      "Societies and Trusts",
      "Partnership Firms",
    ],
    notes: [
      {
        title: "ICSI Study Material — CSR & Social Governance (4.1)",
        source_url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/csr-social-governance-5b48e27c.pdf",
      },
      {
        title: "ICSI Dec 2026 Supplement — CSR & Social Governance",
        source_url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/csrsg-supplement-december-2026-fa5391b8.pdf",
      },
    ],
  },
  {
    courseSlug: "professional",
    paperType: "elective",
    groupNumber: 1,
    paperNumber: 4,
    optionNumber: 2,
    code: "4.2",
    title: "Internal & Forensic Audit",
    slug: "internal-forensic-audit",
    createPublished: true,
    chaptersPublished: false, // Partial list verified
    chapters: [
      "Internal Audit: Introduction & Overview",
      "Practices related to Internal Auditing",
      "Internal Audit Tools and Techniques",
    ],
    notes: [
      {
        title: "ICSI Study Material — Internal & Forensic Audit (4.2)",
        source_url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/internal-and-forensic-audit-865973cc.pdf",
      },
    ],
  },
  {
    courseSlug: "professional",
    paperType: "elective",
    groupNumber: 1,
    paperNumber: 4,
    optionNumber: 3,
    code: "4.3",
    title: "Intellectual Property Rights – Law & Practice",
    slug: "intellectual-property-rights-law-practice",
    createPublished: true,
    chaptersPublished: false, // Lessons 1-8 verified
    chapters: [
      "Introduction",
      "Types of Intellectual Property",
      "Role of International Institutions",
      "Indian Patent Law and its Developments",
      "Patent Databases and Patent Information System",
      "Patent Documentation, Examination and Infringement",
      "Trademarks",
      "Copyrights",
    ],
    notes: [
      {
        title: "ICSI Study Material — IPR Law & Practice (4.3)",
        source_url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/intellectual-property-rights-law-practice-5e4480d8.pdf",
      },
    ],
  },
  {
    courseSlug: "professional",
    paperType: "elective",
    groupNumber: 1,
    paperNumber: 4,
    optionNumber: 4,
    code: "4.4",
    title: "Artificial Intelligence, Data Analytics and Cyber Security – Laws & Practice",
    slug: "artificial-intelligence-data-analytics-and-cyber-security-laws-practice",
    createPublished: true,
    chaptersPublished: true,
    chapters: [
      'Artificial Intelligence ("AI") – Introduction and Basics',
      "Cyber Security",
      "Cyber Threats and Cyber Laws",
      "Cyber Crimes and Investigation Procedures",
      "Regulatory Framework on AI, Cyber Security and Cyberspace",
      "Data Analytics and Law",
      "Computer Hardware and Software",
      "Network Basics and Security",
      "Softwares and Software Security",
      "Database Management",
      "Data Analytics (incl. Data Recovery / Forensics)",
      "Information Systems",
    ],
    notes: [
      {
        title: "ICSI Study Material — AI, Data Analytics & Cyber Security (4.4)",
        source_url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/artificial-intelligence-data-analytics-and-cyber-security-laws-practice-bca2e9ff.pdf",
      },
    ],
  },
  {
    courseSlug: "professional",
    paperType: "elective",
    groupNumber: 1,
    paperNumber: 4,
    optionNumber: 5,
    code: "4.5",
    title: "Advanced Direct Tax Laws & Practice",
    slug: "advanced-direct-tax-laws-practice",
    createPublished: true,
    chaptersPublished: true,
    chapters: [
      "Computation of Total Income, Tax Liability and Filing of Returns of various entities excluding Companies",
      "Computation of Total Income, Tax Liability and Filing of Return of Companies",
      "Income Tax Implication on specified transactions",
      "Tax Audit",
      "Assessment",
      "Appeals",
      'Transfer Pricing & General Anti Avoidance Rules "GAAR"',
      "Double Taxation Avoidance Agreement (DTAA)",
    ],
    notes: [
      {
        title: "ICSI Study Material — Advanced Direct Tax (Dec 2026, IT Act 1961)",
        source_url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/book-advanced-direct-lawspractice-552025-91f62536.pdf",
      },
      {
        title: "ICSI Study Material — Advanced Direct Tax (June 2027+, IT Act 2025)",
        source_url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/advance-tax-law-final-book-4-8-2026-c42800c3.pdf",
      },
    ],
  },
  {
    courseSlug: "professional",
    paperType: "elective",
    groupNumber: 1,
    paperNumber: 4,
    optionNumber: 6,
    code: "4.6",
    title: "IFSCA - Regulations, Listing and Compliances",
    slug: "ifsca-regulations-listing-and-compliances",
    createPublished: true,
    chaptersPublished: false,
    chapters: [], // Full TOC not indexed — no invented titles!
    notes: [
      {
        title: "ICSI Study Material — IFSCA Regulations, Listing & Compliances (4.6)",
        source_url: "https://www.icsi.edu/media/webmodules/Academics/Final_Book_IFSCA_Regulations_Listing_and_Compliances_20012026.pdf",
      },
    ],
  },
  // Group 2
  {
    courseSlug: "professional",
    paperType: "compulsory",
    groupNumber: 2,
    paperNumber: 5,
    code: "5",
    title: "Strategic Management and Corporate Finance",
    slug: "strategic-management-and-corporate-finance",
    createPublished: false,
    chaptersPublished: false, // Partial list verified
    chapters: [
      "Introduction to Strategic Management",
      "Analyzing the External and Internal Environment",
      "Business Policy and Formulation of Functional Strategy",
    ],
    notes: [
      {
        title: "ICSI Indicative Model Question Paper — SMCF (Paper 5)",
        source_url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/strategic-management-corporate-finance-b42fdbcc.pdf",
      },
      {
        title: "ICSI Study Material Portal (Syllabus 2022)",
        source_url: "https://www.icsi.edu/academic-portal/new-syllabus-2022/study-material-2023/",
      },
    ],
  },
  {
    courseSlug: "professional",
    paperType: "compulsory",
    groupNumber: 2,
    paperNumber: 6,
    code: "6",
    title: "Corporate Restructuring, Valuation and Insolvency",
    slug: "corporate-restructuring-valuation-and-insolvency",
    createPublished: false,
    chaptersPublished: false, // Partial list verified
    chapters: [
      "Types of Corporate Restructuring",
      "Acquisition of Company/Business",
      "Overview of Business Valuation",
      "Valuation of Business and Assets for Corporate Restructuring",
      "Insolvency",
    ],
    notes: [
      {
        title: "ICSI Study Material — CRVI Module (14 Aug 2025)",
        source_url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/corporate-restruucturing-valuation-insolvency-14082025-1a9d6672.pdf",
      },
    ],
  },
  // Elective 2 (Group 2, Paper 7)
  {
    courseSlug: "professional",
    paperType: "elective",
    groupNumber: 2,
    paperNumber: 7,
    optionNumber: 1,
    code: "7.1",
    title: "Arbitration, Mediation & Conciliation",
    slug: "arbitration-mediation-and-conciliation",
    createPublished: false,
    chaptersPublished: false, // Partial list verified
    chapters: [
      "Arbitration: Introduction, Agreements and its Institutions",
      "Arbitration Procedure, Appointment of an Arbitrator and Other Aspects",
    ],
    notes: [
      {
        title: "ICSI Dec 2026 Supplement — Arbitration, Mediation & Conciliation (7.1)",
        source_url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/amc-supplement-2022-syllabus-december-2026-f88bd0bc.pdf",
      },
    ],
  },
  {
    courseSlug: "professional",
    paperType: "elective",
    groupNumber: 2,
    paperNumber: 7,
    optionNumber: 2,
    code: "7.2",
    title: "Goods & Services Tax (GST) & Corporate Tax Planning",
    slug: "gst-and-corporate-tax-planning",
    createPublished: false,
    chaptersPublished: false,
    chapters: [], // Full lesson list not indexed
    notes: [
      {
        title: "ICSI e-Cart Module — GST & CTP (7.2, Finance Act 2023)",
        source_url: "https://smash.icsi.edu/uploadedFiles/Ecart/db3dc75f-ff95-4132-934f-d5441166474eGST&CTP.pdf",
      },
      {
        title: "ICSI Dec 2026 Supplement — GST & CTP Part II",
        source_url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/supplement-gst-ctp-part-ii-corporate-tax-planning-june-01-2025-to-may-31-2026-8fd569b3.pdf",
      },
    ],
  },
  {
    courseSlug: "professional",
    paperType: "elective",
    groupNumber: 2,
    paperNumber: 7,
    optionNumber: 3,
    code: "7.3",
    title: "Labour Laws & Practice",
    slug: "labour-laws-and-practice",
    createPublished: false,
    chaptersPublished: false, // Partial list verified
    chapters: [
      "Constitution and Labour Laws",
      "International Labour Organization",
      "Law of Welfare & Working Condition",
    ],
    notes: [
      {
        title: "ICSI Study Material — Labour Laws & Practice (7.3)",
        source_url: "https://icsi-static.b-cdn.net/icsi-prod/media/cms_uploads/elective-paper-no-73-labour-laws-practice-42104645.pdf",
      },
    ],
  },
  {
    courseSlug: "professional",
    paperType: "elective",
    groupNumber: 2,
    paperNumber: 7,
    optionNumber: 4,
    code: "7.4",
    title: "Banking & Insurance – Laws & Practice",
    slug: "banking-and-insurance-laws-and-practice",
    createPublished: false,
    chaptersPublished: false,
    chapters: [], // Full lesson list not indexed
    notes: [
      {
        title: "ICSI Dec 2026 PDF — Banking & Insurance Laws & Practice (7.4)",
        source_url: "https://icsis3-console.icsi.edu:9002/icsi-prod/media/cms_uploads/paper-74-bilp-d2026-e42397da.pdf",
      },
    ],
  },
  {
    courseSlug: "professional",
    paperType: "elective",
    groupNumber: 2,
    paperNumber: 7,
    optionNumber: 5,
    code: "7.5",
    title: "Insolvency and Bankruptcy – Law & Practice",
    slug: "insolvency-and-bankruptcy-law-and-practice",
    createPublished: false,
    chaptersPublished: false,
    chapters: [], // Full lesson list not indexed
    notes: [],
  },
];

// Fetch existing courses & elective slots
const { data: courses, error: cErr } = await sb.from("courses").select("id, slug");
if (cErr) throw cErr;
const courseIdBySlug = new Map(courses.map((c) => [c.slug, c.id]));

const { data: slots, error: sErr } = await sb
  .from("elective_slots")
  .select("id, course_id, group_number, paper_number");
if (sErr) throw sErr;
const slotIdByKey = new Map(
  slots.map((s) => [`${s.course_id}:${s.paper_number}`, s.id])
);

let papersCreated = 0;
let chaptersCreated = 0;
let notesCreated = 0;
const skippedNotesNoChapter = [];

for (const entry of DATA) {
  const courseId = courseIdBySlug.get(entry.courseSlug);
  if (!courseId) {
    throw new Error(`Course not found: ${entry.courseSlug}`);
  }

  // Find existing paper by (course_id, code) — NEVER overwrite existing title/published!
  let { data: paper } = await sb
    .from("papers")
    .select("id, code, title, published")
    .eq("course_id", courseId)
    .eq("code", entry.code)
    .maybeSingle();

  if (!paper) {
    const slotId =
      entry.paperType === "elective"
        ? slotIdByKey.get(`${courseId}:${entry.paperNumber}`) ?? null
        : null;

    if (entry.paperType === "elective" && !slotId) {
      throw new Error(`Elective slot missing for ${entry.courseSlug} Paper ${entry.paperNumber}`);
    }

    const { data: inserted, error: insErr } = await sb
      .from("papers")
      .insert({
        course_id: courseId,
        group_number: entry.groupNumber,
        paper_number: entry.paperNumber,
        paper_type: entry.paperType,
        option_number: entry.paperType === "elective" ? entry.optionNumber : null,
        slot_id: slotId,
        slug: entry.slug,
        title: entry.title,
        sort_order:
          entry.paperType === "elective" ? entry.optionNumber : entry.paperNumber,
        published: entry.createPublished,
      })
      .select("id, code, title, published")
      .single();

    if (insErr) throw insErr;
    paper = inserted;
    papersCreated += 1;
    console.log(`+ PAPER [${entry.courseSlug}] ${paper.code}: ${paper.title} (published=${paper.published})`);
  } else {
    console.log(`= PAPER [${entry.courseSlug}] ${paper.code} already exists`);
  }

  // Fetch existing chapters in this paper
  const { data: existingChapters } = await sb
    .from("chapters")
    .select("id, slug, title, sort_order")
    .eq("paper_id", paper.id)
    .order("sort_order", { ascending: true });

  const chBySlug = new Map((existingChapters ?? []).map((ch) => [ch.slug, ch]));
  let firstChapterId = existingChapters?.[0]?.id ?? null;

  for (let i = 0; i < entry.chapters.length; i++) {
    const title = entry.chapters[i];
    const baseSlug = slugify(title) || `lesson-${i + 1}`;
    let ch = chBySlug.get(baseSlug);

    if (!ch) {
      const { data: insCh, error: chErr } = await sb
        .from("chapters")
        .insert({
          paper_id: paper.id,
          slug: baseSlug,
          title,
          effort_hours: 3,
          weightage: 0,
          sort_order: i + 1,
          published: entry.chaptersPublished,
        })
        .select("id, slug, title, sort_order")
        .single();
      if (chErr) throw chErr;
      ch = insCh;
      chBySlug.set(baseSlug, ch);
      chaptersCreated += 1;
    }

    if (i === 0 && !firstChapterId) firstChapterId = ch.id;
  }

  // Attach official ICSI module PDF / supplement links to Chapter 1
  if (entry.notes.length > 0) {
    if (!firstChapterId) {
      skippedNotesNoChapter.push(`${entry.courseSlug} Paper ${entry.code} (${entry.notes.length} PDF link(s) — no chapters yet)`);
    } else {
      const { data: existingNotes } = await sb
        .from("notes")
        .select("source_url")
        .eq("chapter_id", firstChapterId);
      const urlSet = new Set((existingNotes ?? []).map((n) => n.source_url));

      let order = (existingNotes ?? []).length;
      for (const note of entry.notes) {
        if (urlSet.has(note.source_url)) continue;
        order += 1;
        const { error: nErr } = await sb.from("notes").insert({
          chapter_id: firstChapterId,
          title: note.title,
          source_url: note.source_url,
          author: "ICSI",
          sort_order: order,
          published: entry.chaptersPublished,
        });
        if (nErr) throw nErr;
        notesCreated += 1;
      }
    }
  }
}

console.log(`\nDONE — Created: ${papersCreated} papers, ${chaptersCreated} chapters, ${notesCreated} ICSI PDF notes.`);
if (skippedNotesNoChapter.length > 0) {
  console.log("Notes pending a chapter (add Chapter 1 to attach PDF):");
  for (const s of skippedNotesNoChapter) console.log("  -", s);
}
