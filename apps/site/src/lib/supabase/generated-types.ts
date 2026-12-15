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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      associates: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      attendance: {
        Row: {
          amount_paid_pence: number | null
          created_at: string
          guest_id: string | null
          id: string
          idempotency_key: string
          member_id: string | null
          recorded_by: string
          session_id: string
        }
        ComputedFields: never
        Insert: {
          amount_paid_pence?: number | null
          created_at?: string
          guest_id?: string | null
          id?: string
          idempotency_key: string
          member_id?: string | null
          recorded_by: string
          session_id: string
        }
        Update: {
          amount_paid_pence?: number | null
          created_at?: string
          guest_id?: string | null
          id?: string
          idempotency_key?: string
          member_id?: string | null
          recorded_by?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_guest_id_fkey"
            columns: ["guest_id"]
            isOneToOne: false
            referencedRelation: "guests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "logins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "training_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_aliases: {
        Row: {
          alias_id: string
          attendance_id: string
        }
        ComputedFields: never
        Insert: {
          alias_id: string
          attendance_id: string
        }
        Update: {
          alias_id?: string
          attendance_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_aliases_attendance_id_fkey"
            columns: ["attendance_id"]
            isOneToOne: false
            referencedRelation: "attendance"
            referencedColumns: ["id"]
          },
        ]
      }
      coaches: {
        Row: {
          associate_id: string | null
          created_at: string
          id: string
          is_active: boolean
          member_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          associate_id?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          member_id?: string | null
          updated_at?: string
        }
        Update: {
          associate_id?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          member_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "coaches_associate_id_fkey"
            columns: ["associate_id"]
            isOneToOne: true
            referencedRelation: "associates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coaches_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: true
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_transactions: {
        Row: {
          amount_pence: number
          counterparty_principal_id: string | null
          created_at: string
          created_by: string | null
          id: string
          idempotency_key: string
          member_id: string | null
          notes: string | null
          principal_id: string
          session_id: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          amount_pence: number
          counterparty_principal_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          idempotency_key: string
          member_id?: string | null
          notes?: string | null
          principal_id: string
          session_id?: string | null
          type: string
        }
        Update: {
          amount_pence?: number
          counterparty_principal_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          idempotency_key?: string
          member_id?: string | null
          notes?: string | null
          principal_id?: string
          session_id?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_transactions_counterparty_principal_id_fkey"
            columns: ["counterparty_principal_id"]
            isOneToOne: false
            referencedRelation: "principal_balances"
            referencedColumns: ["principal_id"]
          },
          {
            foreignKeyName: "credit_transactions_counterparty_principal_id_fkey"
            columns: ["counterparty_principal_id"]
            isOneToOne: false
            referencedRelation: "principals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_transactions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "logins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_transactions_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_transactions_principal_id_fkey"
            columns: ["principal_id"]
            isOneToOne: false
            referencedRelation: "principal_balances"
            referencedColumns: ["principal_id"]
          },
          {
            foreignKeyName: "credit_transactions_principal_id_fkey"
            columns: ["principal_id"]
            isOneToOne: false
            referencedRelation: "principals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_transactions_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "training_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      emergency_contact_openings: {
        Row: {
          guest_id: string | null
          id: string
          member_id: string | null
          opened_at: string
          opened_by: string
          recorded_at: string
        }
        ComputedFields: never
        Insert: {
          guest_id?: string | null
          id: string
          member_id?: string | null
          opened_at: string
          opened_by: string
          recorded_at?: string
        }
        Update: {
          guest_id?: string | null
          id?: string
          member_id?: string | null
          opened_at?: string
          opened_by?: string
          recorded_at?: string
        }
        Relationships: []
      }
      emergency_contacts: {
        Row: {
          contact_name: string | null
          contact_phone: string
          contact_relationship: string | null
          member_id: string
          position: number
          questions_version: number | null
          source: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contact_name?: string | null
          contact_phone: string
          contact_relationship?: string | null
          member_id: string
          position?: number
          questions_version?: number | null
          source?: string
          updated_at?: string
        }
        Update: {
          contact_name?: string | null
          contact_phone?: string
          contact_relationship?: string | null
          member_id?: string
          position?: number
          questions_version?: number | null
          source?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emergency_contacts_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      emergency_details: {
        Row: {
          first_aid_refused: boolean
          medical: string | null
          medication: string | null
          member_id: string
          questions_version: number
          support: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          first_aid_refused?: boolean
          medical?: string | null
          medication?: string | null
          member_id: string
          questions_version: number
          support?: string | null
          updated_at?: string
        }
        Update: {
          first_aid_refused?: boolean
          medical?: string | null
          medication?: string | null
          member_id?: string
          questions_version?: number
          support?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "emergency_details_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: true
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      guest_contacts: {
        Row: {
          contact_name: string
          contact_phone: string
          created_at: string
          guest_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contact_name: string
          contact_phone: string
          created_at?: string
          guest_id: string
          updated_at?: string
        }
        Update: {
          contact_name?: string
          contact_phone?: string
          created_at?: string
          guest_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "guest_contacts_guest_id_fkey"
            columns: ["guest_id"]
            isOneToOne: true
            referencedRelation: "guests"
            referencedColumns: ["id"]
          },
        ]
      }
      guests: {
        Row: {
          anonymised_at: string | null
          created_at: string
          created_by: string
          first_name: string
          id: string
          surname: string
          under_18: boolean
        }
        ComputedFields: never
        Insert: {
          anonymised_at?: string | null
          created_at?: string
          created_by: string
          first_name: string
          id?: string
          surname: string
          under_18?: boolean
        }
        Update: {
          anonymised_at?: string | null
          created_at?: string
          created_by?: string
          first_name?: string
          id?: string
          surname?: string
          under_18?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "guests_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "logins"
            referencedColumns: ["id"]
          },
        ]
      }
      logins: {
        Row: {
          associate_id: string | null
          auth_user_id: string | null
          created_at: string
          email: string
          emergency_contacts_reason: string | null
          id: string
          is_active: boolean
          member_id: string | null
          opens_emergency_contacts: boolean
          principal_id: string
          registers_runners: boolean
          role: string
          source: string
          terms_accepted_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          associate_id?: string | null
          auth_user_id?: string | null
          created_at?: string
          email: string
          emergency_contacts_reason?: string | null
          id?: string
          is_active?: boolean
          member_id?: string | null
          opens_emergency_contacts?: boolean
          principal_id: string
          registers_runners?: boolean
          role?: string
          source?: string
          terms_accepted_at?: string | null
          updated_at?: string
        }
        Update: {
          associate_id?: string | null
          auth_user_id?: string | null
          created_at?: string
          email?: string
          emergency_contacts_reason?: string | null
          id?: string
          is_active?: boolean
          member_id?: string | null
          opens_emergency_contacts?: boolean
          principal_id?: string
          registers_runners?: boolean
          role?: string
          source?: string
          terms_accepted_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "logins_associate_id_fkey"
            columns: ["associate_id"]
            isOneToOne: true
            referencedRelation: "associates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logins_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: true
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logins_principal_id_fkey"
            columns: ["principal_id"]
            isOneToOne: false
            referencedRelation: "principal_balances"
            referencedColumns: ["principal_id"]
          },
          {
            foreignKeyName: "logins_principal_id_fkey"
            columns: ["principal_id"]
            isOneToOne: false
            referencedRelation: "principals"
            referencedColumns: ["id"]
          },
        ]
      }
      member_groups: {
        Row: {
          created_at: string
          group_id: string
          member_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          member_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_groups_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_groups_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      members: {
        Row: {
          anonymised_at: string | null
          athletic_association_number: string | null
          created_at: string
          date_of_birth: string | null
          extra_klubfunder_member_ids: string[]
          first_name: string
          gender: string | null
          id: string
          is_active: boolean
          klubfunder_member_id: string | null
          last_seen_in_klubfunder_at: string | null
          principal_id: string
          source: string
          surname: string
          trains_free: boolean
          trains_free_reason: string | null
          updated_at: string
          was_a_guest_until: string | null
        }
        ComputedFields: never
        Insert: {
          anonymised_at?: string | null
          athletic_association_number?: string | null
          created_at?: string
          date_of_birth?: string | null
          extra_klubfunder_member_ids?: string[]
          first_name: string
          gender?: string | null
          id?: string
          is_active?: boolean
          klubfunder_member_id?: string | null
          last_seen_in_klubfunder_at?: string | null
          principal_id: string
          source?: string
          surname: string
          trains_free?: boolean
          trains_free_reason?: string | null
          updated_at?: string
          was_a_guest_until?: string | null
        }
        Update: {
          anonymised_at?: string | null
          athletic_association_number?: string | null
          created_at?: string
          date_of_birth?: string | null
          extra_klubfunder_member_ids?: string[]
          first_name?: string
          gender?: string | null
          id?: string
          is_active?: boolean
          klubfunder_member_id?: string | null
          last_seen_in_klubfunder_at?: string | null
          principal_id?: string
          source?: string
          surname?: string
          trains_free?: boolean
          trains_free_reason?: string | null
          updated_at?: string
          was_a_guest_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "members_principal_id_fkey"
            columns: ["principal_id"]
            isOneToOne: false
            referencedRelation: "principal_balances"
            referencedColumns: ["principal_id"]
          },
          {
            foreignKeyName: "members_principal_id_fkey"
            columns: ["principal_id"]
            isOneToOne: false
            referencedRelation: "principals"
            referencedColumns: ["id"]
          },
        ]
      }
      membership_seasons: {
        Row: {
          grace_ends_on: string
          season: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          grace_ends_on: string
          season: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          grace_ends_on?: string
          season?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "membership_seasons_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "logins"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          member_id: string
          recorded_at: string
          recorded_by: string | null
          season: number
          source: string
        }
        ComputedFields: never
        Insert: {
          member_id: string
          recorded_at?: string
          recorded_by?: string | null
          season: number
          source: string
        }
        Update: {
          member_id?: string
          recorded_at?: string
          recorded_by?: string | null
          season?: number
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "logins"
            referencedColumns: ["id"]
          },
        ]
      }
      principals: {
        Row: {
          anonymised_at: string | null
          created_at: string
          display_name: string
          id: string
          is_active: boolean
          last_seen_in_klubfunder_at: string | null
          source: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          anonymised_at?: string | null
          created_at?: string
          display_name: string
          id?: string
          is_active?: boolean
          last_seen_in_klubfunder_at?: string | null
          source?: string
          updated_at?: string
        }
        Update: {
          anonymised_at?: string | null
          created_at?: string
          display_name?: string
          id?: string
          is_active?: boolean
          last_seen_in_klubfunder_at?: string | null
          source?: string
          updated_at?: string
        }
        Relationships: []
      }
      safeguarding_form_views: {
        Row: {
          id: string
          member_id: string
          viewed_at: string
          viewed_by: string
        }
        ComputedFields: never
        Insert: {
          id: string
          member_id: string
          viewed_at?: string
          viewed_by: string
        }
        Update: {
          id?: string
          member_id?: string
          viewed_at?: string
          viewed_by?: string
        }
        Relationships: []
      }
      safeguarding_forms: {
        Row: {
          answers: NonNullable<Json>
          created_at: string
          member_id: string
          questions_version: number
          season: number
          submitted_by: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answers: NonNullable<Json>
          created_at?: string
          member_id: string
          questions_version: number
          season: number
          submitted_by: string
          updated_at?: string
        }
        Update: {
          answers?: NonNullable<Json>
          created_at?: string
          member_id?: string
          questions_version?: number
          season?: number
          submitted_by?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "safeguarding_forms_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: true
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "safeguarding_forms_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "logins"
            referencedColumns: ["id"]
          },
        ]
      }
      session_coaches: {
        Row: {
          coach_id: string
          created_at: string
          recorded_by: string
          session_id: string
        }
        ComputedFields: never
        Insert: {
          coach_id: string
          created_at?: string
          recorded_by?: string
          session_id: string
        }
        Update: {
          coach_id?: string
          created_at?: string
          recorded_by?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_coaches_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "coaches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_coaches_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "logins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_coaches_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "training_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      training_sessions: {
        Row: {
          created_at: string
          created_by: string
          group_id: string
          id: string
          is_cancelled: boolean
          note: string | null
          price_pence: number
          starts_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          group_id: string
          id?: string
          is_cancelled?: boolean
          note?: string | null
          price_pence: number
          starts_at: string
        }
        Update: {
          created_at?: string
          created_by?: string
          group_id?: string
          id?: string
          is_cancelled?: boolean
          note?: string | null
          price_pence?: number
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_sessions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "logins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_sessions_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      guests_seen: {
        Row: {
          guest_id: string | null
          last_seen: string | null
          sessions: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "attendance_guest_id_fkey"
            columns: ["guest_id"]
            isOneToOne: false
            referencedRelation: "guests"
            referencedColumns: ["id"]
          },
        ]
      }
      members_last_trained: {
        Row: {
          last_trained: string | null
          member_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "attendance_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      principal_balances: {
        Row: {
          balance_pence: number | null
          last_transaction_at: string | null
          principal_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      squad_regulars: {
        Row: {
          group_id: string | null
          last_attended_at: string | null
          member_id: string | null
          sessions_attended: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "attendance_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_sessions_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      account_in_good_standing: {
        Args: { p_principal_id: string }
        Returns: boolean
      }
      add_guest: {
        Args: {
          p_contact_name?: string
          p_contact_phone?: string
          p_first_name: string
          p_surname: string
          p_under_18: boolean
        }
        Returns: string
      }
      anonymise_accounts: {
        Args: { p_principal_ids: string[] }
        Returns: number
      }
      anonymise_guests: { Args: { p_guest_ids: string[] }; Returns: number }
      anonymise_members: {
        Args: { p_member_ids: string[]; p_on_request?: boolean }
        Returns: number
      }
      can_run_a_session: { Args: Record<PropertyKey, never>; Returns: boolean }
      current_app_role: { Args: Record<PropertyKey, never>; Returns: string }
      current_associate_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      current_household_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      current_login_id: { Args: Record<PropertyKey, never>; Returns: string }
      custom_access_token_hook: { Args: { event: Json }; Returns: Json }
      delete_safeguarding_forms: {
        Args: { p_member_ids: string[] }
        Returns: number
      }
      is_club_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      link_guest_to_member: {
        Args: { p_guest_id: string; p_member_id: string }
        Returns: number
      }
      member_in_good_standing: {
        Args: { p_member_id: string }
        Returns: boolean
      }
      member_last_involved_on: {
        Args: { p_member_id: string }
        Returns: string
      }
      members_with_no_safeguarding_form: {
        Args: { p_questions_version: number }
        Returns: string[]
      }
      opens_emergency_contacts: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      own_household_member_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      registers_runners: { Args: Record<PropertyKey, never>; Returns: boolean }
      save_safeguarding_form: {
        Args: {
          p_answers: Json
          p_contacts: Json
          p_details: Json
          p_member_id: string
          p_questions_version: number
          p_season: number
          p_submitted_by: string
        }
        Returns: undefined
      }
      save_safeguarding_form_and_followers: {
        Args: {
          p_answers: Json
          p_contacts: Json
          p_details: Json
          p_followers: Json
          p_member_id: string
          p_questions_version: number
          p_season: number
          p_submitted_by: string
        }
        Returns: undefined
      }
      season_still_counts: { Args: { p_season: number }; Returns: boolean }
      sign_in_guest: {
        Args: {
          p_attendance_id?: string
          p_guest_id: string
          p_session_id: string
        }
        Returns: string
      }
      sign_in_member: {
        Args: {
          p_attendance_id?: string
          p_member_id: string
          p_paid_cash?: boolean
          p_session_id: string
        }
        Returns: string
      }
      start_session_with_new_squad: {
        Args: {
          p_group_id: string
          p_group_name: string
          p_price_pence: number
          p_session_id: string
          p_starts_at: string
        }
        Returns: string
      }
      undo_guest_sign_in: {
        Args: { p_attendance_id: string }
        Returns: undefined
      }
      undo_member_sign_in: {
        Args: { p_attendance_id: string }
        Returns: undefined
      }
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
