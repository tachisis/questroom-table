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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      handout_access: {
        Row: {
          granted_at: string
          handout_id: string
          profile_id: string
          seen_at: string | null
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          handout_id: string
          profile_id: string
          seen_at?: string | null
        }
        Update: {
          granted_at?: string
          handout_id?: string
          profile_id?: string
          seen_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "handout_access_handout_id_fkey"
            columns: ["handout_id"]
            isOneToOne: false
            referencedRelation: "handouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "handout_access_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      handout_master_notes: {
        Row: {
          content: string
          handout_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content?: string
          handout_id: string
          updated_at?: string
        }
        Update: {
          content?: string
          handout_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "handout_master_notes_handout_id_fkey"
            columns: ["handout_id"]
            isOneToOne: true
            referencedRelation: "handouts"
            referencedColumns: ["id"]
          },
        ]
      }
      handout_owners: {
        Row: {
          handout_id: string
          profile_id: string
          received_at: string
          seen_at: string | null
        }
        ComputedFields: never
        Insert: {
          handout_id: string
          profile_id: string
          received_at?: string
          seen_at?: string | null
        }
        Update: {
          handout_id?: string
          profile_id?: string
          received_at?: string
          seen_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "handout_owners_handout_id_fkey"
            columns: ["handout_id"]
            isOneToOne: true
            referencedRelation: "handouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "handout_owners_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      handout_shows: {
        Row: {
          handout_id: string
          profile_id: string
          seen_at: string | null
          shown_at: string
        }
        ComputedFields: never
        Insert: {
          handout_id: string
          profile_id: string
          seen_at?: string | null
          shown_at?: string
        }
        Update: {
          handout_id?: string
          profile_id?: string
          seen_at?: string | null
          shown_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "handout_shows_handout_id_fkey"
            columns: ["handout_id"]
            isOneToOne: false
            referencedRelation: "handouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "handout_shows_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      handouts: {
        Row: {
          body: string | null
          created_at: string
          id: string
          image_caption: string | null
          image_path: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          image_caption?: string | null
          image_path?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          image_caption?: string | null
          image_path?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      location_master_notes: {
        Row: {
          content: string
          location_id: string
          updated_at: string
        }
        Insert: {
          content?: string
          location_id: string
          updated_at?: string
        }
        Update: {
          content?: string
          location_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "location_master_notes_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: true
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      location_materials: {
        Row: {
          description: string
          is_in_materials: boolean
          is_open_to_players: boolean
          location_id: string
          updated_at: string
        }
        Insert: {
          description?: string
          is_in_materials?: boolean
          is_open_to_players?: boolean
          location_id: string
          updated_at?: string
        }
        Update: {
          description?: string
          is_in_materials?: boolean
          is_open_to_players?: boolean
          location_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "location_materials_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: true
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      materials_refresh: {
        Row: {
          id: number
          revision: string
        }
        Insert: {
          id?: number
          revision?: string
        }
        Update: {
          id?: number
          revision?: string
        }
        Relationships: []
      }
      rule_sections: {
        Row: {
          body: string
          created_at: string
          id: string
          sort_order: number
          title: string
          updated_at: string
        }
        Insert: {
          body?: string
          created_at?: string
          id?: string
          sort_order?: number
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      world_articles: {
        Row: {
          body: string
          created_at: string
          id: string
          image_path: string | null
          is_open_to_players: boolean
          title: string
          updated_at: string
        }
        Insert: {
          body?: string
          created_at?: string
          id?: string
          image_path?: string | null
          is_open_to_players?: boolean
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          image_path?: string | null
          is_open_to_players?: boolean
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      character_dossiers: {
        Row: {
          id: string
          npc_id: string | null
          profile_id: string | null
          alias: string
          role_description: string
          age: string
          status: string
          biography: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          npc_id?: string | null
          profile_id?: string | null
          alias?: string
          role_description?: string
          age?: string
          status?: string
          biography?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          npc_id?: string | null
          profile_id?: string | null
          alias?: string
          role_description?: string
          age?: string
          status?: string
          biography?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "character_dossiers_npc_id_fkey"
            columns: ["npc_id"]
            isOneToOne: true
            referencedRelation: "npcs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_dossiers_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      character_refresh: {
        Row: {
          recipient: string
          revision: string
        }
        Insert: {
          recipient: string
          revision?: string
        }
        Update: {
          recipient?: string
          revision?: string
        }
        Relationships: [
          {
            foreignKeyName: "character_refresh_recipient_fkey"
            columns: ["recipient"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      character_relations: {
        Row: {
          first_id: string
          second_id: string
        }
        Insert: {
          first_id: string
          second_id: string
        }
        Update: {
          first_id?: string
          second_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "character_relations_first_id_fkey"
            columns: ["first_id"]
            isOneToOne: false
            referencedRelation: "character_dossiers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_relations_second_id_fkey"
            columns: ["second_id"]
            isOneToOne: false
            referencedRelation: "character_dossiers"
            referencedColumns: ["id"]
          },
        ]
      }
      character_secrets: {
        Row: {
          id: string
          dossier_id: string
          body: string
          visibility: string
          position: number
        }
        Insert: {
          id?: string
          dossier_id: string
          body: string
          visibility?: string
          position: number
        }
        Update: {
          id?: string
          dossier_id?: string
          body?: string
          visibility?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "character_secrets_dossier_id_fkey"
            columns: ["dossier_id"]
            isOneToOne: false
            referencedRelation: "character_dossiers"
            referencedColumns: ["id"]
          },
        ]
      }
      character_secret_readers: {
        Row: {
          secret_id: string
          profile_id: string
        }
        Insert: {
          secret_id: string
          profile_id: string
        }
        Update: {
          secret_id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "character_secret_readers_secret_id_fkey"
            columns: ["secret_id"]
            isOneToOne: false
            referencedRelation: "character_secrets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "character_secret_readers_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }

      character_notes: {
        Row: {
          content: string
          profile_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content?: string
          profile_id: string
          updated_at?: string
        }
        Update: {
          content?: string
          profile_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "character_notes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      characters: {
        Row: {
          hunger: number
          id: string
          mental: number
          name: string
          occupation: string
          physical: number
          portrait_path: string | null
          profile_id: string
          sleep: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          hunger?: number
          id?: string
          mental?: number
          name: string
          occupation?: string
          physical?: number
          portrait_path?: string | null
          profile_id: string
          sleep?: number
          updated_at?: string
        }
        Update: {
          hunger?: number
          id?: string
          mental?: number
          name?: string
          occupation?: string
          physical?: number
          portrait_path?: string | null
          profile_id?: string
          sleep?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "characters_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      hidden_rolls: {
        Row: {
          created_at: string
          id: string
          label: string | null
          value: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label?: string | null
          value: number
        }
        Update: {
          created_at?: string
          id?: string
          label?: string | null
          value?: number
        }
        Relationships: []
      }
      location_map_drawings: {
        Row: {
          elements: Json
          map_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          elements: Json
          map_id: string
          updated_at?: string
        }
        Update: {
          elements?: Json
          map_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "location_map_drawings_map_id_fkey"
            columns: ["map_id"]
            isOneToOne: true
            referencedRelation: "location_maps"
            referencedColumns: ["id"]
          },
        ]
      }
      location_maps: {
        Row: {
          created_at: string
          id: string
          is_drawn: boolean
          is_open_to_players: boolean
          label: string
          location_id: string
          sort_order: number
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          is_open_to_players?: boolean
          is_drawn?: boolean
          created_at?: string
          id?: string
          label: string
          location_id: string
          sort_order?: number
          storage_path: string
        }
        Update: {
          is_open_to_players?: boolean
          is_drawn?: boolean
          created_at?: string
          id?: string
          label?: string
          location_id?: string
          sort_order?: number
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "location_maps_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      location_photos: {
        Row: {
          caption: string
          created_at: string
          id: string
          is_open_to_players: boolean
          location_id: string
          sort_order: number
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          caption?: string
          created_at?: string
          id?: string
          is_open_to_players?: boolean
          location_id: string
          sort_order?: number
          storage_path: string
        }
        Update: {
          caption?: string
          created_at?: string
          id?: string
          is_open_to_players?: boolean
          location_id?: string
          sort_order?: number
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "location_photos_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          created_at: string
          id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          title: string
        }
        Update: {
          created_at?: string
          id?: string
          title?: string
        }
        Relationships: []
      }
      map_tokens: {
        Row: {
          id: string
          map_id: string
          npc_id: string | null
          profile_id: string | null
          scene_id: string
          x: number
          y: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          map_id: string
          npc_id?: string | null
          profile_id?: string | null
          scene_id: string
          x: number
          y: number
        }
        Update: {
          id?: string
          map_id?: string
          npc_id?: string | null
          profile_id?: string | null
          scene_id?: string
          x?: number
          y?: number
        }
        Relationships: [
          {
            foreignKeyName: "map_tokens_map_id_fkey"
            columns: ["map_id"]
            isOneToOne: false
            referencedRelation: "location_maps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "map_tokens_npc_id_fkey"
            columns: ["npc_id"]
            isOneToOne: false
            referencedRelation: "npcs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "map_tokens_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "characters"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "map_tokens_scene_id_fkey"
            columns: ["scene_id"]
            isOneToOne: false
            referencedRelation: "scenes"
            referencedColumns: ["id"]
          },
        ]
      }
      npc_notes: {
        Row: {
          content: string
          npc_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content?: string
          npc_id: string
          updated_at?: string
        }
        Update: {
          content?: string
          npc_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "npc_notes_npc_id_fkey"
            columns: ["npc_id"]
            isOneToOne: true
            referencedRelation: "npcs"
            referencedColumns: ["id"]
          },
        ]
      }
      npcs: {
        Row: {
          created_at: string
          hunger: number
          id: string
          mental: number
          name: string
          occupation: string
          physical: number
          portrait_path: string | null
          revealed: boolean
          sleep: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hunger?: number
          id?: string
          mental?: number
          name: string
          occupation?: string
          physical?: number
          portrait_path?: string | null
          revealed?: boolean
          sleep?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          hunger?: number
          id?: string
          mental?: number
          name?: string
          occupation?: string
          physical?: number
          portrait_path?: string | null
          revealed?: boolean
          sleep?: number
          updated_at?: string
        }
        Relationships: []
      }
      phone_contacts: {
        Row: {
          has_written: boolean
          id: string
          in_book: boolean
          label: string
          npc_id: string
          number: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          has_written?: boolean
          id?: string
          in_book: boolean
          label?: string
          npc_id: string
          number: string
          profile_id: string
        }
        Update: {
          has_written?: boolean
          id?: string
          in_book?: boolean
          label?: string
          npc_id?: string
          number?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "phone_contacts_npc_id_fkey"
            columns: ["npc_id"]
            isOneToOne: false
            referencedRelation: "npcs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "phone_contacts_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      phone_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          read_at: string | null
          recipient_npc_id: string | null
          recipient_profile_id: string | null
          sender_npc_id: string | null
          sender_profile_id: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          read_at?: string | null
          recipient_npc_id?: string | null
          recipient_profile_id?: string | null
          sender_npc_id?: string | null
          sender_profile_id?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          read_at?: string | null
          recipient_npc_id?: string | null
          recipient_profile_id?: string | null
          sender_npc_id?: string | null
          sender_profile_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "phone_messages_recipient_npc_id_fkey"
            columns: ["recipient_npc_id"]
            isOneToOne: false
            referencedRelation: "npcs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "phone_messages_recipient_profile_id_fkey"
            columns: ["recipient_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "phone_messages_sender_npc_id_fkey"
            columns: ["sender_npc_id"]
            isOneToOne: false
            referencedRelation: "npcs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "phone_messages_sender_profile_id_fkey"
            columns: ["sender_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      phone_refresh: {
        Row: {
          recipient: string
          revision: string
        }
        ComputedFields: never
        Insert: {
          recipient: string
          revision?: string
        }
        Update: {
          recipient?: string
          revision?: string
        }
        Relationships: [
          {
            foreignKeyName: "phone_refresh_recipient_fkey"
            columns: ["recipient"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_list_refresh: {
        Row: {
          id: number
          revision: string
        }
        Insert: {
          id?: number
          revision?: string
        }
        Update: {
          id?: number
          revision?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          archived_at: string | null
          auth_user_id: string
          created_at: string
          email: string
          icon: string | null
          icon_svg: string | null
          id: string
          name: string
          position: number
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          auth_user_id: string
          created_at?: string
          email: string
          icon?: string | null
          icon_svg?: string | null
          id: string
          name: string
          position: number
        }
        Update: {
          archived_at?: string | null
          auth_user_id?: string
          created_at?: string
          email?: string
          icon?: string | null
          icon_svg?: string | null
          id?: string
          name?: string
          position?: number
        }
        Relationships: []
      }
      roll_requests: {
        Row: {
          created_at: string
          id: string
          label: string
          profile_id: string
          stat: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label: string
          profile_id: string
          stat?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          label?: string
          profile_id?: string
          stat?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "roll_requests_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rolls: {
        Row: {
          created_at: string
          id: string
          label: string | null
          profile_id: string
          stat_value: number | null
          value: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label?: string | null
          profile_id: string
          stat_value?: number | null
          value: number
        }
        Update: {
          created_at?: string
          id?: string
          label?: string | null
          profile_id?: string
          stat_value?: number | null
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "rolls_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      scene_history_snapshots: {
        Row: {
          created_at: string
          scene_id: string
          snapshot: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          scene_id: string
          snapshot: NonNullable<Json>
        }
        Update: {
          created_at?: string
          scene_id?: string
          snapshot?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "scene_history_snapshots_scene_id_fkey"
            columns: ["scene_id"]
            isOneToOne: true
            referencedRelation: "scenes"
            referencedColumns: ["id"]
          },
        ]
      }
      scene_master_notes: {
        Row: {
          content: string
          scene_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content?: string
          scene_id: string
          updated_at?: string
        }
        Update: {
          content?: string
          scene_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "scene_master_notes_scene_id_fkey"
            columns: ["scene_id"]
            isOneToOne: true
            referencedRelation: "scenes"
            referencedColumns: ["id"]
          },
        ]
      }
      scene_npc_ambush: {
        Row: {
          npc_id: string
          scene_id: string
        }
        ComputedFields: never
        Insert: {
          npc_id: string
          scene_id: string
        }
        Update: {
          npc_id?: string
          scene_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scene_npc_ambush_npc_id_fkey"
            columns: ["npc_id"]
            isOneToOne: false
            referencedRelation: "npcs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scene_npc_ambush_scene_id_fkey"
            columns: ["scene_id"]
            isOneToOne: false
            referencedRelation: "scenes"
            referencedColumns: ["id"]
          },
        ]
      }
      scene_npcs: {
        Row: {
          npc_id: string
          scene_id: string
        }
        ComputedFields: never
        Insert: {
          npc_id: string
          scene_id: string
        }
        Update: {
          npc_id?: string
          scene_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scene_npcs_npc_id_fkey"
            columns: ["npc_id"]
            isOneToOne: false
            referencedRelation: "npcs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scene_npcs_scene_id_fkey"
            columns: ["scene_id"]
            isOneToOne: false
            referencedRelation: "scenes"
            referencedColumns: ["id"]
          },
        ]
      }
      scene_photos: {
        Row: {
          caption: string
          created_at: string
          hidden: boolean
          id: string
          scene_id: string
          sort_order: number
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          caption?: string
          created_at?: string
          hidden?: boolean
          id?: string
          scene_id: string
          sort_order?: number
          storage_path: string
        }
        Update: {
          caption?: string
          created_at?: string
          hidden?: boolean
          id?: string
          scene_id?: string
          sort_order?: number
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "scene_photos_scene_id_fkey"
            columns: ["scene_id"]
            isOneToOne: false
            referencedRelation: "scenes"
            referencedColumns: ["id"]
          },
        ]
      }
      scenes: {
        Row: {
          completed_at: string | null
          created_at: string
          id: string
          location_id: string | null
          map_hidden: boolean
          scene_line_text: string
          selected_map_id: string | null
          shown_handout_at: string | null
          shown_handout_id: string | null
          shown_location_photo_id: string | null
          shown_photo_at: string | null
          shown_photo_id: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          id?: string
          location_id: string | null
          map_hidden?: boolean
          scene_line_text?: string
          selected_map_id?: string | null
          shown_handout_at?: string | null
          shown_handout_id?: string | null
          shown_location_photo_id?: string | null
          shown_photo_at?: string | null
          shown_photo_id?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          id?: string
          location_id?: string | null
          map_hidden?: boolean
          scene_line_text?: string
          selected_map_id?: string | null
          shown_handout_at?: string | null
          shown_handout_id?: string | null
          shown_location_photo_id?: string | null
          shown_photo_at?: string | null
          shown_photo_id?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "scenes_shown_location_photo_id_fkey"
            columns: ["shown_location_photo_id"]
            isOneToOne: false
            referencedRelation: "location_photos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scenes_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scenes_selected_map_location_fk"
            columns: ["selected_map_id", "location_id"]
            isOneToOne: false
            referencedRelation: "location_maps"
            referencedColumns: ["id", "location_id"]
          },
          {
            foreignKeyName: "scenes_shown_handout_id_fkey"
            columns: ["shown_handout_id"]
            isOneToOne: false
            referencedRelation: "handouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scenes_shown_photo_id_fkey"
            columns: ["shown_photo_id"]
            isOneToOne: false
            referencedRelation: "scene_photos"
            referencedColumns: ["id"]
          },
        ]
      }
      stat_changes: {
        Row: {
          created_at: string
          delta: number
          id: string
          profile_id: string
          reason: string
          stat: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delta: number
          id?: string
          profile_id: string
          reason?: string
          stat: string
        }
        Update: {
          created_at?: string
          delta?: number
          id?: string
          profile_id?: string
          reason?: string
          stat?: string
        }
        Relationships: [
          {
            foreignKeyName: "stat_changes_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      table_state: {
        Row: {
          active_map_id: string | null
          active_scene_id: string | null
          id: number
          scene_line_text: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active_map_id?: string | null
          active_scene_id?: string | null
          id?: number
          scene_line_text?: string
          updated_at?: string
        }
        Update: {
          active_map_id?: string | null
          active_scene_id?: string | null
          id?: number
          scene_line_text?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "table_state_active_map_fk"
            columns: ["active_map_id"]
            isOneToOne: false
            referencedRelation: "location_maps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "table_state_active_scene_id_fkey"
            columns: ["active_scene_id"]
            isOneToOne: false
            referencedRelation: "scenes"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_see_handout: { Args: { p_handout_id: string }; Returns: boolean }
      can_see_location_map: { Args: { p_map_id: string }; Returns: boolean }
      check_handout_recipients: { Args: { p_profile_ids: string[] }; Returns: undefined }
      copy_scene: {
        Args: { p_location_id?: string; p_scene_id: string }
        Returns: Json
      }
      delete_handout: { Args: { p_id: string }; Returns: undefined }
      is_handout_owner: { Args: { p_handout_id: string }; Returns: boolean }
      is_location_open: { Args: { p_location_id: string }; Returns: boolean }
      is_questroom_bucket: { Args: { p_bucket_id: string }; Returns: boolean }
      lock_handout: { Args: { p_handout_id: string }; Returns: undefined }
      lock_own_handout: { Args: { p_handout_id: string }; Returns: undefined }
      mark_handout_seen: { Args: { p_handout_id: string }; Returns: undefined }
      move_handout: { Args: { p_handout_id: string; p_profile_id: string }; Returns: undefined }
      move_rule_section: {
        Args: { p_direction: number; p_section_id: string }
        Returns: undefined
      }
      require_master: { Args: Record<PropertyKey, never>; Returns: undefined }
      save_drawn_map: {
        Args: {
          p_elements: Json
          p_label: string
          p_location_id: string
          p_map_id: string
          p_storage_path: string
        }
        Returns: Database["public"]["Tables"]["location_maps"]["Row"]
      }
      save_handout: {
        Args: {
          p_body: string | null
          p_id: string
          p_image_caption: string | null
          p_image_path: string | null
          p_is_new: boolean
          p_notes: string
          p_title: string
        }
        Returns: undefined
      }
      save_location: {
        Args: {
          p_description: string
          p_id: string | null
          p_notes: string
          p_title: string
        }
        Returns: string
      }
      set_handout_access: { Args: { p_handout_id: string; p_profile_ids: string[] }; Returns: undefined }
      set_handout_owner: { Args: { p_handout_id: string; p_profile_id: string | null }; Returns: undefined }
      set_location_map_access: {
        Args: { p_is_open: boolean; p_map_id: string }
        Returns: undefined
      }
      can_see_location_photo: { Args: { p_photo_id: string }; Returns: boolean }
      move_scene_photo_to_location: {
        Args: { p_photo_id: string; p_storage_path: string }
        Returns: Json
      }
      set_location_photo_access: {
        Args: { p_is_open: boolean; p_photo_id: string }
        Returns: undefined
      }
      show_location_photo: { Args: { p_photo_id: string }; Returns: undefined }
      can_see_scene_npc: {
        Args: { p_npc_id: string; p_scene_id: string }
        Returns: boolean
      }
      can_read_dossier: {
        Args: { p_dossier_id: string }
        Returns: boolean
      }
      list_character_dossiers: { Args: never; Returns: Json }
      list_scene_npcs: {
        Args: never
        Returns: Json
      }
      read_character_secrets: { Args: { target: string }; Returns: Json }
      save_character_dossier: { Args: { payload: Json }; Returns: string }
      save_scene_editor_npc: {
        Args: {
          p_alias: string
          p_hunger: number
          p_id: string | null
          p_mental: number
          p_name: string
          p_occupation: string
          p_physical: number
          p_sleep: number
        }
        Returns: Json
      }
      alias:
        | {
            Args: { "": Database["public"]["Tables"]["npcs"]["Row"] }
            Returns: string
          }
        | {
            Args: { "": Database["public"]["Tables"]["characters"]["Row"] }
            Returns: string
          }
      adjust_player_stat: {
        Args: {
          p_delta: number
          p_profile_ids: string[]
          p_reason?: string
          p_stat: string
        }
        Returns: undefined
      }
      can_delete_questroom_asset: {
        Args: { p_bucket_id: string; p_name: string }
        Returns: boolean
      }
      can_insert_questroom_asset: {
        Args: { p_bucket_id: string; p_name: string }
        Returns: boolean
      }
      can_read_questroom_asset: {
        Args: { p_bucket_id: string; p_name: string }
        Returns: boolean
      }
      complete_active_scene: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      show_handout_on_table: { Args: { p_handout_id: string | null }; Returns: undefined }
      show_own_handout: { Args: { p_handout_id: string; p_profile_ids: string[] }; Returns: undefined }
      stop_handout_show: { Args: { p_handout_id: string }; Returns: undefined }
      transfer_handout: { Args: { p_handout_id: string; p_to_profile_id: string }; Returns: undefined }
      update_player: {
        Args: {
          p_after: string
          p_icon: string | null
          p_icon_svg: string | null
          p_id: string
          p_name: string
        }
        Returns: undefined
      }
      current_profile_id: { Args: Record<PropertyKey, never>; Returns: string }
      delete_phone_message: { Args: { p_id: string }; Returns: undefined }
      delete_scene: { Args: { p_scene_id: string }; Returns: string }
      is_master: { Args: Record<PropertyKey, never>; Returns: boolean }
      list_phone_contacts: { Args: { p_self: string }; Returns: Json }
      list_phone_messages: {
        Args: { p_limit?: number; p_peer: string; p_self: string }
        Returns: Json
      }
      list_phone_threads: { Args: { p_owner: string }; Returns: Json }
      list_unread_phone_messages: { Args: never; Returns: Json }
      mark_phone_thread_read: {
        Args: {
          p_last_at: string
          p_last_id: string
          p_peer: string
          p_self: string
        }
        Returns: undefined
      }
      place_map_token: {
        Args: {
          p_map_id: string
          p_npc_id: string | null
          p_profile_id: string | null
          p_x: number
          p_y: number
        }
        Returns: {
          id: string
          map_id: string
          npc_id: string | null
          profile_id: string | null
          scene_id: string
          x: number
          y: number
        }
      }
      point_at_map: {
        Args: { p_map_id: string; p_point_id: string; p_x: number; p_y: number }
        Returns: undefined
      }
      record_roll: {
        Args: { p_label?: string; p_request_id?: string; p_stat?: string; p_value: number }
        Returns: {
          created_at: string
          id: string
          label: string | null
          profile_id: string
          stat_value: number | null
          value: number
        }
      }
      request_rolls: {
        Args: { p_label: string; p_profile_ids: string[]; p_stat?: string }
        Returns: undefined
      }
      restore_scene: { Args: { p_scene_id: string }; Returns: string }
      reveal_hidden_roll: {
        Args: { p_id: string }
        Returns: {
          created_at: string
          id: string
          label: string | null
          profile_id: string
          stat_value: number | null
          value: number
        }
      }
      save_phone_contact: {
        Args: { p_contact: string; p_label: string }
        Returns: undefined
      }
      send_phone_message: {
        Args: { p_body: string; p_recipients: Json; p_self: string }
        Returns: Json
      }
      set_npc_ambush: {
        Args: { p_ambush: boolean; p_npc_id: string; p_scene_id: string }
        Returns: undefined
      }
      set_npc_stat: {
        Args: { p_npc_id: string; p_stat: string; p_value: number }
        Returns: undefined
      }
      set_phone_contact: {
        Args: { p_in_book: boolean; p_npc_id: string; p_profile_id: string }
        Returns: undefined
      }
      set_player_stat: {
        Args: {
          p_profile_id: string
          p_reason?: string
          p_stat: string
          p_value: number
        }
        Returns: undefined
      }
      show_scene_photo: {
        Args: { p_photo_id: string | null }
        Returns: undefined
      }
      start_scene: { Args: { p_scene_id: string }; Returns: string }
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
