export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      audit_log: {
        Row: {
          action: string
          changed_at: string
          changed_by: string | null
          id: number
          new_value: Json | null
          old_value: Json | null
          record_id: string
          table_name: string
        }
        Insert: {
          action: string
          changed_at?: string
          changed_by?: string | null
          id?: never
          new_value?: Json | null
          old_value?: Json | null
          record_id: string
          table_name: string
        }
        Update: {
          action?: string
          changed_at?: string
          changed_by?: string | null
          id?: never
          new_value?: Json | null
          old_value?: Json | null
          record_id?: string
          table_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      commits: {
        Row: {
          author_email: string | null
          author_name: string | null
          author_username: string | null
          branch: string | null
          committed_at: string
          created_at: string
          id: string
          message: string
          profile_id: string | null
          project_id: string
          project_repo_id: string
          sha: string
          source: string
          task_code: string | null
          url: string | null
          work_date: string | null
        }
        Insert: {
          author_email?: string | null
          author_name?: string | null
          author_username?: string | null
          branch?: string | null
          committed_at: string
          created_at?: string
          id?: string
          message?: string
          profile_id?: string | null
          project_id: string
          project_repo_id: string
          sha: string
          source?: string
          task_code?: string | null
          url?: string | null
          work_date?: string | null
        }
        Update: {
          author_email?: string | null
          author_name?: string | null
          author_username?: string | null
          branch?: string | null
          committed_at?: string
          created_at?: string
          id?: string
          message?: string
          profile_id?: string | null
          project_id?: string
          project_repo_id?: string
          sha?: string
          source?: string
          task_code?: string | null
          url?: string | null
          work_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "commits_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commits_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commits_project_repo_id_fkey"
            columns: ["project_repo_id"]
            isOneToOne: false
            referencedRelation: "project_repos"
            referencedColumns: ["id"]
          },
        ]
      }
      email_log: {
        Row: {
          attempts: number
          error: string | null
          id: number
          pending_days: number
          profile_id: string | null
          run_date: string
          sent_at: string
          status: string
          to_email: string
          type: string
        }
        Insert: {
          attempts?: number
          error?: string | null
          id?: never
          pending_days?: number
          profile_id?: string | null
          run_date: string
          sent_at?: string
          status: string
          to_email: string
          type: string
        }
        Update: {
          attempts?: number
          error?: string | null
          id?: never
          pending_days?: number
          profile_id?: string | null
          run_date?: string
          sent_at?: string
          status?: string
          to_email?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_log_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      git_events: {
        Row: {
          actor_external_id: string | null
          actor_name: string | null
          actor_username: string | null
          branch: string | null
          claimed_at: string | null
          commit_count: number
          created_at: string
          external_key: string
          id: string
          kind: string
          merged_by_username: string | null
          occurred_at: string
          profile_id: string | null
          project_id: string
          project_repo_id: string
          shared_identity_id: string | null
          source: string
          source_branch: string | null
          task_codes: string[]
          title: string
          url: string | null
          work_date: string | null
        }
        Insert: {
          actor_external_id?: string | null
          actor_name?: string | null
          actor_username?: string | null
          branch?: string | null
          claimed_at?: string | null
          commit_count?: number
          created_at?: string
          external_key: string
          id?: string
          kind: string
          merged_by_username?: string | null
          occurred_at: string
          profile_id?: string | null
          project_id: string
          project_repo_id: string
          shared_identity_id?: string | null
          source?: string
          source_branch?: string | null
          task_codes?: string[]
          title?: string
          url?: string | null
          work_date?: string | null
        }
        Update: {
          actor_external_id?: string | null
          actor_name?: string | null
          actor_username?: string | null
          branch?: string | null
          claimed_at?: string | null
          commit_count?: number
          created_at?: string
          external_key?: string
          id?: string
          kind?: string
          merged_by_username?: string | null
          occurred_at?: string
          profile_id?: string | null
          project_id?: string
          project_repo_id?: string
          shared_identity_id?: string | null
          source?: string
          source_branch?: string | null
          task_codes?: string[]
          title?: string
          url?: string | null
          work_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "git_events_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "git_events_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "git_events_project_repo_id_fkey"
            columns: ["project_repo_id"]
            isOneToOne: false
            referencedRelation: "project_repos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "git_events_shared_identity_id_fkey"
            columns: ["shared_identity_id"]
            isOneToOne: false
            referencedRelation: "git_identities"
            referencedColumns: ["id"]
          },
        ]
      }
      git_identities: {
        Row: {
          created_at: string
          email: string | null
          external_id: string | null
          id: string
          profile_id: string | null
          provider: string
          shared: boolean
          username: string | null
        }
        Insert: {
          created_at?: string
          email?: string | null
          external_id?: string | null
          id?: string
          profile_id?: string | null
          provider: string
          shared?: boolean
          username?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          external_id?: string | null
          id?: string
          profile_id?: string | null
          provider?: string
          shared?: boolean
          username?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "git_identities_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      git_identity_members: {
        Row: {
          created_at: string
          identity_id: string
          profile_id: string
        }
        Insert: {
          created_at?: string
          identity_id: string
          profile_id: string
        }
        Update: {
          created_at?: string
          identity_id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "git_identity_members_identity_id_fkey"
            columns: ["identity_id"]
            isOneToOne: false
            referencedRelation: "git_identities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "git_identity_members_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      holidays: {
        Row: {
          date: string
          name: string
        }
        Insert: {
          date: string
          name: string
        }
        Update: {
          date?: string
          name?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          active: boolean
          auth_user_id: string | null
          created_at: string
          email: string
          emp_code: string | null
          fills_timesheet: boolean
          full_name: string
          id: string
          nickname: string | null
          notify_email: boolean
          role: string
          team: string | null
          updated_at: string
        }
        Insert: {
          active?: boolean
          auth_user_id?: string | null
          created_at?: string
          email: string
          emp_code?: string | null
          fills_timesheet?: boolean
          full_name: string
          id?: string
          nickname?: string | null
          notify_email?: boolean
          role?: string
          team?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          auth_user_id?: string | null
          created_at?: string
          email?: string
          emp_code?: string | null
          fills_timesheet?: boolean
          full_name?: string
          id?: string
          nickname?: string | null
          notify_email?: boolean
          role?: string
          team?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_role_fkey"
            columns: ["role"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["code"]
          },
        ]
      }
      project_members: {
        Row: {
          allocation_pct: number
          created_at: string
          end_date: string | null
          id: string
          is_pm: boolean
          profile_id: string
          project_id: string
          start_date: string | null
          updated_at: string
        }
        Insert: {
          allocation_pct?: number
          created_at?: string
          end_date?: string | null
          id?: string
          is_pm?: boolean
          profile_id: string
          project_id: string
          start_date?: string | null
          updated_at?: string
        }
        Update: {
          allocation_pct?: number
          created_at?: string
          end_date?: string | null
          id?: string
          is_pm?: boolean
          profile_id?: string
          project_id?: string
          start_date?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_members_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_members_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_repos: {
        Row: {
          base_url: string
          created_at: string
          external_id: string | null
          id: string
          project_id: string
          provider: string
          repo_path: string
        }
        Insert: {
          base_url: string
          created_at?: string
          external_id?: string | null
          id?: string
          project_id: string
          provider: string
          repo_path: string
        }
        Update: {
          base_url?: string
          created_at?: string
          external_id?: string | null
          id?: string
          project_id?: string
          provider?: string
          repo_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_repos_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_tasks: {
        Row: {
          archived: boolean
          created_at: string
          end_date: string | null
          group_code: string | null
          group_name: string | null
          id: string
          pct_complete: number | null
          project_id: string
          remark: string | null
          sort_order: number
          start_date: string | null
          status: string | null
          task_code: string
          team: string | null
          title: string
          updated_at: string
        }
        Insert: {
          archived?: boolean
          created_at?: string
          end_date?: string | null
          group_code?: string | null
          group_name?: string | null
          id?: string
          pct_complete?: number | null
          project_id: string
          remark?: string | null
          sort_order?: number
          start_date?: string | null
          status?: string | null
          task_code: string
          team?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          archived?: boolean
          created_at?: string
          end_date?: string | null
          group_code?: string | null
          group_name?: string | null
          id?: string
          pct_complete?: number | null
          project_id?: string
          remark?: string | null
          sort_order?: number
          start_date?: string | null
          status?: string | null
          task_code?: string
          team?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_tasks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          code: string
          color: string
          created_at: string
          customer: string | null
          end_date: string | null
          id: string
          name: string
          plan_mapping: Json | null
          start_date: string | null
          status: string
          task_code_pattern: string | null
          type: string
          updated_at: string
        }
        Insert: {
          code: string
          color?: string
          created_at?: string
          customer?: string | null
          end_date?: string | null
          id?: string
          name: string
          plan_mapping?: Json | null
          start_date?: string | null
          status?: string
          task_code_pattern?: string | null
          type?: string
          updated_at?: string
        }
        Update: {
          code?: string
          color?: string
          created_at?: string
          customer?: string | null
          end_date?: string | null
          id?: string
          name?: string
          plan_mapping?: Json | null
          start_date?: string | null
          status?: string
          task_code_pattern?: string | null
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      roles: {
        Row: {
          code: string
          name: string
          sort_order: number
        }
        Insert: {
          code: string
          name: string
          sort_order?: number
        }
        Update: {
          code?: string
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      timesheet_entries: {
        Row: {
          created_at: string
          entry_type: string
          hours: number
          id: string
          leave_type: string | null
          note: string | null
          profile_id: string
          project_id: string | null
          source: string
          task_id: string | null
          updated_at: string
          work_date: string
        }
        Insert: {
          created_at?: string
          entry_type: string
          hours: number
          id?: string
          leave_type?: string | null
          note?: string | null
          profile_id: string
          project_id?: string | null
          source?: string
          task_id?: string | null
          updated_at?: string
          work_date: string
        }
        Update: {
          created_at?: string
          entry_type?: string
          hours?: number
          id?: string
          leave_type?: string | null
          note?: string | null
          profile_id?: string
          project_id?: string | null
          source?: string
          task_id?: string | null
          updated_at?: string
          work_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "timesheet_entries_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timesheet_entries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timesheet_entries_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "project_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_git_event: { Args: { p_event_id: string }; Returns: boolean }
      ensure_my_profile: { Args: never; Returns: string }
      unclaim_git_event: { Args: { p_event_id: string }; Returns: boolean }
      save_timesheet_day: {
        Args: { p_entries: Json; p_work_date: string }
        Returns: {
          created_at: string
          entry_type: string
          hours: number
          id: string
          leave_type: string | null
          note: string | null
          profile_id: string
          project_id: string | null
          source: string
          task_id: string | null
          updated_at: string
          work_date: string
        }[]
        SetofOptions: {
          from: "*"
          to: "timesheet_entries"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      to_work_date: { Args: { ts: string }; Returns: string }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
