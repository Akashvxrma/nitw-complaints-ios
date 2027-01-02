import { Link } from '@tanstack/react-router';
import { PageHeader } from '../../components/PageHeader';
import { Contact } from './Contact';

export function HelpPage() {
  return (
    <article className="prose" aria-labelledby="help-title">
      <PageHeader id="help-title" title="Help" lead="For a danger to someone, do not write a report. Call first."
        actions={<a className="button primary" href="tel:112">Emergency: call 112</a>} />
      <section aria-labelledby="h-sign">
        <h2 id="h-sign">I cannot sign in</h2>
        <p>Use your NITW Google account, ending in @student.nitw.ac.in or @nitw.ac.in. Personal Gmail accounts are refused. If the button does not appear, allow Google and Cloudflare in your browser’s blocker and reload.</p>
      </section>
      <section aria-labelledby="h-room">
        <h2 id="h-room">My room is wrong</h2>
        <p>You can change it yourself once, under My room. After that, ask your warden.</p>
      </section>
      <section aria-labelledby="h-send">
        <h2 id="h-send">My report was not sent</h2>
        <p>Without a connection it waits on your device: open My room, then This device. It is sent when you are online with the app open. If it says “Not accepted”, the reason is beside it, and you can try again.</p>
      </section>
      <section aria-labelledby="h-slow">
        <h2 id="h-slow">Nobody is fixing it</h2>
        <p>Each report shows when it is due and who has it now. Late reports go up to the warden, then the chief warden. Upvotes from others move it up the list. The hostel’s contacts are under <Link to="/directory">Contacts</Link>.</p>
      </section>
      <section aria-labelledby="h-bad">
        <h2 id="h-bad">Something here is offensive or shows a private room</h2>
        <p>Open the report and choose to flag it. After several flags its photos are hidden until a warden has looked.</p>
      </section>
      <section aria-labelledby="h-more">
        <h2 id="h-more">Anything else</h2>
        <p>This is a student project, not an official NITW service. <Contact about="this app" /> What is kept about you, and how to delete it, is under <Link to="/privacy">Privacy</Link>.</p>
      </section>
    </article>
  );
}
