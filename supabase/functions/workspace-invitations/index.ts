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

function escapeHtml(value: string) {
  const entities: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  };
  return value.replace(/[&<>"']/g, (character) => entities[character] ?? character);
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
      html: '<div style="margin:0;padding:36px 16px;background:#f7f8f4;font-family:Arial,Helvetica,sans-serif;color:#17231f">' +
        '<div style="max-width:520px;margin:0 auto;padding:36px 32px;background:#fff;border:1px solid #e4e9e2;border-radius:8px">' +
        '<div style="display:inline-block;padding:8px 11px;background:#183b30;border-radius:8px;color:#b9ed79;font-size:13px;font-weight:700;letter-spacing:2px">WCM</div>' +
        '<p style="margin:28px 0 10px;color:#648264;font-size:10px;font-weight:700;letter-spacing:1.5px">YOU’VE BEEN INVITED</p>' +
        '<h1 style="margin:0 0 16px;font-size:28px;line-height:1.2;letter-spacing:-1px;color:#17231f">Join your washing centre workspace.</h1>' +
        '<p style="margin:0 0 12px;color:#68756f;font-size:14px;line-height:1.7">You have been invited to join a Washing Centre Manager workspace as a <strong style="color:#183b30">' + escapeHtml(role) + '</strong>.</p>' +
        '<p style="margin:0 0 26px;color:#68756f;font-size:13px;line-height:1.7">This invitation is valid for 7 days. Sign in with the email address that received this message to accept it.</p>' +
        '<a href="' + escapeHtml(url) + '" style="display:block;padding:15px 18px;background:#183b30;color:#fff;text-align:center;text-decoration:none;border-radius:5px;font-size:13px;font-weight:700">Open invitation&nbsp; ↗</a>' +
        '<p style="margin:24px 0 0;padding-top:18px;border-top:1px solid #edf0eb;color:#8a958d;font-size:11px;line-height:1.7">If you were not expecting this invitation, you can safely ignore this email.</p>' +
        '</div><p style="max-width:520px;margin:18px auto 0;text-align:center;color:#96a097;font-size:10px">Washing Centre Manager · Less paperwork. A clearer view of every wash.</p></div>',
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
    const webBase = (Deno.env.get('INVITATION_WEB_URL_BASE') ?? 'https://wash.ishav.space/invite').replace(/\/+$/, '');
    const invitationUrl = webBase + '/' + encodeURIComponent(token);
    return new Response(null, {
      status: 302,
      headers: {
        Location: invitationUrl,
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      },
    });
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
        // A valid invitation opened by a different signed-in account is an expected
        // user state, not a failed Edge Function request. Return a structured
        // application error so the mobile client can explain how to switch accounts.
        return respond({
          success: false,
          code: 'INVITATION_EMAIL_MISMATCH',
          error: 'This invitation was sent to a different email address. Sign out of the current account, sign in with the invited email address, and open the invitation link again.',
        });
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

    const webBase = (Deno.env.get('INVITATION_WEB_URL_BASE') ?? 'https://wash.ishav.space/invite').replace(/\/+$/, '');
    const invitationUrl = webBase + '/' + encodeURIComponent(invitationResult.token);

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
