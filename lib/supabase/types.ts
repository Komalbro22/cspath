export type UserRole =
  | "student"
  | "contributor"
  | "top_contributor"
  | "moderator"
  | "admin";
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
  has_groups?: boolean;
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
  start_seconds?: number | null;
  end_seconds?: number | null;
  freshness_status?: "latest" | "mostly_latest" | "outdated_points" | "unknown";
  attempt_label?: string | null;
  coverage_note?: string;
  update_notes?: Json;
  hidden_by_report?: boolean;
  suggested_by_user_id?: string | null;
  suggested_by_name?: string | null;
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
  hidden_by_report?: boolean;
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
  early_access?: boolean;
  is_blocked?: boolean;
  blocked_at?: string | null;
  blocked_reason?: string | null;
  last_active_at?: string | null;
  created_at: string;
  updated_at: string;
};

export type SubmissionKind = "pdf" | "link" | "lecture";
export type SubmissionStatus = "pending" | "approved" | "rejected" | "hidden";
export type ReportItemType = "note" | "lecture" | "submission";
export type ReportKind = "copyright" | "error" | "spam" | "other";
export type ReportStatus = "open" | "resolved_kept" | "resolved_removed";

export type SubmissionRow = {
  id: string;
  user_id: string;
  chapter_id: string;
  kind: SubmissionKind;
  title: string;
  source_url: string | null;
  file_path: string | null;
  original_filename: string | null;
  file_size_bytes: number | null;
  youtube_id?: string | null;
  faculty_name?: string;
  reason_note?: string;
  attempt_tag?: string;
  flagged_spam?: boolean;
  created_lecture_id?: string | null;
  ownership_confirmed: boolean;
  source_attribution: string;
  status: SubmissionStatus;
  auto_hide_disabled: boolean;
  rejection_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type ReportRow = {
  id: string;
  reporter_id: string | null;
  item_type: ReportItemType;
  item_id: string;
  kind: ReportKind;
  details: string;
  status: ReportStatus;
  resolution_note: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
};

export type AdminLogRow = {
  id: string;
  admin_id: string | null;
  admin_label: string;
  action: string;
  target_type: string;
  target_id: string | null;
  summary: string;
  metadata: Json;
  created_at: string;
};

export type StudyNoteRow = {
  id: string;
  chapter_id: string;
  title: string;
  summary: string;
  sanitized_html: string;
  published: boolean;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

export type ChapterQuestionRow = {
  id: string;
  chapter_id: string;
  question_html: string;
  answer_html: string;
  source: string;
  attempt: string;
  sort_order: number;
  published: boolean;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

export type ChapterProgressStatus =
  | "not_started"
  | "learning"
  | "done"
  | "revised_once"
  | "revised_twice"
  | "revised_thrice";

export type ChapterProgressRow = {
  id: string;
  user_id: string;
  chapter_id: string;
  status: ChapterProgressStatus;
  first_completed_at: string | null;
  last_revised_at: string | null;
  next_revision_due_at: string | null;
  revision_count: number;
  created_at: string;
  updated_at: string;
};

export type ChapterFormatRow = {
  id: string;
  chapter_id: string;
  title: string;
  summary: string;
  sanitized_html: string;
  sort_order: number;
  published: boolean;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

export type ChapterSlugRedirectRow = {
  id: string;
  paper_id: string;
  old_slug: string;
  chapter_id: string;
  created_at: string;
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
          has_groups?: boolean;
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
          has_groups?: boolean;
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
          start_seconds?: number | null;
          end_seconds?: number | null;
          freshness_status?: "latest" | "mostly_latest" | "outdated_points" | "unknown";
          attempt_label?: string | null;
          coverage_note?: string;
          update_notes?: Json;
          suggested_by_user_id?: string | null;
          suggested_by_name?: string | null;
          hidden_by_report?: boolean;
          auto_hide_disabled?: boolean;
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
          start_seconds?: number | null;
          end_seconds?: number | null;
          freshness_status?: "latest" | "mostly_latest" | "outdated_points" | "unknown";
          attempt_label?: string | null;
          coverage_note?: string;
          update_notes?: Json;
          hidden_by_report?: boolean;
          auto_hide_disabled?: boolean;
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
          hidden_by_report?: boolean;
          auto_hide_disabled?: boolean;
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
          early_access?: boolean;
          course_id?: string | null;
          attempt_id?: string | null;
          daily_hours?: number | null;
          onboarding_completed?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          full_name?: string;
          role?: UserRole;
          early_access?: boolean;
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
      admin_logs: {
        Row: AdminLogRow;
        Insert: {
          id?: string;
          admin_id?: string | null;
          admin_label?: string;
          action: string;
          target_type: string;
          target_id?: string | null;
          summary: string;
          metadata?: Json;
          created_at?: string;
        };
        Update: {
          summary?: string;
        };
        Relationships: [];
      };
      submissions: {
        Row: SubmissionRow;
        Insert: {
          id?: string;
          user_id: string;
          chapter_id: string;
          kind: SubmissionKind;
          title: string;
          source_url?: string | null;
          file_path?: string | null;
          original_filename?: string | null;
          file_size_bytes?: number | null;
          ownership_confirmed?: boolean;
          source_attribution?: string;
          status?: SubmissionStatus;
        };
        Update: {
          status?: SubmissionStatus;
          auto_hide_disabled?: boolean;
          created_lecture_id?: string | null;
          rejection_reason?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
        };
        Relationships: [];
      };
      reports: {
        Row: ReportRow;
        Insert: {
          id?: string;
          reporter_id?: string | null;
          item_type: ReportItemType;
          item_id: string;
          kind: ReportKind;
          details?: string;
        };
        Update: {
          status?: ReportStatus;
          resolution_note?: string | null;
          resolved_by?: string | null;
          resolved_at?: string | null;
        };
        Relationships: [];
      };
      study_notes: {
        Row: StudyNoteRow;
        Insert: {
          id?: string;
          chapter_id: string;
          title: string;
          summary?: string;
          sanitized_html: string;
          published?: boolean;
          updated_by?: string | null;
        };
        Update: {
          title?: string;
          summary?: string;
          sanitized_html?: string;
          published?: boolean;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      chapter_questions: {
        Row: ChapterQuestionRow;
        Insert: {
          id?: string;
          chapter_id: string;
          question_html: string;
          answer_html: string;
          source?: string;
          attempt?: string;
          sort_order?: number;
          published?: boolean;
          updated_by?: string | null;
        };
        Update: {
          question_html?: string;
          answer_html?: string;
          source?: string;
          attempt?: string;
          sort_order?: number;
          published?: boolean;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      chapter_progress: {
        Row: ChapterProgressRow;
        Insert: {
          id?: string;
          user_id: string;
          chapter_id: string;
          status: ChapterProgressStatus;
          first_completed_at?: string | null;
          last_revised_at?: string | null;
          next_revision_due_at?: string | null;
          revision_count?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: ChapterProgressStatus;
          first_completed_at?: string | null;
          last_revised_at?: string | null;
          next_revision_due_at?: string | null;
          revision_count?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      chapter_formats: {
        Row: ChapterFormatRow;
        Insert: {
          id?: string;
          chapter_id: string;
          title: string;
          summary?: string;
          sanitized_html: string;
          sort_order?: number;
          published?: boolean;
          updated_by?: string | null;
        };
        Update: {
          title?: string;
          summary?: string;
          sanitized_html?: string;
          sort_order?: number;
          published?: boolean;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      chapter_slug_redirects: {
        Row: ChapterSlugRedirectRow;
        Insert: {
          paper_id: string;
          old_slug: string;
          chapter_id: string;
        };
        Update: {
          chapter_id?: string;
        };
        Relationships: [];
      };
      quiz_questions: {
        Row: {
          id: string;
          chapter_id: string;
          question_html: string;
          options: Json;
          correct_index: number;
          explanation_html: string;
          difficulty: "easy" | "medium" | "hard";
          marks: number;
          source: string;
          published: boolean;
          sort_order: number;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          chapter_id: string;
          question_html: string;
          options: Json;
          correct_index: number;
          explanation_html?: string;
          difficulty?: "easy" | "medium" | "hard";
          marks?: number;
          source?: string;
          published?: boolean;
          sort_order?: number;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          question_html?: string;
          options?: Json;
          correct_index?: number;
          explanation_html?: string;
          difficulty?: "easy" | "medium" | "hard";
          marks?: number;
          source?: string;
          published?: boolean;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      quiz_attempts: {
        Row: {
          id: string;
          user_id: string;
          quiz_question_id: string;
          selected_index: number;
          is_correct: boolean;
          attempted_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          quiz_question_id: string;
          selected_index: number;
          is_correct: boolean;
          attempted_at?: string;
        };
        Update: {
          selected_index?: number;
          is_correct?: boolean;
        };
        Relationships: [];
      };
      api_keys: {
        Row: {
          id: string;
          name: string;
          key_prefix: string;
          key_hash: string;
          scopes: string[];
          revoked_at: string | null;
          last_used_at: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          key_prefix: string;
          key_hash: string;
          scopes: string[];
          revoked_at?: string | null;
          last_used_at?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          name?: string;
          scopes?: string[];
          revoked_at?: string | null;
          last_used_at?: string | null;
        };
        Relationships: [];
      };
      api_idempotency_keys: {
        Row: {
          api_key_id: string;
          idempotency_key: string;
          method: string;
          path: string;
          request_hash: string;
          status_code: number;
          response_body: Json;
          created_at: string;
        };
        Insert: {
          api_key_id: string;
          idempotency_key: string;
          method: string;
          path: string;
          request_hash: string;
          status_code: number;
          response_body: Json;
          created_at?: string;
        };
        Update: {
          status_code?: number;
          response_body?: Json;
        };
        Relationships: [];
      };
      updates: {
        Row: {
          id: string;
          slug: string;
          title: string;
          summary: string;
          quick_answer: string;
          body_html: string;
          category: string;
          course_tag: string;
          source_name: string;
          source_url: string;
          published_at: string | null;
          author_name: string;
          seo_title: string;
          seo_description: string;
          faq: Json;
          key_dates: Json;
          internal_links: Json;
          status: "draft" | "published";
          featured_image_url: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          slug: string;
          title: string;
          summary?: string;
          quick_answer?: string;
          body_html: string;
          category: string;
          course_tag?: string;
          source_name?: string;
          source_url: string;
          published_at?: string | null;
          author_name?: string;
          seo_title?: string;
          seo_description?: string;
          faq?: Json;
          key_dates?: Json;
          internal_links?: Json;
          status?: "draft" | "published";
          featured_image_url?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          slug?: string;
          title?: string;
          summary?: string;
          quick_answer?: string;
          body_html?: string;
          category?: string;
          course_tag?: string;
          source_name?: string;
          source_url?: string;
          published_at?: string | null;
          author_name?: string;
          seo_title?: string;
          seo_description?: string;
          faq?: Json;
          key_dates?: Json;
          internal_links?: Json;
          status?: "draft" | "published";
          featured_image_url?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      update_slug_redirects: {
        Row: {
          old_slug: string;
          update_id: string;
          created_at: string;
        };
        Insert: {
          old_slug: string;
          update_id: string;
          created_at?: string;
        };
        Update: {
          update_id?: string;
        };
        Relationships: [];
      };
      contributor_points: {
        Row: {
          id: string;
          user_id: string;
          points: number;
          reason: string;
          ref_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          points: number;
          reason: string;
          ref_id?: string | null;
          created_at?: string;
        };
        Update: {
          reason?: string;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: string;
          created_at: string;
          actor_type: "admin" | "moderator" | "contributor" | "student" | "api_key" | "system";
          actor_id: string | null;
          actor_email: string | null;
          actor_name: string | null;
          api_key_id: string | null;
          api_key_name: string | null;
          action: "create" | "update" | "delete" | "publish" | "unpublish" | "approve" | "reject" | "role_change" | "login" | "other";
          resource_type: string;
          resource_id: string | null;
          resource_title: string | null;
          changes: Json;
          ip_address: string | null;
          user_agent: string | null;
        };
        Insert: {
          id?: string;
          created_at?: string;
          actor_type: "admin" | "moderator" | "contributor" | "student" | "api_key" | "system";
          actor_id?: string | null;
          actor_email?: string | null;
          actor_name?: string | null;
          api_key_id?: string | null;
          api_key_name?: string | null;
          action: "create" | "update" | "delete" | "publish" | "unpublish" | "approve" | "reject" | "role_change" | "login" | "other";
          resource_type: string;
          resource_id?: string | null;
          resource_title?: string | null;
          changes?: Json;
          ip_address?: string | null;
          user_agent?: string | null;
        };
        Update: never;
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
      touch_last_active: {
        Args: Record<string, never>;
        Returns: undefined;
      };
      admin_dashboard_counts: {
        Args: Record<string, never>;
        Returns: Json;
      };
      admin_list_users: {
        Args: {
          p_search?: string;
          p_filter?: string;
          p_page?: number;
          p_page_size?: number;
        };
        Returns: Json;
      };
      admin_get_user_detail: {
        Args: {
          p_user_id: string;
        };
        Returns: Json;
      };
      admin_set_user_blocked: {
        Args: {
          p_user_id: string;
          p_blocked: boolean;
          p_reason?: string;
        };
        Returns: undefined;
      };
      admin_set_user_role: {
        Args: {
          p_user_id: string;
          p_new_role: string;
          p_reason?: string;
        };
        Returns: undefined;
      };
      admin_get_analytics: {
        Args: {
          p_from?: string | null;
          p_to?: string | null;
        };
        Returns: Json;
      };
      admin_list_logs: {
        Args: {
          p_action?: string;
          p_page?: number;
          p_page_size?: number;
        };
        Returns: Json;
      };
      create_submission: {
        Args: {
          p_chapter_id: string;
          p_kind: string;
          p_title: string;
          p_source_url?: string | null;
          p_file_path?: string | null;
          p_original_filename?: string | null;
          p_ownership_confirmed?: boolean;
          p_source_attribution?: string;
        };
        Returns: string;
      };
      submit_lecture_suggestion: {
        Args: {
          p_chapter_id: string;
          p_youtube_id: string;
          p_title: string;
          p_faculty_name: string;
          p_reason_note?: string;
          p_attempt_tag?: string;
        };
        Returns: string;
      };
      create_report: {
        Args: {
          p_item_type: string;
          p_item_id: string;
          p_kind: string;
          p_details?: string;
        };
        Returns: string;
      };
      get_approved_chapter_submissions: {
        Args: {
          p_chapter_id: string;
        };
        Returns: {
          id: string;
          kind: string;
          title: string;
          source_url: string | null;
          original_filename: string | null;
          file_size_bytes: number | null;
          contributor_name: string;
          source_attribution: string;
          created_at: string;
        }[];
      };
      admin_list_submissions: {
        Args: {
          p_status?: string;
          p_page?: number;
          p_page_size?: number;
        };
        Returns: Json;
      };
      admin_review_submission: {
        Args: {
          p_submission_id: string;
          p_decision: string;
          p_reason?: string;
        };
        Returns: undefined;
      };
      admin_list_reports: {
        Args: {
          p_status?: string;
          p_kind?: string;
          p_page?: number;
          p_page_size?: number;
        };
        Returns: Json;
      };
      admin_resolve_report: {
        Args: {
          p_report_id: string;
          p_resolution: string;
          p_note?: string;
          p_helpful_report?: boolean;
        };
        Returns: undefined;
      };
      get_contributors_leaderboard: {
        Args: {
          p_period?: string;
        };
        Returns: {
          rank: number;
          user_id: string;
          display_name: string;
          points: number;
          approved_count: number;
          badge: string;
          role: string;
        }[];
      };
      get_my_contributor_stats: {
        Args: Record<string, never>;
        Returns: Json;
      };
      admin_list_orphan_submission_files: {
        Args: {
          p_older_than_hours?: number;
        };
        Returns: {
          name: string;
          size_bytes: number | null;
          created_at: string;
        }[];
      };
      admin_log_cleanup: {
        Args: {
          p_deleted_count: number;
          p_note?: string;
        };
        Returns: undefined;
      };
      admin_storage_usage: {
        Args: Record<string, never>;
        Returns: Json;
      };
      admin_create_pdf_submission: {
        Args: {
          p_chapter_id: string;
          p_title: string;
          p_file_path: string;
          p_original_filename?: string | null;
          p_source_attribution?: string;
          p_publish_immediately?: boolean;
        };
        Returns: string;
      };
      admin_update_chapter_slug: {
        Args: {
          p_chapter_id: string;
          p_title: string;
          p_new_slug: string;
          p_effort_hours: number;
          p_weightage: number;
        };
        Returns: Json;
      };
      get_chapter_quiz_count: {
        Args: {
          p_chapter_id: string;
        };
        Returns: number;
      };
      get_chapter_quiz_questions: {
        Args: {
          p_chapter_id: string;
          p_limit?: number;
        };
        Returns: {
          id: string;
          chapter_id: string;
          question_html: string;
          options: Json;
          difficulty: string;
          marks: number;
          source: string;
          sort_order: number;
        }[];
      };
      submit_quiz_answer: {
        Args: {
          p_quiz_question_id: string;
          p_selected_index: number;
        };
        Returns: {
          is_correct: boolean;
          correct_index: number;
          explanation_html: string;
          marks: number;
        }[];
      };
      get_my_mistake_notebook: {
        Args: Record<string, never>;
        Returns: {
          quiz_question_id: string;
          chapter_id: string;
          chapter_title: string;
          chapter_slug: string;
          paper_code: string;
          paper_slug: string;
          paper_title: string;
          course_slug: string;
          course_short_name: string;
          question_html: string;
          options: Json;
          difficulty: string;
          marks: number;
          source: string;
          last_selected_index: number;
          last_wrong_at: string;
          wrong_count: number;
        }[];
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
