export type UserRole = "student" | "admin";
export type PaperType = "compulsory" | "elective";
export type StudentPaperStatus = "active" | "removed";
export type RemovalReason = "exempted" | "already_cleared" | "studying_later";
export type ElectiveSlotStatus = "selected" | "removed";

export type CourseRow = {
  id: string;
  slug: string;
  name: string;
  short_name: string;
  stage_label: string;
  summary: string;
  sort_order: number;
  published: boolean;
  created_at: string;
  updated_at: string;
};

export type AttemptRow = {
  id: string;
  course_id: string;
  label: string;
  exam_start_date: string;
  published: boolean;
  created_at: string;
  updated_at: string;
};

export type ElectiveSlotRow = {
  id: string;
  course_id: string;
  group_number: 1 | 2;
  paper_number: number;
  label: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type PaperRow = {
  id: string;
  course_id: string;
  group_name: string;
  group_number: 1 | 2;
  paper_number: number;
  paper_type: PaperType;
  option_number: number | null;
  slot_id: string | null;
  slug: string;
  code: string;
  title: string;
  is_elective: boolean;
  sort_order: number;
  published: boolean;
  created_at: string;
  updated_at: string;
};

export type ChapterRow = {
  id: string;
  paper_id: string;
  slug: string;
  title: string;
  effort_hours: number;
  weightage: number;
  sort_order: number;
  published: boolean;
  created_at: string;
  updated_at: string;
};

export type LectureRow = {
  id: string;
  chapter_id: string;
  title: string;
  youtube_id: string;
  faculty: string;
  duration_minutes: number | null;
  sort_order: number;
  published: boolean;
  created_at: string;
  updated_at: string;
};

export type NoteRow = {
  id: string;
  chapter_id: string;
  title: string;
  source_url: string;
  author: string;
  sort_order: number;
  published: boolean;
  created_at: string;
  updated_at: string;
};

export type ProfileRow = {
  id: string;
  full_name: string;
  role: UserRole;
  course_id: string | null;
  attempt_id: string | null;
  daily_hours: number | null;
  onboarding_completed: boolean;
  created_at: string;
  updated_at: string;
};

export type StudentGroupRow = {
  user_id: string;
  group_number: 1 | 2;
  created_at: string;
};

export type StudentPaperRow = {
  user_id: string;
  paper_id: string;
  status: StudentPaperStatus;
  removed_reason: RemovalReason | null;
  created_at: string;
  updated_at: string;
};

export type StudentElectiveSlotRow = {
  user_id: string;
  slot_id: string;
  status: ElectiveSlotStatus;
  selected_paper_id: string | null;
  removed_reason: RemovalReason | null;
  updated_at: string;
};

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      courses: {
        Row: CourseRow;
        Insert: {
          id?: string;
          slug: string;
          name: string;
          short_name: string;
          stage_label: string;
          summary?: string;
          sort_order?: number;
          published?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          slug?: string;
          name?: string;
          short_name?: string;
          stage_label?: string;
          summary?: string;
          sort_order?: number;
          published?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      attempts: {
        Row: AttemptRow;
        Insert: {
          id?: string;
          course_id: string;
          label: string;
          exam_start_date: string;
          published?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          course_id?: string;
          label?: string;
          exam_start_date?: string;
          published?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      elective_slots: {
        Row: ElectiveSlotRow;
        Insert: {
          id?: string;
          course_id: string;
          group_number: 1 | 2;
          paper_number: number;
          label: string;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          group_number?: 1 | 2;
          paper_number?: number;
          label?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      papers: {
        Row: PaperRow;
        Insert: {
          id?: string;
          course_id: string;
          group_name?: string;
          group_number: 1 | 2;
          paper_number: number;
          paper_type: PaperType;
          option_number?: number | null;
          slot_id?: string | null;
          slug: string;
          code?: string;
          title: string;
          is_elective?: boolean;
          sort_order?: number;
          published?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          group_name?: string;
          group_number?: 1 | 2;
          paper_number?: number;
          paper_type?: PaperType;
          option_number?: number | null;
          slot_id?: string | null;
          slug?: string;
          code?: string;
          title?: string;
          is_elective?: boolean;
          sort_order?: number;
          published?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      chapters: {
        Row: ChapterRow;
        Insert: {
          id?: string;
          paper_id: string;
          slug: string;
          title: string;
          effort_hours?: number;
          weightage?: number;
          sort_order?: number;
          published?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          paper_id?: string;
          slug?: string;
          title?: string;
          effort_hours?: number;
          weightage?: number;
          sort_order?: number;
          published?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      lectures: {
        Row: LectureRow;
        Insert: {
          id?: string;
          chapter_id: string;
          title: string;
          youtube_id: string;
          faculty?: string;
          duration_minutes?: number | null;
          sort_order?: number;
          published?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          chapter_id?: string;
          title?: string;
          youtube_id?: string;
          faculty?: string;
          duration_minutes?: number | null;
          sort_order?: number;
          published?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      notes: {
        Row: NoteRow;
        Insert: {
          id?: string;
          chapter_id: string;
          title: string;
          source_url: string;
          author?: string;
          sort_order?: number;
          published?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          chapter_id?: string;
          title?: string;
          source_url?: string;
          author?: string;
          sort_order?: number;
          published?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: ProfileRow;
        Insert: {
          id: string;
          full_name?: string;
          role?: UserRole;
          course_id?: string | null;
          attempt_id?: string | null;
          daily_hours?: number | null;
          onboarding_completed?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          full_name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      student_groups: {
        Row: StudentGroupRow;
        Insert: {
          user_id: string;
          group_number: 1 | 2;
        };
        Update: {
          group_number?: 1 | 2;
        };
        Relationships: [];
      };
      student_papers: {
        Row: StudentPaperRow;
        Insert: {
          user_id: string;
          paper_id: string;
          status?: StudentPaperStatus;
          removed_reason?: RemovalReason | null;
        };
        Update: {
          status?: StudentPaperStatus;
          removed_reason?: RemovalReason | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      student_elective_slots: {
        Row: StudentElectiveSlotRow;
        Insert: {
          user_id: string;
          slot_id: string;
          status: ElectiveSlotStatus;
          selected_paper_id?: string | null;
          removed_reason?: RemovalReason | null;
        };
        Update: {
          status?: ElectiveSlotStatus;
          selected_paper_id?: string | null;
          removed_reason?: RemovalReason | null;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      save_student_subjects: {
        Args: {
          p_full_name: string;
          p_course_id: string;
          p_groups: number[];
          p_attempt_id: string | null;
          p_daily_hours: number;
          p_compulsory_removals: Json;
          p_elective_choices: Json;
        };
        Returns: undefined;
      };
      get_my_unpublished_elective_slots: {
        Args: Record<string, never>;
        Returns: {
          slot_id: string;
          slot_label: string;
          group_number: number;
        }[];
      };
      swap_item_order: {
        Args: {
          p_table: string;
          p_id_a: string;
          p_id_b: string;
        };
        Returns: undefined;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
