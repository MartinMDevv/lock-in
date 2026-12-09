/**
 * Servidor MCP remoto de Lock In (D39, `docs/MCP.md`): la Edge Function a la
 * que se conectan claude.ai, el celular y ChatGPT. Una IA entra con la cuenta
 * de la persona por OAuth 2.1 y usa las herramientas de `tools.ts`.
 *
 * Se despliega con:
 *   supabase functions deploy mcp --no-verify-jwt --use-api
 * (`--no-verify-jwt` porque el primer pedido llega sin token y la
 * verificación la hace `withSupabase`.)
 */
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createMcpHandler } from 'npm:@modelcontextprotocol/server@^2.0.0'
import { pipeline } from 'npm:@supabase/middleware@1'
import { withOAuthProtectedResource, withSupabase } from 'npm:@supabase/server@^1.6.0'

import type { Database } from '../../../src/types/database.ts'
import { buildServer } from './tools.ts'

// Sin opciones a propósito: en Supabase Edge Functions el recurso y el emisor
// (Supabase Auth del proyecto) se deducen del proxy de Supabase. En local, sin
// ese proxy, la metadata muestra localhost; es esperado.
Deno.serve(
  pipeline([withOAuthProtectedResource(), withSupabase<Database>({ auth: 'user' })], (req, { supabase }) =>
    createMcpHandler(() => buildServer(supabase)).fetch(req),
  ),
)
