import type { Database as Generated } from './database'

/**
 * Los tipos de la base, más las columnas de la migración 13 (bienvenida), que
 * todavía no están en producción: `database.ts` se genera desde ahí y no se
 * edita a mano (regla 5).
 *
 * Es un puente: después del push que la aplica, `npm run db:types` las trae y
 * este archivo se borra (lo usan `lib/supabase.ts` y `settings/profile.ts`).
 */
// `type` y no `interface`: supabase-js exige que cada fila calce con un Record.
type WelcomeColumns = {
  onboarding_seen_at: string | null
  onboarding_hidden_at: string | null
  onboarding_dismissed_at: string | null
  tips_seen: string[]
}

type Public = Generated['public']
type Profiles = Public['Tables']['profiles']

export type Database = Omit<Generated, 'public'> & {
  public: Omit<Public, 'Tables'> & {
    Tables: Omit<Public['Tables'], 'profiles'> & {
      profiles: {
        Row: Profiles['Row'] & WelcomeColumns
        Insert: Profiles['Insert'] & Partial<WelcomeColumns>
        Update: Profiles['Update'] & Partial<WelcomeColumns>
        Relationships: Profiles['Relationships']
      }
    }
  }
}
