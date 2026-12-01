import Link from 'next/link';

import { forgotPassword } from './actions';
import styles from '../login/page.module.css';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Forgot password - Time Mission CMS',
};

type PageProps = {
  searchParams: Promise<{ error?: string; sent?: string }>;
};

export default async function ForgotPasswordPage({ searchParams }: PageProps) {
  const query = await searchParams;

  return (
    <main className={styles.shell}>
      <section className={styles.panel} aria-labelledby="forgot-title">
        <div className={styles.brand}>
          <span>Time Mission</span>
          <strong>CMS</strong>
        </div>
        <div className={styles.heading}>
          <p>Password help</p>
          <h1 id="forgot-title">Reset your password.</h1>
          <span>Enter the email address you sign in with. We will email you a link to set a new password.</span>
        </div>

        {query.sent ? (
          <p className={styles.note} role="status">
            If that email has a CMS account, we have sent a link to it. The link works for 24 hours. Check your spam
            folder if it does not arrive in a few minutes.
          </p>
        ) : null}
        {query.error ? (
          <p className={styles.error} role="alert">
            Enter your email address.
          </p>
        ) : null}

        <form action={forgotPassword} className={styles.form}>
          <label>
            <span>Email address</span>
            <input autoComplete="email" name="email" required type="email" />
          </label>
          <button type="submit">Email me a reset link</button>
        </form>
        <p className={styles.note}>
          <Link href="/login">Back to sign in</Link>
        </p>
      </section>
    </main>
  );
}
