import { createClient } from 'npm:@supabase/supabase-js@2';

type InvitationRole = 'manager' | 'viewer';
type Action = 'create' | 'resend' | 'revoke' | 'accept';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function respond(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'The invitation request could not be completed.';
}

async function sendInvitationEmail(email: string, role: InvitationRole, url: string) {
  const apiKey = Deno.env.get('RESEND_API_KEY');
  const from = Deno.env.get('INVITATION_FROM_EMAIL');

  if (!apiKey || !from) {
    throw new Error('Email delivery is not configured. Add RESEND_API_KEY and INVITATION_FROM_EMAIL to Supabase secrets.');
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [email],
      subject: 'You have been invited to a washing centre workspace',
      html: '<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#172033">' +
        '<h2>You have a workspace invitation</h2>' +
        '<p>You have been invited to join a washing centre workspace as a <strong>' + role + '</strong>.</p>' +
        '<p>The invitation is valid for 7 days and can only be accepted by signing in with this email address.</p>' +
        '<p><a href="' + url + '" style="display:inline-block;padding:12px 18px;background:#1769e0;color:#fff;text-decoration:none;border-radius:8px">Accept invitation</a></p>' +
        '<p style="font-size:12px;color:#667085">If you were not expecting this invitation, you can ignore this email.</p>' +
      '</div>',
      text: 'You have been invited to join a washing centre workspace as a ' + role + '. Accept within 7 days using this link: ' + url + '. Sign in with this email address.',
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error('Resend could not deliver the invitation (' + response.status + '): ' + detail.slice(0, 300));
  }
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method === 'GET') {
    const token = new URL(request.url).searchParams.get('token');
    if (!token || token.length < 32 || token.length > 256) {
      return respond({ error: 'Invalid invitation link.' }, 400);
    }
    const appScheme = Deno.env.get('INVITATION_APP_SCHEME') ?? 'washingcentre-dev';
    const appLink = appScheme + '://invite/' + encodeURIComponent(token);
    return new Response(
      '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="0;url=' + appLink + '"><title>Workspace invitation</title></head>' +
      '<body style="font-family:Arial,sans-serif;padding:32px;line-height:1.5;color:#172033"><h2>Opening Washing Centre Manager…</h2>' +
      '<p>If the app does not open automatically, tap below.</p><p><a href="' + appLink + '">Open invitation in the app</a></p>' +
      '<p>If you do not have the app installed, install it and open this invitation link again.</p></body></html>',
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'text/html; charset=utf-8' } },
    );
  }
  if (request.method !== 'POST') return respond({ error: 'Method not allowed.' }, 405);

  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) {
    return respond({ error: 'Sign in before managing workspace invitations.' }, 401);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return respond({ error: 'Supabase function secrets are not configured.' }, 500);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: authorization } },
  });

  try {
    // PostgREST validates the Clerk third-party JWT and resolves its subject
    // through the same current_user_id() function used by RLS.
    const { data: userId, error: identityError } = await userClient.rpc('current_user_id');
    if (identityError || typeof userId !== 'string' || !userId) {
      return respond({ error: 'Your session could not be verified. Sign in again.' }, 401);
    }

    const body = await request.json() as {
      action?: Action;
      workspaceId?: string;
      email?: string;
      role?: InvitationRole;
      invitationId?: string;
      token?: string;
      channel?: 'email' | 'whatsapp';
    };

    const action = body.action;
    if (!action) return respond({ error: 'Invitation action is required.' }, 400);

    if (action === 'accept') {
      if (!body.token) return respond({ error: 'Invitation token is required.' }, 400);

      const clerkSecret = Deno.env.get('CLERK_SECRET_KEY');
      if (!clerkSecret) return respond({ error: 'Clerk verification is not configured.' }, 500);

      const clerkResponse = await fetch('https://api.clerk.com/v1/users/' + encodeURIComponent(userId), {
        headers: { Authorization: 'Bearer ' + clerkSecret },
      });
      if (!clerkResponse.ok) {
        return respond({ error: 'Your Clerk account could not be verified.' }, 401);
      }

      const clerkUser = await clerkResponse.json() as {
        primary_email_address_id?: string | null;
        email_addresses?: Array<{
          id: string;
          email_address: string;
          verification?: { status?: string | null } | null;
        }>;
      };

      const verifiedEmails = (clerkUser.email_addresses ?? [])
        .filter((item) => item.verification?.status === 'verified')
        .map((item) => item.email_address);

      if (!verifiedEmails.length) {
        return respond({ error: 'Verify your email address in your account before accepting this invitation.' }, 403);
      }

      const adminClient = createClient(supabaseUrl, serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      let acceptedWorkspaceId: string | null = null;
      let lastError: string | null = null;
      for (const verifiedEmail of verifiedEmails) {
        const { data: workspaceId, error } = await adminClient.rpc('accept_workspace_invitation', {
          p_token: body.token,
          p_user_id: userId,
          p_verified_email: verifiedEmail,
        });
        if (!error && workspaceId) {
          acceptedWorkspaceId = workspaceId;
          break;
        }
        lastError = error?.message ?? lastError;
        if (error && !error.message.toLowerCase().includes('email address')) {
          return respond({ error: error.message }, 400);
        }
      }
      if (!acceptedWorkspaceId) {
        return respond({ error: lastError ?? 'Sign in with the email address that received this invitation.' }, 403);
      }
      return respond({ workspaceId: acceptedWorkspaceId });
    }

    if (action === 'revoke') {
      if (!body.invitationId) return respond({ error: 'Invitation ID is required.' }, 400);
      const { error } = await userClient.rpc('revoke_workspace_invitation', {
        p_invitation_id: body.invitationId,
      });
      if (error) return respond({ error: error.message }, 400);
      return respond({ success: true });
    }

    let invitationResult;
    if (action === 'create') {
      if (!body.workspaceId || !body.email || !body.role) {
        return respond({ error: 'Workspace, email and role are required.' }, 400);
      }
      if (body.role !== 'manager' && body.role !== 'viewer') {
        return respond({ error: 'Choose Manager or Viewer.' }, 400);
      }
      if (body.channel === 'email' && (!Deno.env.get('RESEND_API_KEY') || !Deno.env.get('INVITATION_FROM_EMAIL'))) {
        return respond({ error: 'Email delivery is not configured yet.' }, 503);
      }
      const { data, error } = await userClient.rpc('create_workspace_invitation', {
        p_workspace_id: body.workspaceId,
        p_email: body.email,
        p_role: body.role,
      });
      if (error) return respond({ error: error.message }, 400);
      invitationResult = Array.isArray(data) ? data[0] : data;
    } else if (action === 'resend') {
      if (!body.invitationId) return respond({ error: 'Invitation ID is required.' }, 400);
      if (body.channel === 'email' && (!Deno.env.get('RESEND_API_KEY') || !Deno.env.get('INVITATION_FROM_EMAIL'))) {
        return respond({ error: 'Email delivery is not configured yet.' }, 503);
      }
      const { data, error } = await userClient.rpc('resend_workspace_invitation', {
        p_invitation_id: body.invitationId,
      });
      if (error) return respond({ error: error.message }, 400);
      invitationResult = Array.isArray(data) ? data[0] : data;
    } else {
      return respond({ error: 'Unsupported invitation action.' }, 400);
    }

    if (!invitationResult?.token || !invitationResult?.email) {
      return respond({ error: 'The invitation was created but no invitation token was returned.' }, 500);
    }

    const baseUrl = Deno.env.get('INVITATION_URL_BASE') ?? supabaseUrl.replace(/\/$/, '') + '/functions/v1/workspace-invitations?token=';
    const invitationUrl = baseUrl + invitationResult.token;

    if (body.channel === 'email') {
      try {
        await sendInvitationEmail(invitationResult.email, invitationResult.role, invitationUrl);
      } catch (error) {
        // Invalidate the undelivered token. The owner can safely retry.
        await userClient.rpc('revoke_workspace_invitation', {
          p_invitation_id: invitationResult.invitation_id,
        });
        return respond({ error: getErrorMessage(error) }, 502);
      }
    }

    return respond({
      invitation: {
        id: invitationResult.invitation_id,
        email: invitationResult.email,
        role: invitationResult.role,
        expiresAt: invitationResult.expires_at,
      },
      invitationUrl,
    });
  } catch (error) {
    return respond({ error: getErrorMessage(error) }, 400);
  }
});
