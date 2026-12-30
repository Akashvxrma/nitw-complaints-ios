import { FORMER_RESIDENT } from '@complaints/shared';
import { Link } from '@tanstack/react-router';
import { PageHeader } from '../../components/PageHeader';
import { useSession } from '../../lib/session';
import { Contact } from './Contact';
import { DeleteAccount } from './DeleteAccount';

/** Open signed out. Every line describes what the code does: change it together with the code. */
export function PrivacyPage() {
  const { user } = useSession();
  return (
    <article className="prose" aria-labelledby="privacy-title">
      <PageHeader id="privacy-title" title="Privacy" lead="What this app keeps about you, who can see it, and how to delete it. In force from 30 December 2026." />
      <p>This is a student project, not an official NITW service.</p>
      <section aria-labelledby="p-kept">
        <h2 id="p-kept">What is kept</h2>
        <ul>
          <li>Your name, as your Google account gives it. Your email address is not stored: a scrambled code made from it recognises you.</li>
          <li>Your hostel and room, and each time they changed.</li>
          <li>What you report: the text, the place, photos or a video, and when. Photos are drawn again on your device first, which removes their hidden location data.</li>
          <li>Your upvotes, answers and flags, as codes that do not name you.</li>
          <li>Your updates inside the app, and your sign-in for up to 14 days after you last used it.</li>
          <li>For a short time, counters made from your account or network address, to stop abuse.</li>
        </ul>
        <p>There is no advertising and no tracking across other apps or sites.</p>
      </section>
      <section aria-labelledby="p-seen">
        <h2 id="p-seen">Who can see it</h2>
        <ul>
          <li>Residents and staff of your hostel see your reports with your name, unless you hide it. For a problem in a bedroom, other residents see only the floor.</li>
          <li>Wardens and admins see who lives in which room, and the exact place of every report.</li>
          <li>If you hide your name, nobody sees it on that report, wardens and admins included. Which account sent the report is kept apart, encrypted, for serious misuse. Reports about a bedroom always carry a name.</li>
          <li>A hostel office may get an email with the number and title of a complaint that is late.</li>
        </ul>
      </section>
      <section aria-labelledby="p-others">
        <h2 id="p-others">Services it uses</h2>
        <ul>
          <li><b>Cloudflare</b> hosts the app and stores its data, and checks that a person and not a program is sending.</li>
          <li><b>Google</b> signs you in.</li>
          <li><b>Google Gemini</b> looks at a small copy of your blurred photo, only if you ask for a suggestion and agree.</li>
          <li><b>Resend</b> delivers the emails to hostel offices.</li>
        </ul>
      </section>
      <section aria-labelledby="p-long">
        <h2 id="p-long">How long it stays</h2>
        <p>Reports and the record of what was done stay, because the hostel needs its repair history. Files that were uploaded but never sent with a report are removed, usually within a few days.</p>
      </section>
      <section aria-labelledby="p-delete">
        <h2 id="p-delete">Delete your account</h2>
        <p>Deleting it removes your name, your room and your updates, and signs you out everywhere. Reports you wrote stay, under “{FORMER_RESIDENT}”, with their text and photos.</p>
        <p>The record of past rooms stays without your name. The scrambled code stays for a year, so that deleting an account does not undo a suspension or the one room change. If you sign in again before then, the account opens again without a room, and only a warden can give you one.</p>
        {user ? <DeleteAccount user={user} /> : <p><Link to="/auth" search={{ redirect: '/privacy' }}>Sign in</Link> to delete your account here.</p>}
      </section>
      <section aria-labelledby="p-ask">
        <h2 id="p-ask">Questions and corrections</h2>
        <p>You can correct your own room once under My room; after that a warden can. <Contact about="your data" /></p>
      </section>
    </article>
  );
}
