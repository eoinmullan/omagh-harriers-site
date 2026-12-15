// Hand-rolled Database type for the principals + members schema.
// Regenerate with `pnpm supabase:types` once the Supabase CLI is set up.
//
// Shape follows Supabase's generated-types convention so that the
// SupabaseClient<Database> type machinery (in @supabase/postgrest-js) infers
// table column types correctly. In particular: every Row/Insert/Update is a
// type alias (not interface), Relationships is present per table, and
// Views/Functions/Enums/CompositeTypes use the empty-mapped-type pattern.

/** A login's role (migration 0028). Registrar is a flag beside it, `registers_runners`. */
export type LoginRole = 'member' | 'admin' | 'superuser';
export type RecordSource = 'klubfunder' | 'manual';

// A household: who pays. Everything about signing in is on `logins` (0028).
export type PrincipalRow = {
  id: string;
  display_name: string;
  is_active: boolean;
  source: RecordSource;
  last_seen_in_klubfunder_at: string | null;
  // Migration 0046: when its details were removed, once all its members' were.
  anonymised_at: string | null;
  created_at: string;
  updated_at: string;
};

export type PrincipalInsert = {
  id?: string;
  display_name: string;
  is_active?: boolean;
  source?: RecordSource;
  last_seen_in_klubfunder_at?: string | null;
  anonymised_at?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type PrincipalUpdate = Partial<PrincipalInsert>;

// Migration 0028. An email that signs into one household. One person's when
// it names a member or an associate (0041); shared otherwise, and then it can
// hold no access.
export type LoginRow = {
  id: string;
  principal_id: string;
  email: string;
  auth_user_id: string | null;
  member_id: string | null;
  associate_id: string | null;
  role: LoginRole;
  registers_runners: boolean;
  opens_emergency_contacts: boolean;
  emergency_contacts_reason: string | null;
  is_active: boolean;
  source: RecordSource;
  terms_accepted_at: string | null;
  created_at: string;
  updated_at: string;
};

export type LoginInsert = {
  id?: string;
  principal_id: string;
  email: string;
  auth_user_id?: string | null;
  member_id?: string | null;
  associate_id?: string | null;
  role?: LoginRole;
  registers_runners?: boolean;
  opens_emergency_contacts?: boolean;
  emergency_contacts_reason?: string | null;
  is_active?: boolean;
  source?: RecordSource;
  terms_accepted_at?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type LoginUpdate = Partial<LoginInsert>;

export type MemberRow = {
  id: string;
  principal_id: string;
  klubfunder_member_id: string | null;
  // Migration 0048: the same person's other Klubfunder ids, from registering
  // again rather than renewing.
  extra_klubfunder_member_ids: string[];
  first_name: string;
  surname: string;
  // Migration 0046: empty only once the member is anonymised.
  date_of_birth: string | null;
  gender: string | null;
  athletic_association_number: string | null;
  is_active: boolean;
  source: RecordSource;
  last_seen_in_klubfunder_at: string | null;
  trains_free: boolean;
  trains_free_reason: string | null;
  // Migration 0040: when a guest was linked to this member, if one was.
  was_a_guest_until: string | null;
  // Migration 0046: when their details were removed, two years after their
  // membership lapsed or on request.
  anonymised_at: string | null;
  created_at: string;
  updated_at: string;
};

export type MemberInsert = {
  id?: string;
  principal_id: string;
  klubfunder_member_id?: string | null;
  extra_klubfunder_member_ids?: string[];
  first_name: string;
  surname: string;
  date_of_birth: string;
  gender?: string | null;
  athletic_association_number?: string | null;
  is_active?: boolean;
  source?: RecordSource;
  last_seen_in_klubfunder_at?: string | null;
  trains_free?: boolean;
  trains_free_reason?: string | null;
  anonymised_at?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type MemberUpdate = {
  id?: string;
  principal_id?: string;
  klubfunder_member_id?: string | null;
  extra_klubfunder_member_ids?: string[];
  first_name?: string;
  surname?: string;
  date_of_birth?: string;
  gender?: string | null;
  athletic_association_number?: string | null;
  is_active?: boolean;
  source?: RecordSource;
  last_seen_in_klubfunder_at?: string | null;
  trains_free?: boolean;
  trains_free_reason?: string | null;
  anonymised_at?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type CreditTransactionType =
  | 'top_up_stripe'
  | 'top_up_cash'
  | 'session'
  | 'manual_adjustment'
  | 'refund'
  | 'transfer_in'
  | 'transfer_out';

export type CreditTransactionRow = {
  id: string;
  principal_id: string;
  member_id: string | null;
  amount_pence: number;
  type: CreditTransactionType;
  idempotency_key: string;
  notes: string | null;
  created_by: string | null;
  session_id: string | null;
  counterparty_principal_id: string | null;
  created_at: string;
};

export type CreditTransactionInsert = {
  id?: string;
  principal_id: string;
  member_id?: string | null;
  amount_pence: number;
  type: CreditTransactionType;
  idempotency_key: string;
  notes?: string | null;
  created_by?: string | null;
  session_id?: string | null;
  counterparty_principal_id?: string | null;
  created_at?: string;
};

// The ledger is append-only — the table refuses updates and deletes — so there
// is no Update shape to speak of. Postgrest still wants the key present.
export type CreditTransactionUpdate = Record<string, never>;

export type GroupRow = {
  id: string;
  name: string;
  is_active: boolean;
  created_at: string;
};

export type GroupInsert = {
  id?: string;
  name: string;
  is_active?: boolean;
  created_at?: string;
};

export type GroupUpdate = {
  id?: string;
  name?: string;
  is_active?: boolean;
  created_at?: string;
};

export type TrainingSessionRow = {
  id: string;
  group_id: string;
  starts_at: string;
  note: string | null;
  price_pence: number;
  is_cancelled: boolean;
  created_by: string;
  created_at: string;
};

export type TrainingSessionInsert = {
  id?: string;
  group_id: string;
  starts_at: string;
  note?: string | null;
  price_pence: number;
  is_cancelled?: boolean;
  created_by: string;
  created_at?: string;
};

export type TrainingSessionUpdate = {
  id?: string;
  group_id?: string;
  starts_at?: string;
  note?: string | null;
  price_pence?: number;
  is_cancelled?: boolean;
  created_by?: string;
  created_at?: string;
};

export type MemberGroupRow = {
  member_id: string;
  group_id: string;
  created_at: string;
};

export type MemberGroupInsert = {
  member_id: string;
  group_id: string;
  created_at?: string;
};

export type MemberGroupUpdate = {
  member_id?: string;
  group_id?: string;
  created_at?: string;
};

export type GuestRow = {
  id: string;
  first_name: string;
  surname: string;
  // Migration 0040: said by the registrar, since a guest has no date of birth.
  under_18: boolean;
  created_by: string;
  created_at: string;
  // Migration 0044: when they were anonymised, a year after they last came.
  anonymised_at: string | null;
};

export type GuestInsert = {
  id?: string;
  first_name: string;
  surname: string;
  under_18?: boolean;
  created_by: string;
  created_at?: string;
  anonymised_at?: string | null;
};

export type GuestUpdate = {
  id?: string;
  first_name?: string;
  surname?: string;
  under_18?: boolean;
  created_by?: string;
  created_at?: string;
  anonymised_at?: string | null;
};

// Migration 0040. A guest's emergency contact, required for one under 18. A
// registrar adds one through add_guest; only Emergency contacts flag holders
// read it. Admin pages use the service role.
// Migration 0041. Somebody who isn't a member, who may have a login.
export type AssociateRow = {
  id: string;
  name: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type AssociateInsert = {
  id?: string;
  name: string;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
};

// Migration 0041. A member or an associate who coaches; exactly one is set.
export type CoachRow = {
  id: string;
  member_id: string | null;
  associate_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type CoachInsert = {
  id?: string;
  member_id?: string | null;
  associate_id?: string | null;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
};

// Migration 0041. Who coached a session, keyed on the pair.
export type SessionCoachRow = {
  session_id: string;
  coach_id: string;
  recorded_by: string;
  created_at: string;
};

export type SessionCoachInsert = {
  session_id: string;
  coach_id: string;
  recorded_by?: string;
  created_at?: string;
};

export type GuestContactRow = {
  guest_id: string;
  contact_name: string;
  contact_phone: string;
  created_at: string;
  updated_at: string;
};

export type GuestContactInsert = {
  guest_id: string;
  contact_name: string;
  contact_phone: string;
  created_at?: string;
  updated_at?: string;
};

// `amount_paid_pence` is a guest's cash for the session. A member's £2 comes
// out of the household pot, so it lives in credit_transactions instead, and
// the table refuses a member row that carries an amount.
export type AttendanceRow = {
  id: string;
  session_id: string;
  member_id: string | null;
  guest_id: string | null;
  amount_paid_pence: number | null;
  recorded_by: string;
  idempotency_key: string;
  created_at: string;
};

export type AttendanceInsert = {
  id?: string;
  session_id: string;
  member_id?: string | null;
  guest_id?: string | null;
  amount_paid_pence?: number | null;
  recorded_by: string;
  idempotency_key: string;
  created_at?: string;
};

// Unticking somebody removes the row rather than amending it, and a guest's
// payment figure states what they handed over. Nothing updates attendance, so
// there are no policies permitting it.
export type AttendanceUpdate = Record<string, never>;

// Migration 0026, and 0031. Up to one per member from each source: the
// Klubfunder sync writes its own, and saving a safeguarding form writes the
// form's, with the version of the questions it answered. Migration 0040: a
// guest's contact comes with them when they're linked to a member, until
// Klubfunder gives one. Migration 0050: an adult's Klubfunder number with no
// parent or guardian named is their own mobile, not somebody to call for them.
export type EmergencyContactSource = 'klubfunder' | 'form' | 'guest' | 'own';

export type EmergencyContactRow = {
  member_id: string;
  position: number;
  contact_name: string | null;
  contact_relationship: string | null;
  contact_phone: string;
  source: EmergencyContactSource;
  questions_version: number | null;
  updated_at: string;
};

export type EmergencyContactInsert = {
  member_id: string;
  position?: number;
  contact_name?: string | null;
  contact_relationship?: string | null;
  contact_phone: string;
  source?: EmergencyContactSource;
  questions_version?: number | null;
  updated_at?: string;
};

// Migration 0038. What to know about a child at an incident, copied from the
// safeguarding form, readable only by Emergency contacts flag holders.
export type EmergencyDetailsRow = {
  member_id: string;
  medical: string | null;
  medication: string | null;
  support: string | null;
  first_aid_refused: boolean;
  questions_version: number;
  updated_at: string;
};

export type EmergencyDetailsInsert = {
  member_id: string;
  medical?: string | null;
  medication?: string | null;
  support?: string | null;
  first_aid_refused?: boolean;
  questions_version: number;
  updated_at?: string;
};

// Migration 0038. Every admin view of a safeguarding form. Append-only,
// written by the service role, readable by nobody through the API.
export type SafeguardingFormViewInsert = {
  id: string;
  viewed_by: string;
  member_id: string;
  viewed_at?: string;
};

// Migration 0026. Append-only, and readable by nobody through the API.
// Migration 0040: a member's or a guest's, never both.
export type EmergencyContactOpeningRow = {
  id: string;
  opened_by: string;
  member_id: string | null;
  guest_id: string | null;
  opened_at: string;
  recorded_at: string;
};

export type EmergencyContactOpeningInsert = {
  id: string;
  opened_by: string;
  member_id?: string | null;
  guest_id?: string | null;
  opened_at: string;
  recorded_at?: string;
};

// Migration 0030. One per member, written and read only through the service
// role. The answers are keyed by question (lib/safeguarding/questions.ts).
export type SafeguardingFormRow = {
  member_id: string;
  answers: Record<string, string | boolean>;
  questions_version: number;
  // Migration 0037: the membership season it's for.
  season: number;
  submitted_by: string;
  created_at: string;
  updated_at: string;
};

export type SafeguardingFormInsert = {
  member_id: string;
  answers: Record<string, string | boolean>;
  questions_version: number;
  season: number;
  submitted_by: string;
  created_at?: string;
  updated_at?: string;
};

// Migration 0033. One per member per season they paid for, never removed by
// the sync. Standing is worked out from these (lib/membership/standing.ts).
export type MembershipSource = 'klubfunder' | 'manual';

export type MembershipRow = {
  member_id: string;
  season: number;
  source: MembershipSource;
  recorded_at: string;
  recorded_by: string | null;
};

export type MembershipInsert = {
  member_id: string;
  season: number;
  source: MembershipSource;
  recorded_at?: string;
  recorded_by?: string | null;
};

// Migration 0033. Each season's grace period, set by the superuser.
export type MembershipSeasonRow = {
  season: number;
  grace_ends_on: string;
  updated_at: string;
  updated_by: string | null;
};

export type MembershipSeasonInsert = {
  season: number;
  grace_ends_on: string;
  updated_at?: string;
  updated_by?: string | null;
};

export type PrincipalBalanceRow = {
  principal_id: string;
  balance_pence: number;
  last_transaction_at: string | null;
};

export type Database = {
  public: {
    Tables: {
      principals: {
        Row: PrincipalRow;
        Insert: PrincipalInsert;
        Update: PrincipalUpdate;
        Relationships: [];
      };
      logins: {
        Row: LoginRow;
        Insert: LoginInsert;
        Update: LoginUpdate;
        Relationships: [
          {
            foreignKeyName: 'logins_principal_id_fkey';
            columns: ['principal_id'];
            referencedRelation: 'principals';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'logins_member_id_fkey';
            columns: ['member_id'];
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'logins_associate_id_fkey';
            columns: ['associate_id'];
            isOneToOne: true;
            referencedRelation: 'associates';
            referencedColumns: ['id'];
          },
        ];
      };
      associates: {
        Row: AssociateRow;
        Insert: AssociateInsert;
        Update: Partial<AssociateInsert>;
        Relationships: [];
      };
      coaches: {
        Row: CoachRow;
        Insert: CoachInsert;
        Update: Partial<CoachInsert>;
        Relationships: [
          {
            foreignKeyName: 'coaches_member_id_fkey';
            columns: ['member_id'];
            isOneToOne: true;
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'coaches_associate_id_fkey';
            columns: ['associate_id'];
            isOneToOne: true;
            referencedRelation: 'associates';
            referencedColumns: ['id'];
          },
        ];
      };
      session_coaches: {
        Row: SessionCoachRow;
        Insert: SessionCoachInsert;
        Update: Partial<SessionCoachInsert>;
        Relationships: [
          {
            foreignKeyName: 'session_coaches_session_id_fkey';
            columns: ['session_id'];
            referencedRelation: 'training_sessions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'session_coaches_coach_id_fkey';
            columns: ['coach_id'];
            referencedRelation: 'coaches';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'session_coaches_recorded_by_fkey';
            columns: ['recorded_by'];
            referencedRelation: 'logins';
            referencedColumns: ['id'];
          },
        ];
      };
      members: {
        Row: MemberRow;
        Insert: MemberInsert;
        Update: MemberUpdate;
        Relationships: [
          {
            foreignKeyName: 'members_principal_id_fkey';
            columns: ['principal_id'];
            referencedRelation: 'principals';
            referencedColumns: ['id'];
          },
        ];
      };
      credit_transactions: {
        Row: CreditTransactionRow;
        Insert: CreditTransactionInsert;
        Update: CreditTransactionUpdate;
        Relationships: [
          {
            foreignKeyName: 'credit_transactions_principal_id_fkey';
            columns: ['principal_id'];
            referencedRelation: 'principals';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'credit_transactions_member_id_fkey';
            columns: ['member_id'];
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'credit_transactions_created_by_fkey';
            columns: ['created_by'];
            referencedRelation: 'logins';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'credit_transactions_session_id_fkey';
            columns: ['session_id'];
            referencedRelation: 'training_sessions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'credit_transactions_counterparty_principal_id_fkey';
            columns: ['counterparty_principal_id'];
            referencedRelation: 'principals';
            referencedColumns: ['id'];
          },
        ];
      };
      groups: {
        Row: GroupRow;
        Insert: GroupInsert;
        Update: GroupUpdate;
        Relationships: [];
      };
      training_sessions: {
        Row: TrainingSessionRow;
        Insert: TrainingSessionInsert;
        Update: TrainingSessionUpdate;
        Relationships: [
          {
            foreignKeyName: 'training_sessions_group_id_fkey';
            columns: ['group_id'];
            referencedRelation: 'groups';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'training_sessions_created_by_fkey';
            columns: ['created_by'];
            referencedRelation: 'logins';
            referencedColumns: ['id'];
          },
        ];
      };
      member_groups: {
        Row: MemberGroupRow;
        Insert: MemberGroupInsert;
        Update: MemberGroupUpdate;
        Relationships: [
          {
            foreignKeyName: 'member_groups_member_id_fkey';
            columns: ['member_id'];
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'member_groups_group_id_fkey';
            columns: ['group_id'];
            referencedRelation: 'groups';
            referencedColumns: ['id'];
          },
        ];
      };
      guests: {
        Row: GuestRow;
        Insert: GuestInsert;
        Update: GuestUpdate;
        Relationships: [
          {
            foreignKeyName: 'guests_created_by_fkey';
            columns: ['created_by'];
            referencedRelation: 'logins';
            referencedColumns: ['id'];
          },
        ];
      };
      guest_contacts: {
        Row: GuestContactRow;
        Insert: GuestContactInsert;
        Update: Partial<GuestContactInsert>;
        Relationships: [
          {
            foreignKeyName: 'guest_contacts_guest_id_fkey';
            columns: ['guest_id'];
            isOneToOne: true;
            referencedRelation: 'guests';
            referencedColumns: ['id'];
          },
        ];
      };
      attendance: {
        Row: AttendanceRow;
        Insert: AttendanceInsert;
        Update: AttendanceUpdate;
        Relationships: [
          {
            foreignKeyName: 'attendance_session_id_fkey';
            columns: ['session_id'];
            referencedRelation: 'training_sessions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'attendance_member_id_fkey';
            columns: ['member_id'];
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'attendance_guest_id_fkey';
            columns: ['guest_id'];
            referencedRelation: 'guests';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'attendance_recorded_by_fkey';
            columns: ['recorded_by'];
            referencedRelation: 'logins';
            referencedColumns: ['id'];
          },
        ];
      };
      emergency_contacts: {
        Row: EmergencyContactRow;
        Insert: EmergencyContactInsert;
        Update: Partial<EmergencyContactInsert>;
        Relationships: [
          {
            foreignKeyName: 'emergency_contacts_member_id_fkey';
            columns: ['member_id'];
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      safeguarding_forms: {
        Row: SafeguardingFormRow;
        Insert: SafeguardingFormInsert;
        Update: Partial<SafeguardingFormInsert>;
        Relationships: [
          {
            foreignKeyName: 'safeguarding_forms_member_id_fkey';
            columns: ['member_id'];
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'safeguarding_forms_submitted_by_fkey';
            columns: ['submitted_by'];
            referencedRelation: 'logins';
            referencedColumns: ['id'];
          },
        ];
      };
      memberships: {
        Row: MembershipRow;
        Insert: MembershipInsert;
        Update: Partial<MembershipInsert>;
        Relationships: [
          {
            foreignKeyName: 'memberships_member_id_fkey';
            columns: ['member_id'];
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'memberships_recorded_by_fkey';
            columns: ['recorded_by'];
            referencedRelation: 'logins';
            referencedColumns: ['id'];
          },
        ];
      };
      membership_seasons: {
        Row: MembershipSeasonRow;
        Insert: MembershipSeasonInsert;
        Update: Partial<MembershipSeasonInsert>;
        Relationships: [
          {
            foreignKeyName: 'membership_seasons_updated_by_fkey';
            columns: ['updated_by'];
            referencedRelation: 'logins';
            referencedColumns: ['id'];
          },
        ];
      };
      emergency_contact_openings: {
        Row: EmergencyContactOpeningRow;
        Insert: EmergencyContactOpeningInsert;
        Update: Record<string, never>;
        Relationships: [];
      };
      emergency_details: {
        Row: EmergencyDetailsRow;
        Insert: EmergencyDetailsInsert;
        Update: Partial<EmergencyDetailsInsert>;
        Relationships: [
          {
            foreignKeyName: 'emergency_details_member_id_fkey';
            columns: ['member_id'];
            referencedRelation: 'members';
            referencedColumns: ['id'];
          },
        ];
      };
      safeguarding_form_views: {
        Row: Required<SafeguardingFormViewInsert>;
        Insert: SafeguardingFormViewInsert;
        Update: Record<string, never>;
        Relationships: [];
      };
      // Migration 0019. Written and read only inside the sign-in RPCs; listed
      // so the tables here match the database (types-match-schema.ts).
      attendance_aliases: {
        Row: { alias_id: string; attendance_id: string };
        Insert: { alias_id: string; attendance_id: string };
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: 'attendance_aliases_attendance_id_fkey';
            columns: ['attendance_id'];
            referencedRelation: 'attendance';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      principal_balances: {
        Row: PrincipalBalanceRow;
        Relationships: [
          {
            foreignKeyName: 'principal_balances_principal_id_fkey';
            columns: ['principal_id'];
            referencedRelation: 'principals';
            referencedColumns: ['id'];
          },
        ];
      };
      // Migration 0020. Each member who has trained with a squad, once.
      // Migration 0024: who has trained with each squad in the last eight
      // weeks, with how often and when they last came.
      squad_regulars: {
        Row: { group_id: string; member_id: string; sessions_attended: number; last_attended_at: string };
        Relationships: [];
      };
      // Migration 0043. Each guest who has signed in, once: how many
      // sessions, and when they last came. Read by the admin pages.
      guests_seen: {
        Row: { guest_id: string; sessions: number; last_seen: string };
        Relationships: [];
      };
      // Migration 0047. When each member who has trained last did. Service role.
      members_last_trained: {
        Row: { member_id: string; last_trained: string };
        Relationships: [];
      };
    };
    Functions: {
      // Migration 0037. Deletes forms from a lapsed season with the
      // emergency contacts they gave, for /admin/settings. Service role.
      // Migration 0044. Anonymises guests not seen or added for a year,
      // keeping any that were, and says how many. Service role.
      anonymise_guests: {
        Args: { p_guest_ids: string[] };
        Returns: number;
      };
      // Migration 0046. Anonymises members not in good standing and, unless
      // on request, not involved for two years, with their own logins; then
      // accounts whose members all are, with nothing on them. Each says how
      // many. Service role.
      anonymise_members: {
        Args: { p_member_ids: string[]; p_on_request?: boolean };
        Returns: number;
      };
      anonymise_accounts: {
        Args: { p_principal_ids: string[] };
        Returns: number;
      };
      member_last_involved_on: {
        Args: { p_member_id: string };
        Returns: string;
      };
      delete_safeguarding_forms: {
        Args: { p_member_ids: string[] };
        Returns: number;
      };
      // Migration 0037. Whether a season still counts today, as standingOf.
      season_still_counts: {
        Args: { p_season: number };
        Returns: boolean;
      };
      // Migrations 0032 and 0037. The ids of under-18s with no form answering
      // the given questions for a season that still counts, for the
      // registrar app's warning icon.
      members_with_no_safeguarding_form: {
        Args: { p_questions_version: number };
        Returns: string[];
      };
      // Migration 0031. A form and the contact it gives, in one transaction.
      // The service role's alone; a null phone removes the form's contact.
      save_safeguarding_form: {
        Args: {
          p_member_id: string;
          p_answers: Record<string, string | boolean>;
          p_questions_version: number;
          // Migration 0037: the season the form is for.
          p_season: number;
          p_submitted_by: string;
          // Migration 0036: the form's contacts in order, at most two.
          p_contacts: { name: string | null; relationship: string | null; phone: string }[];
          // Migration 0038: what to know at an incident, or null for nothing.
          p_details: { medical: string | null; medication: string | null; support: string | null; firstAidRefused: boolean } | null;
        };
        Returns: undefined;
      };
      // Migration 0050. A form as save_safeguarding_form saves it, and the
      // siblings' forms that follow its parent or guardian details: their
      // answers and contacts replaced, their season kept. One transaction.
      save_safeguarding_form_and_followers: {
        Args: {
          p_member_id: string;
          p_answers: Record<string, string | boolean>;
          p_questions_version: number;
          p_season: number;
          p_submitted_by: string;
          p_contacts: { name: string | null; relationship: string | null; phone: string }[];
          p_details: { medical: string | null; medication: string | null; support: string | null; firstAidRefused: boolean } | null;
          p_followers: {
            member_id: string;
            answers: Record<string, string | boolean>;
            contacts: { name: string | null; relationship: string | null; phone: string }[];
          }[];
        };
        Returns: undefined;
      };
      // Migration 0011. A tick is two rows in two tables and PostgREST cannot
      // write both in one statement, so the pair goes through these.
      sign_in_member: {
        Args: {
          p_member_id: string;
          p_session_id: string;
          // Optional, for the offline queue: a phone that fixes the row's
          // identity at tick time can retry the same call for hours.
          p_attendance_id?: string;
          // Migration 0033: the runner paid the session price in cash, as a
          // lapsed member whose credit doesn't cover it does.
          p_paid_cash?: boolean;
        };
        Returns: string;
      };
      // Migration 0033. Whether a member, or anybody on an account, is a
      // member today. The same rule as standingOf.
      member_in_good_standing: {
        Args: { p_member_id: string };
        Returns: boolean;
      };
      account_in_good_standing: {
        Args: { p_principal_id: string };
        Returns: boolean;
      };
      undo_member_sign_in: {
        Args: { p_attendance_id: string };
        Returns: undefined;
      };
      // Migration 0023. A guest's tick and untick, by row like a member's.
      sign_in_guest: {
        Args: {
          p_guest_id: string;
          p_session_id: string;
          p_attendance_id?: string;
        };
        Returns: string;
      };
      undo_guest_sign_in: {
        Args: { p_attendance_id: string };
        Returns: undefined;
      };
      // Migration 0052. A session for a squad named at the track; returns
      // the squad id used, which is another phone's if the name was taken.
      start_session_with_new_squad: {
        Args: {
          p_group_id: string;
          p_group_name: string;
          p_session_id: string;
          p_starts_at: string;
          p_price_pence: number;
        };
        Returns: string;
      };
      // Migration 0040. A guest and their contact in one transaction; a
      // guest under 18 must have one.
      add_guest: {
        Args: {
          p_first_name: string;
          p_surname: string;
          p_under_18: boolean;
          p_contact_name?: string | null;
          p_contact_phone?: string | null;
        };
        Returns: string;
      };
      // Migration 0040. Moves a guest's attendance onto a member, brings
      // their contact if Klubfunder has none, and deletes the guest. Returns
      // how many sign-ins moved. The service role's alone.
      link_guest_to_member: {
        Args: { p_guest_id: string; p_member_id: string };
        Returns: number;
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
