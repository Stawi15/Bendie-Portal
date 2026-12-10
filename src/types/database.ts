// ─── Enum types matching Supabase USER-DEFINED types ──────────────────────────
export type AppRole = 'host' | 'organizer' | 'admin' | 'attendee' | 'facilitator' | 'staff' | 'speaker';
export type EventStatus = 'draft' | 'published' | 'active' | 'completed' | 'archived';
export type EventType = 'conference' | 'teambuilding' | 'hybrid';
export type NetworkingMode = 'full' | 'attendees_only' | 'disabled';
export type AgendaAudience = 'everyone' | string;
export type ConnectionStatus = 'pending' | 'accepted' | 'declined' | 'blocked';
export type EmergencyContactType = 'general' | string;
export type ClaimStatus = 'unclaimed' | 'claimed';
export type MessageType = 'text' | 'image' | 'audio' | 'emoji';
export type MediaType = 'gallery' | 'featured' | string;
export type GameType = 'jeopardy' | 'kmky';
export type NotificationType = string;
export type OnboardingStatus = 'pending' | 'in_progress' | 'completed';
export type OrgMemberRole = 'owner' | 'admin' | 'member' | 'attendee' | 'facilitator' | 'staff';
export type EventMemberRole = 'host' | 'organizer' | 'admin' | 'attendee' | 'facilitator' | 'staff' | 'speaker';
/** Feature 021 — who places attendees in a breakout's rooms. */
/** Feature 022 — an organisation's product: Active, Paused (switched off) or not included. */
export type ProductState = 'active' | 'paused' | 'none';
export type BreakoutMode = 'attendee_choice' | 'organizer_assigns' | 'preassigned_switchable';
export type BreakoutAssignmentSource = 'attendee' | 'organizer' | 'csv';
/** Feature 021 — result of the choose_breakout_room() RPC (attendee app, Release 2). */
export type ChooseBreakoutRoomResult =
  | { ok: true; session_id: string; room_id: string }
  | { ok: false; reason: 'not_authenticated' | 'room_not_found' | 'no_event' | 'not_attendee' | 'organizer_assigns' | 'room_full' };
/** Feature 021 — result of the save_breakout_rooms() RPC. */
export type SaveBreakoutRoomsResult =
  | { ok: true; rooms: { id: string; name: string }[]; removed_assignments: number }
  | { ok: false; reason: 'validation' | 'no_event'; message?: string };
/** Feature 067a — outcome recorded for each Copilot request. */
export type AiActionOutcome = 'answered' | 'limit' | 'unavailable' | 'failed';
/** Feature 067a — attachment counts kept on ai_action_log (counts only, never content). */
export type AiAttachmentCounts = { documents?: number; sheets?: number; pasted?: number; findings?: number };
/** Feature 067a — result of the ai_user_usage(p_since, p_day_start) RPC. */
export type AiUserUsageResult = { recent: number; today: number };

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          username: string | null;
          full_name: string | null;
          email: string | null;
          avatar_url: string | null;
          role: AppRole;
          bio: string | null;
          phone: string | null;
          job_title: string | null;
          organization: string | null;
          location: string | null;
          is_onboarded: boolean;
          last_seen_at: string | null;
          created_at: string;
          updated_at: string;
          gender: 'male' | 'female' | 'other' | null;
          current_organization_id: string | null;
          current_event_id: string | null;
          global_role: AppRole;
          planner_profile_id: string | null;
        };
      };
      organizations: {
        Row: {
          id: string;
          name: string;
          slug: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
      };
      organization_members: {
        Row: {
          organization_id: string;
          user_id: string;
          role: OrgMemberRole;
          created_at: string;
        };
      };
      teams: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
          description: string | null;
          created_by: string | null;
          created_at: string;
        };
      };
      team_members: {
        Row: {
          team_id: string;
          user_id: string;
          created_at: string;
        };
      };
      organization_audit_log: {
        Row: {
          id: string;
          organization_id: string;
          table_name: string;
          action: 'INSERT' | 'UPDATE' | 'DELETE';
          row_id: string | null;
          diff: Record<string, unknown> | null;
          actor_user_id: string | null;
          created_at: string;
        };
      };
      organization_assets: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
          url: string;
          storage_path: string;
          file_type: string | null;
          size_bytes: number | null;
          uploaded_by: string | null;
          created_at: string;
        };
      };
      events: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
          slug: string | null;
          description: string | null;
          location: string | null;
          status: EventStatus;
          attendee_limit: number | null;
          starts_at: string | null;
          ends_at: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
          image_url: string | null;
          hero_title: string | null;
          hero_description: string | null;
          hero_image_url: string | null;
          category_label: string | null;
          theme_label: string | null;
          theme_icon: string | null;
          facilitator_label_singular: string | null;
          facilitator_label_plural: string | null;
          gallery_external_url: string | null;
          event_type: EventType;
          networking_mode: NetworkingMode;
          interests_enabled: boolean;
          feedback_form_url: string | null;
          theme_primary: string | null;
          theme_secondary: string | null;
          theme_tertiary: string | null;
          profile_banner_image_url: string | null;
          in_house: boolean;
          gallery_background: string | null;
          disabled_menu_items: string[];
          planner_provisioning_status: 'not_required' | 'pending' | 'provisioning' | 'succeeded' | 'failed';
          planner_provisioning_error: string | null;
          planner_provisioning_attempts: number;
          planner_provisioning_last_attempted_at: string | null;
          planner_provisioning_succeeded_at: string | null;
          /** Feature 016: Portal-only setup-module preference. NULL = not configured (show all). Display only, never authorization. */
          portal_setup_modules: string[] | null;
          /** Feature 024: IANA time zone (e.g. `Africa/Nairobi`), checked by `events_timezone_valid`. NULL = no automatic engagement pushes in the attendee app. Granted to `authenticated` only (never `anon`). */
          timezone: string | null;
          /** Events backend 2026-11-24: chat on/off for the event (default true). Off hides Chats and Message buttons in the app (3.2.6+) and the database refuses new chats/messages. */
          chat_enabled: boolean;
        };
      };
      event_creation_requests: {
        Row: {
          idempotency_key: string;
          event_id: string;
          organization_id: string;
          products: string[];
          created_at: string;
        };
      };
      event_members: {
        Row: {
          event_id: string;
          user_id: string;
          organization_id: string;
          role: EventMemberRole;
          onboarding_status: OnboardingStatus;
          onboarding_completed_at: string | null;
          invited_by: string | null;
          created_at: string;
          planner_assignment_id: number | null;
          planner_synced_at: string | null;
          planner_sync_status: 'succeeded' | 'failed' | 'skipped' | null;
          planner_sync_error: string | null;
          planner_permissions_configured_at: string | null;
          /** Events backend 2026-11-23: per-event player number for the photo games. Server-assigned, read-only, never reused. */
          player_number: number;
        };
      };
      planner_permission_audit_log: {
        Row: {
          id: number;
          event_id: string;
          member_user_id: string;
          actor_user_id: string | null;
          action_type: 'access_enabled' | 'permissions_changed' | 'access_disabled' | 'access_reactivated';
          before_state: Record<string, unknown> | null;
          after_state: Record<string, unknown>;
          operation_id: string;
          created_at: string;
        };
      };
      facilitators: {
        Row: {
          id: string;
          user_id: string | null;
          full_name: string | null;
          email: string | null;
          job_title: string | null;
          organization: string | null;
          avatar_url: string | null;
          bio: string | null;
          facilitator_group: string | null;
          role_type: 'speaker' | 'presenter';
          linkedin_url: string | null;
          expertise: string | null;
          claim_status: ClaimStatus;
          claimed_at: string | null;
          display_order: number;
          created_at: string;
          updated_at: string;
          event_id: string | null;
        };
      };
      agenda_sessions: {
        Row: {
          id: string;
          event_id: string | null;
          title: string;
          description: string | null;
          starts_at: string;
          ends_at: string;
          location: string | null;
          audience: AgendaAudience;
          facilitator_id: string | null;
          accent_color: string | null;
          display_order: number;
          created_by: string | null;
          created_at: string;
          updated_at: string;
          block_type: 'session' | 'activity' | 'meal' | 'transfer' | 'freetime' | 'ceremony' | 'break' | null;
          /** Feature 021: derived from agenda_breakout_rooms/_items by the database — never write it. */
          breakout_rooms: unknown | null;
          breakout_mode: BreakoutMode;
          planner_agenda_item_id: number | null;
          planner_synced_at: string | null;
        };
      };
      agenda_breakout_rooms: {
        Row: {
          id: string;
          session_id: string;
          event_id: string | null;
          legacy_key: string | null;
          name: string;
          description: string | null;
          location: string | null;
          facilitator_id: string | null;
          facilitator_name: string | null;
          capacity: number | null;
          display_order: number;
          created_at: string;
          updated_at: string;
        };
      };
      agenda_breakout_room_items: {
        Row: {
          id: string;
          room_id: string;
          event_id: string | null;
          legacy_key: string | null;
          title: string;
          description: string | null;
          starts_at: string | null;
          ends_at: string | null;
          location: string | null;
          display_order: number;
          created_at: string;
          updated_at: string;
        };
      };
      agenda_breakout_assignments: {
        Row: {
          session_id: string;
          user_id: string;
          room_id: string;
          event_id: string;
          source: BreakoutAssignmentSource;
          assigned_by: string | null;
          assigned_at: string;
        };
      };
      agenda_session_speakers: {
        Row: {
          id: string;
          session_id: string;
          facilitator_id: string;
          speaker_type: 'speaker' | 'panelist' | 'moderator' | 'facilitator' | 'host';
          display_order: number;
          created_at: string;
        };
      };
      activities: {
        Row: {
          id: string;
          event_id: string | null;
          title: string;
          slug: string | null;
          description: string | null;
          rating: number | null;
          location: string | null;
          is_featured: boolean;
          display_order: number;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
      };
      activity_images: {
        Row: {
          id: string;
          activity_id: string;
          image_url: string;
          image_type: MediaType;
          alt_text: string | null;
          display_order: number;
          created_at: string;
        };
      };
      faqs: {
        Row: {
          id: string;
          event_id: string | null;
          section: string;
          question: string;
          answer: string;
          display_order: number;
          created_at: string;
          updated_at: string;
        };
      };
      games: {
        Row: {
          id: string;
          event_id: string | null;
          title: string;
          description: string | null;
          type: GameType;
          image_url: string | null;
          background_color: string | null;
          is_active: boolean;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
      };
      game_questions: {
        Row: {
          id: string;
          game_id: string;
          category: string | null;
          question: string;
          correct_answer: string | null;
          answer_options: Record<string, unknown> | null;
          points: number;
          display_order: number;
          created_at: string;
        };
      };
      game_results: {
        Row: {
          id: string;
          game_id: string;
          user_id: string;
          score: number;
          answers: Record<string, unknown> | null;
          created_at: string;
        };
      };
      event_photos: {
        Row: {
          id: string;
          event_id: string | null;
          image_url: string;
          caption: string | null;
          uploaded_by: string | null;
          is_featured: boolean;
          display_order: number;
          created_at: string;
        };
      };
      excursion_categories: {
        Row: {
          id: string;
          event_id: string | null;
          key: string;
          label: string;
          icon: string | null;
          display_order: number;
          created_at: string;
          updated_at: string;
        };
      };
      excursions: {
        Row: {
          id: string;
          event_id: string | null;
          category_id: string;
          title: string;
          description: string | null;
          image_url: string | null;
          display_order: number;
          created_at: string;
          updated_at: string;
        };
      };
      expo_spaces: {
        Row: {
          id: string;
          event_id: string | null;
          name: string;
          summary: string | null;
          image_url: string | null;
          chips: string[];
          intro: string | null;
          offering: string | null;
          contact_name: string | null;
          contact_email: string | null;
          contact_phone: string | null;
          cta_description: string | null;
          is_exhibitor: boolean;
          is_sponsor: boolean;
          display_order: number;
          created_at: string;
          updated_at: string;
        };
      };
      news_items: {
        Row: {
          id: string;
          event_id: string | null;
          title: string;
          summary: string | null;
          body: string | null;
          themes: string[];
          image_url: string | null;
          is_featured: boolean;
          registration_url: string | null;
          read_time_minutes: number | null;
          published_at: string;
          display_order: number;
          created_at: string;
          updated_at: string;
        };
      };
      attendee_travel_details: {
        Row: {
          id: string;
          user_id: string;
          event_id: string | null;
          type: 'flight' | 'ground_transfer' | 'other';
          title: string | null;
          boarding_time: string | null;
          route: string | null;
          origin: string | null;
          destination: string | null;
          travel_time: string | null;
          pickup_vehicle: string | null;
          pickup_location: string | null;
          date: string | null;
          created_at: string;
          updated_at: string;
          source_planner_key: string | null;
          synced_from_planner_at: string | null;
        };
      };
      event_planner_links: {
        Row: {
          event_id: string;
          planner_event_id: number;
          planner_event_title: string | null;
          is_active: boolean;
          linked_by: string | null;
          created_at: string;
          updated_at: string;
        };
      };
      organization_products: {
        Row: {
          organization_id: string;
          product_key: 'bendie' | 'planner';
          is_active: boolean;
          enabled_at: string;
          enabled_by: string | null;
          /** Feature 022 — when / by whom is_active last changed (set by trigger). */
          status_changed_at: string | null;
          status_changed_by: string | null;
        };
        Insert: {
          organization_id: string;
          product_key: 'bendie' | 'planner';
          is_active?: boolean;
          enabled_at?: string;
          enabled_by?: string | null;
        };
      };
      event_products: {
        Row: {
          event_id: string;
          product_key: 'bendie' | 'planner';
          organization_id: string;
          enabled_at: string;
          enabled_by: string | null;
        };
        Insert: {
          event_id: string;
          product_key: 'bendie' | 'planner';
          organization_id: string;
          enabled_at?: string;
          enabled_by?: string | null;
        };
      };
      organization_planner_links: {
        Row: {
          organization_id: string;
          planner_organization_id: number;
          planner_organization_name: string | null;
          linked_by: string | null;
          created_at: string;
          updated_at: string;
          /** Feature 022 — mirrors the Planner organisation being switched off (app access paused). */
          planner_app_paused_at: string | null;
          planner_app_paused_by: string | null;
        };
        Insert: {
          organization_id: string;
          planner_organization_id: number;
          planner_organization_name?: string | null;
          linked_by?: string | null;
        };
      };
      emergency_contacts: {
        Row: {
          id: string;
          event_id: string | null;
          name: string;
          phone: string;
          type: EmergencyContactType;
          display_order: number;
          created_at: string;
          image_url: string | null;
          location: string | null;
          description: string | null;
        };
      };
      emergency_images: {
        Row: {
          id: string;
          event_id: string;
          image_url: string;
          caption: string | null;
          display_order: number;
          created_at: string;
        };
      };
      support_contacts: {
        Row: {
          id: string;
          event_id: string | null;
          name: string;
          email: string | null;
          phone: string | null;
          avatar_url: string | null;
          contact_group: string | null;
          display_order: number;
          created_at: string;
          /** Feature 025: shown before sign-in on the app's "Contact Organizer" alert. At most one per event (unique index `support_contacts_one_access_contact_per_event`). */
          show_on_access_screen: boolean;
        };
      };
      event_interest_options: {
        Row: {
          id: string;
          event_id: string;
          question_key: string;
          question_label: string | null;
          question_type: 'single_select' | 'multi_select' | 'short_text' | 'long_text';
          option_key: string | null;
          option_label: string | null;
          display_order: number;
          is_required: boolean;
          created_at: string;
        };
      };
      posts: {
        Row: {
          id: string;
          event_id: string | null;
          user_id: string;
          image_url: string;
          caption: string | null;
          is_hidden: boolean;
          created_at: string;
          updated_at: string;
        };
      };
      connections: {
        Row: {
          id: string;
          event_id: string | null;
          requester_id: string;
          receiver_id: string;
          status: ConnectionStatus;
          created_at: string;
          updated_at: string;
        };
      };
      networking_preferences: {
        Row: {
          user_id: string;
          event_id: string;
          role: string;
          objectives: string[];
          sectors: string[];
          project_stages: string[];
          investor_ticket_size: string | null;
          investor_preferred_sectors: string[];
          investor_risk: string | null;
          gov_has_projects: string | null;
          gov_sector_focus: string[];
          private_goals: string[];
          advisor_expertise: string[];
          short_intro: string;
          organization_name: string;
          location: string | null;
          availability: string[];
          meeting_preference: string | null;
          created_at: string;
          updated_at: string;
        };
      };
      notifications: {
        Row: {
          id: string;
          event_id: string | null;
          user_id: string;
          type: NotificationType;
          title: string;
          subtitle: string | null;
          body: string | null;
          related_type: string | null;
          related_id: string | null;
          read_at: string | null;
          created_at: string;
        };
      };
      feedback: {
        Row: {
          id: string;
          event_id: string | null;
          user_id: string | null;
          favorite_moments: string | null;
          app_experience: number | null;
          improvements: string | null;
          suggestions: string | null;
          created_at: string;
        };
      };
      event_user_access_codes: {
        Row: {
          id: string;
          event_id: string;
          organization_id: string;
          user_id: string;
          code_hash: string;
          code_last4: string;
          issued_by: string | null;
          issued_at: string;
          expires_at: string;
          used_at: string | null;
          is_active: boolean;
          attempt_count: number;
        };
      };
      /** Feature 067a — Copilot use log: metadata only, never document text or answers. */
      ai_action_log: {
        Row: {
          id: number;
          created_at: string;
          organization_id: string;
          event_id: string | null;
          user_id: string;
          page: string | null;
          tools: { name: string; ok: boolean }[];
          provider: string | null;
          model: string | null;
          tokens_in: number;
          tokens_out: number;
          ms: number;
          outcome: AiActionOutcome;
          attachments: AiAttachmentCounts;
        };
      };
    };
  };
}
