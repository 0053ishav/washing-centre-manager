import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import styles from "./invitation.module.css";

export const metadata: Metadata = {
  title: "Workspace invitation",
  description: "Open your private Washing Centre Manager workspace invitation.",
  robots: { index: false, follow: false },
};

const APP_SCHEME = process.env.INVITATION_APP_SCHEME ?? "washingcentre-dev";

function BrandMark() {
  return (
    <span className={styles.mark} aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  );
}

export default function InvitationPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className={styles.page}>
          <section className={styles.content}>
            <div className={styles.card} aria-live="polite">
              <p className={styles.eyebrow}>WASHING CENTRE MANAGER</p>
              <h1 id="invitation-title">Opening your<br /><em>invitation…</em></h1>
              <p className={styles.description}>Please wait while we check your invitation link.</p>
            </div>
          </section>
        </main>
      }
    >
      <InvitationContent params={params} />
    </Suspense>
  );
}

async function InvitationContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const validToken = token.length >= 32 && token.length <= 256;
  const appUrl = validToken
    ? `${APP_SCHEME}://invite/${encodeURIComponent(token)}`
    : null;

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link className={styles.brand} href="/">
          <BrandMark />
          <span>Washing Centre <strong>Manager</strong></span>
        </Link>
        <span className={styles.secureLabel}>
          <span className={styles.secureDot} />
          PRIVATE INVITATION
        </span>
      </header>

      <section className={styles.content} aria-labelledby="invitation-title">
        <div className={styles.card}>
          <div className={styles.icon} aria-hidden="true">
            {validToken ? (
              <svg viewBox="0 0 32 32" fill="none">
                <path d="M6.5 10.5 16 18l9.5-7.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                <rect x="4.5" y="7" width="23" height="18" rx="4" stroke="currentColor" strokeWidth="1.8" />
                <path d="m9 21 4-3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                <path d="m23 21-4-3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            ) : (
              <svg viewBox="0 0 32 32" fill="none">
                <circle cx="16" cy="16" r="11" stroke="currentColor" strokeWidth="1.8" />
                <path d="M16 10v7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                <circle cx="16" cy="21.5" r="1" fill="currentColor" />
              </svg>
            )}
          </div>

          {validToken ? (
            <>
              <p className={styles.eyebrow}>YOU’VE BEEN INVITED</p>
              <h1 id="invitation-title">Your team is<br /><em>one step away.</em></h1>
              <p className={styles.description}>
                You’ve received a private invitation to a Washing Centre Manager workspace.
                Open the app to verify your account and accept the invitation.
              </p>
              <a className={styles.primaryButton} href={appUrl ?? undefined}>
                Open in Washing Centre Manager
                <span aria-hidden="true">↗</span>
              </a>
              <div className={styles.divider}><span>NEED THE APP?</span></div>
              <p className={styles.helper}>
                Install Washing Centre Manager first, then return to this page and tap
                “Open in Washing Centre Manager” again. Sign in using the email address
                that received this invitation.
              </p>
              <div className={styles.notice}>
                <span aria-hidden="true">🔒</span>
                <span>Your invitation is private. The app will check whether it is still
                valid and whether your signed-in email matches.</span>
              </div>
            </>
          ) : (
            <>
              <p className={styles.eyebrow}>INVITATION UNAVAILABLE</p>
              <h1 id="invitation-title">This link doesn’t<br /><em>look right.</em></h1>
              <p className={styles.description}>
                The invitation link is incomplete or malformed. Ask the workspace owner
                to send you a new invitation.
              </p>
              <Link className={styles.secondaryButton} href="/">Back to home</Link>
            </>
          )}
        </div>
        <p className={styles.footerNote}>
          Washing Centre Manager <span>·</span> Less paperwork. A clearer view of every wash.
        </p>
      </section>
    </main>
  );
}
