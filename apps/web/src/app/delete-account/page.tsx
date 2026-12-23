import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  alternates: { canonical: "/delete-account" },
  title: "Delete Your Account",
  description:
    "Learn how to request deletion of your Washing Centre Manager account and associated personal information.",
};

const deleteAccountEmail = process.env.DELETE_ACCOUNT_EMAIL;
const requestEmail = deleteAccountEmail
  ? `mailto:${deleteAccountEmail}?subject=Request%20to%20delete%20my%20Washing%20Centre%20Manager%20account`
  : undefined;

export default function DeleteAccountPage() {
  return (
    <>
      <header className="site-header">
        <Link className="brand" href="/">
          <span className="brand-mark" aria-hidden="true"><span /><span /><span /></span>
          <span>Washing Centre <b>Manager</b></span>
        </Link>
        <nav aria-label="Main navigation">
          <Link href="/">Home</Link>
          <Link href="/privacy-policy">Privacy</Link>
          <Link href="/terms-of-service">Terms</Link>
        </nav>
        <Link className="header-cta" href="/">Back to home ↗</Link>
      </header>

      <main className="legal-page">
        <article className="legal-wrap">
          <div className="eyebrow">ACCOUNT &amp; DATA</div>
          <h1>Delete your account</h1>
          <p className="legal-updated">Washing Centre Manager</p>

          <p>
            You can request deletion of your Washing Centre Manager account by
            emailing us. You do not need to sign in to this website or reinstall
            the app to submit a request.
          </p>

          <h2>How to request deletion</h2>
          <ol>
            <li>
              Send an email to {requestEmail ? <a href={requestEmail}>{deleteAccountEmail}</a> : "our account deletion support email"}
              from the email address registered with your Washing Centre Manager account.
            </li>
            <li>
              Use the subject line <b>Request to delete my Washing Centre Manager account</b>.
            </li>
            <li>
              Include the account email address and the name of the workspace
              you use, so we can identify the correct account.
            </li>
            <li>
              We will verify that you control the account before processing the
              request. We may contact you if additional information is needed.
            </li>
          </ol>

          <p>
            {requestEmail ? (
              <a className="button button-dark" href={requestEmail}>
                Email an account deletion request <span aria-hidden="true">↗</span>
              </a>
            ) : null}
          </p>

          <h2>What happens after you submit a request</h2>
          <p>
            A request is reviewed by our support team; sending the email does
            not immediately or automatically delete an account. After verifying
            the request, we will process the deletion of the account and
            associated personal information that we are able to delete.
          </p>
          <p>
            Some business information entered into a shared workspace may be
            retained where it is needed for the workspace's continued
            operation, another authorised member's records, security, dispute
            resolution, or legal obligations. We will review applicable
            retention requirements before completing a request. Information
            retained for these reasons will not be kept longer than necessary
            for the relevant purpose.
          </p>

          <h2>What to include — and what not to send</h2>
          <p>
            Please include only your registered account email and workspace
            name. <b>Never send your password, one-time passcode, recovery
            code, or other login credentials.</b> We will not ask you for them.
          </p>

          <h2>Need help?</h2>
          <p>
            If you have questions about an account deletion request, contact
            {requestEmail ? <a href={requestEmail}>{deleteAccountEmail}</a> : "our account deletion support email"}. For
            more information about how information is handled, read our{" "}
            <Link href="/privacy-policy">Privacy Policy</Link>.
          </p>

          <p><Link href="/">← Return to Washing Centre Manager</Link></p>
        </article>
      </main>

      <footer className="site-footer">
        <Link className="brand footer-brand" href="/">
          Washing Centre <b>Manager</b>
        </Link>
        <div className="footer-links">
          <Link href="/privacy-policy">Privacy policy</Link>
          <Link href="/terms-of-service">Terms of service</Link>
          <Link href="/delete-account">Delete account</Link>
        </div>
        <small>© 2026 Washing Centre Manager. All rights reserved.</small>
      </footer>
    </>
  );
}
