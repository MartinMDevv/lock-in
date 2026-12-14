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
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      body_measurements: {
        Row: {
          created_at: string
          id: string
          measured_on: string
          notes: string | null
          updated_at: string
          user_id: string
          weight_grams: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          measured_on?: string
          notes?: string | null
          updated_at?: string
          user_id: string
          weight_grams?: number | null
        }
        Update: {
          created_at?: string
          id?: string
          measured_on?: string
          notes?: string | null
          updated_at?: string
          user_id?: string
          weight_grams?: number | null
        }
        Relationships: []
      }
      envelopes: {
        Row: {
          achieved_at: string | null
          archived_at: string | null
          cap_amount: number | null
          cap_period: Database["public"]["Enums"]["cap_period"]
          created_at: string
          fill_rule: Database["public"]["Enums"]["fill_rule"]
          fill_value: number
          group_id: string | null
          id: string
          name: string
          rollover: boolean
          sort_order: number
          sweep_to_envelope_id: string | null
          target_date: string | null
          target_minor: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          achieved_at?: string | null
          archived_at?: string | null
          cap_amount?: number | null
          cap_period?: Database["public"]["Enums"]["cap_period"]
          created_at?: string
          fill_rule: Database["public"]["Enums"]["fill_rule"]
          fill_value?: number
          group_id?: string | null
          id?: string
          name: string
          rollover?: boolean
          sort_order?: number
          sweep_to_envelope_id?: string | null
          target_date?: string | null
          target_minor?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          achieved_at?: string | null
          archived_at?: string | null
          cap_amount?: number | null
          cap_period?: Database["public"]["Enums"]["cap_period"]
          created_at?: string
          fill_rule?: Database["public"]["Enums"]["fill_rule"]
          fill_value?: number
          group_id?: string | null
          id?: string
          name?: string
          rollover?: boolean
          sort_order?: number
          sweep_to_envelope_id?: string | null
          target_date?: string | null
          target_minor?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "envelopes_group_fkey"
            columns: ["user_id", "group_id"]
            isOneToOne: false
            referencedRelation: "envelopes"
            referencedColumns: ["user_id", "id"]
          },
          {
            foreignKeyName: "envelopes_sweep_to_fkey"
            columns: ["user_id", "sweep_to_envelope_id"]
            isOneToOne: false
            referencedRelation: "envelopes"
            referencedColumns: ["user_id", "id"]
          },
        ]
      }
      exercises: {
        Row: {
          archived_at: string | null
          created_at: string
          equipment: string | null
          id: string
          is_custom: boolean
          measure: Database["public"]["Enums"]["exercise_measure"]
          muscle_group: string | null
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          equipment?: string | null
          id?: string
          is_custom?: boolean
          measure?: Database["public"]["Enums"]["exercise_measure"]
          muscle_group?: string | null
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          equipment?: string | null
          id?: string
          is_custom?: boolean
          measure?: Database["public"]["Enums"]["exercise_measure"]
          muscle_group?: string | null
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      imports: {
        Row: {
          area: Database["public"]["Enums"]["import_area"]
          created_at: string
          file_name: string
          format_version: number
          id: string
          row_count: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          area: Database["public"]["Enums"]["import_area"]
          created_at?: string
          file_name: string
          format_version?: number
          id?: string
          row_count: number
          updated_at?: string
          user_id: string
        }
        Update: {
          area?: Database["public"]["Enums"]["import_area"]
          created_at?: string
          file_name?: string
          format_version?: number
          id?: string
          row_count?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      mcp_grants: {
        Row: {
          client_id: string
          created_at: string
          id: string
          level: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          level?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          level?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      movements: {
        Row: {
          amount_minor: number
          batch_id: string | null
          created_at: string
          envelope_from: string | null
          envelope_to: string | null
          id: string
          import_id: string | null
          kind: Database["public"]["Enums"]["movement_kind"]
          note: string | null
          occurred_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_minor: number
          batch_id?: string | null
          created_at?: string
          envelope_from?: string | null
          envelope_to?: string | null
          id?: string
          import_id?: string | null
          kind: Database["public"]["Enums"]["movement_kind"]
          note?: string | null
          occurred_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_minor?: number
          batch_id?: string | null
          created_at?: string
          envelope_from?: string | null
          envelope_to?: string | null
          id?: string
          import_id?: string | null
          kind?: Database["public"]["Enums"]["movement_kind"]
          note?: string | null
          occurred_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "movements_envelope_from_fkey"
            columns: ["user_id", "envelope_from"]
            isOneToOne: false
            referencedRelation: "envelopes"
            referencedColumns: ["user_id", "id"]
          },
          {
            foreignKeyName: "movements_envelope_to_fkey"
            columns: ["user_id", "envelope_to"]
            isOneToOne: false
            referencedRelation: "envelopes"
            referencedColumns: ["user_id", "id"]
          },
          {
            foreignKeyName: "movements_import_fkey"
            columns: ["user_id", "import_id"]
            isOneToOne: false
            referencedRelation: "imports"
            referencedColumns: ["user_id", "id"]
          },
        ]
      }
      period_closures: {
        Row: {
          action: string
          batch_id: string | null
          created_at: string
          envelope_id: string
          id: string
          period_start: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          batch_id?: string | null
          created_at?: string
          envelope_id: string
          id?: string
          period_start: string
          updated_at?: string
          user_id: string
        }
        Update: {
          action?: string
          batch_id?: string | null
          created_at?: string
          envelope_id?: string
          id?: string
          period_start?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "period_closures_envelope_fkey"
            columns: ["user_id", "envelope_id"]
            isOneToOne: false
            referencedRelation: "envelopes"
            referencedColumns: ["user_id", "id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          currency: string
          currency_decimals: number
          display_name: string | null
          gym_bar_grams: number
          gym_checklist_hidden_at: string | null
          gym_keep_awake: boolean
          gym_offer_save_routine: boolean
          gym_preload: string
          gym_rest_alert: string
          gym_rest_autostart: boolean
          gym_rest_seconds: number
          gym_rest_warn_10s: boolean
          gym_show_rpe: boolean
          gym_show_warmup: boolean
          gym_weight_step: number
          gym_welcome_seen_at: string | null
          id: string
          onboarded_at: string | null
          onboarding_dismissed_at: string | null
          onboarding_hidden_at: string | null
          onboarding_seen_at: string | null
          theme: string
          timezone: string
          tips_seen: string[]
          updated_at: string
          week_starts_on: number
          weight_unit: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string
          currency_decimals?: number
          display_name?: string | null
          gym_bar_grams?: number
          gym_checklist_hidden_at?: string | null
          gym_keep_awake?: boolean
          gym_offer_save_routine?: boolean
          gym_preload?: string
          gym_rest_alert?: string
          gym_rest_autostart?: boolean
          gym_rest_seconds?: number
          gym_rest_warn_10s?: boolean
          gym_show_rpe?: boolean
          gym_show_warmup?: boolean
          gym_weight_step?: number
          gym_welcome_seen_at?: string | null
          id: string
          onboarded_at?: string | null
          onboarding_dismissed_at?: string | null
          onboarding_hidden_at?: string | null
          onboarding_seen_at?: string | null
          theme?: string
          timezone?: string
          tips_seen?: string[]
          updated_at?: string
          week_starts_on?: number
          weight_unit?: string
        }
        Update: {
          created_at?: string
          currency?: string
          currency_decimals?: number
          display_name?: string | null
          gym_bar_grams?: number
          gym_checklist_hidden_at?: string | null
          gym_keep_awake?: boolean
          gym_offer_save_routine?: boolean
          gym_preload?: string
          gym_rest_alert?: string
          gym_rest_autostart?: boolean
          gym_rest_seconds?: number
          gym_rest_warn_10s?: boolean
          gym_show_rpe?: boolean
          gym_show_warmup?: boolean
          gym_weight_step?: number
          gym_welcome_seen_at?: string | null
          id?: string
          onboarded_at?: string | null
          onboarding_dismissed_at?: string | null
          onboarding_hidden_at?: string | null
          onboarding_seen_at?: string | null
          theme?: string
          timezone?: string
          tips_seen?: string[]
          updated_at?: string
          week_starts_on?: number
          weight_unit?: string
        }
        Relationships: []
      }
      routine_exercises: {
        Row: {
          created_at: string
          exercise_id: string
          id: string
          rest_seconds: number | null
          routine_id: string
          sort_order: number
          target_reps: number | null
          target_seconds: number | null
          target_sets: number | null
          updated_at: string
          user_id: string
          warmup_sets: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exercise_id: string
          id?: string
          rest_seconds?: number | null
          routine_id: string
          sort_order?: number
          target_reps?: number | null
          target_seconds?: number | null
          target_sets?: number | null
          updated_at?: string
          user_id: string
          warmup_sets?: number
        }
        Update: {
          created_at?: string
          exercise_id?: string
          id?: string
          rest_seconds?: number | null
          routine_id?: string
          sort_order?: number
          target_reps?: number | null
          target_seconds?: number | null
          target_sets?: number | null
          updated_at?: string
          user_id?: string
          warmup_sets?: number
        }
        Relationships: [
          {
            foreignKeyName: "routine_exercises_exercise_fkey"
            columns: ["user_id", "exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["user_id", "id"]
          },
          {
            foreignKeyName: "routine_exercises_routine_fkey"
            columns: ["user_id", "routine_id"]
            isOneToOne: false
            referencedRelation: "routines"
            referencedColumns: ["user_id", "id"]
          },
        ]
      }
      routines: {
        Row: {
          archived_at: string | null
          created_at: string
          id: string
          import_id: string | null
          name: string
          sort_order: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          id?: string
          import_id?: string | null
          name: string
          sort_order?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          id?: string
          import_id?: string | null
          name?: string
          sort_order?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "routines_import_fkey"
            columns: ["user_id", "import_id"]
            isOneToOne: false
            referencedRelation: "imports"
            referencedColumns: ["user_id", "id"]
          },
        ]
      }
      schedule_blocks: {
        Row: {
          category: string | null
          color: string
          created_at: string
          id: string
          import_id: string | null
          location: string | null
          title: string
          updated_at: string
          user_id: string
          valid_from: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          color?: string
          created_at?: string
          id?: string
          import_id?: string | null
          location?: string | null
          title: string
          updated_at?: string
          user_id: string
          valid_from?: string
          valid_until?: string | null
        }
        Update: {
          category?: string | null
          color?: string
          created_at?: string
          id?: string
          import_id?: string | null
          location?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          valid_from?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "schedule_blocks_import_fkey"
            columns: ["user_id", "import_id"]
            isOneToOne: false
            referencedRelation: "imports"
            referencedColumns: ["user_id", "id"]
          },
        ]
      }
      schedule_slots: {
        Row: {
          block_id: string
          created_at: string
          ends_at: string
          id: string
          routine_id: string | null
          starts_at: string
          updated_at: string
          user_id: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          block_id: string
          created_at?: string
          ends_at: string
          id?: string
          routine_id?: string | null
          starts_at: string
          updated_at?: string
          user_id: string
          weekday: number
        }
        Update: {
          block_id?: string
          created_at?: string
          ends_at?: string
          id?: string
          routine_id?: string | null
          starts_at?: string
          updated_at?: string
          user_id?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "schedule_slots_block_fkey"
            columns: ["user_id", "block_id"]
            isOneToOne: false
            referencedRelation: "schedule_blocks"
            referencedColumns: ["user_id", "id"]
          },
          {
            foreignKeyName: "schedule_slots_routine_fkey"
            columns: ["user_id", "routine_id"]
            isOneToOne: false
            referencedRelation: "routines"
            referencedColumns: ["user_id", "id"]
          },
        ]
      }
      task_categories: {
        Row: {
          color: string
          created_at: string
          id: string
          name: string
          sort_order: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      tasks: {
        Row: {
          category_id: string | null
          completed_at: string | null
          created_at: string
          due_on: string | null
          due_time: string | null
          id: string
          import_id: string | null
          notes: string | null
          priority: number
          schedule_block_id: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          completed_at?: string | null
          created_at?: string
          due_on?: string | null
          due_time?: string | null
          id?: string
          import_id?: string | null
          notes?: string | null
          priority?: number
          schedule_block_id?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          category_id?: string | null
          completed_at?: string | null
          created_at?: string
          due_on?: string | null
          due_time?: string | null
          id?: string
          import_id?: string | null
          notes?: string | null
          priority?: number
          schedule_block_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_category_fkey"
            columns: ["user_id", "category_id"]
            isOneToOne: false
            referencedRelation: "task_categories"
            referencedColumns: ["user_id", "id"]
          },
          {
            foreignKeyName: "tasks_import_fkey"
            columns: ["user_id", "import_id"]
            isOneToOne: false
            referencedRelation: "imports"
            referencedColumns: ["user_id", "id"]
          },
          {
            foreignKeyName: "tasks_schedule_block_fkey"
            columns: ["user_id", "schedule_block_id"]
            isOneToOne: false
            referencedRelation: "schedule_blocks"
            referencedColumns: ["user_id", "id"]
          },
        ]
      }
      workout_sets: {
        Row: {
          created_at: string
          duration_seconds: number | null
          exercise_id: string
          id: string
          is_warmup: boolean
          reps: number | null
          rpe: number | null
          set_index: number
          updated_at: string
          user_id: string
          weight_grams: number | null
          workout_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_seconds?: number | null
          exercise_id: string
          id?: string
          is_warmup?: boolean
          reps?: number | null
          rpe?: number | null
          set_index: number
          updated_at?: string
          user_id: string
          weight_grams?: number | null
          workout_id: string
        }
        Update: {
          created_at?: string
          duration_seconds?: number | null
          exercise_id?: string
          id?: string
          is_warmup?: boolean
          reps?: number | null
          rpe?: number | null
          set_index?: number
          updated_at?: string
          user_id?: string
          weight_grams?: number | null
          workout_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_sets_exercise_fkey"
            columns: ["user_id", "exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["user_id", "id"]
          },
          {
            foreignKeyName: "workout_sets_workout_fkey"
            columns: ["user_id", "workout_id"]
            isOneToOne: false
            referencedRelation: "workouts"
            referencedColumns: ["user_id", "id"]
          },
        ]
      }
      workouts: {
        Row: {
          created_at: string
          ended_at: string | null
          id: string
          import_id: string | null
          notes: string | null
          routine_id: string | null
          started_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ended_at?: string | null
          id?: string
          import_id?: string | null
          notes?: string | null
          routine_id?: string | null
          started_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          ended_at?: string | null
          id?: string
          import_id?: string | null
          notes?: string | null
          routine_id?: string | null
          started_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workouts_import_fkey"
            columns: ["user_id", "import_id"]
            isOneToOne: false
            referencedRelation: "imports"
            referencedColumns: ["user_id", "id"]
          },
          {
            foreignKeyName: "workouts_routine_fkey"
            columns: ["user_id", "routine_id"]
            isOneToOne: false
            referencedRelation: "routines"
            referencedColumns: ["user_id", "id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      delete_my_account: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      mcp_allows: { Args: { action: string }; Returns: boolean }
    }
    Enums: {
      cap_period: "month" | "none"
      exercise_measure: "reps_weight" | "reps" | "time"
      fill_rule: "fixed" | "percent" | "residual"
      import_area: "movements" | "tasks" | "schedule" | "routines" | "workouts"
      movement_kind: "income" | "expense" | "transfer"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      cap_period: ["month", "none"],
      exercise_measure: ["reps_weight", "reps", "time"],
      fill_rule: ["fixed", "percent", "residual"],
      import_area: ["movements", "tasks", "schedule", "routines", "workouts"],
      movement_kind: ["income", "expense", "transfer"],
    },
  },
} as const
